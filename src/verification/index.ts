import { Anthropic } from '@anthropic-ai/sdk';
import { Project } from '../store';
import { createHash } from 'crypto';
import { writeFileSync, readFileSync, mkdirSync, existsSync } from 'fs';
import { resolve } from 'path';
import { tmpdir } from 'os';
import { assertSafePublicUrl } from '../security/guards';

export interface VerificationConfig {
  enabled: boolean
  model: string
  maxRounds: number
  maxCallsPerRun: number
  cacheDir: string
  checkLiveUrl?: boolean
}

export interface VerificationResult {
  projectSlug: string
  status: 'verified' | 'unverified' | 'failed'
  verdict: 'pass' | 'fail' | 'partial'
  confidence: number
  issues: VerificationIssue[]
  rounds: number
  cacheHits: number
  cacheMisses: number
  totalCalls: number
  promptCacheStats: {
    inputTokens: number
    outputTokens: number
    hitRatio: number
  }
  message?: string
}

export interface VerificationIssue {
  field: string
  severity: 'error' | 'warning' | 'info'
  message: string
  expected?: string
  actual?: string
}

const DEFAULT_CONFIG: VerificationConfig = {
  enabled: true,
  model: 'claude-3-5-haiku-20241022',
  maxRounds: 2,
  maxCallsPerRun: 50,
  cacheDir: resolve(tmpdir(), 'project-showcase-verification'),
  checkLiveUrl: !process.env.VITEST,
};

// In-memory stats tracking
let verificationStats = {
  totalCalls: 0,
  cacheHits: 0,
  cacheMisses: 0,
  promptCache: {
    inputTokens: 0,
    outputTokens: 0,
    hitRatio: 0,
  },
};

const VERIFICATION_PROMPT_VERSION = '2.0';

// Static system prompt prefix for Anthropic prompt caching
const VERIFICATION_SYSTEM_PROMPT = `You are a fact-checker for a developer portfolio. Verify the accuracy of a project's enriched portfolio card data against the repository evidence provided in the user message (README excerpt, detected GitHub languages, and live URL reachability check).

## Verification Rubric
Check each field for accuracy:
1. **Summary** - Does it accurately reflect the README excerpt? (No hallucination, no marketing fluff)
2. **Stack** - Are the listed technologies supported by the repository languages and README?
3. **Live URL** - If a liveUrl is present, did the reachability check succeed (HTTP < 400)?
4. **Featured** - Is this legitimately a featured project?
5. **Topics** - Are the GitHub topics consistent with the project?

## Response Format
Return ONLY a valid JSON object (no markdown fences or extra prose):
{
  "verdict": "pass" | "fail" | "partial",
  "confidence": 0.0-1.0,
  "issues": [
    {"field": "summary|stack|liveUrl|featured|topics", "severity": "error|warning|info", "message": "...", "expected": "...", "actual": "..."}
  ]
}`;

function getCacheKey(project: Project, round: number, promptVersion: string): string {
  const readmeHash = createHash('sha256').update(project.readmeExcerpt || '').digest('hex').slice(0, 12);
  const content = `${project.slug}:${project.liveUrl}:${project.summary}:${project.stack.join(',')}:${readmeHash}:${round}:${promptVersion}`;
  return createHash('sha256').update(content).digest('hex').slice(0, 32);
}

interface CachedVerificationResult {
  result: { verdict: string; confidence: number; issues: VerificationIssue[] };
  inputTokens: number | undefined;
  timestamp: number;
}

function loadFromDiskCache(key: string, cacheDir: string): CachedVerificationResult | null {
  try {
    const cachePath = resolve(cacheDir, `${key}.json`);
    if (existsSync(cachePath)) {
      const content = readFileSync(cachePath, 'utf-8');
      return JSON.parse(content) as CachedVerificationResult;
    }
  } catch {
    // Ignore cache errors
  }
  return null;
}

function saveToDiskCache(key: string, cacheDir: string, data: CachedVerificationResult): void {
  try {
    mkdirSync(cacheDir, { recursive: true });
    const cachePath = resolve(cacheDir, `${key}.json`);
    writeFileSync(cachePath, JSON.stringify(data, null, 2));
  } catch {
    // Ignore cache errors
  }
}

function parseVerifierJson(rawText: string): { verdict: string; confidence: number; issues: VerificationIssue[] } {
  const trimmed = rawText.trim();
  const stripped = trimmed
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
  return JSON.parse(stripped) as { verdict: string; confidence: number; issues: VerificationIssue[] };
}

async function probeLiveUrl(liveUrl: string | null): Promise<string> {
  if (!liveUrl) return 'none';
  try {
    assertSafePublicUrl(liveUrl);
    const res = await fetch(liveUrl, {
      method: 'HEAD',
      redirect: 'follow',
      signal: AbortSignal.timeout(5000),
    });
    return `HTTP ${res.status}`;
  } catch (err) {
    return `unreachable (${(err as Error).message})`;
  }
}

async function callVerifier(
  anthropic: Anthropic,
  project: Project,
  round: number,
  config: VerificationConfig
): Promise<{ verdict: string; confidence: number; issues: VerificationIssue[] }> {
  const cacheKey = getCacheKey(project, round, VERIFICATION_PROMPT_VERSION);

  // Check disk cache first
  const cached = loadFromDiskCache(cacheKey, config.cacheDir);
  if (cached) {
    verificationStats.cacheHits++;
    verificationStats.promptCache.inputTokens += cached.inputTokens || 0;
    verificationStats.promptCache.hitRatio = verificationStats.cacheHits / (verificationStats.cacheHits + verificationStats.cacheMisses);
    return cached.result;
  }

  verificationStats.cacheMisses++;
  verificationStats.totalCalls++;

  const liveUrlStatus = config.checkLiveUrl ? await probeLiveUrl(project.liveUrl) : 'not_checked';
  const userMessage = [
    `## Project Card Data (Verification Round ${round})`,
    `- **Slug**: ${project.slug}`,
    `- **Title**: ${project.name}`,
    `- **Summary**: ${project.summary || project.description || 'No summary'}`,
    `- **Stack**: ${project.stack.join(', ') || 'None detected'}`,
    `- **Live URL**: ${project.liveUrl || 'None'} (probe: ${liveUrlStatus})`,
    `- **Repo URL**: ${project.url}`,
    `- **Topics**: ${project.topics.join(', ') || 'None'}`,
    `- **Featured**: ${project.featured.toString()}`,
    '',
    '## Ground Truth Evidence',
    `- **Detected Languages (bytes)**: ${JSON.stringify(project.languages || {})}`,
    `- **README Excerpt**:\n${project.readmeExcerpt ? project.readmeExcerpt.slice(0, 1500) : '(unavailable)'}`,
  ].join('\n');

  const response = await anthropic.messages.create({
    model: config.model,
    max_tokens: 1024,
    temperature: 0,
    system: [
      {
        type: 'text',
        text: VERIFICATION_SYSTEM_PROMPT,
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        cache_control: { type: 'ephemeral' } as any,
      },
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    ] as any,
    messages: [
      { role: 'user', content: userMessage },
    ],
  });

  if (response.usage) {
    verificationStats.promptCache.inputTokens += response.usage.input_tokens || 0;
    verificationStats.promptCache.outputTokens += response.usage.output_tokens || 0;
    verificationStats.promptCache.hitRatio =
      verificationStats.cacheHits / Math.max(1, verificationStats.cacheHits + verificationStats.cacheMisses);
  }

  const text = response.content[0]?.type === 'text' ? response.content[0].text : '{}';

  let result: { verdict: string; confidence: number; issues: VerificationIssue[] };
  try {
    result = parseVerifierJson(text);
  } catch {
    result = {
      verdict: 'fail',
      confidence: 0,
      issues: [{ field: 'parse', severity: 'error', message: 'Failed to parse verifier response' }],
    };
  }

  saveToDiskCache(cacheKey, config.cacheDir, {
    result,
    inputTokens: response.usage?.input_tokens,
    timestamp: Date.now(),
  });

  return result;
}

export async function verifyProject(
  project: Project,
  anthropic: Anthropic,
  config: Partial<VerificationConfig> = {}
): Promise<VerificationResult> {
  const finalConfig: VerificationConfig = { ...DEFAULT_CONFIG, ...config };

  if (!finalConfig.enabled) {
    return {
      projectSlug: project.slug,
      status: 'unverified',
      verdict: 'pass',
      confidence: 0,
      issues: [],
      rounds: 0,
      cacheHits: 0,
      cacheMisses: 0,
      totalCalls: 0,
      promptCacheStats: verificationStats.promptCache,
    };
  }

  let allIssues: VerificationIssue[] = [];
  let finalVerdict: 'pass' | 'fail' | 'partial' = 'pass';
  let finalConfidence = 0;
  let rounds = 0;

  for (let round = 1; round <= finalConfig.maxRounds; round++) {
    rounds++;

    if (verificationStats.totalCalls >= finalConfig.maxCallsPerRun) {
      allIssues.push({ field: 'limit', severity: 'warning', message: `Max calls per run (${finalConfig.maxCallsPerRun}) reached` });
      break;
    }

    const result = await callVerifier(anthropic, project, round, finalConfig);

    allIssues = [...allIssues, ...(result.issues || [])];
    finalConfidence = Math.max(finalConfidence, result.confidence || 0);

    if (result.verdict === 'pass' && result.confidence > 0.9) {
      finalVerdict = 'pass';
      break;
    }

    if (result.verdict === 'fail') {
      finalVerdict = 'fail';
      break;
    }

    finalVerdict = 'partial';
  }

  return {
    projectSlug: project.slug,
    status: 'verified',
    verdict: finalVerdict,
    confidence: finalConfidence,
    issues: allIssues,
    rounds,
    cacheHits: verificationStats.cacheHits,
    cacheMisses: verificationStats.cacheMisses,
    totalCalls: verificationStats.totalCalls,
    promptCacheStats: { ...verificationStats.promptCache },
  };
}

export async function verifyProjects(
  projects: Project[],
  anthropic: Anthropic,
  config: Partial<VerificationConfig> = {}
): Promise<VerificationResult[]> {
  const results: VerificationResult[] = [];

  for (const project of projects) {
    if (verificationStats.totalCalls >= (config.maxCallsPerRun || DEFAULT_CONFIG.maxCallsPerRun)) {
      break;
    }
    const result = await verifyProject(project, anthropic, config);
    results.push(result);
  }

  return results;
}

export function getVerificationStats(): typeof verificationStats {
  return { ...verificationStats };
}

export function resetVerificationStats(): void {
  verificationStats = {
    totalCalls: 0,
    cacheHits: 0,
    cacheMisses: 0,
    promptCache: {
      inputTokens: 0,
      outputTokens: 0,
      hitRatio: 0,
    },
  };
}

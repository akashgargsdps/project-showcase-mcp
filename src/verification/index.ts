import { Anthropic } from '@anthropic-ai/sdk';
import { Project } from '../store';
import { createHash } from 'crypto';
import { writeFileSync, readFileSync, mkdirSync, existsSync } from 'fs';
import { resolve } from 'path';
import { tmpdir } from 'os';

export interface VerificationConfig {
  enabled: boolean
  model: string
  maxRounds: number
  maxCallsPerRun: number
  cacheDir: string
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

function getCacheKey(project: Project, round: number, promptVersion: string): string {
  const content = `${project.slug}:${project.liveUrl}:${project.summary}:${project.stack.join(',')}:${round}:${promptVersion}`;
  return createHash('sha256').update(content).digest('hex').slice(0, 32);
}

interface CachedVerificationResult {
  result: { verdict: string; confidence: number; issues: VerificationIssue[] };
  inputTokens: number | undefined;
  timestamp: number;
}

function loadFromDiskCache(key: string): CachedVerificationResult | null {
  try {
    const cachePath = resolve(DEFAULT_CONFIG.cacheDir, `${key}.json`);
    if (existsSync(cachePath)) {
      const content = readFileSync(cachePath, 'utf-8');
      return JSON.parse(content) as CachedVerificationResult;
    }
  } catch {
    // Ignore cache errors
  }
  return null;
}

function saveToDiskCache(key: string, data: CachedVerificationResult): void {
  try {
    mkdirSync(DEFAULT_CONFIG.cacheDir, { recursive: true });
    const cachePath = resolve(DEFAULT_CONFIG.cacheDir, `${key}.json`);
    writeFileSync(cachePath, JSON.stringify(data, null, 2));
  } catch {
    // Ignore cache errors
  }
}

const VERIFICATION_PROMPT_VERSION = '1.0';

const VERIFICATION_SYSTEM_PROMPT = `You are a fact-checker for a developer portfolio. Verify the accuracy of a project's enriched data against its GitHub repository.

## Project Data to Verify
- **Slug**: {slug}
- **Title**: {title}
- **Summary**: {summary}
- **Stack**: {stack}
- **Live URL**: {liveUrl}
- **Repo URL**: {repoUrl}
- **Topics**: {topics}
- **Featured**: {featured}

## Verification Rubric
Check each field for accuracy:
1. **Summary** - Does it accurately reflect the project's README? (No hallucination, no marketing fluff)
2. **Stack** - Are the detected technologies actually used in the repo? (Check languages, package.json, manifests)
3. **Live URL** - Does the URL exist and show the project? (Not a 404, not a placeholder)
4. **Featured** - Is this legitimately a featured project?
5. **Topics** - Are the GitHub topics accurate?

## Response Format
Return a JSON object with:
{
  "verdict": "pass" | "fail" | "partial",
  "confidence": 0.0-1.0,
  "issues": [
    {"field": "summary|stack|liveUrl|featured|topics", "severity": "error|warning|info", "message": "...", "expected": "...", "actual": "..."}
  ]
}

Only return the JSON. No extra text.`;

async function callVerifier(
  anthropic: Anthropic,
  project: Project,
  round: number
): Promise<{ verdict: string; confidence: number; issues: VerificationIssue[] }> {
  const systemPrompt = VERIFICATION_SYSTEM_PROMPT
    .replace('{slug}', project.slug)
    .replace('{title}', project.name)
    .replace('{summary}', project.summary || project.description || 'No summary')
    .replace('{stack}', project.stack.join(', ') || 'None detected')
    .replace('{liveUrl}', project.liveUrl || 'None')
    .replace('{repoUrl}', project.url)
    .replace('{topics}', project.topics.join(', ') || 'None')
    .replace('{featured}', project.featured.toString());

  const cacheKey = getCacheKey(project, round, VERIFICATION_PROMPT_VERSION);

  // Check disk cache first
  const cached = loadFromDiskCache(cacheKey);
  if (cached) {
    verificationStats.cacheHits++;
    verificationStats.promptCache.inputTokens += cached.inputTokens || 0;
    verificationStats.promptCache.hitRatio = verificationStats.cacheHits / (verificationStats.cacheHits + verificationStats.cacheMisses);
    return cached.result;
  }

  verificationStats.cacheMisses++;
  verificationStats.totalCalls++;

  // Call LLM
  const response = await anthropic.messages.create({
    model: DEFAULT_CONFIG.model,
    max_tokens: 1024,
    temperature: 0,
    system: systemPrompt,
    messages: [
      { role: 'user', content: 'Please verify this project data.' },
    ],
  });

  // Track prompt cache stats (basic usage tracking for current SDK version)
  if (response.usage) {
    verificationStats.promptCache.inputTokens += response.usage.input_tokens || 0;
    verificationStats.promptCache.outputTokens += response.usage.output_tokens || 0;
  }

  const text = response.content[0]?.type === 'text' ? response.content[0].text : '{}';

  let result: { verdict: string; confidence: number; issues: VerificationIssue[] };
  try {
    result = JSON.parse(text);
  } catch {
    result = { verdict: 'fail', confidence: 0, issues: [{ field: 'parse', severity: 'error', message: 'Failed to parse verifier response' }] };
  }

  // Save to disk cache
  saveToDiskCache(cacheKey, {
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
  const finalConfig = { ...DEFAULT_CONFIG, ...config };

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

    // Check call limit
    if (verificationStats.totalCalls >= finalConfig.maxCallsPerRun) {
      allIssues.push({ field: 'limit', severity: 'warning', message: `Max calls per run (${finalConfig.maxCallsPerRun}) reached` });
      break;
    }

    const result = await callVerifier(anthropic, project, round);

    allIssues = [...allIssues, ...result.issues];
    finalConfidence = Math.max(finalConfidence, result.confidence);

    // If pass with high confidence, we can stop early
    if (result.verdict === 'pass' && result.confidence > 0.9) {
      finalVerdict = 'pass';
      break;
    }

    // If fail, we can stop
    if (result.verdict === 'fail') {
      finalVerdict = 'fail';
      break;
    }

    // Otherwise continue to next round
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
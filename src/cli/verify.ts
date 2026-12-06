import { getProjects, initializeStore, isCacheValid } from '../store';
import { verifyProject, verifyProjects, getVerificationStats, resetVerificationStats } from '../verification';
import { Anthropic } from '@anthropic-ai/sdk';
import { getConfig } from '../config/loader';

export interface VerifyOptions {
  slug?: string;
  maxRounds?: number;
  all?: boolean;
}

/**
 * Run verification on projects
 */
export async function runVerification(options: VerifyOptions): Promise<void> {
  const { slug, maxRounds = 2, all = false } = options;

  // Initialize store if needed
  if (!isCacheValid()) {
    const config = getConfig();
    await initializeStore(config.github.allowlist, config.github.includeForks, config.github.includeArchived);
  }

  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) {
    console.error('ANTHROPIC_API_KEY not set. Cannot run verification.');
    process.exit(1);
  }

  const anthropic = new Anthropic({ apiKey });
  const config = getConfig();

  resetVerificationStats();

  let projects = getProjects();

  if (slug) {
    projects = projects.filter(p => p.slug === slug);
    if (projects.length === 0) {
      console.error(`Project not found: ${slug}`);
      process.exit(1);
    }
  } else if (!all) {
    console.error('Specify --slug <slug> or --all to verify projects');
    process.exit(1);
  }

  console.error(`Running verification on ${projects.length} project(s)...`);

  const verificationConfig = {
    enabled: true,
    model: config.verification.model,
    maxRounds,
    maxCallsPerRun: config.verification.maxCallsPerRun,
  };

  if (projects.length === 1) {
    const result = await verifyProject(projects[0], anthropic, verificationConfig);
    printVerificationResult(result);
  } else {
    const results = await verifyProjects(projects, anthropic, verificationConfig);
    for (const result of results) {
      printVerificationResult(result);
    }
  }

  // Print stats
  const stats = getVerificationStats();
  console.error('\nVerification Stats:');
  console.error(`  Total calls: ${stats.totalCalls}`);
  console.error(`  Cache hits: ${stats.cacheHits}`);
  console.error(`  Cache misses: ${stats.cacheMisses}`);
  console.error(`  Hit ratio: ${(stats.promptCache.hitRatio * 100).toFixed(1)}%`);
  console.error(`  Prompt cache input tokens: ${stats.promptCache.inputTokens}`);
  console.error(`  Prompt cache output tokens: ${stats.promptCache.outputTokens}`);
}

/**
 * Print a single verification result
 */
function printVerificationResult(result: {
  projectSlug: string;
  status: string;
  verdict: string;
  confidence: number;
  issues: Array<{ field: string; severity: string; message: string }>;
  rounds: number;
}): void {
  console.error(`\n${result.projectSlug}:`);
  console.error(`  Status: ${result.status}`);
  console.error(`  Verdict: ${result.verdict}`);
  console.error(`  Confidence: ${result.confidence.toFixed(2)}`);
  console.error(`  Rounds: ${result.rounds}`);

  if (result.issues.length > 0) {
    console.error('  Issues:');
    for (const issue of result.issues) {
      console.error(`    - [${issue.severity}] ${issue.field}: ${issue.message}`);
    }
  } else {
    console.error('  Issues: none');
  }
}

/**
 * CLI handler for verify command
 */
export async function handleVerify(args: string[]): Promise<void> {
  const slugIndex = args.indexOf('--slug');
  const maxRoundsIndex = args.indexOf('--max-rounds');
  const allIndex = args.indexOf('--all');

  const slug = slugIndex !== -1 ? args[slugIndex + 1] : undefined;
  const maxRounds = maxRoundsIndex !== -1 ? parseInt(args[maxRoundsIndex + 1], 10) : 2;
  const all = allIndex !== -1;

  await runVerification({ slug, maxRounds, all });
}
import { z } from 'zod';
import { getProjectBySlug, initializeStore, isCacheValid } from '../../store';
import { verifyProject as verifyProjectCore, VerificationConfig, VerificationResult } from '../../verification';
import { Anthropic } from '@anthropic-ai/sdk';

export const verifyProjectSchema = z.object({
  slug: z.string().describe('The project slug/identifier to verify'),
  maxRounds: z.number().int().positive().optional().default(2),
  enabled: z.boolean().optional().default(true),
});

export type VerifyProjectInput = z.infer<typeof verifyProjectSchema>

export { verifyProjectSchema as verifyProjectTool };

/**
 * Verify a single project's enriched data.
 * Runs the LLM verifier with the rubric and returns verdict, confidence, and issues.
 */
export async function verifyProject(input: VerifyProjectInput): Promise<VerificationResult & { maxRounds: number }> {
  const { slug, maxRounds, enabled } = input;

  // Initialize store if not already cached
  if (!isCacheValid()) {
    await initializeStore();
  }

  const project = getProjectBySlug(slug);
  if (!project) {
    return {
      projectSlug: slug,
      status: 'failed',
      verdict: 'fail',
      confidence: 0.0,
      issues: [{ field: 'slug', severity: 'error', message: `Project not found: ${slug}` }],
      message: `Project not found: ${slug}`,
      rounds: 0,
      maxRounds,
      cacheHits: 0,
      cacheMisses: 0,
      totalCalls: 0,
      promptCacheStats: { inputTokens: 0, outputTokens: 0, hitRatio: 0 },
    };
  }

  // Get Anthropic API key
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) {
    return {
      projectSlug: slug,
      status: 'failed',
      verdict: 'fail',
      confidence: 0.0,
      issues: [{ field: 'config', severity: 'error', message: 'ANTHROPIC_API_KEY not set' }],
      message: 'ANTHROPIC_API_KEY not set in environment',
      rounds: 0,
      maxRounds,
      cacheHits: 0,
      cacheMisses: 0,
      totalCalls: 0,
      promptCacheStats: { inputTokens: 0, outputTokens: 0, hitRatio: 0 },
    };
  }

  const anthropic = new Anthropic({ apiKey });

  // Configure verification
  const config: Partial<VerificationConfig> = {
    enabled,
    maxRounds,
    maxCallsPerRun: 50,
  };

  const result = await verifyProjectCore(project, anthropic, config);

  return {
    projectSlug: result.projectSlug,
    status: result.status,
    verdict: result.verdict,
    confidence: result.confidence,
    issues: result.issues,
    rounds: result.rounds,
    maxRounds,
    cacheHits: result.cacheHits,
    cacheMisses: result.cacheMisses,
    totalCalls: result.totalCalls,
    promptCacheStats: result.promptCacheStats,
  };
}
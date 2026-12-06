import { z } from 'zod';
import { getVerificationStats } from '../../verification';

export const verificationStatsSchema = z.object({});

export type VerificationStatsInput = z.infer<typeof verificationStatsSchema>

export { verificationStatsSchema as verificationStatsTool };

/**
 * Get verification statistics.
 * Tracks total calls, cache hit/miss counts, confidence scores, and prompt caching stats.
 */
// eslint-disable-next-line @typescript-eslint/no-unused-vars
export async function verificationStats(input: VerificationStatsInput): Promise<{
  totalCalls: number;
  cacheHits: number;
  cacheMisses: number;
  hitRatio: number;
  promptCache: {
    inputTokens: number;
    outputTokens: number;
  };
}> {
  const stats = getVerificationStats();

  return {
    totalCalls: stats.totalCalls,
    cacheHits: stats.cacheHits,
    cacheMisses: stats.cacheMisses,
    hitRatio: stats.promptCache.hitRatio,
    promptCache: {
      inputTokens: stats.promptCache.inputTokens,
      outputTokens: stats.promptCache.outputTokens,
    },
  };
}
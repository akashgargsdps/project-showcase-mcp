import { z } from 'zod';
import { getProjects, initializeStore, isCacheValid } from '../../store';
import { verifyProjects, VerificationResult } from '../../verification';
import { Anthropic } from '@anthropic-ai/sdk';
import { writeFileSync, mkdirSync } from 'fs';
import { dirname } from 'path';
import { resolveSafeOutputPath } from '../../security/guards';

// Zod schema for export_portfolio_json tool input
export const exportPortfolioJsonSchema = z.object({
  outPath: z.string().describe('Output file path for projects.json'),
  verify: z.boolean().optional().default(false).describe('Run verification loop'),
});

export type ExportPortfolioJsonInput = z.infer<typeof exportPortfolioJsonSchema>

export { exportPortfolioJsonSchema as exportPortfolioJsonTool };

/**
 * Export all projects to a JSON file.
 * Optionally runs verification loop on all projects.
 */
export async function exportPortfolioJson(input: ExportPortfolioJsonInput): Promise<{
  status: string;
  message: string;
  verifyRun: boolean;
  count: number;
  verificationSummary?: {
    total: number;
    passed: number;
    failed: number;
    partial: number;
  };
}> {
  const { outPath, verify } = input;

  // Initialize store if not already cached
  if (!isCacheValid()) {
    await initializeStore();
  }

  const projects = getProjects();
  let verificationResults: VerificationResult[] = [];

  // Run verification if requested
  if (verify) {
    const apiKey = process.env.ANTHROPIC_API_KEY;
    if (!apiKey) {
      return {
        status: 'error',
        message: 'ANTHROPIC_API_KEY not set in environment. Cannot run verification.',
        verifyRun: true,
        count: projects.length,
      };
    }

    const anthropic = new Anthropic({ apiKey });
    verificationResults = await verifyProjects(projects, anthropic, { maxCallsPerRun: 50 });
  }

  try {
    const safeOutPath = resolveSafeOutputPath(outPath);

    // Ensure directory exists
    mkdirSync(dirname(safeOutPath), { recursive: true });

    // Write projects.json with only the fields needed for portfolio cards
    const portfolioData = projects.map((p, index) => {
      const base = {
        slug: p.slug,
        title: p.name,
        description: p.summary || p.description,
        stack: p.stack,
        liveUrl: p.liveUrl,
        repoUrl: p.url,
        featured: p.featured,
        screenshots: p.screenshots,
        topics: p.topics,
      };

      // Add verification results if available
      if (verify && verificationResults[index]) {
        return {
          ...base,
          verification: {
            status: verificationResults[index].status,
            verdict: verificationResults[index].verdict,
            confidence: verificationResults[index].confidence,
            issues: verificationResults[index].issues,
          },
        };
      }

      return base;
    });

    writeFileSync(safeOutPath, JSON.stringify(portfolioData, null, 2));

    return {
      status: 'success',
      message: `Exported ${projects.length} projects to ${safeOutPath}`,
      verifyRun: verify,
      count: projects.length,
      verificationSummary: verify ? {
        total: verificationResults.length,
        passed: verificationResults.filter(r => r.verdict === 'pass').length,
        failed: verificationResults.filter(r => r.verdict === 'fail').length,
        partial: verificationResults.filter(r => r.verdict === 'partial').length,
      } : undefined,
    };
  } catch (err) {
    return {
      status: 'error',
      message: `Failed to write ${outPath}: ${(err as Error).message}`,
      verifyRun: false,
      count: 0,
    };
  }
}
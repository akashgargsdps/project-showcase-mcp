import { writeFileSync, mkdirSync } from 'fs';
import { dirname } from 'path';
import { getProjects, initializeStore, isCacheValid } from '../store';
import { verifyProjects } from '../verification';
import { Anthropic } from '@anthropic-ai/sdk';
import { getConfig } from '../config/loader';
import { resolveSafeOutputPath } from '../security/guards';

export interface ExportOptions {
  outPath: string;
  verify?: boolean;
  maxRounds?: number;
}

/**
 * Export projects to a JSON file for portfolio consumption
 */
export async function exportProjects(options: ExportOptions): Promise<void> {
  const { outPath, verify = false, maxRounds = 2 } = options;

  // Initialize store if needed
  if (!isCacheValid()) {
    const config = getConfig();
    await initializeStore(config.github.allowlist, config.github.includeForks, config.github.includeArchived);
  }

  const projects = getProjects();

  // Run verification if requested
  if (verify) {
    const apiKey = process.env.ANTHROPIC_API_KEY;
    if (!apiKey) {
      console.error('ANTHROPIC_API_KEY not set. Skipping verification.');
    } else {
      const anthropic = new Anthropic({ apiKey });
      const config = getConfig();
      const verificationConfig = {
        enabled: true,
        model: config.verification.model,
        maxRounds,
        maxCallsPerRun: config.verification.maxCallsPerRun,
      };

      console.error(`Running verification on ${projects.length} projects...`);
      const results = await verifyProjects(projects, anthropic, verificationConfig);

      // Log verification results
      for (const result of results) {
        console.error(`  ${result.projectSlug}: ${result.verdict} (confidence: ${result.confidence.toFixed(2)})`);
        if (result.issues.length > 0) {
          for (const issue of result.issues) {
            console.error(`    - [${issue.severity}] ${issue.field}: ${issue.message}`);
          }
        }
      }
    }
  }

  // Write output file safely inside workspace
  const outputPath = resolveSafeOutputPath(outPath);
  mkdirSync(dirname(outputPath), { recursive: true });

  const output = {
    generatedAt: new Date().toISOString(),
    projectCount: projects.length,
    projects,
  };

  writeFileSync(outputPath, JSON.stringify(output, null, 2));
  console.error(`Exported ${projects.length} projects to ${outputPath}`);
}

/**
 * CLI handler for export command
 */
export async function handleExport(args: string[]): Promise<void> {
  const outPathIndex = args.indexOf('--out');
  const verifyIndex = args.indexOf('--verify');
  const maxRoundsIndex = args.indexOf('--max-rounds');

  const outPath = outPathIndex !== -1 ? args[outPathIndex + 1] : './projects.json';
  const verify = verifyIndex !== -1;
  const maxRounds = maxRoundsIndex !== -1 ? parseInt(args[maxRoundsIndex + 1], 10) : 2;

  await exportProjects({ outPath, verify, maxRounds });
}
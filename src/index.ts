import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { z } from 'zod';
import { listProjectsSchema } from './mcp/tools/list_projects';
import { getProjectSchema } from './mcp/tools/get_project';
import { refreshScreenshotsSchema } from './mcp/tools/refresh_screenshots';
import { exportPortfolioJsonSchema } from './mcp/tools/export_portfolio_json';
import { verifyProjectSchema } from './mcp/tools/verify_project';
import { verificationStatsSchema } from './mcp/tools/verification_stats';
import { projectsResource } from './mcp/resources/projects';
import { caseStudyPrompt } from './mcp/prompts/case_study';
import { listProjects } from './mcp/tools/list_projects';
import { getProject } from './mcp/tools/get_project';
import { refreshScreenshots } from './mcp/tools/refresh_screenshots';
import { exportPortfolioJson } from './mcp/tools/export_portfolio_json';
import { verifyProject } from './mcp/tools/verify_project';
import { verificationStats } from './mcp/tools/verification_stats';
import { exportProjects } from './cli/export';
import { runVerification } from './cli/verify';
import { loadConfig } from './config/loader';

// Create MCP server
const server = new McpServer(
  {
    name: 'project-showcase-mcp',
    version: '0.1.0',
  }
);

// Register tools with proper schema and handler
server.registerTool(
  'list_projects',
  {
    title: 'List Projects',
    description: 'List all enriched GitHub projects with optional filters',
    inputSchema: listProjectsSchema.shape,
  },
  async (args: z.infer<typeof listProjectsSchema>) => ({ content: [{ type: 'text', text: JSON.stringify(await listProjects(args)) }] })
);

server.registerTool(
  'get_project',
  {
    title: 'Get Project',
    description: 'Get a single project by slug',
    inputSchema: getProjectSchema.shape,
  },
  async (args: { slug: string }) => ({ content: [{ type: 'text', text: JSON.stringify(await getProject(args)) }] })
);

server.registerTool(
  'refresh_screenshots',
  {
    title: 'Refresh Screenshots',
    description: 'Re-capture screenshots for given project slugs',
    inputSchema: refreshScreenshotsSchema.shape,
  },
  async (args: { slugs?: string[] }) => ({ content: [{ type: 'text', text: JSON.stringify(await refreshScreenshots(args)) }] })
);

server.registerTool(
  'export_portfolio_json',
  {
    title: 'Export Portfolio JSON',
    description: 'Export all projects to a JSON file for the portfolio',
    inputSchema: exportPortfolioJsonSchema.shape,
  },
  async (args: z.infer<typeof exportPortfolioJsonSchema>) => ({ content: [{ type: 'text', text: JSON.stringify(await exportPortfolioJson(args)) }] })
);

server.registerTool(
  'verify_project',
  {
    title: 'Verify Project',
    description: 'Run verification loop on a project',
    inputSchema: verifyProjectSchema.shape,
  },
  async (args: z.infer<typeof verifyProjectSchema>) => ({ content: [{ type: 'text', text: JSON.stringify(await verifyProject(args)) }] })
);

server.registerTool(
  'verification_stats',
  {
    title: 'Verification Stats',
    description: 'Get verification cache statistics',
    inputSchema: verificationStatsSchema.shape,
  },
  async (args: z.infer<typeof verificationStatsSchema>) => ({ content: [{ type: 'text', text: JSON.stringify(await verificationStats(args)) }] })
);

// Register resource
server.registerResource(
  'projects',
  'showcase://projects',
  {
    title: 'All Projects',
    description: 'List all enriched GitHub projects with structured data for portfolio cards',
  },
  async () => ({
    contents: [{
      uri: 'showcase://projects',
      text: JSON.stringify(await projectsResource.read()),
    }],
  })
);

// Register prompt
server.registerPrompt(
  'write_project_case_study',
  {
    title: 'Write Project Case Study',
    description: 'Generate a markdown case study for a portfolio project',
    argsSchema: caseStudyPrompt.parameters.shape,
  },
  async ({ slug, includeScreenshots }) => ({
    messages: [{
      role: 'user',
      content: {
        type: 'text',
        text: await caseStudyPrompt.generate({ slug, includeScreenshots }),
      },
    }],
  })
);

// Set up stdio transport
const transport = new StdioServerTransport();

function getFlagValue(args: string[], flag: string): string | undefined {
  const idx = args.indexOf(flag);
  if (idx === -1 || idx + 1 >= args.length) return undefined;
  const val = args[idx + 1];
  return val.startsWith('--') ? undefined : val;
}

// Initialize server with transport
async function main() {
  // Check for CLI commands first
  const args = process.argv.slice(2);

  if (args.length > 0) {
    const command = args[0];

    if (command === 'export') {
      const outPath = getFlagValue(args, '--out') || './projects.json';
      const maxRoundsRaw = getFlagValue(args, '--max-rounds');
      const maxRounds = maxRoundsRaw ? parseInt(maxRoundsRaw, 10) : 2;
      await exportProjects({
        outPath,
        verify: args.includes('--verify'),
        maxRounds: Number.isNaN(maxRounds) ? 2 : maxRounds,
      });
      return;
    }

    if (command === 'verify') {
      const maxRoundsRaw = getFlagValue(args, '--max-rounds');
      const maxRounds = maxRoundsRaw ? parseInt(maxRoundsRaw, 10) : 2;
      await runVerification({
        slug: getFlagValue(args, '--slug'),
        maxRounds: Number.isNaN(maxRounds) ? 2 : maxRounds,
        all: args.includes('--all'),
      });
      return;
    }

    if (command === 'config') {
      // Validate config
      try {
        const config = loadConfig();
        console.error('Configuration valid:');
        console.error(JSON.stringify(config, null, 2));
      } catch (err) {
        console.error('Configuration invalid:', err);
        process.exit(1);
      }
      return;
    }
  }

  // Run as MCP server
  await server.connect(transport);
  console.error('[project-showcase-mcp] v0.1.0 MCP server running over stdio');
}

main().catch((err) => {
  console.error('[project-showcase-mcp] Fatal error:', err);
  process.exit(1);
});
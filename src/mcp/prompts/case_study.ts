import { z } from 'zod';

/**
 * Prompt: write_project_case_study
 *
 * Generates a case study markdown from project data.
 * This prompt can be invoked from Claude Code or any MCP client
 * using the prompt name "write_project_case_study".
 *
 * Input: project data (or slug to look up)
 * Output: markdown case study
 */
export const caseStudyPrompt = {
  name: 'write_project_case_study',
  description: 'Generate a markdown case study for a portfolio project from its enriched data',

  // The actual prompt text - the model will receive this as the system prompt
  // when the prompt is invoked
  // In the MCP framework, the prompt content is passed as part of the invoke
  // For now, define the schema and a basic prompt structure
  parameters: z.object({
    slug: z.string().optional().describe('Project slug to generate case study for'),
    includeScreenshots: z.boolean().optional().default(true).describe('Whether to include screenshot references'),
  }),

  // Generate the prompt content
  // This is called when the prompt is invoked from Claude Code
  async generate({ slug, includeScreenshots }: {
    slug: string | undefined
    includeScreenshots: boolean
  }): Promise<string> {
    if (!slug) {
      return `---
name: unknown
slug: unknown
---

# Case Study

Please provide a project slug to generate a case study.
`;
    }

    // TODO: Look up project by slug and generate case study
    return `---
name: unknown
slug: ${slug}
---

# Case Study

Project case study for \`${slug}\` will be generated here once project data is enriched.

**Screenshots**: ${includeScreenshots ? 'Will include screenshot references' : 'No screenshots included'}

*Generated with project-showcase-mcp*`;
  },
};
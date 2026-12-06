import { getProjects, initializeStore, isCacheValid } from '../../store';
import type { Project } from '../../store';

/**
 * Resource: showcase://projects
 *
 * Returns the full list of enriched projects as JSON.
 * This resource can be read from Claude Code or any MCP client
 * using the URI "showcase://projects".
 */
export const projectsResource = {
  name: 'projects',
  description: 'List all enriched GitHub projects with structured data for portfolio cards',
  // URI pattern: showcase://projects
  // The MCP framework handles URI resolution and returns the JSON output
  async read(): Promise<{ projects: Project[]; count: number; lastUpdated: string }> {
    // Initialize store if not already cached
    if (!isCacheValid()) {
      await initializeStore();
    }

    const projects = getProjects();

    return {
      projects,
      count: projects.length,
      lastUpdated: new Date().toISOString(),
    };
  },
};
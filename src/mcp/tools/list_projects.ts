import { z } from 'zod';
import { getProjects, initializeStore, isCacheValid } from '../../store';
import type { Project } from '../../store';

// Zod schema for list_projects tool input
export const listProjectsSchema = z.object({
  featured: z.boolean().optional(),
  topic: z.string().optional(),
  language: z.string().optional(),
  limit: z.number().int().positive().optional().default(50),
});

export type ListProjectsInput = z.infer<typeof listProjectsSchema>

/**
 * List projects with optional filters.
 * Filters:
 *   - featured: only featured projects
 *   - topic: only projects with matching topic
 *   - language: only projects with matching language in stack
 *   - limit: max number of projects to return
 */
export async function listProjects(input: ListProjectsInput): Promise<Project[]> {
  const { featured, topic, language, limit = 50 } = input;

  // Initialize store if not already cached
  if (!isCacheValid()) {
    await initializeStore();
  }

  let result = getProjects();

  // Apply filters
  if (featured !== undefined) {
    result = result.filter(p => p.featured === featured);
  }
  if (topic) {
    result = result.filter(p => p.topics?.includes(topic));
  }
  if (language) {
    result = result.filter(p => p.stack?.includes(language));
  }

  return result.slice(0, limit);
}
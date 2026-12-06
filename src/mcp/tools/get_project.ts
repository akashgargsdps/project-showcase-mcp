import { z } from 'zod';
import { getProjectBySlug, initializeStore, isCacheValid } from '../../store';
import type { Project } from '../../store';

export const getProjectSchema = z.object({
  slug: z.string().describe('The project slug/identifier'),
});

export type GetProjectInput = z.infer<typeof getProjectSchema>

export { getProjectSchema as getProjectTool };

/**
 * Get a single project by slug.
 */
export async function getProject(input: GetProjectInput): Promise<Project | { error: string; slug: string }> {
  const { slug } = input;

  // Initialize store if not already cached
  if (!isCacheValid()) {
    await initializeStore();
  }

  const project = getProjectBySlug(slug);

  if (!project) {
    return {
      error: `Project with slug "${slug}" not found`,
      slug,
    };
  }

  return project;
}
import { github } from './client';
import { z } from 'zod';
import { Project } from '../store';

// Schema for .showcase.json file
export const ShowcaseOverrideSchema = z.object({
  featured: z.boolean().optional(),
  summary: z.string().optional(),
  liveUrl: z.string().url().optional(),
  stack: z.array(z.string()).optional(),
  topics: z.array(z.string()).optional(),
  screenshotUrl: z.string().url().optional(),
  hideFromPortfolio: z.boolean().optional(),
});

export type ShowcaseOverride = z.infer<typeof ShowcaseOverrideSchema>;

/**
 * Fetch .showcase.json from a repository
 */
export async function fetchShowcaseOverride(
  owner: string,
  repo: string,
  ref: string = 'main'
): Promise<ShowcaseOverride | null> {
  try {
    const { data } = await github.repos.getContent({
      owner,
      repo,
      path: '.showcase.json',
      ref,
    });

    if ('content' in data && data.content) {
      const content = Buffer.from(data.content, 'base64').toString('utf-8');
      const parsed = JSON.parse(content);

      // Validate with Zod
      const result = ShowcaseOverrideSchema.safeParse(parsed);
      if (result.success) {
        return result.data;
      } else {
        console.error(`Invalid .showcase.json in ${owner}/${repo}:`, result.error.issues);
      }
    }
  } catch {
    // File doesn't exist or other error - that's fine, return null
    return null;
  }

  return null;
}

/**
 * Check if a repo has the 'featured' topic
 */
export async function hasFeaturedTopic(
  owner: string,
  repo: string
): Promise<boolean> {
  try {
    const { data } = await github.repos.getAllTopics({ owner, repo });
    return data.names.includes('featured');
  } catch {
    return false;
  }
}

/**
 * Determine if a project should be featured
 * Priority: .showcase.json featured > GitHub 'featured' topic
 */
export async function isProjectFeatured(
  owner: string,
  repo: string,
  ref: string = 'main'
): Promise<boolean> {
  // First check .showcase.json
  const override = await fetchShowcaseOverride(owner, repo, ref);
  if (override?.featured !== undefined) {
    return override.featured;
  }

  // Fall back to GitHub topic
  return hasFeaturedTopic(owner, repo);
}

/**
 * Merge override data with base project data
 */
export function applyOverride(
  base: Project,
  override: ShowcaseOverride | null
): Project {
  if (!override) return base;

  return {
    ...base,
    featured: override.featured ?? base.featured,
    summary: override.summary ?? base.summary,
    liveUrl: override.liveUrl ?? base.liveUrl,
    stack: override.stack ?? base.stack,
    topics: override.topics ?? base.topics,
    // Note: screenshotUrl and hideFromPortfolio would be handled separately
  };
}
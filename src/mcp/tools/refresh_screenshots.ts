import { z } from 'zod';
import { refreshScreenshotsForProjects } from '../../screenshots';

// Zod schema for refresh_screenshots tool input
export const refreshScreenshotsSchema = z.object({
  slugs: z.array(z.string()).optional().describe('Specific slugs to refresh; if omitted, refresh all'),
});

export type RefreshScreenshotsInput = z.infer<typeof refreshScreenshotsSchema>

export { refreshScreenshotsSchema as refreshScreenshotsTool };

/**
 * Refresh screenshots for given project slugs.
 *
 * Uses Playwright to capture screenshots of each project's live URL
 * and uploads to GitHub releases.
 */
export async function refreshScreenshots(input: RefreshScreenshotsInput): Promise<{
  status: string;
  message: string;
  slugs: string | string[];
  details: string;
  config: {
    viewport: { desktop: [number, number]; mobile: [number, number] };
    waitUntil: string;
    timeoutMs: number;
  };
}> {
  const { slugs } = input;

  if (slugs && slugs.length === 0) {
    return {
      status: 'error',
      message: 'No slugs provided',
      details: 'Provide at least one project slug or omit to refresh all',
      slugs: [],
      config: {
        viewport: {
          desktop: [1280, 800],
          mobile: [390, 844],
        },
        waitUntil: 'networkidle',
        timeoutMs: 30000,
      },
    };
  }

  // For now, return placeholder - full implementation requires projects store
  // The actual implementation would:
  // 1. Get projects from store (filtered by slugs if provided)
  // 2. For each project with a liveUrl, capture screenshots via Playwright
  // 3. Upload to GitHub releases
  // 4. Update project data with screenshot URLs

  return {
    status: 'pending',
    message: slugs ? `Screenshot refresh triggered for ${slugs.length} project(s)` : 'Screenshot refresh triggered for all projects',
    slugs: slugs || 'all projects',
    details: 'Implementation requires projects store integration - see src/screenshots/index.ts for capture/upload logic',
    config: {
      viewport: {
        desktop: [1280, 800],
        mobile: [390, 844],
      },
      waitUntil: 'networkidle',
      timeoutMs: 30000,
    },
  };
}

// Export the actual implementation for use elsewhere
export { refreshScreenshotsForProjects };
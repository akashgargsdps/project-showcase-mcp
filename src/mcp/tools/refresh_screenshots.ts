import { z } from 'zod';
import { getConfig, getScreenshotConfig } from '../../config/loader';
import { refreshProjectScreenshots } from '../../store';
import { refreshScreenshotsForProjects, ScreenshotResult } from '../../screenshots';

// Zod schema for refresh_screenshots tool input
export const refreshScreenshotsSchema = z.object({
  slugs: z.array(z.string()).optional().describe('Specific slugs to refresh; if omitted, refresh all'),
});

export type RefreshScreenshotsInput = z.infer<typeof refreshScreenshotsSchema>

export { refreshScreenshotsSchema as refreshScreenshotsTool };

/**
 * Refresh screenshots for given project slugs.
 * Uses Playwright to capture screenshots of each project's live URL
 * and uploads them to GitHub Releases when targetRepo is configured.
 */
export async function refreshScreenshots(input: RefreshScreenshotsInput): Promise<{
  status: string;
  message: string;
  slugs: string | string[];
  results: ScreenshotResult[];
  config: {
    viewport: { desktop: [number, number]; mobile: [number, number] };
    fullPage: boolean;
    waitUntil: string;
    timeoutMs: number;
  };
}> {
  const { slugs } = input;
  const screenshotConfig = getScreenshotConfig(getConfig());

  if (slugs && slugs.length === 0) {
    return {
      status: 'error',
      message: 'No slugs provided. Provide at least one project slug or omit to refresh all.',
      slugs: [],
      results: [],
      config: {
        viewport: screenshotConfig.viewport,
        fullPage: screenshotConfig.fullPage,
        waitUntil: screenshotConfig.waitUntil,
        timeoutMs: screenshotConfig.timeoutMs,
      },
    };
  }

  const results = await refreshProjectScreenshots(slugs ?? [], screenshotConfig);
  const errorCount = results.filter(r => r.error).length;
  const capturedCount = results.length - errorCount;

  return {
    status: errorCount > 0 && capturedCount === 0 ? 'error' : errorCount > 0 ? 'partial' : 'success',
    message:
      results.length === 0
        ? 'No matching projects with a liveUrl found to screenshot.'
        : `Refreshed screenshots for ${capturedCount}/${results.length} project(s).`,
    slugs: slugs || 'all projects',
    results,
    config: {
      viewport: screenshotConfig.viewport,
      fullPage: screenshotConfig.fullPage,
      waitUntil: screenshotConfig.waitUntil,
      timeoutMs: screenshotConfig.timeoutMs,
    },
  };
}

export { refreshScreenshotsForProjects };

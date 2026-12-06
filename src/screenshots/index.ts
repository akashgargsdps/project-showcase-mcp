import { chromium, Browser, Page } from 'playwright';
import { Octokit } from '@octokit/rest';
import { writeFileSync, mkdirSync, existsSync, readFileSync } from 'fs';
import { resolve } from 'path';
import { tmpdir } from 'os';

export interface ScreenshotConfig {
  enabled: boolean
  uploadTo: 'github-releases' | 'github-assets'
  targetRepo: string // e.g., "username/portfolio-assets"
  viewport: {
    desktop: [number, number]
    mobile: [number, number]
  }
  waitUntil: 'load' | 'domcontentloaded' | 'networkidle' | 'commit'
  timeoutMs: number
}

export interface ScreenshotResult {
  slug: string
  url: string
  desktopPath: string | null
  mobilePath: string | null
  desktopUrl: string | null
  mobileUrl: string | null
  error: string | null
}

const DEFAULT_CONFIG: ScreenshotConfig = {
  enabled: true,
  uploadTo: 'github-releases',
  targetRepo: '',
  viewport: {
    desktop: [1280, 800],
    mobile: [390, 844],
  },
  waitUntil: 'networkidle',
  timeoutMs: 30000,
};

let browser: Browser | null = null;

async function getBrowser(): Promise<Browser> {
  if (!browser) {
    browser = await chromium.launch({ headless: true });
  }
  return browser;
}

async function closeBrowser(): Promise<void> {
  if (browser) {
    await browser.close();
    browser = null;
  }
}

async function captureScreenshot(
  url: string,
  viewport: [number, number],
  waitUntil: ScreenshotConfig['waitUntil'],
  timeoutMs: number
): Promise<Buffer> {
  const browserInstance = await getBrowser();
  const page: Page = await browserInstance.newPage();

  try {
    await page.setViewportSize({ width: viewport[0], height: viewport[1] });
    await page.goto(url, { waitUntil, timeout: timeoutMs });
    // Add a small delay to ensure dynamic content loads
    await page.waitForTimeout(1000);
    const screenshot = await page.screenshot({ fullPage: true, type: 'png' });
    return Buffer.from(screenshot);
  } finally {
    await page.close();
  }
}

export async function captureScreenshotsForProjects(
  projects: Array<{ slug: string; liveUrl: string | null }>,
  config: Partial<ScreenshotConfig> = {}
): Promise<ScreenshotResult[]> {
  const finalConfig = { ...DEFAULT_CONFIG, ...config };

  if (!finalConfig.enabled) {
    return projects.map(p => ({
      slug: p.slug,
      url: p.liveUrl || '',
      desktopPath: null,
      mobilePath: null,
      desktopUrl: null,
      mobileUrl: null,
      error: 'Screenshots disabled in config',
    }));
  }

  const results: ScreenshotResult[] = [];
  const tempDir = resolve(tmpdir(), 'project-showcase-screenshots');

  if (!existsSync(tempDir)) {
    mkdirSync(tempDir, { recursive: true });
  }

  for (const project of projects) {
    if (!project.liveUrl) {
      results.push({
        slug: project.slug,
        url: '',
        desktopPath: null,
        mobilePath: null,
        desktopUrl: null,
        mobileUrl: null,
        error: 'No live URL available',
      });
      continue;
    }

    try {
      // Capture desktop screenshot
      const desktopBuffer = await captureScreenshot(
        project.liveUrl,
        finalConfig.viewport.desktop,
        finalConfig.waitUntil,
        finalConfig.timeoutMs
      );

      // Capture mobile screenshot
      const mobileBuffer = await captureScreenshot(
        project.liveUrl,
        finalConfig.viewport.mobile,
        finalConfig.waitUntil,
        finalConfig.timeoutMs
      );

      // Save to temp files
      const desktopPath = resolve(tempDir, `${project.slug}-desktop.png`);
      const mobilePath = resolve(tempDir, `${project.slug}-mobile.png`);

      writeFileSync(desktopPath, desktopBuffer);
      writeFileSync(mobilePath, mobileBuffer);

      results.push({
        slug: project.slug,
        url: project.liveUrl,
        desktopPath,
        mobilePath,
        desktopUrl: null,
        mobileUrl: null,
        error: null,
      });
    } catch (err) {
      results.push({
        slug: project.slug,
        url: project.liveUrl,
        desktopPath: null,
        mobilePath: null,
        desktopUrl: null,
        mobileUrl: null,
        error: (err as Error).message,
      });
    }
  }

  await closeBrowser();
  return results;
}

export async function uploadScreenshotsToGitHub(
  results: ScreenshotResult[],
  github: Octokit,
  targetRepo: string
): Promise<ScreenshotResult[]> {
  const [owner, repo] = targetRepo.split('/');

  if (!owner || !repo) {
    return results.map(r => ({ ...r, error: 'Invalid targetRepo format (expected owner/repo)' }));
  }

  // Create or get release
  let releaseId: number | null = null;
  try {
    const { data: releases } = await github.repos.listReleases({ owner, repo, per_page: 1 });
    if (releases.length > 0) {
      releaseId = releases[0].id;
    } else {
      const { data: newRelease } = await github.repos.createRelease({
        owner,
        repo,
        tag_name: `screenshots-${Date.now()}`,
        name: 'Project Screenshots',
        draft: false,
        prerelease: false,
      });
      releaseId = newRelease.id;
    }
  } catch (err) {
    console.error('Failed to get/create release:', err);
    return results.map(r => ({ ...r, error: `Failed to get/create release: ${(err as Error).message}` }));
  }

  // Upload each screenshot as release asset
  for (const result of results) {
    if (result.error) continue;

    try {
      if (result.desktopPath) {
        const { data: asset } = await github.repos.uploadReleaseAsset({
          owner,
          repo,
          release_id: releaseId!,
          name: `${result.slug}-desktop.png`,
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          data: readFileSync(result.desktopPath) as any,
        });
        result.desktopUrl = asset.browser_download_url;
      }

      if (result.mobilePath) {
        const { data: asset } = await github.repos.uploadReleaseAsset({
          owner,
          repo,
          release_id: releaseId!,
          name: `${result.slug}-mobile.png`,
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          data: readFileSync(result.mobilePath) as any,
        });
        result.mobileUrl = asset.browser_download_url;
      }
    } catch (err) {
      result.error = (err as Error).message;
    }
  }

  return results;
}

export async function refreshScreenshotsForProjects(
  projects: Array<{ slug: string; liveUrl: string | null }>,
  github: Octokit,
  config: Partial<ScreenshotConfig> = {}
): Promise<ScreenshotResult[]> {
  const results = await captureScreenshotsForProjects(projects, config);
  const finalConfig = { ...DEFAULT_CONFIG, ...config };

  if (finalConfig.uploadTo === 'github-releases' && finalConfig.targetRepo) {
    return uploadScreenshotsToGitHub(results, github, finalConfig.targetRepo);
  }

  return results;
}
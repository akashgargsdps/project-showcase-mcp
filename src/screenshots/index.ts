import { chromium, Browser, Page } from 'playwright';
import { Octokit } from '@octokit/rest';
import { writeFileSync, mkdirSync, existsSync, readFileSync } from 'fs';
import { resolve } from 'path';
import { tmpdir } from 'os';
import { assertSafePublicUrl, assertSafeSlug } from '../security/guards';

export interface ScreenshotConfig {
  enabled: boolean
  uploadTo: 'github-releases' | 'github-assets'
  targetRepo: string // e.g., "username/portfolio-assets"
  viewport: {
    desktop: [number, number]
    mobile: [number, number]
  }
  fullPage: boolean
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
  fullPage: false,
  waitUntil: 'domcontentloaded',
  timeoutMs: 30000,
};

const SCREENSHOTS_RELEASE_TAG = 'screenshots-latest';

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
  timeoutMs: number,
  fullPage: boolean
): Promise<Buffer> {
  assertSafePublicUrl(url);

  const browserInstance = await getBrowser();
  const page: Page = await browserInstance.newPage();

  try {
    // Block redirects or sub-requests to private/internal hosts
    await page.route('**/*', async (route) => {
      const reqUrl = route.request().url();
      if (reqUrl.startsWith('http://') || reqUrl.startsWith('https://')) {
        try {
          assertSafePublicUrl(reqUrl);
        } catch {
          await route.abort('blockedbyclient');
          return;
        }
      }
      await route.continue();
    });

    await page.setViewportSize({ width: viewport[0], height: viewport[1] });
    await page.goto(url, { waitUntil, timeout: timeoutMs });
    // Wait briefly for web fonts and animations to settle
    await page.evaluate(() => document.fonts?.ready).catch(() => undefined);
    await page.waitForTimeout(800);
    const screenshot = await page.screenshot({ fullPage, type: 'png' });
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

  try {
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
        const safeSlug = assertSafeSlug(project.slug);
        assertSafePublicUrl(project.liveUrl);

        const desktopBuffer = await captureScreenshot(
          project.liveUrl,
          finalConfig.viewport.desktop,
          finalConfig.waitUntil,
          finalConfig.timeoutMs,
          finalConfig.fullPage
        );

        const mobileBuffer = await captureScreenshot(
          project.liveUrl,
          finalConfig.viewport.mobile,
          finalConfig.waitUntil,
          finalConfig.timeoutMs,
          finalConfig.fullPage
        );

        const desktopPath = resolve(tempDir, `${safeSlug}-desktop.png`);
        const mobilePath = resolve(tempDir, `${safeSlug}-mobile.png`);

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
  } finally {
    await closeBrowser();
  }

  return results;
}

async function getOrCreateScreenshotsRelease(
  github: Octokit,
  owner: string,
  repo: string
): Promise<{ id: number; assets: Array<{ id: number; name: string }> }> {
  try {
    const { data: release } = await github.repos.getReleaseByTag({
      owner,
      repo,
      tag: SCREENSHOTS_RELEASE_TAG,
    });
    const { data: assets } = await github.repos.listReleaseAssets({
      owner,
      repo,
      release_id: release.id,
      per_page: 100,
    });
    return {
      id: release.id,
      assets: assets.map(a => ({ id: a.id, name: a.name })),
    };
  } catch {
    const { data: newRelease } = await github.repos.createRelease({
      owner,
      repo,
      tag_name: SCREENSHOTS_RELEASE_TAG,
      name: 'Project Screenshots',
      draft: false,
      prerelease: false,
    });
    return { id: newRelease.id, assets: [] };
  }
}

async function replaceReleaseAsset(
  github: Octokit,
  owner: string,
  repo: string,
  releaseId: number,
  existingAssets: Array<{ id: number; name: string }>,
  assetName: string,
  filePath: string
): Promise<string> {
  const existing = existingAssets.find(a => a.name === assetName);
  if (existing) {
    await github.repos.deleteReleaseAsset({
      owner,
      repo,
      asset_id: existing.id,
    });
  }

  const { data: asset } = await github.repos.uploadReleaseAsset({
    owner,
    repo,
    release_id: releaseId,
    name: assetName,
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    data: readFileSync(filePath) as any,
  });
  return asset.browser_download_url;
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

  let releaseId: number;
  let existingAssets: Array<{ id: number; name: string }>;
  try {
    const release = await getOrCreateScreenshotsRelease(github, owner, repo);
    releaseId = release.id;
    existingAssets = release.assets;
  } catch (err) {
    console.error('Failed to get/create release:', err);
    return results.map(r => ({ ...r, error: `Failed to get/create release: ${(err as Error).message}` }));
  }

  for (const result of results) {
    if (result.error) continue;

    try {
      if (result.desktopPath) {
        result.desktopUrl = await replaceReleaseAsset(
          github,
          owner,
          repo,
          releaseId,
          existingAssets,
          `${result.slug}-desktop.png`,
          result.desktopPath
        );
      }

      if (result.mobilePath) {
        result.mobileUrl = await replaceReleaseAsset(
          github,
          owner,
          repo,
          releaseId,
          existingAssets,
          `${result.slug}-mobile.png`,
          result.mobilePath
        );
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

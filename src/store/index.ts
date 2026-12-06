import { extractSummary } from '../github/readme';
import { fullStackDetection } from '../enrichment/stack';
import { captureScreenshotsForProjects, ScreenshotConfig } from '../screenshots';
import { github } from '../github/client';
import { fetchShowcaseOverride, isProjectFeatured, applyOverride } from '../github/overrides';
import { getConfig, getScreenshotConfig } from '../config/loader';

export interface Project {
  slug: string
  name: string
  fullName: string
  description: string | null
  summary: string
  url: string
  homepage: string | null
  liveUrl: string | null
  private: boolean
  fork: boolean
  archived: boolean
  topics: string[]
  stack: string[]
  featured: boolean
  screenshots: {
    desktop: string | null
    mobile: string | null
  }
  languages: Record<string, number>
  lastUpdated: string
}

export interface ProjectStore {
  projects: Project[]
  lastFetched: number
  cacheValid: boolean
}

let store: ProjectStore = {
  projects: [],
  lastFetched: 0,
  cacheValid: false,
};

const CACHE_TTL = 5 * 60 * 1000; // 5 minutes

function generateSlug(name: string): string {
  return name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
}

async function fetchLanguages(fullName: string): Promise<Record<string, number>> {
  try {
    const [owner, repo] = fullName.split('/');
    const { data } = await github.repos.listLanguages({ owner, repo });
    return data as Record<string, number>;
  } catch {
    return {};
  }
}

async function fetchReadme(fullName: string): Promise<string> {
  try {
    const [owner, repo] = fullName.split('/');
    const { data } = await github.repos.getReadme({ owner, repo });
    if (data.content) {
      // Content is base64 encoded
      return Buffer.from(data.content, 'base64').toString('utf-8');
    }
    return '';
  } catch {
    return '';
  }
}

/**
 * Initialize the store with projects from GitHub
 */
export async function initializeStore(
  allowlist?: string[],
  skipForks = true,
  skipArchived = true
): Promise<Project[]> {
  // Import listRepos dynamically to avoid circular deps
  const { listRepos } = await import('../github/client');
  const repos = await listRepos({ allowlist, skipForks, skipArchived });

  const projects: Project[] = [];

  for (const repo of repos) {
    const slug = generateSlug(repo.name);
    const [owner, repoName] = repo.fullName.split('/');

    // Fetch languages
    const languages = await fetchLanguages(repo.fullName);

    // Fetch README and extract summary
    const readmeContent = await fetchReadme(repo.fullName);
    const summary = extractSummary(readmeContent);

    // Detect stack from languages + manifests (would need manifest fetching for full implementation)
    const stack = fullStackDetection(languages, {});

    // Check if featured (uses .showcase.json or 'featured' topic)
    const featured = await isProjectFeatured(owner, repoName);

    // Fetch .showcase.json override
    const override = await fetchShowcaseOverride(owner, repoName);

    // Build base project
    const baseProject: Project = {
      slug,
      name: repo.name,
      fullName: repo.fullName,
      description: repo.description,
      summary,
      url: repo.url,
      homepage: repo.homepage,
      liveUrl: repo.homepage && repo.homepage.startsWith('http') ? repo.homepage : null,
      private: repo.private,
      fork: repo.fork,
      archived: repo.archived,
      topics: repo.topics,
      stack,
      featured,
      screenshots: {
        desktop: null,
        mobile: null,
      },
      languages,
      lastUpdated: new Date().toISOString(),
    };

    // Apply overrides
    const project = applyOverride(baseProject, override);

    projects.push(project);
  }

  store = {
    projects,
    lastFetched: Date.now(),
    cacheValid: true,
  };

  return projects;
}

export function getStore(): ProjectStore {
  return store;
}

export function getProjects(): Project[] {
  return store.projects;
}

export function getProjectBySlug(slug: string): Project | undefined {
  return store.projects.find(p => p.slug === slug);
}

export function isCacheValid(): boolean {
  return store.cacheValid && (Date.now() - store.lastFetched) < CACHE_TTL;
}

export async function refreshProjectScreenshots(
  slugs: string[],
  screenshotConfig?: Partial<ScreenshotConfig>
): Promise<void> {
  const config = getConfig();
  const finalConfig = { ...getScreenshotConfig(config), ...screenshotConfig };

  const projectsToRefresh = slugs.length > 0
    ? store.projects.filter(p => slugs.includes(p.slug))
    : store.projects;

  const projectsWithUrls = projectsToRefresh.filter(p => p.liveUrl);

  if (projectsWithUrls.length === 0) return;

  const results = await captureScreenshotsForProjects(
    projectsWithUrls.map(p => ({ slug: p.slug, liveUrl: p.liveUrl! })),
    finalConfig
  );

  // Update store with screenshot URLs
  for (const result of results) {
    const projectIndex = store.projects.findIndex(p => p.slug === result.slug);
    if (projectIndex !== -1) {
      store.projects[projectIndex].screenshots = {
        desktop: result.desktopUrl,
        mobile: result.mobileUrl,
      };
    }
  }
}

export function clearCache(): void {
  store = {
    projects: [],
    lastFetched: 0,
    cacheValid: false,
  };
}
import { extractSummary } from '../github/readme';
import { fullStackDetection } from '../enrichment/stack';
import { refreshScreenshotsForProjects, ScreenshotConfig, ScreenshotResult } from '../screenshots';
import { github } from '../github/client';
import { fetchShowcaseOverride, isProjectFeatured, applyOverride } from '../github/overrides';
import { getConfig, getScreenshotConfig } from '../config/loader';

export interface Project {
  slug: string
  name: string
  fullName: string
  description: string | null
  summary: string
  readmeExcerpt?: string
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
const ENRICH_CONCURRENCY = 5;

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
      return Buffer.from(data.content, 'base64').toString('utf-8');
    }
    return '';
  } catch {
    return '';
  }
}

async function fetchTextFile(owner: string, repo: string, path: string, ref?: string): Promise<string | null> {
  if (!github?.repos?.getContent) {
    return null;
  }
  try {
    const { data } = await github.repos.getContent({
      owner,
      repo,
      path,
      ...(ref ? { ref } : {}),
    });
    if ('content' in data && data.content) {
      return Buffer.from(data.content, 'base64').toString('utf-8');
    }
    return null;
  } catch {
    return null;
  }
}

async function fetchManifests(owner: string, repo: string, ref?: string): Promise<{
  packageJson?: { dependencies?: Record<string, string>; devDependencies?: Record<string, string> };
  requirementsTxt?: string;
  pyprojectToml?: string;
  cargoToml?: string;
  goMod?: string;
}> {
  if (!github?.repos?.getContent) {
    return {};
  }
  const [pkgRaw, reqRaw, pyRaw, cargoRaw, goRaw] = await Promise.all([
    fetchTextFile(owner, repo, 'package.json', ref),
    fetchTextFile(owner, repo, 'requirements.txt', ref),
    fetchTextFile(owner, repo, 'pyproject.toml', ref),
    fetchTextFile(owner, repo, 'Cargo.toml', ref),
    fetchTextFile(owner, repo, 'go.mod', ref),
  ]);

  let packageJson: { dependencies?: Record<string, string>; devDependencies?: Record<string, string> } | undefined;
  if (pkgRaw) {
    try {
      packageJson = JSON.parse(pkgRaw);
    } catch {
      // Ignore malformed package.json
    }
  }

  return {
    ...(packageJson ? { packageJson } : {}),
    ...(reqRaw ? { requirementsTxt: reqRaw } : {}),
    ...(pyRaw ? { pyprojectToml: pyRaw } : {}),
    ...(cargoRaw ? { cargoToml: cargoRaw } : {}),
    ...(goRaw ? { goMod: goRaw } : {}),
  };
}

/**
 * Initialize the store with projects from GitHub
 */
export async function initializeStore(
  allowlist?: string[],
  skipForks?: boolean,
  skipArchived?: boolean
): Promise<Project[]> {
  let cfg;
  try {
    cfg = getConfig();
  } catch {
    cfg = undefined;
  }

  const effectiveAllowlist = allowlist ?? (cfg?.github?.allowlist?.length ? cfg.github.allowlist : undefined);
  const effectiveSkipForks = skipForks ?? !(cfg?.github?.includeForks ?? false);
  const effectiveSkipArchived = skipArchived ?? !(cfg?.github?.includeArchived ?? false);
  const effectiveUsername = cfg?.github?.username || undefined;

  const { listRepos } = await import('../github/client');
  const repos = await listRepos({
    allowlist: effectiveAllowlist,
    skipForks: effectiveSkipForks,
    skipArchived: effectiveSkipArchived,
    ...(effectiveUsername ? { username: effectiveUsername } : {}),
  });

  const projects: Project[] = [];

  for (let i = 0; i < repos.length; i += ENRICH_CONCURRENCY) {
    const batch = repos.slice(i, i + ENRICH_CONCURRENCY);
    const enrichedBatch = await Promise.all(
      batch.map(async (repo): Promise<Project | null> => {
        const slug = generateSlug(repo.name);
        const [owner, repoName] = repo.fullName.split('/');
        const ref = repo.defaultBranch;

        const [languages, readmeContent, manifests, override] = await Promise.all([
          fetchLanguages(repo.fullName),
          fetchReadme(repo.fullName),
          fetchManifests(owner, repoName, ref),
          fetchShowcaseOverride(owner, repoName, ref),
        ]);

        if (override?.hideFromPortfolio) {
          return null;
        }

        const summary = extractSummary(readmeContent);
        const stack = fullStackDetection(languages, manifests);

        let featured: boolean;
        if (override?.featured !== undefined) {
          featured = override.featured;
        } else if (repo.topics?.includes('featured')) {
          featured = true;
        } else {
          featured = await isProjectFeatured(owner, repoName, ref);
        }

        const baseProject: Project = {
          slug,
          name: repo.name,
          fullName: repo.fullName,
          description: repo.description,
          summary,
          ...(readmeContent ? { readmeExcerpt: readmeContent.slice(0, 2000) } : {}),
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

        return applyOverride(baseProject, override);
      })
    );

    for (const item of enrichedBatch) {
      if (item) {
        projects.push(item);
      }
    }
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
): Promise<ScreenshotResult[]> {
  if (!isCacheValid()) {
    await initializeStore();
  }

  const config = getConfig();
  const finalConfig = { ...getScreenshotConfig(config), ...screenshotConfig };

  const projectsToRefresh = slugs.length > 0
    ? store.projects.filter(p => slugs.includes(p.slug))
    : store.projects;

  const projectsWithUrls = projectsToRefresh.filter(p => p.liveUrl);

  if (projectsWithUrls.length === 0) {
    return [];
  }

  const results = await refreshScreenshotsForProjects(
    projectsWithUrls.map(p => ({ slug: p.slug, liveUrl: p.liveUrl! })),
    github,
    finalConfig
  );

  for (const result of results) {
    const projectIndex = store.projects.findIndex(p => p.slug === result.slug);
    if (projectIndex !== -1 && !result.error) {
      store.projects[projectIndex].screenshots = {
        desktop: result.desktopUrl ?? result.desktopPath,
        mobile: result.mobileUrl ?? result.mobilePath,
      };
    }
  }

  return results;
}

export function clearCache(): void {
  store = {
    projects: [],
    lastFetched: 0,
    cacheValid: false,
  };
}
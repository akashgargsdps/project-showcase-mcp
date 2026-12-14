import { Octokit } from '@octokit/rest';
import { createRequire } from 'module';
import { getConfig } from '../config/loader';

const requireNative = createRequire(import.meta.url);

// RepoInfo interface
export interface RepoInfo {
  name: string
  fullName: string
  description: string | null
  url: string
  homepage: string | null
  defaultBranch?: string
  private: boolean
  fork: boolean
  archived: boolean
  languagesUrl: string
  topics: string[]
}

function loadDotenvFallback(): Record<string, string> {
  try {
    const dotenv = requireNative('dotenv');
    const parsed = dotenv.config();
    if (parsed.error || !parsed.parsed) {
      return {};
    }
    return parsed.parsed as Record<string, string>;
  } catch {
    return {};
  }
}

// Determine the GitHub token - prefer config, then env, fallback to .env loading
function getGitHubToken(): string | undefined {
  try {
    const cfgToken = getConfig().github.token;
    if (cfgToken && cfgToken !== 'your_github_personal_token_here') {
      return cfgToken;
    }
  } catch {
    // Config may not be initialized in unit tests
  }
  const token = process.env.GITHUB_TOKEN;
  if (token && token !== 'your_github_personal_token_here') {
    return token;
  }
  const envFile = loadDotenvFallback();
  return envFile.GITHUB_TOKEN;
}

// Determine the GitHub username
function getGitHubUsername(): string | undefined {
  try {
    const cfgUser = getConfig().github.username;
    if (cfgUser && cfgUser !== 'your_github_username') {
      return cfgUser;
    }
  } catch {
    // Config may not be initialized in unit tests
  }
  const username = process.env.GITHUB_USERNAME;
  if (username && username !== 'your_github_username') {
    return username;
  }
  const envFile = loadDotenvFallback();
  return envFile.GITHUB_USERNAME;
}

let octokitInstance: Octokit | null = null;
let octokitToken: string | undefined;

export function getGitHubClient(): Octokit {
  const token = getGitHubToken();
  if (!octokitInstance || token !== octokitToken) {
    octokitToken = token;
    octokitInstance = new Octokit({ auth: token });
  }
  return octokitInstance;
}

// Octokit instance backed by lazy config/env lookup
export const github: Octokit = new Proxy({} as Octokit, {
  get(_target, prop, receiver) {
    const client = getGitHubClient();
    const value = Reflect.get(client, prop, receiver);
    return typeof value === 'function' ? value.bind(client) : value;
  },
});

export type { Octokit };

export async function listRepos(overrides: {
  skipForks?: boolean
  skipArchived?: boolean
  allowlist?: string[]
  username?: string
} = {}): Promise<RepoInfo[]> {
  const { skipForks = true, skipArchived = true, allowlist } = overrides;
  const client = getGitHubClient();

  // If allowlist is specified, only fetch those repos
  if (allowlist && allowlist.length > 0) {
    const repos: RepoInfo[] = [];
    const defaultUsername = overrides.username || getGitHubUsername();
    for (const entry of allowlist) {
      const [owner, repoName] = entry.includes('/') ? entry.split('/', 2) : [defaultUsername, entry];
      if (!owner || !repoName) continue;
      try {
        const { data } = await client.repos.get({
          owner,
          repo: repoName,
        });
        if (skipForks && data.fork) continue;
        if (skipArchived && data.archived) continue;
        repos.push({
          name: data.name,
          fullName: data.full_name,
          description: data.description,
          url: data.html_url,
          homepage: data.homepage ?? null,
          defaultBranch: data.default_branch || 'main',
          private: data.private,
          fork: data.fork,
          archived: data.archived,
          languagesUrl: data.languages_url,
          topics: data.topics || [],
        });
      } catch (err) {
        // eslint-disable-next-line no-console
        console.error(`Repo not found or inaccessible: ${entry}`, err);
      }
    }
    return repos;
  }

  // Auto-discover: fetch all non-fork, non-archived repos for the user
  const username = overrides.username || getGitHubUsername();
  if (!username) {
    return [];
  }

  const repos: RepoInfo[] = [];
  let page = 1;
  const perPage = 100;
  let hasNextPage = true;

  while (hasNextPage) {
    const { data, headers } = await client.repos.listForUser({
      username,
      per_page: perPage,
      page,
    });

    if (!data || data.length === 0) break;

    for (const repo of data) {
      if (skipForks && repo.fork) continue;
      if (skipArchived && repo.archived) continue;

      repos.push({
        name: repo.name,
        fullName: repo.full_name,
        description: repo.description,
        url: repo.html_url,
        homepage: repo.homepage ?? null,
        defaultBranch: repo.default_branch || 'main',
        private: repo.private,
        fork: repo.fork,
        archived: repo.archived ?? false,
        languagesUrl: repo.languages_url,
        topics: repo.topics || [],
      });
    }

    const linkHeader = headers['link'] as string | undefined;
    hasNextPage = !!(linkHeader && linkHeader.includes('rel="next"'));

    if (hasNextPage) {
      page++;
    }
  }

  return repos;
}
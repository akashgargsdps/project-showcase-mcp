import { Octokit } from '@octokit/rest';
import { createRequire } from 'module';

const requireNative = createRequire(import.meta.url);

// RepoInfo interface
export interface RepoInfo {
  name: string
  fullName: string
  description: string | null
  url: string
  homepage: string | null
  private: boolean
  fork: boolean
  archived: boolean
  languagesUrl: string
  topics: string[]
}

// Determine the GitHub token - prefer env, fallback to .env loading
function getGitHubToken(): string | undefined {
  // In production, read from process.env
  const token = process.env.GITHUB_TOKEN;
  if (token && token !== 'your_github_personal_token_here') {
    return token;
  }
  // Check .env file in CWD for local/dev use
  try {
    const dotenv = requireNative('dotenv');
    const parsed = dotenv.config();
    if (parsed.error) {
      // .env doesn't exist - that's okay, we'll just use undefined
      return undefined;
    }
    return parsed.parsed.GITHUB_TOKEN as string | undefined;
  } catch {
    return undefined;
  }
}

// Determine the GitHub username
function getGitHubUsername(): string | undefined {
  const username = process.env.GITHUB_USERNAME;
  if (username && username !== 'your_github_username') {
    return username;
  }
  try {
    const dotenv = requireNative('dotenv');
    const parsed = dotenv.config();
    if (parsed.error) return undefined;
    return parsed.parsed.GITHUB_USERNAME as string | undefined;
  } catch {
    return undefined;
  }
}

// Octokit instance with auth
export const github = new Octokit({
  auth: getGitHubToken(),
});

export type { Octokit };

export async function listRepos(overrides: {
  skipForks?: boolean
  skipArchived?: boolean
  allowlist?: string[]
}): Promise<RepoInfo[]> {
  const { skipForks = true, skipArchived = true, allowlist } = overrides;

  // If allowlist is specified, only fetch those repos
  if (allowlist && allowlist.length > 0) {
    const repos: RepoInfo[] = [];
    const username = getGitHubUsername();
    if (!username) {
      return [];
    }
    for (const repoName of allowlist) {
      try {
        const { data } = await github.repos.get({
          owner: username,
          repo: repoName,
        });
        repos.push({
          name: data.name,
          fullName: data.full_name,
          description: data.description,
          url: data.html_url,
          homepage: data.homepage ?? null,
          private: data.private,
          fork: data.fork,
          archived: data.archived,
          languagesUrl: data.languages_url,
          topics: data.topics || [],
        });
      } catch (err) {
        // Repo not found or auth error - skip silently
        // We'll log this in verbose mode
        // eslint-disable-next-line no-console
        console.error(`Repo not found or inaccessible: ${repoName}`, err);
      }
    }
    return repos;
  }

  // Auto-discover: fetch all non-fork, non-archived repos for the user
  const username = getGitHubUsername();
  if (!username) {
    // No token configured - return empty (will be handled upstream)
    return [];
  }

  const repos: RepoInfo[] = [];
  let page = 1;
  const perPage = 100;
  let hasNextPage = true;

  while (hasNextPage) {
    const { data, headers } = await github.repos.listForUser({
      username,
      per_page: perPage,
      page,
    });

    if (!data || data.length === 0) break;

    for (const repo of data) {
      // Skip forks by default
      if (skipForks && repo.fork) continue;
      // Skip archived by default
      if (skipArchived && repo.archived) continue;

      repos.push({
        name: repo.name,
        fullName: repo.full_name,
        description: repo.description,
        url: repo.html_url,
        homepage: repo.homepage ?? null,
        private: repo.private,
        fork: repo.fork,
        archived: repo.archived ?? false,
        languagesUrl: repo.languages_url,
        topics: repo.topics || [],
      });
    }

    // Check Link header for pagination
    const linkHeader = headers['link'] as string | undefined;
    hasNextPage = !!(linkHeader && linkHeader.includes('rel="next"'));

    if (hasNextPage) {
      page++;
    }
  }

  return repos;
}
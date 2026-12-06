import type { RepoInfo } from './client';

// Types - repo filters and info
export interface RepoFilters {
  skipForks?: boolean
  skipArchived?: boolean
  allowlist?: string[]
}

// Re-export RepoInfo from client for use across the codebase
export type { RepoInfo };
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import {
  getStore,
  getProjects,
  getProjectBySlug,
  isCacheValid,
  clearCache,
  initializeStore,
} from './store';

// Mock the github client
vi.mock('./github/client', () => ({
  listRepos: vi.fn().mockResolvedValue([
    {
      name: 'test-repo',
      fullName: 'user/test-repo',
      description: 'A test repository',
      url: 'https://github.com/user/test-repo',
      homepage: 'https://test.example.com',
      private: false,
      fork: false,
      archived: false,
      topics: ['typescript', 'react', 'featured'],
    },
    {
      name: 'another-repo',
      fullName: 'user/another-repo',
      description: 'Another test repo',
      url: 'https://github.com/user/another-repo',
      homepage: null,
      private: false,
      fork: false,
      archived: false,
      topics: ['python', 'fastapi'],
    },
  ]),
  github: {
    repos: {
      listLanguages: vi.fn().mockResolvedValue({ data: { TypeScript: 1000, JavaScript: 500 } }),
      getReadme: vi.fn().mockResolvedValue({
        data: {
          content: Buffer.from('# Test Repo\n\nThis is a test repository. It has multiple sentences. Here is another one.').toString('base64')
        }
      }),
    },
  },
}));

// Mock the readme module
vi.mock('./github/readme', () => ({
  extractSummary: vi.fn().mockReturnValue('This is a test repository. It has multiple sentences.'),
}));

// Mock the enrichment/stack module
vi.mock('./enrichment/stack', () => ({
  fullStackDetection: vi.fn().mockReturnValue(['TypeScript', 'JavaScript']),
}));

// Mock the screenshots module
vi.mock('./screenshots', () => ({
  captureScreenshotsForProjects: vi.fn().mockResolvedValue([]),
  refreshScreenshotsForProjects: vi.fn().mockResolvedValue([]),
  ScreenshotConfig: {},
}));

// Mock the github/overrides module
vi.mock('./github/overrides', () => ({
  isProjectFeatured: vi.fn().mockImplementation(async (owner, repo) => {
    // Return true if repo is test-repo (has 'featured' topic in mock)
    return repo === 'test-repo';
  }),
  fetchShowcaseOverride: vi.fn().mockResolvedValue(null),
  applyOverride: vi.fn().mockImplementation((base) => base),
}));

// Mock the config loader
vi.mock('./config/loader', () => ({
  getConfig: vi.fn().mockReturnValue({
    github: {
      allowlist: [],
      includeForks: false,
      includeArchived: false,
    },
    screenshots: {
      enabled: true,
      uploadTo: 'github-releases',
      targetRepo: '',
      viewport: { desktop: [1280, 800], mobile: [390, 844] },
      waitUntil: 'networkidle',
      timeoutMs: 30000,
    },
  }),
  getScreenshotConfig: vi.fn().mockReturnValue({
    enabled: true,
    uploadTo: 'github-releases',
    targetRepo: '',
    viewport: { desktop: [1280, 800], mobile: [390, 844] },
    waitUntil: 'networkidle',
    timeoutMs: 30000,
  }),
}));

describe('store', () => {
  beforeEach(() => {
    clearCache();
    vi.clearAllMocks();
  });

  afterEach(() => {
    clearCache();
  });

  describe('getStore', () => {
    it('should return initial empty store', () => {
      const store = getStore();
      expect(store.projects).toEqual([]);
      expect(store.cacheValid).toBe(false);
      expect(store.lastFetched).toBe(0);
    });
  });

  describe('getProjects', () => {
    it('should return empty array initially', () => {
      expect(getProjects()).toEqual([]);
    });
  });

  describe('getProjectBySlug', () => {
    it('should return undefined for empty store', () => {
      expect(getProjectBySlug('nonexistent')).toBeUndefined();
    });
  });

  describe('isCacheValid', () => {
    it('should return false for empty store', () => {
      expect(isCacheValid()).toBe(false);
    });
  });

  describe('initializeStore', () => {
    it('should populate store with projects', async () => {
      const projects = await initializeStore();
      expect(projects.length).toBe(2);
      expect(projects[0].slug).toBe('test-repo');
      expect(projects[1].slug).toBe('another-repo');
    });

    it('should set cache valid after initialization', async () => {
      await initializeStore();
      expect(isCacheValid()).toBe(true);
    });

    it('should generate slugs correctly', async () => {
      const projects = await initializeStore();
      expect(projects[0].slug).toBe('test-repo');
    });

    it('should detect featured from topics', async () => {
      const projects = await initializeStore();
      expect(projects[0].featured).toBe(true);
      expect(projects[1].featured).toBe(false);
    });

    it('should detect live URL from homepage', async () => {
      const projects = await initializeStore();
      expect(projects[0].liveUrl).toBe('https://test.example.com');
      expect(projects[1].liveUrl).toBeNull();
    });

    it('should populate stack from fullStackDetection', async () => {
      const projects = await initializeStore();
      expect(projects[0].stack).toContain('TypeScript');
      expect(projects[0].stack).toContain('JavaScript');
    });

    it('should populate summary from extractSummary', async () => {
      const projects = await initializeStore();
      expect(projects[0].summary).toBe('This is a test repository. It has multiple sentences.');
    });

    it('should filter out projects with hideFromPortfolio override', async () => {
      const { fetchShowcaseOverride } = await import('./github/overrides');
      vi.mocked(fetchShowcaseOverride).mockImplementationOnce(async (_owner, repo) =>
        repo === 'test-repo' ? { hideFromPortfolio: true } : null
      );
      const projects = await initializeStore();
      expect(projects.length).toBe(1);
      expect(projects[0].slug).toBe('another-repo');
    });
  });

  describe('clearCache', () => {
    it('should reset store to initial state', async () => {
      await initializeStore();
      expect(getProjects().length).toBe(2);
      clearCache();
      expect(getProjects()).toEqual([]);
      expect(isCacheValid()).toBe(false);
    });
  });
});
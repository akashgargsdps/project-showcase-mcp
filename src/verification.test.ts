import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import {
  verifyProject,
  verifyProjects,
  getVerificationStats,
  resetVerificationStats,
} from './verification';
import { Project } from './store';
import { Anthropic } from '@anthropic-ai/sdk';

// Use vi.hoisted to define mocks at module top level
const { mockCreate, mockFs } = vi.hoisted(() => {
  const mockCreate = vi.fn().mockResolvedValue({
    content: [{ type: 'text', text: JSON.stringify({
      verdict: 'pass',
      confidence: 0.95,
      issues: []
    }) }],
    usage: {
      input_tokens: 200,
      output_tokens: 50,
    },
  });

  const mockFs = {
    existsSync: vi.fn().mockReturnValue(false),
    readFileSync: vi.fn().mockImplementation(() => { throw new Error('Not found'); }),
    writeFileSync: vi.fn(),
    mkdirSync: vi.fn(),
  };

  return { mockCreate, mockFs };
});

vi.mock('@anthropic-ai/sdk', () => ({
  Anthropic: vi.fn().mockImplementation(() => ({
    messages: {
      create: mockCreate,
    },
  })),
}));

vi.mock('fs', () => mockFs);

vi.mock('os', () => ({
  tmpdir: vi.fn().mockReturnValue('/tmp'),
}));

vi.mock('path', () => ({
  resolve: vi.fn((...args) => args.join('/')),
  dirname: vi.fn((p) => p.split('/').slice(0, -1).join('/')),
}));

vi.mock('crypto', () => ({
  createHash: vi.fn().mockReturnValue({
    update: vi.fn().mockReturnThis(),
    digest: vi.fn().mockReturnValue('abc123'),
  }),
}));

describe('verification', () => {
  const mockProject: Project = {
    slug: 'test-project',
    name: 'Test Project',
    fullName: 'user/test-project',
    description: 'A test project',
    summary: 'This is a test project summary.',
    url: 'https://github.com/user/test-project',
    homepage: 'https://test.example.com',
    liveUrl: 'https://test.example.com',
    private: false,
    fork: false,
    archived: false,
    topics: ['typescript', 'react'],
    stack: ['TypeScript', 'React', 'Next.js'],
    featured: true,
    screenshots: { desktop: null, mobile: null },
    languages: { TypeScript: 60, JavaScript: 40 },
    lastUpdated: new Date().toISOString(),
  };

  const mockAnthropic = new Anthropic({ apiKey: 'test-key' });

  beforeEach(() => {
    resetVerificationStats();
    mockCreate.mockClear();
    mockFs.existsSync.mockReturnValue(false);
    mockFs.readFileSync.mockImplementation(() => { throw new Error('Not found'); });
    mockFs.writeFileSync.mockClear();
    mockFs.mkdirSync.mockClear();
    mockCreate.mockResolvedValue({
      content: [{ type: 'text', text: JSON.stringify({
        verdict: 'pass',
        confidence: 0.95,
        issues: []
      }) }],
      usage: {
        input_tokens: 200,
        output_tokens: 50,
      },
    });
  });

  afterEach(() => {
    resetVerificationStats();
    mockFs.existsSync.mockReset();
    mockFs.readFileSync.mockReset();
    mockFs.writeFileSync.mockReset();
    mockFs.mkdirSync.mockReset();
  });

  describe('getVerificationStats', () => {
    it('should return initial zero stats', () => {
      const stats = getVerificationStats();
      expect(stats.totalCalls).toBe(0);
      expect(stats.cacheHits).toBe(0);
      expect(stats.cacheMisses).toBe(0);
    });
  });

  describe('resetVerificationStats', () => {
    it('should reset all stats to zero', async () => {
      // Just verify it runs without error
      resetVerificationStats();
      const stats = getVerificationStats();
      expect(stats.totalCalls).toBe(0);
    });
  });

  describe('verifyProject', () => {
    it('should return unverified when disabled', async () => {
      const result = await verifyProject(mockProject, mockAnthropic, { enabled: false });
      expect(result.status).toBe('unverified');
      expect(result.verdict).toBe('pass');
      expect(result.confidence).toBe(0);
      expect(result.rounds).toBe(0);
    });

    it('should run verification when enabled', async () => {
      const result = await verifyProject(mockProject, mockAnthropic, { enabled: true, maxRounds: 1 });
      expect(result.status).toBe('verified');
      expect(result.rounds).toBe(1);
      expect(result.cacheMisses).toBe(1);
      expect(result.totalCalls).toBe(1);
    });

    it('should track cache hits on subsequent calls', async () => {
      await verifyProject(mockProject, mockAnthropic, { enabled: true, maxRounds: 1 });

      // On second call, mock the disk cache to return the cached result
      mockFs.existsSync.mockReturnValue(true);
      mockFs.readFileSync.mockReturnValue(JSON.stringify({
        result: { verdict: 'pass', confidence: 0.95, issues: [] },
        inputTokens: 200,
        timestamp: Date.now(),
      }));

      const result2 = await verifyProject(mockProject, mockAnthropic, { enabled: true, maxRounds: 1 });
      expect(result2.cacheHits).toBe(1);
      expect(result2.cacheMisses).toBe(1); // First call was a miss
    });

    it('should respect maxRounds', async () => {
      const result = await verifyProject(mockProject, mockAnthropic, { enabled: true, maxRounds: 2 });
      expect(result.rounds).toBeLessThanOrEqual(2);
    });

    it('should track prompt cache stats', async () => {
      const result = await verifyProject(mockProject, mockAnthropic, { enabled: true, maxRounds: 1 });
      expect(result.promptCacheStats).toBeDefined();
      expect(result.promptCacheStats.inputTokens).toBeGreaterThanOrEqual(0);
      expect(result.promptCacheStats.outputTokens).toBeGreaterThanOrEqual(0);
    });

    it('should strip markdown JSON fences from LLM response', async () => {
      mockCreate.mockResolvedValueOnce({
        content: [{
          type: 'text',
          text: '```json\n{"verdict":"pass","confidence":0.92,"issues":[]}\n```',
        }],
        usage: { input_tokens: 150, output_tokens: 30 },
      });
      const result = await verifyProject(mockProject, mockAnthropic, { enabled: true, maxRounds: 1 });
      expect(result.verdict).toBe('pass');
      expect(result.confidence).toBe(0.92);
      expect(result.issues).toEqual([]);
    });

    it('should send static cached system prompt and README ground truth in user message', async () => {
      const projectWithReadme: Project = {
        ...mockProject,
        readmeExcerpt: 'Verified README text mentioning TypeScript and React.',
      };
      await verifyProject(projectWithReadme, mockAnthropic, { enabled: true, maxRounds: 1, model: 'claude-test-model' });
      expect(mockCreate).toHaveBeenCalledTimes(1);
      const callArg = mockCreate.mock.calls[0][0];
      expect(callArg.model).toBe('claude-test-model');
      expect(Array.isArray(callArg.system)).toBe(true);
      expect(callArg.system[0].cache_control).toEqual({ type: 'ephemeral' });
      expect(callArg.messages[0].content).toContain('Verified README text mentioning TypeScript and React.');
    });
  });

  describe('verifyProjects', () => {
    it('should verify multiple projects', async () => {
      const projects = [mockProject, { ...mockProject, slug: 'project-2' }];
      const results = await verifyProjects(projects, mockAnthropic, { maxCallsPerRun: 10 });
      expect(results.length).toBe(2);
      expect(results[0].projectSlug).toBe('test-project');
      expect(results[1].projectSlug).toBe('project-2');
    });

    it('should respect maxCallsPerRun limit', async () => {
      const projects = [
        mockProject,
        { ...mockProject, slug: 'project-2' },
        { ...mockProject, slug: 'project-3' },
      ];
      const results = await verifyProjects(projects, mockAnthropic, { maxCallsPerRun: 2 });
      expect(results.length).toBe(2); // Should stop after 2 calls
    });
  });
});
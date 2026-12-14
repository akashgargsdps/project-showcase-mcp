import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { resolve } from 'path';
import { assertSafePublicUrl, assertSafeSlug, resolveSafeOutputPath } from './guards';

describe('security guards', () => {
  const origPrivate = process.env.ALLOW_PRIVATE_URLS;
  const origExternal = process.env.ALLOW_EXTERNAL_OUTPUT;

  beforeEach(() => {
    delete process.env.ALLOW_PRIVATE_URLS;
    delete process.env.ALLOW_EXTERNAL_OUTPUT;
  });

  afterEach(() => {
    if (origPrivate !== undefined) process.env.ALLOW_PRIVATE_URLS = origPrivate;
    else delete process.env.ALLOW_PRIVATE_URLS;
    if (origExternal !== undefined) process.env.ALLOW_EXTERNAL_OUTPUT = origExternal;
    else delete process.env.ALLOW_EXTERNAL_OUTPUT;
  });

  describe('assertSafePublicUrl', () => {
    it('allows valid public https URLs', () => {
      const url = assertSafePublicUrl('https://akashgarg.dev/projects');
      expect(url.hostname).toBe('akashgarg.dev');
    });

    it('blocks non-http protocols', () => {
      expect(() => assertSafePublicUrl('file:///etc/passwd')).toThrow(/Unsupported URL protocol/);
      expect(() => assertSafePublicUrl('javascript:alert(1)')).toThrow(/Unsupported URL protocol/);
    });

    it('blocks localhost and private IPs by default', () => {
      expect(() => assertSafePublicUrl('http://localhost:3000')).toThrow(/Blocked private/);
      expect(() => assertSafePublicUrl('http://127.0.0.1:8080')).toThrow(/Blocked private/);
      expect(() => assertSafePublicUrl('http://169.254.169.254/latest/meta-data')).toThrow(/Blocked private/);
      expect(() => assertSafePublicUrl('http://10.0.0.5')).toThrow(/Blocked private/);
      expect(() => assertSafePublicUrl('http://192.168.1.10')).toThrow(/Blocked private/);
      expect(() => assertSafePublicUrl('http://[::1]:3000')).toThrow(/Blocked private/);
    });

    it('allows private URLs only when ALLOW_PRIVATE_URLS=true', () => {
      process.env.ALLOW_PRIVATE_URLS = 'true';
      expect(assertSafePublicUrl('http://localhost:3000').hostname).toBe('localhost');
    });
  });

  describe('resolveSafeOutputPath', () => {
    it('allows paths inside baseDir', () => {
      const base = resolve('/workspace/project');
      const out = resolveSafeOutputPath('./dist/projects.json', base);
      expect(out).toBe(resolve(base, 'dist/projects.json'));
    });

    it('blocks directory traversal outside baseDir', () => {
      const base = resolve('/workspace/project');
      expect(() => resolveSafeOutputPath('../../etc/passwd', base)).toThrow(/escapes workspace/);
      expect(() => resolveSafeOutputPath('.', base)).toThrow(/escapes workspace/);
    });

    it('allows external output when ALLOW_EXTERNAL_OUTPUT=true', () => {
      process.env.ALLOW_EXTERNAL_OUTPUT = 'true';
      const base = resolve('/workspace/project');
      const out = resolveSafeOutputPath('../outside.json', base);
      expect(out).toBe(resolve(base, '../outside.json'));
    });
  });

  describe('assertSafeSlug', () => {
    it('accepts alphanumeric, dash, underscore, and dot slugs', () => {
      expect(assertSafeSlug('meta-mcp-optimizer')).toBe('meta-mcp-optimizer');
      expect(assertSafeSlug('app_v1.2')).toBe('app_v1.2');
    });

    it('rejects path traversal slugs', () => {
      expect(() => assertSafeSlug('../evil')).toThrow(/Unsafe project slug/);
      expect(() => assertSafeSlug('a/b')).toThrow(/Unsafe project slug/);
      expect(() => assertSafeSlug('..')).toThrow(/Unsafe project slug/);
    });
  });
});

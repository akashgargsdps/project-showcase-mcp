import { describe, it, expect } from 'vitest';
import { detectStack, mapStackToNames, LANGUAGE_MAP } from './languages';

describe('LANGUAGE_MAP', () => {
  it('should contain common languages', () => {
    expect(LANGUAGE_MAP.typescript).toBe('TypeScript');
    expect(LANGUAGE_MAP.javascript).toBe('JavaScript');
    expect(LANGUAGE_MAP.python).toBe('Python');
    expect(LANGUAGE_MAP.rust).toBe('Rust');
    expect(LANGUAGE_MAP.go).toBe('Go');
  });
});

describe('detectStack', () => {
  it('should map GitHub language keys to friendly names', () => {
    const languages = {
      TypeScript: 45,
      JavaScript: 30,
      HTML: 15,
      CSS: 10,
    };
    const result = detectStack(languages);
    expect(result).toContain('TypeScript');
    expect(result).toContain('JavaScript');
    expect(result).toContain('HTML');
    expect(result).toContain('CSS');
  });

  it('should handle case-insensitive language keys', () => {
    const languages = {
      typescript: 50,
      'JAVASCRIPT': 50,
    };
    const result = detectStack(languages);
    expect(result).toContain('TypeScript');
    expect(result).toContain('JavaScript');
  });

  it('should capitalize unknown languages', () => {
    const languages = {
      unknownlang: 100,
    };
    const result = detectStack(languages);
    expect(result).toContain('Unknownlang');
  });

  it('should return empty array for empty input', () => {
    expect(detectStack({})).toEqual([]);
  });
});

describe('mapStackToNames', () => {
  it('should combine detected and manifest stacks', () => {
    const detected = ['TypeScript', 'React'];
    const manifest = ['Next.js', 'Tailwind'];
    const result = mapStackToNames(detected, manifest);
    expect(result).toContain('TypeScript');
    expect(result).toContain('React');
    expect(result).toContain('Next.js');
    expect(result).toContain('Tailwind');
  });

  it('should deduplicate entries', () => {
    const detected = ['TypeScript', 'React'];
    const manifest = ['TypeScript', 'Next.js'];
    const result = mapStackToNames(detected, manifest);
    const tsCount = result.filter(r => r === 'TypeScript').length;
    expect(tsCount).toBe(1);
  });

  it('should work with undefined manifest', () => {
    const detected = ['TypeScript', 'React'];
    const result = mapStackToNames(detected, undefined);
    expect(result).toEqual(['TypeScript', 'React']);
  });
});
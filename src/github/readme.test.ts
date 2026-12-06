import { describe, it, expect } from 'vitest';
import { extractSummary } from './readme';

describe('extractSummary', () => {
  it('should extract 2-3 sentences from a plain README', () => {
    const readme = `# My Project

This is the first sentence. This is the second sentence. This is the third sentence.

## Features

- Feature 1
- Feature 2`;

    const result = extractSummary(readme);
    expect(result).toContain('This is the first sentence');
    expect(result).toContain('This is the second sentence');
    expect(result).toContain('This is the third sentence');
  });

  it('should strip badges and HTML from README', () => {
    const readme = `# My Project

[![Build Status](https://img.shields.io/badge/build-passing-brightgreen)](https://example.com)
[![License](https://img.shields.io/badge/license-MIT-blue)](https://example.com)

This is the project description. It has multiple sentences. Here is another one.

<div align="center">
  <img src="logo.png" />
</div>`;

    const result = extractSummary(readme);
    expect(result).not.toContain('Build Status');
    expect(result).not.toContain('img.shields.io');
    expect(result).not.toContain('<div');
    expect(result).not.toContain('<img');
    expect(result).toContain('This is the project description');
  });

  it('should handle empty or minimal README', () => {
    expect(extractSummary('')).toBe('');
    expect(extractSummary('# Title Only')).toBe('');
  });

  it('should limit to 2-3 sentences', () => {
    const readme = `# My Project

Sentence one. Sentence two. Sentence three. Sentence four. Sentence five.`;

    const result = extractSummary(readme);
    const sentenceCount = (result.match(/\./g) || []).length;
    expect(sentenceCount).toBeLessThanOrEqual(3);
  });
});
import { describe, it, expect } from 'vitest';
import { detectStackFromPercentages, detectStackFromManifests, fullStackDetection } from './stack';

describe('detectStackFromPercentages', () => {
  it('should delegate to detectStack from languages module', () => {
    const languages = {
      TypeScript: 50,
      JavaScript: 30,
      CSS: 20,
    };
    const result = detectStackFromPercentages(languages);
    expect(result).toContain('TypeScript');
    expect(result).toContain('JavaScript');
    expect(result).toContain('CSS');
  });
});

describe('detectStackFromManifests', () => {
  it('should detect React from package.json', () => {
    const result = detectStackFromManifests({
      packageJson: {
        dependencies: {
          react: '^18.0.0',
          'react-dom': '^18.0.0',
        },
      },
    });
    expect(result).toContain('React');
  });

  it('should detect Next.js from package.json', () => {
    const result = detectStackFromManifests({
      packageJson: {
        dependencies: {
          next: '^14.0.0',
        },
      },
    });
    expect(result).toContain('Next.js');
  });

  it('should detect Vue from package.json', () => {
    const result = detectStackFromManifests({
      packageJson: {
        dependencies: {
          vue: '^3.0.0',
        },
      },
    });
    expect(result).toContain('Vue');
  });

  it('should detect TypeScript from devDependencies', () => {
    const result = detectStackFromManifests({
      packageJson: {
        devDependencies: {
          typescript: '^5.0.0',
        },
      },
    });
    expect(result).toContain('TypeScript');
  });

  it('should detect Tailwind from dependencies', () => {
    const result = detectStackFromManifests({
      packageJson: {
        dependencies: {
          tailwindcss: '^3.0.0',
        },
      },
    });
    expect(result).toContain('Tailwind');
  });

  it('should detect Python from requirements.txt', () => {
    const result = detectStackFromManifests({
      requirementsTxt: 'django\nrequests',
    });
    expect(result).toContain('Python');
  });

  it('should detect Python from pyproject.toml', () => {
    const result = detectStackFromManifests({
      pyprojectToml: '[project]\ndependencies = ["fastapi"]',
    });
    expect(result).toContain('Python');
  });

  it('should detect Go from go.mod', () => {
    const result = detectStackFromManifests({
      goMod: 'module github.com/user/project',
    });
    expect(result).toContain('Go');
  });

  it('should return empty array for empty manifests', () => {
    expect(detectStackFromManifests({})).toEqual([]);
  });
});

describe('fullStackDetection', () => {
  it('should combine language and manifest detection', () => {
    const languages = {
      TypeScript: 50,
      CSS: 20,
    };
    const manifests = {
      packageJson: {
        dependencies: {
          react: '^18.0.0',
          next: '^14.0.0',
        },
        devDependencies: {
          tailwindcss: '^3.0.0',
        },
      },
    };

    const result = fullStackDetection(languages, manifests);
    expect(result).toContain('TypeScript');
    expect(result).toContain('CSS');
    expect(result).toContain('React');
    expect(result).toContain('Next.js');
    expect(result).toContain('Tailwind');
  });

  it('should deduplicate between language and manifest detection', () => {
    const languages = {
      TypeScript: 80,
    };
    const manifests = {
      packageJson: {
        dependencies: {
          react: '^18.0.0',
        },
        devDependencies: {
          typescript: '^5.0.0',
        },
      },
    };

    const result = fullStackDetection(languages, manifests);
    const tsCount = result.filter(r => r === 'TypeScript').length;
    expect(tsCount).toBe(1);
  });

  it('should work with only languages', () => {
    const languages = { Python: 100 };
    const result = fullStackDetection(languages);
    expect(result).toContain('Python');
  });

  it('should work with only manifests', () => {
    const manifests = {
      packageJson: {
        dependencies: { svelte: '^4.0.0' },
      },
    };
    const result = fullStackDetection({}, manifests);
    expect(result).toContain('Svelte');
  });
});
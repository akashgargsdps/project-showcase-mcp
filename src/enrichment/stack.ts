import type { RepoInfo } from '../github/client';
import { detectStack } from '../github/languages';

// Interface for stack detection inputs
export interface StackDetectionInputs {
  languages: Record<string, number>
  manifestFiles?: {
    packageJson?: unknown
    requirementsTxt?: unknown
    pyprojectToml?: unknown
    cargoToml?: unknown
    goMod?: unknown
  }
}

// Detect stack from repo data
// eslint-disable-next-line @typescript-eslint/no-unused-vars
export function detectStackFromRepo(_data: RepoInfo): string[] {
  // We need languages data - in a full implementation this would
  // call the GitHub API for language stats
  // For now, use what's available from the repo data structure
  return [];
}

// Detect stack from language percentages (from GitHub API /languages endpoint)
export function detectStackFromPercentages(
  languages: Record<string, number>
): string[] {
  return detectStack(languages);
}

// Package.json structure for type safety
interface PackageJson {
  dependencies?: Record<string, string>;
  devDependencies?: Record<string, string>;
}

// Detect stack from manifest sniffing (package.json, etc.)
export function detectStackFromManifests(
  manifests: {
    packageJson?: PackageJson
    requirementsTxt?: unknown
    pyprojectToml?: unknown
    cargoToml?: unknown
    goMod?: unknown
  }
): string[] {
  const detected = new Set<string>();

  // Check package.json
  if (manifests.packageJson) {
    const deps = { ...(manifests.packageJson.dependencies || {}), ...(manifests.packageJson.devDependencies || {}) };

    // JavaScript/TypeScript ecosystem
    if (deps.react || deps['react-dom']) detected.add('React');
    if (deps.next) detected.add('Next.js');
    if (deps.vue) detected.add('Vue');
    if (deps['@angular/core']) detected.add('Angular');
    if (deps.svelte) detected.add('Svelte');

    // Check for TypeScript
    if (deps.typescript || deps['@types/react'] || deps['@types/node']) {
      detected.add('TypeScript');
    }

    // Check for styling
    if (deps.tailwindcss) detected.add('Tailwind');
    if (deps.sass || deps.scss) detected.add('CSS Preprocessor');

    // Check for testing
    if (deps.jest || deps['vitest']) detected.add('Testing');
  }

  // Check requirements.txt / pyproject.toml (Python)
  if (manifests.requirementsTxt || manifests.pyprojectToml) {
    detected.add('Python');
  }

  // Check Cargo.toml (Rust)
  if (manifests.cargoToml) {
    detected.add('Rust');
  }

  // Check go.mod (Go)
  if (manifests.goMod) {
    detected.add('Go');
  }

  return Array.from(detected);
}

// Full stack detection: languages + manifests
export function fullStackDetection(
  languages: Record<string, number>,
  manifests?: {
    packageJson?: PackageJson
    requirementsTxt?: unknown
    pyprojectToml?: unknown
    cargoToml?: unknown
    goMod?: unknown
  }
): string[] {
  // Start with language detection
  const fromLanguages = detectStackFromPercentages(languages);

  // Add manifest-based detection
  const fromManifests = manifests
    ? detectStackFromManifests(manifests)
    : [];

  // Combine, avoiding duplicates
  const combined = new Set<string>();
  for (const s of fromLanguages) combined.add(s);
  for (const s of fromManifests) combined.add(s);

  return Array.from(combined);
}
import { Config, ConfigSchema, GitHubConfig, ScreenshotConfig, VerificationConfig, OutputConfig } from './schema';
import { readFileSync, existsSync } from 'fs';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';

fileURLToPath(import.meta.url); // Used for potential future __dirname needs

// Default configuration
const DEFAULT_CONFIG: Config = {
  github: {
    username: '',
    token: undefined,
    allowlist: [],
    includeForks: false,
    includeArchived: false,
  },
  screenshots: {
    enabled: true,
    uploadTo: 'github-releases',
    targetRepo: '',
    viewport: { desktop: [1280, 800], mobile: [390, 844] },
    fullPage: false,
    waitUntil: 'domcontentloaded',
    timeoutMs: 30000,
  },
  verification: {
    enabled: true,
    model: 'claude-3-5-haiku-20241022',
    maxRounds: 2,
    maxCallsPerRun: 50,
  },
  output: {
    screenshotsDir: './showcase-output/screenshots',
    portfolioJson: './projects.json',
  },
};

/**
 * Resolve environment variable references in config values
 * Values like "env:GITHUB_TOKEN" will be replaced with process.env.GITHUB_TOKEN
 */
function resolveEnvVars<T>(obj: T): T {
  if (typeof obj === 'string') {
    if (obj.startsWith('env:')) {
      const envKey = obj.slice(4);
      return process.env[envKey] as unknown as T;
    }
    return obj;
  }

  if (Array.isArray(obj)) {
    return obj.map(resolveEnvVars) as unknown as T;
  }

  if (obj && typeof obj === 'object') {
    const result: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(obj)) {
      result[key] = resolveEnvVars(value);
    }
    return result as T;
  }

  return obj;
}

/**
 * Find and load .showcase.config.json from current working directory or parent directories
 */
export function loadConfig(configPath?: string): Config {
  let configFile: string | null = null;

  if (configPath) {
    // Explicit path provided
    configFile = resolve(configPath);
  } else {
    // Search for config file starting from CWD
    let currentDir = process.cwd();
    const root = resolve(currentDir, '/');

    while (currentDir !== root) {
      const candidate = resolve(currentDir, '.showcase.config.json');
      if (existsSync(candidate)) {
        configFile = candidate;
        break;
      }
      currentDir = dirname(currentDir);
    }
  }

  let fileConfig: Partial<Config> = {};

  if (configFile && existsSync(configFile)) {
    try {
      const content = readFileSync(configFile, 'utf-8');
      fileConfig = JSON.parse(content);
    } catch (err) {
      console.error(`Failed to load config from ${configFile}:`, err);
      // Continue with defaults
    }
  }

  // Merge defaults with file config, then apply env var resolution
  const merged: Config = {
    github: { ...DEFAULT_CONFIG.github, ...fileConfig.github },
    screenshots: { ...DEFAULT_CONFIG.screenshots, ...fileConfig.screenshots },
    verification: { ...DEFAULT_CONFIG.verification, ...fileConfig.verification },
    output: { ...DEFAULT_CONFIG.output, ...fileConfig.output },
  };

  // Resolve env vars
  const resolved = resolveEnvVars(merged);
  if (!resolved.github.username && process.env.GITHUB_USERNAME) {
    resolved.github.username = process.env.GITHUB_USERNAME;
  }
  if (!resolved.github.token && process.env.GITHUB_TOKEN) {
    resolved.github.token = process.env.GITHUB_TOKEN;
  }

  // Validate with Zod
  const result = ConfigSchema.safeParse(resolved);
  if (!result.success) {
    const errors = result.error.issues.map(e => `${e.path.join('.')}: ${e.message}`).join('\n');
    throw new Error(`Invalid configuration:\n${errors}`);
  }

  return result.data;
}

/**
 * Get GitHub config for use in GitHub client
 */
export function getGitHubConfig(config?: Config): GitHubConfig {
  return config?.github || DEFAULT_CONFIG.github;
}

/**
 * Get Screenshots config
 */
export function getScreenshotConfig(config?: Config): ScreenshotConfig {
  return config?.screenshots || DEFAULT_CONFIG.screenshots;
}

/**
 * Get Verification config
 */
export function getVerificationConfig(config?: Config): VerificationConfig {
  return config?.verification || DEFAULT_CONFIG.verification;
}

/**
 * Get Output config
 */
export function getOutputConfig(config?: Config): OutputConfig {
  return config?.output || DEFAULT_CONFIG.output;
}

// Export the loaded config as a singleton
let cachedConfig: Config | null = null;

export function getConfig(): Config {
  if (!cachedConfig) {
    cachedConfig = loadConfig();
  }
  return cachedConfig;
}

export function resetConfig(): void {
  cachedConfig = null;
}
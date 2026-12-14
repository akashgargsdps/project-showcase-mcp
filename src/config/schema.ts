import { z } from 'zod';

export const ScreenshotConfigSchema = z.object({
  enabled: z.boolean().default(true),
  uploadTo: z.enum(['github-releases', 'github-assets']).default('github-releases'),
  targetRepo: z.string().default(''),
  viewport: z.object({
    desktop: z.tuple([z.number().int().positive(), z.number().int().positive()]).default([1280, 800]),
    mobile: z.tuple([z.number().int().positive(), z.number().int().positive()]).default([390, 844]),
  }).default({ desktop: [1280, 800], mobile: [390, 844] }),
  fullPage: z.boolean().default(false),
  waitUntil: z.enum(['load', 'domcontentloaded', 'networkidle', 'commit']).default('domcontentloaded'),
  timeoutMs: z.number().int().positive().default(30000),
});

export const GitHubConfigSchema = z.object({
  username: z.string().default(''),
  token: z.string().optional(),
  allowlist: z.array(z.string()).default([]),
  includeForks: z.boolean().default(false),
  includeArchived: z.boolean().default(false),
});

export const VerificationConfigSchema = z.object({
  enabled: z.boolean().default(true),
  model: z.string().default('claude-3-5-haiku-20241022'),
  maxRounds: z.number().int().positive().default(2),
  maxCallsPerRun: z.number().int().positive().default(50),
});

export const OutputConfigSchema = z.object({
  screenshotsDir: z.string().default('./showcase-output/screenshots'),
  portfolioJson: z.string().default('./projects.json'),
});

export const ConfigSchema = z.object({
  github: GitHubConfigSchema,
  screenshots: ScreenshotConfigSchema,
  verification: VerificationConfigSchema,
  output: OutputConfigSchema,
});

export type ScreenshotConfig = z.infer<typeof ScreenshotConfigSchema>;
export type GitHubConfig = z.infer<typeof GitHubConfigSchema>;
export type VerificationConfig = z.infer<typeof VerificationConfigSchema>;
export type OutputConfig = z.infer<typeof OutputConfigSchema>;
export type Config = z.infer<typeof ConfigSchema>;
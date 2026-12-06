# Project Showcase MCP - Implementation Plan

## Clarified Requirements

| Decision | Choice |
|----------|--------|
| **Repo scope** | Manual allowlist in config file (`.showcase.config.json`) |
| **Featured projects** | Both: per-repo `.showcase.json` takes priority, falls back to GitHub `featured` topic |
| **Screenshots** | Upload to GitHub repo as release assets (or gh-pages branch) |
| **Portfolio example** | Next.js 14+ App Router with TypeScript |
| **Transport** | MCP server: stdio only; Separate webhook receiver for GitHub push events / admin refresh |

---

## Folder Structure

```
project-showcase-mcp/
├── .github/
│   ├── workflows/
│   │   ├── ci.yml              # Lint, test, build
│   │   └── release.yml         # Publish to npm on tag
│   └── dependabot.yml
├── .claude/
│   └── agents/
│       └── phase-verifier.md   # Read-only verification sub-agent
├── docs/
│   ├── PLAN.md                 # This file
│   ├── VERIFICATION.md         # Phase 6 design with Mermaid diagram
│   └── ARCHITECTURE.md         # Mermaid architecture diagram
├── examples/
│   └── portfolio-integration/
│       └── nextjs-portfolio/   # Next.js 14+ example
├── src/
│   ├── index.ts                # MCP server entry (stdio)
│   ├── mcp/
│   │   ├── server.ts           # MCP server setup, tools, resources, prompts
│   │   ├── tools/
│   │   │   ├── list_projects.ts
│   │   │   ├── get_project.ts
│   │   │   ├── refresh_screenshots.ts
│   │   │   ├── export_portfolio_json.ts
│   │   │   ├── verify_project.ts
│   │   │   └── verification_stats.ts
│   │   ├── resources/
│   │   │   └── projects.ts     # showcase://projects resource
│   │   └── prompts/
│   │       └── case_study.ts   # write_project_case_study prompt
│   ├── github/
│   │   ├── client.ts           # Octokit wrapper
│   │   ├── repos.ts            # List/fetch repos with allowlist
│   │   ├── languages.ts        # Language stats + manifest sniffing
│   │   ├── readme.ts           # README fetch + summary extraction
│   │   ├── topics.ts           # Topics fetch
│   │   ├── screenshots.ts      # Playwright capture + GitHub upload
│   │   └── overrides.ts        # .showcase.json parsing
│   ├── enrichment/
│   │   ├── stack.ts            # Stack detection from manifests
│   │   ├── summary.ts          # README → 2-3 sentence summary
│   │   ├── live-url.ts         # Homepage + README URL extraction
│   │   └── index.ts            # Orchestrates enrichment per repo
│   ├── verification/
│   │   ├── verifier.ts         # LLM verifier with prompt caching
│   │   ├── reviser.ts          # Applies suggested fixes
│   │   ├── cache.ts            # Prompt prefix caching + stats
│   │   ├── memo.ts             # Disk memoization (repo+sha+readme hash)
│   │   ├── rubric.ts           # Zod schema + rubric constants
│   │   └── index.ts            # Loop orchestrator
│   ├── cli/
│   │   ├── export.ts           # `export` subcommand
│   │   └── verify.ts           # `--verify` flag
│   ├── config/
│   │   ├── schema.ts           # Zod config schema
│   │   └── loader.ts           # Load .showcase.config.json + env
│   ├── types/
│   │   └── index.ts            # Shared TypeScript types (Project, etc.)
│   └── utils/
│       ├── errors.ts           # Structured error classes
│       ├── logging.ts          # stderr-only structured logging
│       └── cache.ts            # In-memory TTL cache
├── tests/
│   ├── unit/
│   │   ├── github/
│   │   ├── enrichment/
│   │   └── verification/
│   ├── integration/
│   │   └── fixtures/           # Recorded GitHub API responses
│   └── verification/
│       └── injection-readme.md # Prompt injection test
├── webhook-receiver/
│   ├── index.ts                # Express/Fastify server for GitHub webhooks
│   └── handler.ts              # Triggers refresh on push to tracked repos
├── .env.example
├── .gitignore
├── .npmignore
├── package.json
├── tsconfig.json
├── tsup.config.ts
├── eslint.config.js
├── prettier.config.js
├── vitest.config.ts
├── PROGRESS.md
├── LICENSE
├── README.md
├── CONTRIBUTING.md
├── CHANGELOG.md
└── SECURITY.md
```

---

## Data Flow

```
┌─────────────────┐     ┌──────────────────┐     ┌─────────────────┐
│  GitHub API     │────▶│  GitHub Client   │────▶│  Repo Data      │
│  (Octokit)      │     │  (pagination,    │     │  (raw)          │
└─────────────────┘     │   rate limits)   │     └────────┬────────┘
                        └──────────────────┘              │
                                                         ▼
┌─────────────────┐     ┌──────────────────┐     ┌─────────────────┐
│  .showcase.json │────▶│  Override Loader │────▶│  Overrides      │
│  (per-repo)     │     │                  │     │  (priority)     │
└─────────────────┘     └──────────────────┘     └────────┬────────┘
                                                         │
                                                         ▼
                        ┌──────────────────┐     ┌─────────────────┐
                        │  Enrichment      │◀────│  Raw + Overrides│
                        │  (stack, summary,│     │                 │
                        │   liveUrl,       │     └─────────────────┘
                        │   screenshots)   │
                        └────────┬─────────┘
                                 │
                                 ▼
                        ┌──────────────────┐
                        │  Verification    │
                        │  Loop (optional) │
                        │  - Verifier      │
                        │  - Reviser       │
                        │  - Prompt Cache  │
                        └────────┬─────────┘
                                 │
                                 ▼
                        ┌──────────────────┐     ┌─────────────────┐
                        │  MCP Tools/      │────▶│  portfolio      │
                        │  Resources/      │     │  (projects.json)│
                        │  Prompts         │     └─────────────────┘
                        └──────────────────┘
                                 ▲
                                 │
                        ┌──────────────────┐
                        │  Webhook         │
                        │  Receiver        │
                        │  (separate proc) │
                        └──────────────────┘
```

---

## MCP Surface

### Tools (zod-validated)

| Tool | Description | Key Params |
|------|-------------|------------|
| `list_projects` | Filterable project list | `featured?`, `topic?`, `language?`, `limit?` |
| `get_project` | Single project by slug | `slug` |
| `refresh_screenshots` | Re-capture screenshots | `slugs?` (all if omitted) |
| `export_portfolio_json` | Write `projects.json` | `outPath`, `verify?` |
| `verify_project` | Run verification loop | `slug`, `maxRounds?` |
| `verification_stats` | Cache hit/miss tokens | — |

### Resource

- `showcase://projects` — Returns full project array (same as `list_projects` no filters)

### Prompt

- `write_project_case_study` — Generates a case study markdown from project data

---

## Config Schema (`.showcase.config.json`)

```json
{
  "github": {
    "username": "your-username",
    "token": "env:GITHUB_TOKEN",
    "allowlist": ["repo1", "repo2", "repo3"],
    "includeForks": false,
    "includeArchived": false
  },
  "screenshots": {
    "enabled": true,
    "uploadTo": "github-releases",
    "targetRepo": "username/portfolio-assets",
    "viewport": { "desktop": [1280, 800], "mobile": [390, 844] },
    "waitUntil": "networkidle",
    "timeoutMs": 30000
  },
  "verification": {
    "enabled": true,
    "model": "claude-3-5-haiku-20241022",
    "maxRounds": 2,
    "maxCallsPerRun": 50
  },
  "output": {
    "screenshotsDir": "./showcase-output/screenshots",
    "portfolioJson": "./projects.json"
  }
}
```

---

## Phase Checklist

| Phase | Goal | Key Deliverables |
|-------|------|------------------|
| **0** | Plan approved | `docs/PLAN.md`, `PROGRESS.md`, `phase-verifier` agent |
| **1** | Scaffold | Repo init, build/lint/test scripts, `ping` tool works in Inspector |
| **2** | GitHub layer | Octokit wrapper, repo listing with allowlist, in-memory cache, unit tests |
| **3** | Enrichment | Stack detection (5+ combos), README summary, live URL, `.showcase.json` overrides |
| **4** | Screenshots | Playwright capture → GitHub releases upload, fallback to social preview |
| **5** | MCP surface | All 6 tools, 1 resource, 1 prompt, CLI export, Inspector + Claude Code verified |
| **6** | Verification loop | Prompt caching design, verifier/reviser/memo, injection test, token logging |
| **7** | Hardening | Coverage, security review, no keys in logs, stderr-only logging, works without Anthropic key |
| **8** | Ship | README, Next.js example, CI/release workflows, npm pack verified, publish commands |

---

## Risks & Mitigations

| Risk | Mitigation |
|------|------------|
| GitHub rate limits | In-memory cache with TTL; respect `Retry-After`; batch requests |
| Prompt injection via README | Delimiters + explicit ignore instructions + injection test |
| Screenshot failures (dead links, auth walls) | Best-effort capture, warning not crash, fallback to social preview |
| Verification cost | Prompt caching (static prefix), disk memoization, call caps |
| Config drift | Zod validation at load, clear error messages |
| Path traversal in output | Sanitize slugs, resolve relative to output dir, validate |
| Private IP/localhost in liveUrl | Block unless `ALLOW_PRIVATE_URLS=true` |

---

## Next Steps

1. **You approve this plan** → I'll create `PROGRESS.md` and the `phase-verifier` sub-agent
2. **Phase 1** — Scaffold the repo with all tooling
3. **Phase 2** — GitHub data layer with mocked tests
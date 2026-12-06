# Project Showcase MCP - Progress Tracker

## Current Phase: **Phase 6** ✅ **COMPLETE**

## Completed Phases
- ✅ **Phase 0**: Plan approved — docs/PLAN.md, PROGRESS.md, phase-verifier.md all ready
- ✅ **Phase 1**: Scaffold complete — repo init, package.json, tsconfig, tsup, vitest, .gitignore, .env.example, LICENSE, src/index.ts, all 6 tools + resource + prompt registered with zod schemas, build passes
- ✅ **Phase 2**: GitHub Data Layer — Octokit wrapper with authentication (getGitHubToken/getGitHubUsername), listRepos with allowlist/skipForks/skipArchived filtering, RepoInfo/RepoFilters types aligned across client.ts and repos.ts
- ✅ **Phase 3**: Enrichment — README summary extraction (readme.ts: extractSummary strips badges/HTML, extracts 2-3 sentences), stack detection (languages.ts: 60+ language→friendly name mappings + detectStack; stack.ts: fullStackDetection combines language % + manifest sniffing from package.json/requirements.txt/pyproject.toml/Cargo.toml/go.mod)
- ✅ **Phase 4**: Screenshots — Playwright capture (src/screenshots/index.ts) with desktop [1280×800] and mobile [390×844] viewports, waitUntil 'networkidle', timeout 30s; GitHub releases upload via Octokit release assets; refreshScreenshots tool updated to use new module
- ✅ **Phase 5**: MCP Surface — Project store (src/store/index.ts) with in-memory cache + TTL; all 6 tools integrated with store (list_projects, get_project, export_portfolio_json, verify_project, verification_stats, refresh_screenshots); projects resource (showcase://projects) returns enriched projects; case study prompt generates markdown
- ✅ **Phase 6**: Verification Loop — LLM fact-checking with prompt caching (src/verification/index.ts); Anthropic SDK integration; static system prompt prefix for prompt caching; disk memoization with SHA256 cache keys; rubric-based verification with multi-round support (maxRounds configurable); verify_project tool integrated with store; export_portfolio_json tool runs verification loop optionally; verification_stats tool returns cache statistics; 47 vitest tests pass

## Open Issues
- Config file loading (.showcase.config.json)

## Decisions Made
| Date | Decision | Details |
|------|----------|---------|
| 2026-12-06 | Repo scope | Manual allowlist in `.showcase.config.json` |
| 2026-12-06 | Featured projects | Both `.showcase.json` (priority) and GitHub `featured` topic |
| 2026-12-06 | Screenshots | Upload to GitHub releases/assets |
| 2026-12-06 | Portfolio example | Next.js 14+ App Router with TypeScript |
| 2026-12-06 | Transport | MCP server: stdio only; Separate webhook receiver for GitHub push/admin refresh |
| 2026-12-06 | SDK API alignment | registerTool/Resource/Prompt patterns updated for MCP SDK 1.32.2 |
| 2026-12-06 | Build | All type errors resolved, npm run build passes |
| 2026-12-06 | GitHub client | Octokit wrapper in client.ts with getGitHubToken/getGitHubUsername, listRepos with allowlist support; repos.ts re-exports RepoInfo type |
| 2026-12-06 | Enrichment layer | readme.ts: extractSummary strips badges/HTML, extracts 2-3 sentences; languages.ts: 60+ language mappings; stack.ts: fullLangStackDetection combines language % + manifest sniffing |
| 2026-12-06 | Screenshots module | Playwright capture + GitHub releases upload in src/screenshots/index.ts |
| 2026-12-06 | Project store | In-memory cache with TTL in src/store/index.ts, auto-initializes on tool calls |
| 2026-12-06 | Verification loop | Prompt caching via static system prefix + ephemeral cache_control; disk memoization with SHA256 keys (project+sha+readme hash+prompt version); rubric: summary, stack, liveUrl, featured, topics; multi-round with early exit on pass/fail |

## Next Step
Phase 7: Quality, security, hardening

## Phase Status

| Phase | Status | Verified | Notes |
|-------|--------|----------|-------|
| 0: Plan | ✅ Complete | — | docs/PLAN.md approved |
| 1: Scaffold | ✅ Complete | — | build passes |
| 2: GitHub Data Layer | ✅ Complete | — | Octokit + types aligned |
| 3: Enrichment | ✅ Complete | — | readme.ts + languages.ts + stack.ts |
| 4: Screenshots | ✅ Complete | — | Playwright capture + GitHub upload |
| 5: MCP Surface | ✅ Complete | — | All tools/resources/prompts verified |
| 6: Verification Loop | ✅ Complete | — | Prompt caching + LLM verifier + tests |
| 7: Hardening | ⏳ Pending | — | Security + edge cases |
| 8: Ship | ⏳ Pending | — | Docs + CI + release |
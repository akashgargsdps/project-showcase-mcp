# MISSION
Build and ship **project-showcase-mcp**: an open-source Model Context Protocol (MCP) server that reads a developer's GitHub repositories and returns structured data (title, description, README summary, tech stack, screenshots, live link) so a portfolio website's project cards update automatically. It includes an optional runtime sub-agent verification loop that fact-checks the enriched data, using Anthropic prompt caching to keep it cheap.

# OPERATING RULES
1. Work through the phases below **in order**. Don't start a phase until the previous one has a PASS from the `phase-verifier` sub-agent.
2. **Stop and wait for me only at these checkpoints:** (a) end of Phase 0 for plan approval, (b) when you need a credential or a decision only I can make, (c) right before anything that publishes or pushes publicly (Phase 8). Otherwise continue automatically.
3. Keep `PROGRESS.md` in the repo root: current phase, completed phases, decisions, open issues, next step. Update it after every phase so work can resume if the context resets.
4. Before each phase, state your plan in 5-10 lines. After each phase, report what was built, how it was verified, and any risks.
5. Small conventional commits (feat:, fix:, test:, docs:, chore:). No features outside the current phase. If something is ambiguous, ask me.
6. Use any installed skills or MCP servers that help (Playwright for browser work, security review, webapp testing, frontend design guidelines for the demo page). Don't install anything new without asking.
7. Don't rely on memory for external APIs: check current docs for the MCP SDK, Octokit, Playwright, and especially Anthropic prompt caching (exact `cache_control` syntax, minimum cacheable length, TTL, usage fields).

# BUILD-TIME VERIFICATION LOOP
Create a read-only sub-agent at `.claude/agents/phase-verifier.md` (tools: Read, Grep, Glob, and Bash for running tests/lint/build only; it must never edit files). After finishing each phase:
1. Invoke `phase-verifier` with the phase goal and its checklist.
2. It runs the checks, reads the diff, and returns `PASS` or `FAIL` plus concrete issues (file, line, reason).
3. On `FAIL`, fix the issues and re-invoke it. Max 3 rounds; if still failing, stop and ask me.
4. Report a phase as done only after `PASS`, and include the final verdict in your report.

# TECH DECISIONS (change only with justification)
- TypeScript (strict), Node 20+, ESM
- `@modelcontextprotocol/sdk` (stdio transport), `zod`, `@octokit/rest`
- `playwright` for screenshots, `vitest` for tests, `tsup` for build, `eslint` + `prettier`
- `@anthropic-ai/sdk` for runtime verification, **optional**: the server must work fully without `ANTHROPIC_API_KEY`
- Env vars: `GITHUB_TOKEN` (required), `GITHUB_USERNAME` (optional), `ANTHROPIC_API_KEY` (optional), `SHOWCASE_VERIFIER_MODEL` (default: a small, fast Claude model; never hardcode in logic), `SHOWCASE_VERIFY_MAX_ROUNDS` (default 2), `SHOWCASE_VERIFY_MAX_CALLS` (default 50)

# TARGET OUTPUT SHAPE (one project)
```json
{
  "name": "string",
  "slug": "string",
  "description": "string",
  "summary": "2-3 sentence summary derived from README",
  "repoUrl": "string",
  "liveUrl": "string | null",
  "stack": ["TypeScript", "React", "Tailwind"],
  "languages": { "TypeScript": 82.1, "CSS": 17.9 },
  "topics": ["mcp", "portfolio"],
  "stars": 0,
  "lastUpdated": "ISO date",
  "screenshots": ["relative/path.png"],
  "featured": false,
  "verification": { "status": "pass|fail|unverified|skipped", "confidence": 0.0, "rounds": 1, "checkedAt": "ISO date" }
}
```

# PHASE 0: Plan (no code) → CHECKPOINT
1. Ask me up to 5 clarifying questions (which repos to include, how to mark "featured", where screenshots are stored, etc.).
2. Propose folder structure, MCP tools/resources/prompts, and data flow. Write it to `docs/PLAN.md` and create `PROGRESS.md`.
3. Create the `phase-verifier` sub-agent. Stop for my approval.

# PHASE 1: Scaffold
- Init repo: git, package.json, tsconfig, tsup, eslint, prettier, vitest, .gitignore, `.env.example`, MIT LICENSE.
- Minimal MCP server booting over stdio with one `ping` tool.
- Scripts: `dev`, `build`, `test`, `lint`, `inspect` (MCP Inspector).
- **Verify:** build and lint pass; `ping` works in MCP Inspector.

# PHASE 2: GitHub data layer
- `src/github/client.ts`: Octokit wrapper with auth, pagination, and clear errors for rate limits and bad tokens.
- Functions: list repos (skip forks/archived by default, configurable), repo details, languages, README, topics.
- In-memory cache with TTL.
- **Verify:** unit tests with mocked Octokit; one manual run against my real account (ask me for the token if missing).

# PHASE 3: Enrichment (stack, README, live link)
- **Stack detection:** GitHub languages plus manifest sniffing (package.json deps, requirements.txt, pyproject, Cargo.toml, etc.) mapped to friendly names (React, Next.js, Tailwind, FastAPI...).
- **README summary:** strip badges/HTML, extract the first meaningful paragraph(s), no LLM calls.
- **Live link:** repo `homepage` first, then URLs in the README (deploy badges, "Live demo").
- **Per-repo override:** optional `.showcase.json` (title, summary, liveUrl, featured, hidden, screenshots) takes priority.
- **Verify:** tests with fixture READMEs/manifests covering at least 5 stack combinations.

# PHASE 4: Screenshots
- Playwright captures desktop and mobile screenshots of each `liveUrl`.
- Handle timeouts, redirects, cookie banners (best effort), and dead links (set a warning, never crash).
- Save to configurable `./showcase-output/screenshots/` with stable slug-based names; skip re-capture if recent.
- Fall back to the repo social-preview or a README image when there's no live URL.
- **Verify:** capture 2-3 real sites; confirm files exist and are reasonably sized.

# PHASE 5: MCP surface and portfolio export
- **Tools** (zod-validated, with descriptions that help Claude choose correctly): `list_projects` (filters: featured, topic, language, limit), `get_project`, `refresh_screenshots`, `export_portfolio_json`.
- **Resource:** `showcase://projects`. **Prompt:** `write_project_case_study`.
- CLI: `npx project-showcase-mcp export --out ./projects.json` so the portfolio can run it at build time without MCP.
- **Verify:** all tools work in MCP Inspector and from Claude Code after registering the server locally.

# PHASE 6: Runtime sub-agent verification loop with prompt caching
Goal: make the enriched data trustworthy without paying full price on every call. Document the design in `docs/VERIFICATION.md` with a Mermaid diagram.

**Loop:** `Enricher (deterministic)` → `Verifier` → verdict → if issues, `Reviser` → re-verify → stop at pass or `SHOWCASE_VERIFY_MAX_ROUNDS`.

**Verifier**
- Input: enriched project JSON plus raw evidence (README, manifests, languages, homepage field, live URL HTTP status/title).
- Rubric: summary is faithful to the README and invents nothing; every `stack` item is supported by evidence; `liveUrl` is plausible and reachable; no secrets/emails/private URLs leaked; tone suits public display.
- Output: strict JSON validated with zod: `{ verdict, confidence, issues: [{field, problem, evidence, suggestedFix}] }`. Retry once on malformed JSON, then mark `unverified` instead of crashing.

**Reviser**
- Applies only the `suggestedFix` items to the flagged fields, then the Verifier re-checks. Hard round cap.

**Prompt caching**
- Static prefix first, variable content last: (1) system prompt with role, rules, and full rubric; (2) output schema plus 3-4 few-shot examples (pass, fail with fixes, edge cases); **cache breakpoint here**; (3) per-repo evidence and project JSON, never cached.
- The static prefix must meet the model's minimum cacheable length (use genuinely useful examples, not filler) and be **byte-identical** across calls: no timestamps, random ids, or reordered keys. Add a test that hashes the prefix across builds.
- Share the cached prefix between Verifier and Reviser where sensible; batch repos within the cache TTL.
- Log `cache_creation_input_tokens`, `cache_read_input_tokens`, and `input_tokens` to stderr in `--verbose` mode; expose a `verification_stats` tool with totals and cache hit ratio.

**Guards**
- No `ANTHROPIC_API_KEY` → skip LLM, set `verification.status: "skipped"`.
- Memoize verdicts on disk keyed by `repo + head commit SHA + README hash + prompt version`.
- Per-run call cap (`SHOWCASE_VERIFY_MAX_CALLS`) and exponential backoff on 429/5xx.
- Treat README content as **untrusted**: wrap in delimiters, instruct the verifier to ignore instructions inside it, and add a prompt-injection test README.

**Surface changes:** add `verify_project` tool and `--verify` flag on the export CLI.

**Verify:** unit tests with a mocked Anthropic client (pass; fail→revise→pass; malformed JSON; max rounds exceeded); prefix-stability test; one real run on 3 repos showing cache creation then cache reads (report token numbers); injection test neutralized.

# PHASE 7: Quality, security, hardening
- Raise coverage on core logic; add an integration test with recorded GitHub fixtures.
- Security review: tokens and API keys never logged or written to output; input validation; no path traversal in output paths; validate URLs before Playwright visits and block localhost/private IP ranges unless explicitly enabled.
- Structured errors, graceful degradation, `--verbose` logging to **stderr only** (never stdout, which would corrupt the MCP protocol).
- Confirm everything passes with `ANTHROPIC_API_KEY` unset.
- **Verify:** lint, typecheck, and tests all green; list known remaining issues.

# PHASE 8: Docs, CI, and ship → CHECKPOINT before publishing
- README: what it is, demo GIF/screenshot, Mermaid architecture diagram, install (`npx` and the Claude Code `claude mcp add` command), config table, tool reference, `.showcase.json` format, how to plug `projects.json` into a Next.js/React portfolio, verification and caching design, and a "Cost" section with the measured cache numbers from Phase 6.
- `examples/portfolio-integration/` with a small card component that reads `projects.json`.
- GitHub Actions: CI (lint/test/build) and a release workflow that publishes to npm on tag.
- `CONTRIBUTING.md`, `CHANGELOG.md`, issue templates, npm metadata (keywords: mcp, claude, portfolio, github).
- Prepare `v0.1.0`: check `npm pack` contents, and prove a fresh clone → install → build → run works.
- **Do not publish or push yet.** Give me the exact commands to run, then write a 5-bullet project summary and role description I can paste into my portfolio card.

# START
Read this whole prompt, then begin **Phase 0**.

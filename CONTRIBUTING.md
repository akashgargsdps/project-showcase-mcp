# Contributing to Project Showcase MCP

Thank you for your interest in contributing!

## Development Setup

```bash
# Clone and install
git clone https://github.com/your-org/project-showcase-mcp.git
cd project-showcase-mcp
npm install

# Install Playwright browsers
npx playwright install chromium

# Run tests
npm run test

# Build
npm run build
```

## Project Structure

```
src/
├── index.ts                 # MCP server entry (stdio)
├── config/                  # Config loading & validation
├── github/                  # GitHub API layer (Octokit)
├── enrichment/              # Stack detection, summaries, live URLs
├── screenshots/             # Playwright capture + GitHub upload
├── verification/            # LLM verifier/reviser + caching
├── store/                   # In-memory project store with TTL
├── mcp/
│   ├── tools/               # 6 zod-validated MCP tools
│   ├── resources/           # showcase://projects resource
│   └── prompts/             # write_project_case_study prompt
├── cli/                     # export, verify CLI commands
└── utils/                   # Cache, logging, errors
```

## Code Style

- TypeScript strict mode
- ESLint + Prettier (run `npm run lint:fix`)
- Conventional commits
- Tests for new functionality

## Making Changes

1. Create a feature branch
2. Make your changes
3. Run `npm run lint && npm run typecheck && npm run test`
4. Submit a PR

## Testing

```bash
# Run all tests
npm run test

# Run with coverage
npm run test -- --coverage

# Watch mode
npm run test -- --watch
```

## Releasing

Releases are automated via GitHub Actions on tag push:

```bash
git tag v0.2.0
git push origin v0.2.0
```

## Reporting Issues

- Bug reports: Include reproduction steps, expected vs actual behavior
- Feature requests: Explain the use case and proposed API
- Security issues: See SECURITY.md
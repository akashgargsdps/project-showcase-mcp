# Changelog

All notable changes to this project will be documented in this format.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Added
- Initial project scaffold with MCP server (stdio transport)
- GitHub API layer with Octokit (repos, languages, README, topics)
- Enrichment pipeline: stack detection, README summarization, live URL extraction
- Screenshot capture with Playwright (desktop + mobile)
- GitHub Releases upload for screenshots
- Flexible featured project detection (`.showcase.json` + GitHub topic)
- LLM verification loop with prompt caching and disk memoization
- 6 MCP tools: `list_projects`, `get_project`, `refresh_screenshots`, `export_portfolio_json`, `verify_project`, `verification_stats`
- 1 MCP resource: `showcase://projects`
- 1 MCP prompt: `write_project_case_study`
- CLI commands: `export`, `verify`, `config`
- Config system with `.showcase.config.json` and environment variable resolution
- Webhook receiver for GitHub push/repository events
- Next.js 14+ portfolio example
- CI/CD workflows (lint, test, build, release)
- Comprehensive documentation (README, CONTRIBUTING, SECURITY)

### Changed
- N/A

### Fixed
- N/A

## [0.1.0] - 2026-12-07

### Added
- Initial release
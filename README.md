<div align="center">

# 🎨 Project Showcase MCP

**Turn Any GitHub Account Into Live, Verified, Screenshot-Ready Portfolio Data**

*An MCP server that indexes your GitHub repositories, detects tech stacks, summarizes READMEs, captures desktop & mobile screenshots with Playwright, and syncs directly to your portfolio site.*

<p>
  <img src="https://img.shields.io/badge/TypeScript-5.x-3178C6?style=for-the-badge&logo=typescript&logoColor=white" alt="TypeScript" />
  <img src="https://img.shields.io/badge/MCP-6%20Tools%20%7C%201%20Resource-00B894?style=for-the-badge" alt="MCP Server" />
  <img src="https://img.shields.io/badge/Playwright-Screenshots-2EAD33?style=for-the-badge&logo=playwright&logoColor=white" alt="Playwright" />
  <img src="https://img.shields.io/badge/License-MIT-F7DF1E?style=for-the-badge" alt="MIT License" />
</p>

[Architecture](#-architecture) • [Features](#-features) • [MCP Surface](#-mcp-tools-resources--prompts) • [Quick Start](#-quick-start) • [Configuration](#-configuration)

</div>

---

## 🧭 Architecture

```mermaid
flowchart LR
    GH["GitHub API (Octokit)"] --> Enrich["Tech Stack & README Enrichment"]
    Override[".showcase.json Overrides"] --> Enrich
    Enrich --> Verify["Optional LLM Verification (Cached)"]
    Verify --> MCP["MCP Server (6 Tools / 1 Resource / 1 Prompt)"]
    Verify --> PW["Playwright Desktop & Mobile Capture"]
    PW --> Rel["GitHub Releases Asset Hosting"]
    MCP --> Export["CLI Export → projects.json"]
    Webhook["Express Webhook Receiver"] -->|Push / Repo Event| Export
    Export --> Site["Portfolio Site (Next.js Example)"]
```

---

## ✨ Features

| Area | What It Does |
| :--- | :--- |
| **GitHub Repository Indexing** | Fetches repos, languages, READMEs, and topics via Octokit with allowlist, fork, and archive filtering. |
| **Smart Stack Detection** | Automatically infers frameworks & libraries from language stats and manifests (`package.json`, etc.). |
| **Playwright Visual Capture** | Captures desktop (`1280×800`) and mobile (`390×844`) screenshots of live deployments and uploads them to GitHub Releases. |
| **Per-Repo Overrides (`.showcase.json`)** | Drop a `.showcase.json` in any repository to customize `featured`, `summary`, `liveUrl`, `stack`, or `hideFromPortfolio`. |
| **Cached LLM Verification** | Optional multi-round verification with prompt caching and disk memoization to prevent hallucinated project claims. |
| **Webhook Auto-Sync** | Dedicated `webhook-receiver/` Express server reacts to GitHub `push` and `repository` events with signature verification. |
| **Security Hardened** | Zod input validation, path traversal guards, SSRF/private-URL blocking (`ALLOW_PRIVATE_URLS`), and stderr-only logging. |

---

## 🧰 MCP Tools, Resources & Prompts

| Type | Name | Purpose |
| :--- | :--- | :--- |
| **Tool** | `list_projects` | Filterable project list (`featured`, `topic`, `language`, `limit`) |
| **Tool** | `get_project` | Fetch structured metadata for a single project by slug |
| **Tool** | `refresh_screenshots` | Re-capture desktop/mobile Playwright screenshots for specified slugs |
| **Tool** | `export_portfolio_json` | Export complete `projects.json` for static or SSR portfolios |
| **Tool** | `verify_project` | Run LLM accuracy verification on a project entry |
| **Tool** | `verification_stats` | Inspect verification cache hit/miss and token usage stats |
| **Resource** | `showcase://projects` | Returns the full structured project array |
| **Prompt** | `write_project_case_study` | Generates a formatted Markdown case study from project data |

---

## 🚀 Quick Start

```bash
# 1. Install dependencies
npm install

# 2. Configure environment variables
cp .env.example .env
# Set GITHUB_TOKEN and GITHUB_USERNAME (plus optional ANTHROPIC_API_KEY)

# 3. Build & inspect via MCP Inspector
npm run build
npm run inspect
```

### CLI & Next.js Integration

```bash
# Export verified projects JSON for your portfolio
npm run export -- --out ./projects.json --verify

# Verify all configured projects
npm run verify -- --all --max-rounds 2

# Validate configuration
node dist/index.js config
```

> See `examples/portfolio-integration/nextjs-portfolio/` for a ready-to-run Next.js App Router consumer.

---

## ⚙️ Configuration

<details>
<summary><b>📄 <code>.showcase.config.json</code> & <code>.showcase.json</code> Override Examples</b></summary>

```json
{
  "github": {
    "username": "your-github-username",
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

Per-repository `.showcase.json`:

```json
{
  "featured": true,
  "summary": "Custom summary for portfolio card",
  "liveUrl": "https://my-project.example.com",
  "stack": ["React", "TypeScript", "Tailwind"],
  "topics": ["portfolio", "showcase"],
  "hideFromPortfolio": false
}
```

</details>

<details>
<summary><b>🔔 Webhook Receiver & Development Scripts</b></summary>

```bash
# Start GitHub push/repository webhook receiver (port 3001)
cd webhook-receiver && npm install && npm start
```

```bash
npm run dev        # Watch mode
npm run test       # Vitest suite
npm run lint       # ESLint
npm run typecheck  # TypeScript check
```

</details>

---

<div align="center">
<sub>Built with TypeScript, Octokit, Playwright & MCP SDK • MIT License</sub>
</div>

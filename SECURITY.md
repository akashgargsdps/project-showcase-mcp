# Security Policy

## Supported Versions

| Version | Supported          |
| ------- | ------------------ |
| 0.1.x   | :white_check_mark: |

## Reporting a Vulnerability

Please report security vulnerabilities privately via GitHub Security Advisories:

1. Go to the repository's Security tab
2. Click "Report a vulnerability"
3. Fill in the details

We aim to respond within 72 hours.

## Security Considerations

### Secrets Management

- **Never commit secrets**: Use `.env` files (gitignored) or environment variables
- **Token scopes**: Use minimal GitHub token scopes (`repo` for private repos, `public_repo` for public)
- **Webhook secrets**: Use `GITHUB_WEBHOOK_SECRET` for signature verification

### Input Validation

- All MCP tool inputs validated with Zod schemas
- Config validated on load with Zod
- Path traversal prevented on file outputs
- Private/localhost URLs blocked by default (override with `ALLOW_PRIVATE_URLS=true`)

### Logging

- Structured logging to stderr only
- No tokens, keys, or secrets in logs
- Request/response bodies not logged by default

### Dependencies

- Dependencies scanned via GitHub Dependabot
- `npm audit` run in CI
- Minimal dependency footprint

### Webhook Receiver

- HMAC-SHA256 signature verification
- Timing-safe comparison
- Rate limiting recommended in production (reverse proxy)

### Verification Loop

- Prompt injection mitigated via delimiters and explicit ignore instructions
- Disk memoization prevents re-processing
- Call limits enforced (`maxCallsPerRun`)

## Best Practices for Users

1. **Use a dedicated GitHub token** with minimal scopes
2. **Rotate tokens periodically**
3. **Run webhook receiver behind HTTPS** in production
4. **Monitor API usage** to detect anomalies
5. **Review exported JSON** before deploying to portfolio
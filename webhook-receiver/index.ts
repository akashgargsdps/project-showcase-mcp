import express, { Request, Response, NextFunction } from 'express';
import crypto from 'crypto';
import { loadConfig } from '../src/config/loader';
import { clearCache } from '../src/store';
import { exportProjects } from '../src/cli/export';

interface RawBodyRequest extends Request {
  rawBody?: Buffer;
}

// Type for GitHub webhook payload
interface GitHubPushPayload {
  ref: string;
  repository: {
    full_name: string;
    name: string;
    owner: { login: string };
  };
  pusher: { name: string };
  commits?: Array<{ id: string; message: string; modified?: string[]; added?: string[]; removed?: string[] }>;
}

interface GitHubRepositoryPayload {
  action: string;
  repository: {
    full_name: string;
    name: string;
    owner: { login: string };
    topics?: string[];
  };
}

const app = express();
app.use(express.json({ verify: (req: RawBodyRequest, _res, buf) => { req.rawBody = buf; } }));

// Verify GitHub webhook signature safely (constant-time, length-checked)
export function verifySignature(rawBody: Buffer | undefined, signature: string | undefined, secret: string): boolean {
  if (!signature || !rawBody || !secret) return false;

  const expected = 'sha256=' + crypto.createHmac('sha256', secret).update(rawBody).digest('hex');
  const sigBuf = Buffer.from(signature, 'utf-8');
  const expBuf = Buffer.from(expected, 'utf-8');
  if (sigBuf.length !== expBuf.length) {
    return false;
  }
  return crypto.timingSafeEqual(sigBuf, expBuf);
}

async function triggerPortfolioRefresh(): Promise<void> {
  const config = loadConfig();
  clearCache();
  await exportProjects({
    outPath: config.output.portfolioJson,
    verify: config.verification.enabled && Boolean(process.env.ANTHROPIC_API_KEY),
    maxRounds: config.verification.maxRounds,
  });
}

// Handle push events
async function handlePushEvent(payload: GitHubPushPayload): Promise<void> {
  const repoFullName = payload.repository.full_name;
  const branch = payload.ref.replace('refs/heads/', '');
  console.log(`[Webhook] Push to ${repoFullName} on branch ${branch}`);

  const config = loadConfig();
  if (config.github.allowlist.length > 0 && !config.github.allowlist.includes(payload.repository.name)) {
    console.log(`[Webhook] Repo ${repoFullName} not in allowlist, skipping`);
    return;
  }

  const relevantFiles = [
    'README.md',
    'package.json',
    '.showcase.json',
    'pnpm-lock.yaml',
    'yarn.lock',
    'requirements.txt',
    'pyproject.toml',
    'Cargo.toml',
    'go.mod',
  ];
  const commits = payload.commits || [];
  const changedFiles = commits.flatMap(c => [...(c.modified || []), ...(c.added || [])]);
  const hasRelevantChanges = changedFiles.some(f => relevantFiles.some(rf => f.endsWith(rf)));

  if (!hasRelevantChanges) {
    console.log(`[Webhook] No relevant file changes in ${repoFullName}, skipping refresh`);
    return;
  }

  console.log(`[Webhook] Relevant changes detected in ${repoFullName}, refreshing portfolio export`);
  await triggerPortfolioRefresh();
}

// Handle repository events (topics changed, etc.)
async function handleRepositoryEvent(payload: GitHubRepositoryPayload): Promise<void> {
  const repoFullName = payload.repository.full_name;
  console.log(`[Webhook] Repository event: ${payload.action} on ${repoFullName}`);

  if (payload.action === 'edited' || payload.action === 'publicized' || payload.action === 'archived') {
    await triggerPortfolioRefresh();
  }
}

// Webhook endpoint
app.post('/webhook/github', async (req: RawBodyRequest, res: Response) => {
  const event = req.headers['x-github-event'] as string;
  const deliveryId = req.headers['x-github-delivery'] as string;

  console.log(`[Webhook] Received ${event} event (delivery: ${deliveryId})`);

  const secret = process.env.GITHUB_WEBHOOK_SECRET;
  if (!secret) {
    if (process.env.ALLOW_UNVERIFIED_WEBHOOKS !== 'true') {
      console.error('[Webhook] GITHUB_WEBHOOK_SECRET not configured');
      return res.status(500).send('Webhook secret not configured');
    }
  } else {
    const signature = req.headers['x-hub-signature-256'] as string | undefined;
    if (!verifySignature(req.rawBody, signature, secret)) {
      console.warn('[Webhook] Invalid signature');
      return res.status(401).send('Invalid signature');
    }
  }

  try {
    switch (event) {
      case 'push':
        await handlePushEvent(req.body as GitHubPushPayload);
        break;
      case 'repository':
        await handleRepositoryEvent(req.body as GitHubRepositoryPayload);
        break;
      default:
        console.log(`[Webhook] Unhandled event type: ${event}`);
    }
    res.status(200).send('OK');
  } catch (err) {
    console.error('[Webhook] Error handling event:', err);
    res.status(500).send('Internal error');
  }
});

// Health check endpoint
app.get('/health', (_req: Request, res: Response) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

// Error handler
app.use((err: Error, _req: Request, res: Response, _next: NextFunction) => {
  console.error('[Webhook] Unhandled error:', err);
  res.status(500).json({ error: 'Internal server error' });
});

const PORT = process.env.PORT || 3001;

app.listen(PORT, () => {
  console.log(`[Webhook] GitHub webhook receiver listening on port ${PORT}`);
  console.log(`[Webhook] Endpoint: http://localhost:${PORT}/webhook/github`);
});

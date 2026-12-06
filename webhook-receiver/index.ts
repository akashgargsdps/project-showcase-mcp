import express, { Request, Response, NextFunction } from 'express';
import crypto from 'crypto';
import { loadConfig } from '../src/config/loader';
import type { RawBodyRequest } from 'express';

// Type for GitHub webhook payload
interface GitHubPushPayload {
  ref: string;
  repository: {
    full_name: string;
    name: string;
    owner: { login: string };
  };
  pusher: { name: string };
  commits: Array<{ id: string; message: string; modified: string[]; added: string[]; removed: string[] }>;
}

interface GitHubRepositoryPayload {
  action: string;
  repository: {
    full_name: string;
    name: string;
    owner: { login: string };
    topics: string[];
  };
}

const app = express();
app.use(express.json({ verify: (req: RawBodyRequest<Request>, _res, buf) => { req.rawBody = buf; } }));

// Verify GitHub webhook signature
function verifySignature(req: RawBodyRequest<Request>, secret: string): boolean {
  const signature = req.headers['x-hub-signature-256'] as string;
  if (!signature) return false;

  const expected = 'sha256=' + crypto.createHmac('sha256', secret).update(req.rawBody).digest('hex');
  return crypto.timingSafeEqual(Buffer.from(signature), Buffer.from(expected));
}

// Handle push events
async function handlePushEvent(payload: GitHubPushPayload): Promise<void> {
  const repoFullName = payload.repository.full_name;
  const ref = payload.ref; // e.g., "refs/heads/main"
  const branch = ref.replace('refs/heads/', '');

  console.log(`[Webhook] Push to ${repoFullName} on branch ${branch}`);

  // Check if this is a tracked repo
  const config = loadConfig();
  const isTracked = config.github.allowlist.includes(payload.repository.name);

  if (!isTracked) {
    console.log(`[Webhook] Repo ${repoFullName} not in allowlist, skipping`);
    return;
  }

  // Check if relevant files changed (README, package.json, .showcase.json, etc.)
  const relevantFiles = ['README.md', 'package.json', '.showcase.json', 'pnpm-lock.yaml', 'yarn.lock', 'requirements.txt', 'pyproject.toml', 'Cargo.toml', 'go.mod'];
  const changedFiles = payload.commits.flatMap(c => [...c.modified, ...c.added]);
  const hasRelevantChanges = changedFiles.some(f => relevantFiles.some(rf => f.endsWith(rf)));

  if (!hasRelevantChanges) {
    console.log(`[Webhook] No relevant file changes in ${repoFullName}, skipping refresh`);
    return;
  }

  console.log(`[Webhook] Relevant changes detected in ${repoFullName}, triggering refresh`);
  // In a full implementation, this would trigger the MCP server to refresh the specific project
  // For now, we just log it - the MCP server would need to be running to handle this
  // Could use a message queue, file watcher, or HTTP endpoint on the MCP server
}

// Handle repository events (topics changed, etc.)
async function handleRepositoryEvent(payload: GitHubRepositoryPayload): Promise<void> {
  const repoFullName = payload.repository.full_name;
  console.log(`[Webhook] Repository event: ${payload.action} on ${repoFullName}`);

  if (payload.action === 'edited' && payload.repository.topics) {
    const isFeatured = payload.repository.topics.includes('featured');
    console.log(`[Webhook] Featured topic ${isFeatured ? 'added' : 'removed'} on ${repoFullName}`);
    // Trigger refresh for this repo
  }
}

// Webhook endpoint
app.post('/webhook/github', async (req: RawBodyRequest<Request>, res: Response) => {
  const event = req.headers['x-github-event'] as string;
  const deliveryId = req.headers['x-github-delivery'] as string;

  console.log(`[Webhook] Received ${event} event (delivery: ${deliveryId})`);

  // Load config to get webhook secret
  let config;
  try {
    config = loadConfig();
  } catch (err) {
    console.error('[Webhook] Failed to load config:', err);
    return res.status(500).send('Config error');
  }

  const secret = process.env.GITHUB_WEBHOOK_SECRET || config.github.token;
  if (secret && !verifySignature(req, secret)) {
    console.warn('[Webhook] Invalid signature');
    return res.status(401).send('Invalid signature');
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
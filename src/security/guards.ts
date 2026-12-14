import { isIP } from 'net';
import { isAbsolute, relative, resolve } from 'path';

const SAFE_SLUG_RE = /^[a-zA-Z0-9._-]+$/;

function isPrivateIPv4(ip: string): boolean {
  const parts = ip.split('.').map(Number);
  if (parts.length !== 4 || parts.some(n => Number.isNaN(n) || n < 0 || n > 255)) {
    return true;
  }
  const [a, b] = parts;
  if (a === 10 || a === 127 || a === 0) return true;
  if (a === 169 && b === 254) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 168) return true;
  if (a === 100 && b >= 64 && b <= 127) return true;
  return false;
}

function isPrivateIPv6(ip: string): boolean {
  const normalized = ip.toLowerCase().replace(/^\[|\]$/g, '');
  if (normalized === '::1' || normalized === '::') return true;
  if (normalized.startsWith('fc') || normalized.startsWith('fd')) return true;
  if (normalized.startsWith('fe80:')) return true;
  if (normalized.startsWith('::ffff:')) {
    return isPrivateIPv4(normalized.slice(7));
  }
  return false;
}

/**
 * Validate external URL against SSRF (blocks localhost, private IPs, and non-HTTP schemes
 * unless ALLOW_PRIVATE_URLS=true).
 */
export function assertSafePublicUrl(rawUrl: string): URL {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new Error(`Invalid URL: ${rawUrl}`);
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error(`Unsupported URL protocol: ${parsed.protocol}`);
  }

  if (process.env.ALLOW_PRIVATE_URLS === 'true') {
    return parsed;
  }

  const hostname = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (
    hostname === 'localhost' ||
    hostname.endsWith('.localhost') ||
    hostname.endsWith('.local') ||
    hostname.endsWith('.internal')
  ) {
    throw new Error(`Blocked private/local hostname: ${hostname}`);
  }

  const ipVersion = isIP(hostname);
  if (ipVersion === 4 && isPrivateIPv4(hostname)) {
    throw new Error(`Blocked private IPv4 address: ${hostname}`);
  }
  if (ipVersion === 6 && isPrivateIPv6(hostname)) {
    throw new Error(`Blocked private IPv6 address: ${hostname}`);
  }

  return parsed;
}

/**
 * Resolve an output file path and block traversal outside baseDir
 * unless ALLOW_EXTERNAL_OUTPUT=true.
 */
export function resolveSafeOutputPath(outPath: string, baseDir: string = process.cwd()): string {
  const resolvedBase = resolve(baseDir);
  const resolvedTarget = resolve(resolvedBase, outPath);

  if (process.env.ALLOW_EXTERNAL_OUTPUT === 'true') {
    return resolvedTarget;
  }

  const rel = relative(resolvedBase, resolvedTarget);
  if (rel.startsWith('..') || rel === '' || isAbsolute(rel)) {
    throw new Error(`Output path escapes workspace directory: ${outPath}`);
  }
  return resolvedTarget;
}

/**
 * Validate a project slug for safe filename usage.
 */
export function assertSafeSlug(slug: string): string {
  if (!SAFE_SLUG_RE.test(slug) || slug === '.' || slug === '..') {
    throw new Error(`Unsafe project slug: ${slug}`);
  }
  return slug;
}

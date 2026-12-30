import { NextRequest } from 'next/server';

export const ALLOWED_USER_ROLES = ['FYP_MEMBER', 'SUPERVISOR', 'ADMIN', 'FYP_HEAD'] as const;

/**
 * Extracts client IP preferring Vercel/proxy-managed headers (`x-real-ip`)
 * over spoofable client-supplied `x-forwarded-for` prefixes.
 */
export function getClientIp(req: NextRequest): string {
  const realIp = req.headers.get('x-real-ip')?.trim();
  if (realIp) return realIp;

  const cfIp = req.headers.get('cf-connecting-ip')?.trim();
  if (cfIp) return cfIp;

  const xff = req.headers.get('x-forwarded-for');
  if (xff) {
    const parts = xff.split(',').map((s) => s.trim()).filter(Boolean);
    if (parts.length > 0) return parts[parts.length - 1];
  }
  return 'local';
}

/**
 * Strictly validates that a URL uses http:// or https:// (blocks javascript:, data:, vbscript:, etc.).
 */
export function isSafeHttpUrl(raw: string): boolean {
  try {
    const parsed = new URL(raw.trim());
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

/**
 * Validates and normalizes a repository relative file path for web commits.
 * Blocks path traversal (..), absolute paths, .git/, and .github/ workflow injection.
 */
export function validateCommitFilePath(rawPath: string): string | null {
  const cleaned = String(rawPath || '')
    .trim()
    .replace(/\\/g, '/')
    .replace(/^\.\//, '');

  if (!cleaned || cleaned.length > 200) return null;
  if (cleaned.startsWith('/') || cleaned.endsWith('/')) return null;
  if (cleaned.includes('..') || cleaned.includes('//')) return null;
  if (!/^[a-zA-Z0-9._/-]+$/.test(cleaned)) return null;

  const lower = cleaned.toLowerCase();
  if (
    lower === '.git' ||
    lower.startsWith('.git/') ||
    lower === '.github' ||
    lower.startsWith('.github/') ||
    lower.includes('/.git/') ||
    lower.includes('/.github/')
  ) {
    return null;
  }

  return cleaned;
}

export const MAX_COMMIT_CONTENT_BYTES = 200 * 1024; // 200 KB

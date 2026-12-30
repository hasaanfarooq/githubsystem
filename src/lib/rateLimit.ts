import { prisma } from '@/lib/prisma';

const fallbackBuckets = new Map<string, { count: number; resetAt: number }>();

/**
 * Persistent PostgreSQL-backed rate limiter for Vercel serverless instances,
 * with an in-memory fallback if the database is temporarily unavailable.
 */
export async function checkRateLimit(key: string, limit = 10, windowMs = 60_000): Promise<boolean> {
  const now = Date.now();
  const nextReset = new Date(now + windowMs);

  try {
    const existing = await prisma.rateLimitBucket.findUnique({ where: { key } });

    if (!existing || existing.resetAt.getTime() <= now) {
      await prisma.rateLimitBucket.upsert({
        where: { key },
        create: { key, count: 1, resetAt: nextReset },
        update: { count: 1, resetAt: nextReset },
      });
      return true;
    }

    if (existing.count >= limit) {
      return false;
    }

    await prisma.rateLimitBucket.update({
      where: { key },
      data: { count: { increment: 1 } },
    });
    return true;
  } catch {
    // Fallback to in-memory limiter if DB call fails
    const entry = fallbackBuckets.get(key);
    if (!entry || entry.resetAt <= now) {
      fallbackBuckets.set(key, { count: 1, resetAt: now + windowMs });
      return true;
    }
    if (entry.count >= limit) return false;
    entry.count += 1;
    return true;
  }
}

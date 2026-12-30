import jwt from 'jsonwebtoken';
import bcrypt from 'bcryptjs';
import { NextRequest } from 'next/server';
import { prisma } from '@/lib/prisma';

function getJwtSecret(): string {
  const secret = process.env.JWT_SECRET;
  if (!secret) {
    throw new Error('FATAL: JWT_SECRET environment variable is not set.');
  }
  return secret;
}

export interface TokenPayload {
  userId: string;
  email: string;
  name: string;
  role: 'FYP_MEMBER' | 'SUPERVISOR' | 'UNI_HEAD' | 'ADMIN' | 'FYP_HEAD' | 'PANEL_MEMBER';
}

export const ADMIN_ROLES = ['UNI_HEAD', 'FYP_HEAD', 'ADMIN'] as const;
export const STAFF_ROLES = ['SUPERVISOR', 'UNI_HEAD', 'FYP_HEAD', 'ADMIN'] as const;

export function isAdminRole(role?: string | null): boolean {
  return !!role && (ADMIN_ROLES as readonly string[]).includes(role);
}

export function isStaffRole(role?: string | null): boolean {
  return !!role && (STAFF_ROLES as readonly string[]).includes(role);
}

export async function hashPassword(password: string): Promise<string> {
  const salt = await bcrypt.genSalt(10);
  return bcrypt.hash(password, salt);
}

export async function comparePassword(password: string, hash: string): Promise<boolean> {
  return bcrypt.compare(password, hash);
}

export function signToken(payload: TokenPayload): string {
  return jwt.sign(payload, getJwtSecret(), { expiresIn: '24h' });
}

export function verifyToken(token: string): TokenPayload | null {
  try {
    return jwt.verify(token, getJwtSecret()) as TokenPayload;
  } catch {
    return null;
  }
}

export function getSessionFromRequest(req: NextRequest): TokenPayload | null {
  const authHeader = req.headers.get('authorization');
  let token = '';

  if (authHeader && authHeader.startsWith('Bearer ')) {
    token = authHeader.substring(7);
  } else {
    const cookie = req.cookies.get('fyp_token');
    if (cookie) {
      token = cookie.value;
    }
  }

  if (!token) return null;
  return verifyToken(token);
}

/**
 * Verifies the JWT signature AND confirms the user still exists in PostgreSQL
 * with their live role (revokes deleted or demoted accounts immediately).
 */
export async function getVerifiedSession(req: NextRequest): Promise<TokenPayload | null> {
  const payload = getSessionFromRequest(req);
  if (!payload) return null;

  try {
    const user = await prisma.user.findUnique({
      where: { id: payload.userId },
      select: { id: true, email: true, name: true, role: true },
    });
    if (!user) return null;

    return {
      userId: user.id,
      email: user.email,
      name: user.name,
      role: user.role,
    };
  } catch {
    return null;
  }
}

import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { hashPassword, signToken } from '@/lib/auth';
import { checkRateLimit } from '@/lib/rateLimit';
import { getClientIp } from '@/lib/security';

// POST: Self-registration for Students (FYP_MEMBER)
export async function POST(req: NextRequest) {
  try {
    const ip = getClientIp(req);
    if (!(await checkRateLimit(`register:${ip}`, 5, 60_000))) {
      return NextResponse.json({ error: 'Too many registration attempts. Please try again in 1 minute.' }, { status: 429 });
    }

    const { name, email, password, rollNumber, githubUsername, session } = await req.json();

    if (!name || !email || !password || !githubUsername?.trim()) {
      return NextResponse.json({ error: 'Name, email, GitHub username, and password are required' }, { status: 400 });
    }

    if (password.length < 8) {
      return NextResponse.json({ error: 'Password must be at least 8 characters long' }, { status: 400 });
    }

    const cleanEmail = email.toLowerCase().trim();
    const existing = await prisma.user.findUnique({ where: { email: cleanEmail } });
    if (existing) {
      return NextResponse.json({ error: 'Unable to complete registration with the provided details' }, { status: 400 });
    }

    const passwordHash = await hashPassword(password);
    const user = await prisma.user.create({
      data: {
        name: name.trim(),
        email: cleanEmail,
        rollNumber: rollNumber ? rollNumber.trim() : null,
        githubUsername: githubUsername ? githubUsername.trim() : null,
        session: session || 'Fall 2026',
        passwordHash,
        role: 'FYP_MEMBER',
      },
    });

    const token = signToken({
      userId: user.id,
      email: user.email,
      name: user.name,
      role: user.role,
    });

    const response = NextResponse.json({
      message: 'Student account created successfully!',
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
      },
    });

    response.cookies.set('fyp_token', token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      path: '/',
      maxAge: 24 * 60 * 60,
    });

    return response;
  } catch (error: any) {
    console.error('Register error:', error);
    return NextResponse.json({ error: 'Failed to register student account' }, { status: 500 });
  }
}

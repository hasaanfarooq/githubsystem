import { NextRequest, NextResponse } from 'next/server';
import { getVerifiedSession, hashPassword, isAdminRole } from '@/lib/auth';
import { ALLOWED_USER_ROLES } from '@/lib/security';
import { prisma } from '@/lib/prisma';

const SAFE_USER_SELECT = {
  id: true,
  name: true,
  email: true,
  rollNumber: true,
  githubUsername: true,
  session: true,
  role: true,
  supervisorId: true,
  groupId: true,
  supervisor: { select: { id: true, name: true } },
  group: {
    select: {
      id: true,
      name: true,
      repository: { select: { id: true, name: true, fullName: true } },
    },
  },
  createdAt: true,
} as const;

// GET users (scoped by role; students only receive minimal supervisor list for allocation dropdown)
export async function GET(req: NextRequest) {
  const session = await getVerifiedSession(req);
  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  if (session.role === 'FYP_MEMBER') {
    const supervisors = await prisma.user.findMany({
      where: { role: 'SUPERVISOR' },
      select: { id: true, name: true, email: true, role: true },
      orderBy: { name: 'asc' },
    });
    return NextResponse.json({ users: supervisors });
  }

  if (session.role === 'PANEL_MEMBER') {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  const where =
    session.role === 'SUPERVISOR'
      ? { role: { in: ['FYP_MEMBER', 'SUPERVISOR'] as any } }
      : undefined;

  const users = await prisma.user.findMany({
    where,
    select: SAFE_USER_SELECT,
    orderBy: { createdAt: 'desc' },
  });

  return NextResponse.json({ users });
}

// POST create user (FYP Head / Admin only)
export async function POST(req: NextRequest) {
  const session = await getVerifiedSession(req);
  if (!session || !isAdminRole(session.role)) {
    return NextResponse.json({ error: 'Only FYP Head or Admin can register new users' }, { status: 403 });
  }

  try {
    const { name, email, rollNumber, githubUsername, password, role, supervisorId } = await req.json();

    if (!name || !email || !password || !role) {
      return NextResponse.json({ error: 'Name, email, password, and role are required' }, { status: 400 });
    }

    if (!(ALLOWED_USER_ROLES as readonly string[]).includes(role)) {
      return NextResponse.json({ error: 'Invalid role selected' }, { status: 400 });
    }

    if (String(password).length < 8) {
      return NextResponse.json({ error: 'Password must be at least 8 characters long' }, { status: 400 });
    }

    const cleanEmail = String(email).toLowerCase().trim();
    const existing = await prisma.user.findUnique({
      where: { email: cleanEmail },
    });

    if (existing) {
      return NextResponse.json({ error: 'User with this email already exists' }, { status: 400 });
    }

    const passwordHash = await hashPassword(String(password));
    const newUser = await prisma.user.create({
      data: {
        name: String(name).trim().slice(0, 120),
        email: cleanEmail,
        rollNumber: rollNumber ? String(rollNumber).trim().slice(0, 40) : null,
        githubUsername: githubUsername ? String(githubUsername).trim().replace(/^@+/, '').slice(0, 39) : null,
        passwordHash,
        role,
        supervisorId: role === 'FYP_MEMBER' && supervisorId ? supervisorId : null,
      },
      select: { id: true, name: true, email: true, role: true },
    });

    return NextResponse.json({
      message: `${role} account created successfully!`,
      user: newUser,
    });
  } catch (error: any) {
    console.error('Create user error:', error);
    return NextResponse.json({ error: 'Failed to create user' }, { status: 500 });
  }
}

// PATCH update user (FYP Head / Admin only; never exposes passwordHash)
export async function PATCH(req: NextRequest) {
  const session = await getVerifiedSession(req);
  if (!session || !isAdminRole(session.role)) {
    return NextResponse.json({ error: 'Only FYP Head or Admin can update accounts' }, { status: 403 });
  }

  try {
    const { userId, githubUsername, role } = await req.json();
    if (!userId) {
      return NextResponse.json({ error: 'userId is required' }, { status: 400 });
    }

    if (role !== undefined) {
      if (!(ALLOWED_USER_ROLES as readonly string[]).includes(role)) {
        return NextResponse.json({ error: 'Invalid role' }, { status: 400 });
      }
      if (userId === session.userId) {
        return NextResponse.json({ error: 'You cannot change your own admin role' }, { status: 400 });
      }
    }

    const updated = await prisma.user.update({
      where: { id: userId },
      data: {
        ...(githubUsername !== undefined
          ? { githubUsername: githubUsername ? String(githubUsername).trim().replace(/^@+/, '').slice(0, 39) : null }
          : {}),
        ...(role ? { role } : {}),
      },
      select: SAFE_USER_SELECT,
    });

    return NextResponse.json({ message: 'User updated successfully', user: updated });
  } catch (error: any) {
    console.error('Update user error:', error);
    return NextResponse.json({ error: 'Failed to update user' }, { status: 500 });
  }
}

// PUT: Mass delete selected users (FYP Head / Admin only)
export async function PUT(req: NextRequest) {
  const session = await getVerifiedSession(req);
  if (!session || !isAdminRole(session.role)) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  try {
    const { userIds } = await req.json();
    if (!Array.isArray(userIds) || userIds.length === 0) {
      return NextResponse.json({ error: 'No users selected' }, { status: 400 });
    }

    const safeIds = userIds.filter((id: string) => id !== session.userId);
    const result = await prisma.user.deleteMany({
      where: { id: { in: safeIds } },
    });

    return NextResponse.json({ message: `Deleted ${result.count} user account(s) successfully!` });
  } catch (error: any) {
    console.error('Mass delete users error:', error);
    return NextResponse.json({ error: 'Failed to mass delete users' }, { status: 500 });
  }
}

// DELETE user (FYP Head / Admin only)
export async function DELETE(req: NextRequest) {
  const session = await getVerifiedSession(req);
  if (!session || !isAdminRole(session.role)) {
    return NextResponse.json({ error: 'Only FYP Head or Admin can delete accounts' }, { status: 403 });
  }

  try {
    const { searchParams } = new URL(req.url);
    const userId = searchParams.get('id');

    if (!userId) {
      return NextResponse.json({ error: 'User ID is required' }, { status: 400 });
    }

    if (userId === session.userId) {
      return NextResponse.json({ error: 'You cannot delete your own admin account' }, { status: 400 });
    }

    await prisma.user.delete({
      where: { id: userId },
    });

    return NextResponse.json({ message: 'User account deleted successfully' });
  } catch (error: any) {
    console.error('Delete user error:', error);
    return NextResponse.json({ error: 'Failed to delete user' }, { status: 500 });
  }
}

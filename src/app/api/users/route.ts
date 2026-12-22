import { NextRequest, NextResponse } from 'next/server';
import { getSessionFromRequest } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { hashPassword } from '@/lib/auth';

// GET all users (accessible by UNI_HEAD and SUPERVISOR)
export async function GET(req: NextRequest) {
  const session = getSessionFromRequest(req);
  if (!session || !['UNI_HEAD', 'FYP_HEAD', 'ADMIN', 'SUPERVISOR'].includes(session.role)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const users = await prisma.user.findMany({
    select: {
      id: true,
      name: true,
      email: true,
      rollNumber: true,
      githubUsername: true,
      role: true,
      supervisorId: true,
      supervisor: {
        select: {
          id: true,
          name: true,
        },
      },
      group: {
        select: {
          id: true,
          name: true,
          repository: {
            select: {
              id: true,
              name: true,
              fullName: true,
            },
          },
        },
      },
      createdAt: true,
    },
    orderBy: { createdAt: 'desc' },
  });

  return NextResponse.json({ users });
}

// POST create user (UNI_HEAD only)
export async function POST(req: NextRequest) {
  const session = getSessionFromRequest(req);
  if (!session || !['UNI_HEAD', 'FYP_HEAD', 'ADMIN'].includes(session.role)) {
    return NextResponse.json({ error: 'Only University Head can register new users' }, { status: 403 });
  }

  try {
    const { name, email, rollNumber, githubUsername, password, role, supervisorId } = await req.json();

    if (!name || !email || !password || !role) {
      return NextResponse.json({ error: 'Name, email, password, and role are required' }, { status: 400 });
    }

    const cleanEmail = email.toLowerCase().trim();
    const existing = await prisma.user.findUnique({
      where: { email: cleanEmail },
    });

    if (existing) {
      return NextResponse.json({ error: 'User with this email already exists' }, { status: 400 });
    }

    const passwordHash = await hashPassword(password);
    const newUser = await prisma.user.create({
      data: {
        name,
        email: cleanEmail,
        rollNumber: rollNumber ? rollNumber.trim() : null,
        githubUsername: githubUsername ? githubUsername.trim() : null,
        passwordHash,
        role,
        supervisorId: role === 'FYP_MEMBER' && supervisorId ? supervisorId : null,
      },
    });

    return NextResponse.json({
      message: `${role} account created successfully!`,
      user: {
        id: newUser.id,
        name: newUser.name,
        email: newUser.email,
        role: newUser.role,
      },
    });
  } catch (error: any) {
    console.error('Create user error:', error);
    return NextResponse.json({ error: 'Failed to create user' }, { status: 500 });
  }
}

// PATCH update user (UNI_HEAD only)
export async function PATCH(req: NextRequest) {
  const session = getSessionFromRequest(req);
  if (!session || !['UNI_HEAD', 'FYP_HEAD', 'ADMIN'].includes(session.role)) {
    return NextResponse.json({ error: 'Only University Head can update accounts' }, { status: 403 });
  }

  try {
    const { userId, githubUsername, role } = await req.json();
    if (!userId) {
      return NextResponse.json({ error: 'userId is required' }, { status: 400 });
    }

    const updated = await prisma.user.update({
      where: { id: userId },
      data: {
        ...(githubUsername !== undefined ? { githubUsername: githubUsername ? githubUsername.trim() : null } : {}),
        ...(role ? { role } : {}),
      },
    });

    return NextResponse.json({ message: 'User updated successfully', user: updated });
  } catch (error: any) {
    console.error('Update user error:', error);
    return NextResponse.json({ error: 'Failed to update user' }, { status: 500 });
  }
}

// PUT: Mass delete selected users (UNI_HEAD / FYP_HEAD / ADMIN only)
export async function PUT(req: NextRequest) {
  const session = getSessionFromRequest(req);
  if (!session || !['UNI_HEAD', 'FYP_HEAD', 'ADMIN'].includes(session.role)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 403 });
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

// DELETE user (UNI_HEAD only)
export async function DELETE(req: NextRequest) {
  const session = getSessionFromRequest(req);
  if (!session || !['UNI_HEAD', 'FYP_HEAD', 'ADMIN'].includes(session.role)) {
    return NextResponse.json({ error: 'Only University Head can delete accounts' }, { status: 403 });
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

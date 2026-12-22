import { NextRequest, NextResponse } from 'next/server';
import { getSessionFromRequest } from '@/lib/auth';
import { prisma } from '@/lib/prisma';

export async function GET(req: NextRequest) {
  try {
    const session = getSessionFromRequest(req);
    if (!session) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const user = await prisma.user.findUnique({
      where: { id: session.userId },
      select: {
        id: true,
        name: true,
        email: true,
        rollNumber: true,
        githubUsername: true,
        role: true,
        supervisorId: true,
        groupId: true,
        group: {
          include: {
            leader: { select: { id: true, name: true, email: true } },
            members: { select: { id: true, name: true, email: true, rollNumber: true } },
            repository: true,
          },
        },
      },
    });

    if (!user) {
      return NextResponse.json({ error: 'User not found' }, { status: 404 });
    }

    // Safely serialize BigInt if present on repository
    const safeUser = {
      ...user,
      group: user.group
        ? {
            ...user.group,
            repository: user.group.repository
              ? {
                  ...user.group.repository,
                  githubRepoId: user.group.repository.githubRepoId
                    ? user.group.repository.githubRepoId.toString()
                    : null,
                }
              : null,
          }
        : null,
    };

    return NextResponse.json({ user: safeUser });
  } catch (err: any) {
    console.error('Error in /api/auth/me:', err);
    return NextResponse.json({ error: err?.message || 'Server error' }, { status: 500 });
  }
}

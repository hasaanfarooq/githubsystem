import { NextRequest, NextResponse } from 'next/server';
import { getVerifiedSession, isStaffRole } from '@/lib/auth';
import { prisma } from '@/lib/prisma';

// GET: Fetch commit feedbacks for a repository
export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await getVerifiedSession(req);
  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const { id } = await params;

  try {
    const repo = await prisma.repository.findUnique({
      where: { id },
      include: { group: { include: { members: { select: { id: true, supervisorId: true } } } } },
    });
    if (!repo) {
      return NextResponse.json({ error: 'Repository not found' }, { status: 404 });
    }
    if (session.role === 'FYP_MEMBER' && !repo.group.members.some((m) => m.id === session.userId)) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }
    if (session.role === 'SUPERVISOR' && !repo.group.members.some((m) => m.supervisorId === session.userId)) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    const feedbacks = await prisma.commitFeedback.findMany({
      where: { repositoryId: id },
      include: {
        author: {
          select: { id: true, name: true, role: true },
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    return NextResponse.json({ feedbacks });
  } catch (error: any) {
    console.error('Fetch feedback error:', error);
    return NextResponse.json({ error: 'Failed to fetch feedbacks' }, { status: 500 });
  }
}

// POST: Add review remarks/feedback on a commit
export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await getVerifiedSession(req);
  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  // Only Supervisor, FYP Head, or Admin can leave review remarks
  if (!isStaffRole(session.role)) {
    return NextResponse.json({ error: 'Only Supervisors, FYP Head, and Admin can leave commit reviews' }, { status: 403 });
  }

  const { id } = await params;

  try {
    if (session.role === 'SUPERVISOR') {
      const repo = await prisma.repository.findUnique({
        where: { id },
        include: { group: { include: { members: { select: { supervisorId: true } } } } },
      });
      if (!repo || !repo.group.members.some((m) => m.supervisorId === session.userId)) {
        return NextResponse.json({ error: 'Forbidden: You do not supervise this repository' }, { status: 403 });
      }
    }

    const { commitSha, commitMsg, remarks, status } = await req.json();

    if (!commitSha || !remarks) {
      return NextResponse.json({ error: 'Commit SHA and remarks are required' }, { status: 400 });
    }

    const feedback = await prisma.commitFeedback.create({
      data: {
        commitSha,
        commitMsg: commitMsg || '',
        remarks,
        status: status || 'APPROVED',
        repositoryId: id,
        authorId: session.userId,
      },
      include: {
        author: {
          select: { id: true, name: true, role: true },
        },
      },
    });

    return NextResponse.json({ message: 'Feedback submitted successfully', feedback });
  } catch (error: any) {
    console.error('Create feedback error:', error);
    return NextResponse.json({ error: 'Failed to save feedback' }, { status: 500 });
  }
}

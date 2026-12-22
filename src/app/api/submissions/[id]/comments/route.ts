import { NextRequest, NextResponse } from 'next/server';
import { getSessionFromRequest } from '@/lib/auth';
import { prisma } from '@/lib/prisma';

// POST: Add a PR-style review comment to a phase submission
export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = getSessionFromRequest(req);
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const { id } = await params;

  try {
    const { body } = await req.json();
    if (!body?.trim()) {
      return NextResponse.json({ error: 'Comment body is required' }, { status: 400 });
    }

    const submission = await prisma.phaseSubmission.findUnique({
      where: { id },
      include: { group: { include: { members: { select: { id: true, supervisorId: true } } } } },
    });
    if (!submission) {
      return NextResponse.json({ error: 'Submission not found' }, { status: 404 });
    }
    if (session.role === 'FYP_MEMBER' && !submission.group.members.some((m) => m.id === session.userId)) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }
    if (session.role === 'SUPERVISOR' && !submission.group.members.some((m) => m.supervisorId === session.userId)) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    const comment = await prisma.submissionComment.create({
      data: {
        body: body.trim(),
        submissionId: id,
        authorId: session.userId,
      },
      include: {
        author: { select: { id: true, name: true, role: true } },
      },
    });

    return NextResponse.json({ message: 'Comment added', comment });
  } catch (error) {
    console.error('POST /api/submissions/[id]/comments error:', error);
    return NextResponse.json({ error: 'Failed to add comment' }, { status: 500 });
  }
}

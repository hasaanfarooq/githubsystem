import { NextRequest, NextResponse } from 'next/server';
import { getSessionFromRequest } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { getRepoCommits, commitFileDirectly } from '@/lib/github';

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = getSessionFromRequest(req);
  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const { id } = await params;
  const repo = await prisma.repository.findUnique({
    where: { id },
    include: {
      group: {
        include: { members: true },
      },
    },
  });

  if (!repo) {
    return NextResponse.json({ error: 'Repository not found' }, { status: 404 });
  }

  // Security: If FYP Member, verify they are in this group
  if (session.role === 'FYP_MEMBER') {
    const isMember = repo.group.members.some((m) => m.id === session.userId);
    if (!isMember) {
      return NextResponse.json({ error: 'Access Denied: You are not a member of this FYP project' }, { status: 403 });
    }
  }

  const [owner, repoName] = repo.fullName.split('/');
  const commits = await getRepoCommits(owner, repoName);

  return NextResponse.json({ commits, isLocked: repo.isLocked });
}

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = getSessionFromRequest(req);
  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const { id } = await params;
  const repo = await prisma.repository.findUnique({
    where: { id },
    include: {
      group: {
        include: { members: true },
      },
    },
  });

  if (!repo) {
    return NextResponse.json({ error: 'Repository not found' }, { status: 404 });
  }

  // Check code freeze lock
  if (repo.isLocked && session.role === 'FYP_MEMBER') {
    return NextResponse.json(
      { error: 'Repository is FROZEN/LOCKED for milestone evaluation. No further pushes are permitted.' },
      { status: 403 }
    );
  }

  if (session.role === 'FYP_MEMBER') {
    const isMember = repo.group.members.some((m) => m.id === session.userId);
    if (!isMember) {
      return NextResponse.json({ error: 'Access Denied: You are not a member of this FYP project' }, { status: 403 });
    }
  }

  try {
    const body = await req.json();
    const { filePath, commitMessage, content, sha } = body;

    if (!filePath || !commitMessage) {
      return NextResponse.json({ error: 'File path and commit message are required' }, { status: 400 });
    }

    const [owner, repoName] = repo.fullName.split('/');
    const result = await commitFileDirectly(
      owner,
      repoName,
      filePath,
      `[${session.name}] ${commitMessage}`,
      content || '',
      sha
    );

    return NextResponse.json({
      message: 'Code committed & pushed successfully to GitHub by group member!',
      commit: result.commit,
    });
  } catch (error: any) {
    console.error('Commit push error:', error);
    return NextResponse.json({ error: error?.message || 'Failed to push commit' }, { status: 500 });
  }
}

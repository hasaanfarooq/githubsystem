import { NextRequest, NextResponse } from 'next/server';
import { getVerifiedSession, isAdminRole } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { getRepoCommits, commitFileDirectly } from '@/lib/github';
import { checkRateLimit } from '@/lib/rateLimit';
import { MAX_COMMIT_CONTENT_BYTES, validateCommitFilePath } from '@/lib/security';

function canAccessRepo(
  session: { userId: string; role: string },
  members: Array<{ id: string; supervisorId: string | null }>
): boolean {
  if (isAdminRole(session.role)) return true;
  if (session.role === 'FYP_MEMBER') return members.some((m) => m.id === session.userId);
  if (session.role === 'SUPERVISOR') return members.some((m) => m.supervisorId === session.userId);
  return false;
}

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await getVerifiedSession(req);
  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const { id } = await params;
  const repo = await prisma.repository.findUnique({
    where: { id },
    include: {
      group: {
        include: { members: { select: { id: true, supervisorId: true } } },
      },
    },
  });

  if (!repo) {
    return NextResponse.json({ error: 'Repository not found' }, { status: 404 });
  }

  if (!canAccessRepo(session, repo.group.members)) {
    return NextResponse.json({ error: 'Access Denied: You do not have permission to view this repository' }, { status: 403 });
  }

  const [owner, repoName] = repo.fullName.split('/');
  const commits = await getRepoCommits(owner, repoName);

  return NextResponse.json({ commits, isLocked: repo.isLocked });
}

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await getVerifiedSession(req);
  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  if (!(await checkRateLimit(`commit:${session.userId}`, 20, 60_000))) {
    return NextResponse.json({ error: 'Too many commits in a short time. Please wait a minute.' }, { status: 429 });
  }

  const { id } = await params;
  const repo = await prisma.repository.findUnique({
    where: { id },
    include: {
      group: {
        include: { members: { select: { id: true, supervisorId: true } } },
      },
    },
  });

  if (!repo) {
    return NextResponse.json({ error: 'Repository not found' }, { status: 404 });
  }

  if (!canAccessRepo(session, repo.group.members)) {
    return NextResponse.json({ error: 'Access Denied: You do not have permission to push to this repository' }, { status: 403 });
  }

  // Enforce code freeze lock for everyone except FYP Head / Admin
  if (repo.isLocked && !isAdminRole(session.role)) {
    return NextResponse.json(
      { error: 'Repository is FROZEN/LOCKED for milestone evaluation. No further pushes are permitted.' },
      { status: 403 }
    );
  }

  try {
    const body = await req.json();
    const { filePath, commitMessage, content, sha } = body;

    const safePath = validateCommitFilePath(filePath);
    if (!safePath) {
      return NextResponse.json(
        { error: 'Invalid file path. Paths cannot be empty, traverse directories (..), or modify .git/.github files.' },
        { status: 400 }
      );
    }

    const cleanMsg = String(commitMessage || '').trim().slice(0, 200);
    if (!cleanMsg) {
      return NextResponse.json({ error: 'Commit message is required' }, { status: 400 });
    }

    const textContent = String(content || '');
    if (Buffer.byteLength(textContent, 'utf8') > MAX_COMMIT_CONTENT_BYTES) {
      return NextResponse.json({ error: 'File content exceeds the 200 KB web editor limit.' }, { status: 413 });
    }

    const [owner, repoName] = repo.fullName.split('/');
    const result = await commitFileDirectly(
      owner,
      repoName,
      safePath,
      `[${session.name}] ${cleanMsg}`,
      textContent,
      typeof sha === 'string' && /^[a-f0-9]{40}$/i.test(sha) ? sha : undefined
    );

    return NextResponse.json({
      message: 'Code committed & pushed successfully to GitHub by group member!',
      commit: result.commit,
    });
  } catch (error: any) {
    console.error('Commit push error:', error);
    return NextResponse.json({ error: 'Failed to push commit to GitHub' }, { status: 500 });
  }
}

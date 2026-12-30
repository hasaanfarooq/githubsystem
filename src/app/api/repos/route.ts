import { NextRequest, NextResponse } from 'next/server';
import { getVerifiedSession } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { createGitHubRepo, getAuthenticatedUser } from '@/lib/github';
import { checkRateLimit } from '@/lib/rateLimit';

export async function GET(req: NextRequest) {
  const session = await getVerifiedSession(req);
  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    let repos: any[] = [];

    if (session.role === 'FYP_MEMBER') {
      const user = await prisma.user.findUnique({
        where: { id: session.userId },
        include: {
          group: {
            include: { repository: true },
          },
        },
      });

      if (user?.group?.repository) {
        repos = [user.group.repository];
      }
    } else if (session.role === 'PANEL_MEMBER') {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    } else {
      const where =
        session.role === 'SUPERVISOR'
          ? { group: { members: { some: { supervisorId: session.userId } } } }
          : undefined;

      repos = await prisma.repository.findMany({
        where,
        include: {
          group: {
            include: {
              leader: { select: { id: true, name: true, email: true } },
              members: { select: { id: true, name: true, email: true } },
            },
          },
        },
      });
    }

    const safeRepos = repos.map((r) => ({
      ...r,
      githubRepoId: r.githubRepoId ? r.githubRepoId.toString() : null,
    }));

    return NextResponse.json({ repos: safeRepos });
  } catch (error: any) {
    console.error('Fetch repos error:', error);
    return NextResponse.json({ error: 'Failed to fetch repositories' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  const session = await getVerifiedSession(req);
  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  if (session.role === 'PANEL_MEMBER') {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  if (!(await checkRateLimit(`create-repo:${session.userId}`, 5, 60 * 60_000))) {
    return NextResponse.json({ error: 'Rate limit exceeded. Try again later.' }, { status: 429 });
  }

  try {
    const user = await prisma.user.findUnique({
      where: { id: session.userId },
      include: {
        group: {
          include: { repository: true },
        },
      },
    });

    if (user?.group?.repository) {
      return NextResponse.json(
        { error: 'Limit reached: Your FYP group already has an official repository created.' },
        { status: 400 }
      );
    }

    const body = await req.json();
    let repoName = String(body.repoName || '').trim();
    const groupName = String(body.groupName || `${session.name}'s FYP Team`).trim().slice(0, 120);

    if (!repoName) {
      return NextResponse.json({ error: 'Repository name is required' }, { status: 400 });
    }

    repoName = repoName.replace(/[^a-zA-Z0-9-_]/g, '-').toLowerCase().slice(0, 60);
    const cleanUserName = session.name.replace(/[^a-zA-Z0-9]/g, '').toLowerCase().slice(0, 24);
    const fullRepoName = `fyp-${cleanUserName}-${repoName}`;

    await getAuthenticatedUser();
    const ghRepo = await createGitHubRepo(fullRepoName, true);

    let targetGroupId = user?.groupId;
    if (!targetGroupId) {
      const createdGroup = await prisma.fypGroup.create({
        data: {
          name: groupName,
          leaderId: session.userId,
          members: {
            connect: { id: session.userId },
          },
        },
      });
      targetGroupId = createdGroup.id;
    }

    const savedRepo = await prisma.repository.create({
      data: {
        name: ghRepo.name,
        fullName: ghRepo.full_name,
        githubRepoId: BigInt(ghRepo.id),
        htmlUrl: ghRepo.html_url,
        cloneUrl: ghRepo.clone_url,
        description: ghRepo.description || 'FYP Team Repository',
        isPrivate: ghRepo.private,
        groupId: targetGroupId,
      },
    });

    return NextResponse.json({
      message: 'Group repository created successfully on GitHub!',
      repo: {
        ...savedRepo,
        githubRepoId: savedRepo.githubRepoId ? savedRepo.githubRepoId.toString() : null,
      },
    });
  } catch (error: any) {
    console.error('Create repo error:', error);
    return NextResponse.json({ error: 'Failed to create repository on GitHub' }, { status: 500 });
  }
}

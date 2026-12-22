import { NextRequest, NextResponse } from 'next/server';
import { getSessionFromRequest } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { createGitHubRepo, getAuthenticatedUser } from '@/lib/github';

function sanitizeGroup(group: any) {
  if (!group) return null;
  return {
    ...group,
    repository: group.repository
      ? {
          ...group.repository,
          githubRepoId: group.repository.githubRepoId
            ? group.repository.githubRepoId.toString()
            : null,
        }
      : null,
  };
}

// GET: Fetch the current user's group or all groups for supervisor/admin
export async function GET(req: NextRequest) {
  const session = getSessionFromRequest(req);
  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    if (session.role === 'FYP_MEMBER') {
      const user = await prisma.user.findUnique({
        where: { id: session.userId },
        include: {
          group: {
            include: {
              leader: { select: { id: true, name: true, email: true } },
              members: { select: { id: true, name: true, email: true, rollNumber: true } },
              repository: true,
              grades: {
                include: {
                  milestone: true,
                  supervisor: { select: { name: true } },
                },
              },
            },
          },
        },
      });

      return NextResponse.json({ group: sanitizeGroup(user?.group) });
    }

    // Supervisor & Uni Head: Fetch all FYP groups
    const groups = await prisma.fypGroup.findMany({
      include: {
        leader: { select: { id: true, name: true, email: true } },
        members: { select: { id: true, name: true, email: true, rollNumber: true } },
        repository: true,
        grades: {
          include: {
            milestone: true,
            supervisor: { select: { name: true } },
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    const safeGroups = groups.map((g) => sanitizeGroup(g));
    return NextResponse.json({ groups: safeGroups });
  } catch (error: any) {
    console.error('Fetch groups error:', error);
    return NextResponse.json({ error: 'Failed to fetch groups' }, { status: 500 });
  }
}

// POST: Create a new FYP Group with a single shared repository
export async function POST(req: NextRequest) {
  const session = getSessionFromRequest(req);
  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const user = await prisma.user.findUnique({
      where: { id: session.userId },
      include: { group: true },
    });

    const isAdminOrHead = ['UNI_HEAD', 'FYP_HEAD', 'ADMIN'].includes(session.role);
    if (!isAdminOrHead && user?.groupId) {
      return NextResponse.json(
        { error: 'You are already in an FYP Group. Maximum 1 group & repository allowed per student.' },
        { status: 400 }
      );
    }

    const { groupName, repoName, session: academicSession } = await req.json();

    if (!groupName || !repoName) {
      return NextResponse.json({ error: 'Group name and repository name are required' }, { status: 400 });
    }

    // Create GitHub Repository
    const cleanRepoName = repoName.replace(/[^a-zA-Z0-9-_]/g, '-').toLowerCase();
    const cleanUserName = session.name.replace(/[^a-zA-Z0-9]/g, '').toLowerCase();
    const fullRepoName = `fyp-${cleanUserName}-${cleanRepoName}`;

    await getAuthenticatedUser();
    const ghRepo = await createGitHubRepo(fullRepoName, true);

    // Create FYP Group in Neon DB
    const newGroup = await prisma.fypGroup.create({
      data: {
        name: groupName,
        session: academicSession || 'Fall 2026',
        leaderId: session.userId,
        members: isAdminOrHead ? undefined : {
          connect: { id: session.userId },
        },
        repository: {
          create: {
            name: ghRepo.name,
            fullName: ghRepo.full_name,
            githubRepoId: BigInt(ghRepo.id),
            htmlUrl: ghRepo.html_url,
            cloneUrl: ghRepo.clone_url,
            description: ghRepo.description || 'Shared Group FYP Repository',
            isPrivate: ghRepo.private,
            isLocked: false,
          },
        },
      },
      include: {
        members: true,
        repository: true,
      },
    });

    return NextResponse.json({
      message: 'FYP Group and shared GitHub repository created successfully!',
      group: sanitizeGroup(newGroup),
    });
  } catch (error: any) {
    console.error('Create group error:', error);
    return NextResponse.json({ error: error?.message || 'Failed to create group' }, { status: 500 });
  }
}

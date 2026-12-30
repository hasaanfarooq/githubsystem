import { NextRequest, NextResponse } from 'next/server';
import { getVerifiedSession, isAdminRole } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { createGitHubRepo, getAuthenticatedUser } from '@/lib/github';
import { checkRateLimit } from '@/lib/rateLimit';

function sanitizeGroup(group: any, stripInternalNotes = false) {
  if (!group) return null;
  return {
    ...group,
    grades: Array.isArray(group.grades)
      ? stripInternalNotes
        ? group.grades.map(({ internalNotes: _omit, ...rest }: any) => rest)
        : group.grades
      : group.grades,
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

// GET: Fetch the current user's group or supervised/all groups
export async function GET(req: NextRequest) {
  const session = await getVerifiedSession(req);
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

      return NextResponse.json({ group: sanitizeGroup(user?.group, true) });
    }

    if (session.role === 'PANEL_MEMBER') {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    const where =
      session.role === 'SUPERVISOR'
        ? { members: { some: { supervisorId: session.userId } } }
        : undefined;

    const groups = await prisma.fypGroup.findMany({
      where,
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

    const safeGroups = groups.map((g) => sanitizeGroup(g, false));
    return NextResponse.json({ groups: safeGroups });
  } catch (error: any) {
    console.error('Fetch groups error:', error);
    return NextResponse.json({ error: 'Failed to fetch groups' }, { status: 500 });
  }
}

// POST: Create a new FYP Group with a single shared repository
export async function POST(req: NextRequest) {
  const session = await getVerifiedSession(req);
  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  if (session.role === 'PANEL_MEMBER') {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  if (!(await checkRateLimit(`create-group:${session.userId}`, 5, 60 * 60_000))) {
    return NextResponse.json({ error: 'Rate limit exceeded. Try again later.' }, { status: 429 });
  }

  try {
    const user = await prisma.user.findUnique({
      where: { id: session.userId },
      include: { group: true },
    });

    const isAdminOrHead = isAdminRole(session.role);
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

    const cleanRepoName = String(repoName).replace(/[^a-zA-Z0-9-_]/g, '-').toLowerCase().slice(0, 60);
    const cleanUserName = session.name.replace(/[^a-zA-Z0-9]/g, '').toLowerCase().slice(0, 24);
    const fullRepoName = `fyp-${cleanUserName}-${cleanRepoName}`;

    await getAuthenticatedUser();
    const ghRepo = await createGitHubRepo(fullRepoName, true);

    const newGroup = await prisma.fypGroup.create({
      data: {
        name: String(groupName).trim().slice(0, 120),
        session: academicSession || 'Fall 2026',
        leaderId: session.userId,
        members: isAdminOrHead
          ? undefined
          : {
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
        members: { select: { id: true, name: true, email: true, rollNumber: true } },
        repository: true,
      },
    });

    return NextResponse.json({
      message: 'FYP Group and shared GitHub repository created successfully!',
      group: sanitizeGroup(newGroup, session.role === 'FYP_MEMBER'),
    });
  } catch (error: any) {
    console.error('Create group error:', error);
    return NextResponse.json({ error: 'Failed to create FYP group and repository' }, { status: 500 });
  }
}

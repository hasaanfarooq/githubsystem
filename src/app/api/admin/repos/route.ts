import { NextRequest, NextResponse } from 'next/server';
import { getVerifiedSession, isAdminRole, isStaffRole } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import {
  deleteGitHubRepo,
  addRepoCollaborator,
  removeRepoCollaborator,
  getRepoAccessSnapshot,
  invalidateAccessCache,
} from '@/lib/github';

async function supervisorOwnsGroup(supervisorId: string, groupId: string): Promise<boolean> {
  const count = await prisma.user.count({
    where: { groupId, supervisorId },
  });
  return count > 0;
}

// GET: Fetch repositories with full group members & supervisor details (Staff only)
export async function GET(req: NextRequest) {
  const session = await getVerifiedSession(req);
  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  if (!isStaffRole(session.role)) {
    return NextResponse.json({ error: 'Forbidden: Staff access required' }, { status: 403 });
  }

  try {
    const { searchParams } = new URL(req.url);
    const sessionFilter = searchParams.get('session');
    const sortOrder = searchParams.get('sort') === 'asc' ? 'asc' : 'desc';

    const whereFilter: any = {};
    if (sessionFilter && sessionFilter !== 'ALL') {
      whereFilter.group = { session: sessionFilter };
    }
    if (session.role === 'SUPERVISOR') {
      whereFilter.group = {
        ...(whereFilter.group || {}),
        members: { some: { supervisorId: session.userId } },
      };
    }

    const repos = await prisma.repository.findMany({
      where: Object.keys(whereFilter).length > 0 ? whereFilter : undefined,
      include: {
        group: {
          include: {
            leader: { select: { id: true, name: true, email: true } },
            members: {
              select: {
                id: true,
                name: true,
                email: true,
                rollNumber: true,
                githubUsername: true,
                supervisorId: true,
                supervisor: { select: { id: true, name: true } },
              },
            },
          },
        },
      },
      orderBy: { updatedAt: sortOrder },
    });

    const safeRepos = await Promise.all(
      repos.map(async (r) => {
        const [owner, repoName] = r.fullName.split('/');
        const snap = await getRepoAccessSnapshot(owner, repoName).catch(() => ({
          collaborators: [] as string[],
          pendingInvites: [] as Array<{ id: number; login: string; createdAt: string }>,
        }));

        const membersWithStatus = (r.group?.members || []).map((m) => {
          const handle = (m.githubUsername || '').trim().replace(/^@+/, '').toLowerCase();
          let githubAccessStatus: 'ACCEPTED' | 'PENDING' | 'NOT_INVITED' | 'NO_USERNAME' = 'NO_USERNAME';
          if (handle) {
            if (snap.collaborators.includes(handle)) githubAccessStatus = 'ACCEPTED';
            else if (snap.pendingInvites.some((inv) => inv.login === handle)) githubAccessStatus = 'PENDING';
            else githubAccessStatus = 'NOT_INVITED';
          }
          return { ...m, githubAccessStatus };
        });

        return {
          ...r,
          githubRepoId: r.githubRepoId ? r.githubRepoId.toString() : null,
          inviteUrl: `https://github.com/${owner}/${repoName}/invitations`,
          group: r.group ? { ...r.group, members: membersWithStatus } : undefined,
        };
      })
    );

    return NextResponse.json({ repos: safeRepos });
  } catch (error: any) {
    console.error('Fetch all repos error:', error);
    return NextResponse.json({ error: 'Failed to fetch repositories' }, { status: 500 });
  }
}

// PATCH: Manage repo status (Lock/Freeze or Unlock code pushes)
export async function PATCH(req: NextRequest) {
  const session = await getVerifiedSession(req);
  if (!session || !isStaffRole(session.role)) {
    return NextResponse.json({ error: 'Forbidden: Only Supervisors, FYP Head, and Admin can lock/unlock repos' }, { status: 403 });
  }

  try {
    const { repoId, isLocked } = await req.json();

    if (!repoId) {
      return NextResponse.json({ error: 'Repository ID is required' }, { status: 400 });
    }

    const existingRepo = await prisma.repository.findUnique({
      where: { id: repoId },
      select: { id: true, groupId: true },
    });
    if (!existingRepo) {
      return NextResponse.json({ error: 'Repository not found' }, { status: 404 });
    }

    if (session.role === 'SUPERVISOR' && !(await supervisorOwnsGroup(session.userId, existingRepo.groupId))) {
      return NextResponse.json({ error: 'Forbidden: You can only lock/unlock repositories you supervise' }, { status: 403 });
    }

    const updated = await prisma.repository.update({
      where: { id: repoId },
      data: { isLocked: !!isLocked },
      include: { group: { include: { members: { select: { id: true } } } } },
    });

    if (updated.group?.members.length) {
      await prisma.notification.createMany({
        data: updated.group.members.map((m) => ({
          userId: m.id,
          title: isLocked ? 'Repository Frozen' : 'Repository Unlocked',
          message: `Repository "${updated.name}" code pushes have been ${isLocked ? 'FROZEN' : 'UNLOCKED'} by ${session.name}.`,
          type: 'INFO',
        })),
      });
    }

    return NextResponse.json({
      message: `Repository code pushes ${isLocked ? 'FROZEN / LOCKED' : 'UNLOCKED'} successfully!`,
      repo: {
        ...updated,
        githubRepoId: updated.githubRepoId?.toString() || null,
      },
    });
  } catch (error: any) {
    console.error('Update repo status error:', error);
    return NextResponse.json({ error: 'Failed to update repository status' }, { status: 500 });
  }
}

// POST: Add/remove user, resend invite, or assign supervisor on a repository's group
export async function POST(req: NextRequest) {
  const session = await getVerifiedSession(req);
  if (!session || !isStaffRole(session.role)) {
    return NextResponse.json({ error: 'Forbidden: Only Supervisors, FYP Head, and Admin can manage repo members' }, { status: 403 });
  }

  try {
    const { groupId, userId, supervisorId, action } = await req.json();

    if (!groupId || !action) {
      return NextResponse.json({ error: 'groupId and action are required' }, { status: 400 });
    }

    if (action === 'ASSIGN_SUPERVISOR') {
      if (!isAdminRole(session.role)) {
        return NextResponse.json({ error: 'Only Admin or FYP Head can assign supervisors' }, { status: 403 });
      }
      if (supervisorId) {
        const sup = await prisma.user.findUnique({ where: { id: supervisorId }, select: { role: true } });
        if (!sup || sup.role !== 'SUPERVISOR') {
          return NextResponse.json({ error: 'Selected user is not a valid supervisor' }, { status: 400 });
        }
      }
      await prisma.user.updateMany({
        where: { groupId },
        data: { supervisorId: supervisorId || null },
      });
      if (supervisorId) {
        const group = await prisma.fypGroup.findUnique({ where: { id: groupId }, select: { name: true } });
        await prisma.notification.create({
          data: {
            userId: supervisorId,
            title: 'Assigned as FYP Supervisor',
            message: `You have been assigned as Supervisor for "${group?.name || 'FYP Group'}" by ${session.name}.`,
            type: 'INFO',
          },
        });
      }
      return NextResponse.json({ message: 'Supervisor assigned to repository group successfully!' });
    }

    if (session.role === 'SUPERVISOR' && !(await supervisorOwnsGroup(session.userId, groupId))) {
      return NextResponse.json({ error: 'Forbidden: You can only manage members of groups you supervise' }, { status: 403 });
    }

    if (!userId) {
      return NextResponse.json({ error: 'userId is required' }, { status: 400 });
    }

    if (action === 'ADD') {
      const group = await prisma.fypGroup.findUnique({
        where: { id: groupId },
        include: { members: true, repository: true },
      });

      if (!group) {
        return NextResponse.json({ error: 'Group not found' }, { status: 404 });
      }

      if (group.members.length >= 4) {
        return NextResponse.json({ error: 'Maximum 4 members allowed per group' }, { status: 400 });
      }

      const candidate = await prisma.user.findUnique({
        where: { id: userId },
        select: { id: true, role: true },
      });
      if (!candidate || candidate.role !== 'FYP_MEMBER') {
        return NextResponse.json({ error: 'Only FYP students can be assigned to a project repository' }, { status: 400 });
      }

      const targetUser = await prisma.user.update({
        where: { id: userId },
        data: { groupId },
      });

      let collabNote = '';
      if (targetUser.githubUsername && group.repository) {
        try {
          const [owner, repoName] = group.repository.fullName.split('/');
          await addRepoCollaborator(owner, repoName, targetUser.githubUsername);
          invalidateAccessCache(owner, repoName);
          collabNote = ` & GitHub collaborator invite sent to @${targetUser.githubUsername}!`;
        } catch {
          collabNote = ' (Note: GitHub invite could not be sent automatically.)';
        }
      }

      await prisma.notification.create({
        data: {
          userId,
          title: 'Assigned to FYP Repository',
          message: `You have been assigned to "${group.name}" (${group.repository?.name || 'Repository'}).`,
          type: 'INFO',
        },
      });

      return NextResponse.json({ message: `User assigned to repository team successfully!${collabNote}` });
    } else if (action === 'REMOVE') {
      const group = await prisma.fypGroup.findUnique({
        where: { id: groupId },
        include: { repository: true },
      });

      const targetUser = await prisma.user.update({
        where: { id: userId },
        data: { groupId: null },
      });

      if (targetUser.githubUsername && group?.repository) {
        try {
          const [owner, repoName] = group.repository.fullName.split('/');
          await removeRepoCollaborator(owner, repoName, targetUser.githubUsername);
          invalidateAccessCache(owner, repoName);
        } catch {
          // ignore if not a collaborator
        }
      }

      await prisma.notification.create({
        data: {
          userId,
          title: 'Removed from FYP Repository',
          message: `You have been removed from "${group?.name || 'FYP Team'}".`,
          type: 'INFO',
        },
      });

      return NextResponse.json({ message: 'User removed from repository team successfully!' });
    } else if (action === 'RESEND_INVITE') {
      const group = await prisma.fypGroup.findUnique({
        where: { id: groupId },
        include: { repository: true },
      });
      const targetUser = await prisma.user.findUnique({
        where: { id: userId },
        select: { id: true, name: true, githubUsername: true, groupId: true },
      });
      if (!targetUser || targetUser.groupId !== groupId) {
        return NextResponse.json({ error: 'User is not a member of this group' }, { status: 400 });
      }
      if (!targetUser.githubUsername) {
        return NextResponse.json({ error: `${targetUser.name} does not have a GitHub username linked yet.` }, { status: 400 });
      }
      if (!group?.repository) {
        return NextResponse.json({ error: 'Repository not found for this group' }, { status: 404 });
      }
      const [owner, repoName] = group.repository.fullName.split('/');
      await addRepoCollaborator(owner, repoName, targetUser.githubUsername);
      invalidateAccessCache(owner, repoName);

      await prisma.notification.create({
        data: {
          userId: targetUser.id,
          title: 'GitHub Collaborator Invite Sent',
          message: `Accept your invite to ${group.repository.fullName} at https://github.com/${owner}/${repoName}/invitations to push code from VS Code.`,
          type: 'INFO',
        },
      });

      return NextResponse.json({
        message: `GitHub collaborator invite sent to @${targetUser.githubUsername}! Student must accept it on github.com.`,
      });
    }

    return NextResponse.json({ error: 'Invalid action' }, { status: 400 });
  } catch (error: any) {
    console.error('Manage repo user error:', error);
    return NextResponse.json({ error: 'Failed to update repository users' }, { status: 500 });
  }
}

// DELETE: Mass delete selected repositories from GitHub and Database
export async function DELETE(req: NextRequest) {
  const session = await getVerifiedSession(req);
  if (!session || !isAdminRole(session.role)) {
    return NextResponse.json({ error: 'Only Admin or FYP Head can mass delete repositories' }, { status: 403 });
  }

  try {
    const { repoIds } = await req.json();
    if (!Array.isArray(repoIds) || repoIds.length === 0) {
      return NextResponse.json({ error: 'No repositories selected' }, { status: 400 });
    }

    const repos = await prisma.repository.findMany({
      where: { id: { in: repoIds } },
    });

    for (const r of repos) {
      const [owner, repoName] = r.fullName.split('/');
      try {
        await deleteGitHubRepo(owner, repoName);
      } catch {
        // continue even if already deleted on GitHub
      }
    }

    const result = await prisma.repository.deleteMany({
      where: { id: { in: repoIds } },
    });

    return NextResponse.json({ message: `Permanently deleted ${result.count} repository(ies) from GitHub & Database!` });
  } catch (error: any) {
    console.error('Mass delete repos error:', error);
    return NextResponse.json({ error: 'Failed to mass delete repositories' }, { status: 500 });
  }
}

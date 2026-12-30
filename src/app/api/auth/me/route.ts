import { NextRequest, NextResponse } from 'next/server';
import { getVerifiedSession, comparePassword, hashPassword } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { addRepoCollaborator, getRepoAccessSnapshot, invalidateAccessCache } from '@/lib/github';
import { checkRateLimit } from '@/lib/rateLimit';

export async function GET(req: NextRequest) {
  try {
    const session = await getVerifiedSession(req);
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
            members: { select: { id: true, name: true, email: true, rollNumber: true, githubUsername: true } },
            repository: true,
          },
        },
      },
    });

    if (!user) {
      return NextResponse.json({ error: 'User not found' }, { status: 404 });
    }

    let githubAccessStatus: 'ACCEPTED' | 'PENDING' | 'NOT_INVITED' | 'NO_USERNAME' | null = null;
    let githubInviteUrl: string | null = null;

    if (user.group?.repository) {
      const [owner, repoName] = user.group.repository.fullName.split('/');
      githubInviteUrl = `https://github.com/${owner}/${repoName}/invitations`;
      const handle = (user.githubUsername || '').trim().replace(/^@+/, '').toLowerCase();
      if (!handle) {
        githubAccessStatus = 'NO_USERNAME';
      } else {
        try {
          const snap = await getRepoAccessSnapshot(owner, repoName);
          if (snap.collaborators.includes(handle)) {
            githubAccessStatus = 'ACCEPTED';
          } else if (snap.pendingInvites.some((i) => i.login === handle)) {
            githubAccessStatus = 'PENDING';
          } else {
            githubAccessStatus = 'NOT_INVITED';
          }
        } catch {
          githubAccessStatus = null;
        }
      }
    }

    const safeUser = {
      ...user,
      githubAccessStatus,
      githubInviteUrl,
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
    return NextResponse.json({ error: 'Failed to load profile' }, { status: 500 });
  }
}

// PATCH: Update own GitHub username OR change own password
export async function PATCH(req: NextRequest) {
  try {
    const session = await getVerifiedSession(req);
    if (!session) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    if (!(await checkRateLimit(`me-patch:${session.userId}`, 10, 60_000))) {
      return NextResponse.json({ error: 'Too many profile updates. Please try again in a minute.' }, { status: 429 });
    }

    const body = await req.json();

    // Password change flow
    if (body.currentPassword !== undefined || body.newPassword !== undefined) {
      const currentPassword = String(body.currentPassword || '');
      const newPassword = String(body.newPassword || '');
      if (!currentPassword || newPassword.length < 8) {
        return NextResponse.json(
          { error: 'Current password and a new password (at least 8 characters) are required.' },
          { status: 400 }
        );
      }

      const dbUser = await prisma.user.findUnique({
        where: { id: session.userId },
        select: { passwordHash: true },
      });
      if (!dbUser) {
        return NextResponse.json({ error: 'User not found' }, { status: 404 });
      }

      const ok = await comparePassword(currentPassword, dbUser.passwordHash);
      if (!ok) {
        return NextResponse.json({ error: 'Current password is incorrect.' }, { status: 400 });
      }

      const newHash = await hashPassword(newPassword);
      await prisma.user.update({
        where: { id: session.userId },
        data: { passwordHash: newHash },
      });

      return NextResponse.json({ message: 'Password updated successfully!' });
    }

    // GitHub username linking flow
    const cleaned = String(body.githubUsername || '')
      .trim()
      .replace(/^@+/, '');

    if (!cleaned || !/^[a-zA-Z0-9-]{1,39}$/.test(cleaned)) {
      return NextResponse.json(
        { error: 'Please enter a valid GitHub username (letters, numbers, hyphens, max 39 chars).' },
        { status: 400 }
      );
    }

    const updated = await prisma.user.update({
      where: { id: session.userId },
      data: { githubUsername: cleaned },
      include: { group: { include: { repository: true } } },
    });

    let inviteNote = '';
    let inviteUrl: string | null = null;
    if (updated.group?.repository) {
      const [owner, repoName] = updated.group.repository.fullName.split('/');
      inviteUrl = `https://github.com/${owner}/${repoName}/invitations`;
      try {
        await addRepoCollaborator(owner, repoName, cleaned);
        invalidateAccessCache(owner, repoName);
        inviteNote = ` Collaborator invite sent to @${cleaned} — accept it on GitHub to enable VS Code pushes.`;
      } catch {
        inviteNote = ' (Could not send GitHub invite automatically — check username spelling.)';
      }
    }

    return NextResponse.json({
      message: `GitHub username linked as @${cleaned}!${inviteNote}`,
      githubUsername: cleaned,
      githubInviteUrl: inviteUrl,
    });
  } catch (err: any) {
    console.error('PATCH /api/auth/me error:', err);
    return NextResponse.json({ error: 'Failed to update profile' }, { status: 500 });
  }
}

import { NextRequest, NextResponse } from 'next/server';
import { getSessionFromRequest } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { addRepoCollaborator, getRepoAccessSnapshot, invalidateAccessCache } from '@/lib/github';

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

    // Safely serialize BigInt if present on repository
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
    return NextResponse.json({ error: err?.message || 'Server error' }, { status: 500 });
  }
}

// PATCH: Allow logged-in user to link/update their own GitHub username & trigger repo invite
export async function PATCH(req: NextRequest) {
  try {
    const session = getSessionFromRequest(req);
    if (!session) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { githubUsername } = await req.json();
    const cleaned = String(githubUsername || '')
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
      } catch (err: any) {
        inviteNote = ` (Could not send GitHub invite automatically: ${err?.message || 'check username'})`;
      }
    }

    return NextResponse.json({
      message: `GitHub username linked as @${cleaned}!${inviteNote}`,
      githubUsername: cleaned,
      githubInviteUrl: inviteUrl,
    });
  } catch (err: any) {
    console.error('PATCH /api/auth/me error:', err);
    return NextResponse.json({ error: 'Failed to update GitHub username' }, { status: 500 });
  }
}

import { NextRequest, NextResponse } from 'next/server';
import { getVerifiedSession, isAdminRole } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { addRepoCollaborator, invalidateAccessCache } from '@/lib/github';
import { checkRateLimit } from '@/lib/rateLimit';

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await getVerifiedSession(req);
  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  if (session.role === 'PANEL_MEMBER') {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  if (!(await checkRateLimit(`invite-member:${session.userId}`, 15, 60_000))) {
    return NextResponse.json({ error: 'Too many invite attempts. Please wait a minute.' }, { status: 429 });
  }

  const { id } = await params;

  try {
    const group = await prisma.fypGroup.findUnique({
      where: { id },
      include: { members: true, repository: true },
    });

    if (!group) {
      return NextResponse.json({ error: 'Group not found' }, { status: 404 });
    }

    // Strict ownership check: leader, assigned supervisor, or admin/head only
    if (session.role === 'FYP_MEMBER' && group.leaderId !== session.userId) {
      return NextResponse.json({ error: 'Only the FYP Group Leader can invite partners' }, { status: 403 });
    }
    if (
      session.role === 'SUPERVISOR' &&
      !group.members.some((m) => m.supervisorId === session.userId)
    ) {
      return NextResponse.json({ error: 'Forbidden: You do not supervise this FYP group' }, { status: 403 });
    }
    if (session.role !== 'FYP_MEMBER' && session.role !== 'SUPERVISOR' && !isAdminRole(session.role)) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    if (group.members.length >= 4) {
      return NextResponse.json({ error: 'Group is full (Maximum 4 members allowed per FYP group)' }, { status: 400 });
    }

    const { emailOrRoll } = await req.json();
    if (!emailOrRoll) {
      return NextResponse.json({ error: 'Partner email or roll number is required' }, { status: 400 });
    }

    const targetUser = await prisma.user.findFirst({
      where: {
        OR: [
          { email: String(emailOrRoll).toLowerCase().trim() },
          { rollNumber: String(emailOrRoll).trim() },
        ],
      },
    });

    if (!targetUser || targetUser.role !== 'FYP_MEMBER' || targetUser.groupId) {
      return NextResponse.json(
        { error: 'Unable to add partner. Verify the student exists and is not already in a group.' },
        { status: 400 }
      );
    }

    await prisma.user.update({
      where: { id: targetUser.id },
      data: { groupId: group.id },
    });

    let collabNote = '';
    if (targetUser.githubUsername && group.repository) {
      try {
        const [owner, repoName] = group.repository.fullName.split('/');
        await addRepoCollaborator(owner, repoName, targetUser.githubUsername);
        invalidateAccessCache(owner, repoName);
        collabNote = ` & GitHub collaborator invite sent to @${targetUser.githubUsername}!`;
      } catch {
        collabNote = ' (GitHub invite could not be sent automatically.)';
      }
    }

    return NextResponse.json({
      message: `${targetUser.name} has been added to the FYP group successfully!${collabNote}`,
    });
  } catch (error: any) {
    console.error('Invite partner error:', error);
    return NextResponse.json({ error: 'Failed to add partner to group' }, { status: 500 });
  }
}

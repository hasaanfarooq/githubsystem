import { NextRequest, NextResponse } from 'next/server';
import { getSessionFromRequest } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { addRepoCollaborator } from '@/lib/github';

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = getSessionFromRequest(req);
  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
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

    // Only group leader, supervisor, or uni head can invite members
    if (session.role === 'FYP_MEMBER' && group.leaderId !== session.userId) {
      return NextResponse.json({ error: 'Only the FYP Group Leader can invite partners' }, { status: 403 });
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
          { email: emailOrRoll.toLowerCase().trim() },
          { rollNumber: emailOrRoll.trim() },
        ],
      },
    });

    if (!targetUser) {
      return NextResponse.json({ error: 'No student found with that email or roll number' }, { status: 404 });
    }

    if (targetUser.role !== 'FYP_MEMBER') {
      return NextResponse.json({ error: 'Only FYP students can be added to an FYP group' }, { status: 400 });
    }

    if (targetUser.groupId) {
      return NextResponse.json({ error: 'This student is already a member of an FYP group' }, { status: 400 });
    }

    // Connect member to group
    await prisma.user.update({
      where: { id: targetUser.id },
      data: { groupId: group.id },
    });

    let collabNote = '';
    if (targetUser.githubUsername && group.repository) {
      try {
        const [owner, repoName] = group.repository.fullName.split('/');
        await addRepoCollaborator(owner, repoName, targetUser.githubUsername);
        collabNote = ` & GitHub collaborator invite sent to @${targetUser.githubUsername}!`;
      } catch (ghErr: any) {
        collabNote = ` (GitHub invite note: ${ghErr.message})`;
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

import { NextRequest, NextResponse } from 'next/server';
import { getVerifiedSession, isAdminRole } from '@/lib/auth';
import { prisma } from '@/lib/prisma';

// GET: List proposals (Students see their group's, Supervisors see supervised groups, Admins/Panel see all)
export async function GET(req: NextRequest) {
  const session = await getVerifiedSession(req);
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  try {
    let where: any = {};
    if (session.role === 'FYP_MEMBER') {
      const user = await prisma.user.findUnique({ where: { id: session.userId }, select: { groupId: true } });
      if (!user?.groupId) return NextResponse.json({ proposals: [] });
      where = { groupId: user.groupId };
    } else if (session.role === 'SUPERVISOR') {
      where = { group: { members: { some: { supervisorId: session.userId } } } };
    }

    const proposals = await prisma.proposal.findMany({
      where,
      include: {
        group: {
          include: {
            members: { select: { id: true, name: true, email: true } },
            leader: { select: { id: true, name: true, email: true } },
          },
        },
      },
      orderBy: { updatedAt: 'desc' },
    });

    return NextResponse.json({ proposals });
  } catch (error) {
    console.error('GET /api/proposals error:', error);
    return NextResponse.json({ error: 'Failed to fetch proposals' }, { status: 500 });
  }
}

// POST: Submit or resubmit a project proposal
export async function POST(req: NextRequest) {
  const session = await getVerifiedSession(req);
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  try {
    const { title, abstract, domain, objectives, groupId } = await req.json();
    if (!title || !abstract || !domain || !objectives) {
      return NextResponse.json({ error: 'Title, abstract, domain, and objectives are required' }, { status: 400 });
    }

    // Security: Students may ONLY submit proposals for their own DB group (prevent IDOR)
    let targetGroupId: string | null | undefined;
    if (session.role === 'FYP_MEMBER') {
      const user = await prisma.user.findUnique({ where: { id: session.userId }, select: { groupId: true } });
      targetGroupId = user?.groupId;
    } else if (isAdminRole(session.role)) {
      targetGroupId = groupId;
      if (!targetGroupId) {
        const user = await prisma.user.findUnique({ where: { id: session.userId }, select: { groupId: true } });
        targetGroupId = user?.groupId;
      }
    } else {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    if (!targetGroupId) {
      return NextResponse.json({ error: 'Please create or join an FYP Group first before submitting a proposal' }, { status: 400 });
    }

    const existingCount = await prisma.proposal.count({ where: { groupId: targetGroupId } });

    const proposal = await prisma.proposal.create({
      data: {
        title: String(title).trim().slice(0, 200),
        abstract: String(abstract).trim().slice(0, 3000),
        domain: String(domain).trim().slice(0, 120),
        objectives: String(objectives).trim().slice(0, 2000),
        status: 'SUBMITTED',
        version: existingCount + 1,
        groupId: targetGroupId,
      },
    });

    const reviewers = await prisma.user.findMany({
      where: { role: { in: ['SUPERVISOR', 'UNI_HEAD', 'FYP_HEAD', 'ADMIN', 'PANEL_MEMBER'] } },
      select: { id: true },
    });
    if (reviewers.length > 0) {
      await prisma.notification.createMany({
        data: reviewers.map((r) => ({
          userId: r.id,
          title: 'New Proposal Submitted',
          message: `Proposal "${proposal.title}" (v${existingCount + 1}) is ready for committee review.`,
          type: 'APPROVAL',
        })),
      });
    }

    return NextResponse.json({ message: 'Proposal submitted for evaluation!', proposal });
  } catch (error) {
    console.error('POST /api/proposals error:', error);
    return NextResponse.json({ error: 'Failed to submit proposal' }, { status: 500 });
  }
}

// PATCH: Committee / Supervisor evaluation (Approve, Request Revision, Reject)
export async function PATCH(req: NextRequest) {
  const session = await getVerifiedSession(req);
  if (!session || session.role === 'FYP_MEMBER') {
    return NextResponse.json({ error: 'Only Supervisors, Panel Members, or Coordinators can evaluate proposals' }, { status: 403 });
  }

  try {
    const { proposalId, status, committeeNotes } = await req.json();
    const ALLOWED_STATUSES = ['APPROVED', 'REVISION_REQUIRED', 'REJECTED', 'SUBMITTED'];
    if (!proposalId || !ALLOWED_STATUSES.includes(status)) {
      return NextResponse.json({ error: 'Valid proposalId and status are required' }, { status: 400 });
    }

    const existing = await prisma.proposal.findUnique({
      where: { id: proposalId },
      include: { group: { include: { members: { select: { id: true, supervisorId: true } } } } },
    });
    if (!existing) {
      return NextResponse.json({ error: 'Proposal not found' }, { status: 404 });
    }

    if (
      session.role === 'SUPERVISOR' &&
      !existing.group.members.some((m) => m.supervisorId === session.userId)
    ) {
      return NextResponse.json({ error: 'Forbidden: You can only evaluate proposals for groups you supervise' }, { status: 403 });
    }

    const updated = await prisma.proposal.update({
      where: { id: proposalId },
      data: { status, committeeNotes: committeeNotes ? String(committeeNotes).slice(0, 1500) : null },
      include: { group: { include: { members: { select: { id: true } } } } },
    });

    if (updated.group.members.length > 0) {
      await prisma.notification.createMany({
        data: updated.group.members.map((m) => ({
          userId: m.id,
          title: `Proposal ${status.replace('_', ' ')}`,
          message: `Your proposal "${updated.title}" was marked as ${status}. ${committeeNotes ? `Notes: ${committeeNotes}` : ''}`,
          type: 'APPROVAL',
        })),
      });
    }

    return NextResponse.json({ message: `Proposal marked as ${status}`, proposal: updated });
  } catch (error) {
    console.error('PATCH /api/proposals error:', error);
    return NextResponse.json({ error: 'Failed to update proposal' }, { status: 500 });
  }
}

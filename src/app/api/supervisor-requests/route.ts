import { NextRequest, NextResponse } from 'next/server';
import { getVerifiedSession, isStaffRole } from '@/lib/auth';
import { prisma } from '@/lib/prisma';

// GET: List supervisor allocation requests
export async function GET(req: NextRequest) {
  const session = await getVerifiedSession(req);
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  try {
    let where: any = {};
    if (session.role === 'FYP_MEMBER') {
      where = { studentId: session.userId };
    } else if (session.role === 'SUPERVISOR') {
      where = { supervisorId: session.userId };
    } else if (!isStaffRole(session.role)) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    const requests = await prisma.supervisorRequest.findMany({
      where,
      include: {
        group: { select: { id: true, name: true } },
        student: { select: { id: true, name: true, email: true } },
        supervisor: { select: { id: true, name: true, email: true } },
      },
      orderBy: { createdAt: 'desc' },
    });

    return NextResponse.json({ requests });
  } catch (error) {
    console.error('GET /api/supervisor-requests error:', error);
    return NextResponse.json({ error: 'Failed to fetch supervisor requests' }, { status: 500 });
  }
}

// POST: Student requests a supervisor
export async function POST(req: NextRequest) {
  const session = await getVerifiedSession(req);
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  if (session.role !== 'FYP_MEMBER') {
    return NextResponse.json({ error: 'Only students can submit supervision requests' }, { status: 403 });
  }

  try {
    const { supervisorId, message } = await req.json();
    if (!supervisorId) {
      return NextResponse.json({ error: 'Supervisor is required' }, { status: 400 });
    }

    const sup = await prisma.user.findUnique({ where: { id: supervisorId }, select: { role: true } });
    if (!sup || sup.role !== 'SUPERVISOR') {
      return NextResponse.json({ error: 'Selected user is not a supervisor' }, { status: 400 });
    }

    const user = await prisma.user.findUnique({ where: { id: session.userId }, select: { groupId: true } });
    if (!user?.groupId) {
      return NextResponse.json({ error: 'Create or join an FYP Group first' }, { status: 400 });
    }

    const request = await prisma.supervisorRequest.create({
      data: {
        groupId: user.groupId,
        studentId: session.userId,
        supervisorId,
        message: String(message || 'Requesting supervision for our FYP group.').slice(0, 1000),
        status: 'PENDING',
      },
    });

    await prisma.notification.create({
      data: {
        userId: supervisorId,
        title: 'New Supervision Request',
        message: `${session.name} requested you as their FYP supervisor.`,
        type: 'INFO',
      },
    });

    return NextResponse.json({ message: 'Supervision request sent!', request });
  } catch (error) {
    console.error('POST /api/supervisor-requests error:', error);
    return NextResponse.json({ error: 'Failed to send request' }, { status: 500 });
  }
}

// PATCH: Target Supervisor accepts/rejects OR Admin/FYP Head assigns
export async function PATCH(req: NextRequest) {
  const session = await getVerifiedSession(req);
  if (!session || !isStaffRole(session.role)) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  try {
    const { requestId, status } = await req.json();
    if (!requestId || !['ACCEPTED', 'REJECTED'].includes(status)) {
      return NextResponse.json({ error: 'Valid requestId and status (ACCEPTED/REJECTED) required' }, { status: 400 });
    }

    const existing = await prisma.supervisorRequest.findUnique({
      where: { id: requestId },
      select: { id: true, supervisorId: true },
    });
    if (!existing) {
      return NextResponse.json({ error: 'Request not found' }, { status: 404 });
    }

    if (session.role === 'SUPERVISOR' && existing.supervisorId !== session.userId) {
      return NextResponse.json({ error: 'Forbidden: You can only respond to your own supervision requests' }, { status: 403 });
    }

    const updated = await prisma.supervisorRequest.update({
      where: { id: requestId },
      data: { status },
      include: { group: { include: { members: { select: { id: true } } } } },
    });

    if (status === 'ACCEPTED') {
      await prisma.user.updateMany({
        where: { groupId: updated.groupId },
        data: { supervisorId: updated.supervisorId },
      });
    }

    await prisma.notification.create({
      data: {
        userId: updated.studentId,
        title: `Supervision Request ${status}`,
        message: `Your supervision request was ${status.toLowerCase()}.`,
        type: 'APPROVAL',
      },
    });

    return NextResponse.json({ message: `Request ${status.toLowerCase()}!`, request: updated });
  } catch (error) {
    console.error('PATCH /api/supervisor-requests error:', error);
    return NextResponse.json({ error: 'Failed to update request' }, { status: 500 });
  }
}

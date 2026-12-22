import { NextRequest, NextResponse } from 'next/server';
import { getSessionFromRequest } from '@/lib/auth';
import { prisma } from '@/lib/prisma';

// GET: List supervisor allocation requests
export async function GET(req: NextRequest) {
  const session = getSessionFromRequest(req);
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  try {
    let where: any = {};
    if (session.role === 'FYP_MEMBER') {
      where = { studentId: session.userId };
    } else if (session.role === 'SUPERVISOR') {
      where = { supervisorId: session.userId };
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
  const session = getSessionFromRequest(req);
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  try {
    const { supervisorId, message } = await req.json();
    if (!supervisorId) {
      return NextResponse.json({ error: 'Supervisor is required' }, { status: 400 });
    }

    const user = await prisma.user.findUnique({ where: { id: session.userId } });
    if (!user?.groupId) {
      return NextResponse.json({ error: 'Create or join an FYP Group first' }, { status: 400 });
    }

    const request = await prisma.supervisorRequest.create({
      data: {
        groupId: user.groupId,
        studentId: session.userId,
        supervisorId,
        message: message || 'Requesting supervision for our FYP group.',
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

// PATCH: Supervisor accepts/rejects OR Admin directly assigns
export async function PATCH(req: NextRequest) {
  const session = getSessionFromRequest(req);
  if (!session || (session.role !== 'SUPERVISOR' && session.role !== 'UNI_HEAD')) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  try {
    const { requestId, status } = await req.json();
    if (!requestId || !['ACCEPTED', 'REJECTED'].includes(status)) {
      return NextResponse.json({ error: 'Valid requestId and status (ACCEPTED/REJECTED) required' }, { status: 400 });
    }

    const updated = await prisma.supervisorRequest.update({
      where: { id: requestId },
      data: { status },
      include: { group: { include: { members: { select: { id: true } } } } },
    });

    if (status === 'ACCEPTED') {
      // Link all group members to this supervisor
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

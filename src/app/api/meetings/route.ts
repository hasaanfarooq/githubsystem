import { NextRequest, NextResponse } from 'next/server';
import { getVerifiedSession, isStaffRole } from '@/lib/auth';
import { prisma } from '@/lib/prisma';

// GET: Fetch meeting logs relevant to the logged-in user
export async function GET(req: NextRequest) {
  const session = await getVerifiedSession(req);
  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    let whereClause: any = {};

    if (session.role === 'FYP_MEMBER') {
      whereClause = { studentId: session.userId };
    } else if (session.role === 'SUPERVISOR') {
      whereClause = { supervisorId: session.userId };
    }
    // UNI_HEAD can see all meetings (empty whereClause)

    const meetings = await prisma.meetingLog.findMany({
      where: whereClause,
      include: {
        supervisor: {
          select: { id: true, name: true, email: true },
        },
        student: {
          select: { id: true, name: true, email: true },
        },
      },
      orderBy: { meetingDate: 'desc' },
    });

    return NextResponse.json({ meetings });
  } catch (error: any) {
    console.error('Fetch meetings error:', error);
    return NextResponse.json({ error: 'Failed to fetch meeting logs' }, { status: 500 });
  }
}

// POST: Record new meeting minutes & deliverables
export async function POST(req: NextRequest) {
  const session = await getVerifiedSession(req);
  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  // Only Supervisor, FYP Head, or Admin can officially log meeting minutes
  if (!isStaffRole(session.role)) {
    return NextResponse.json({ error: 'Only Supervisors, FYP Head, or Admin can record official meeting minutes' }, { status: 403 });
  }

  try {
    const { title, studentId, meetingDate, discussion, deliverables, actionItems, nextMeetingDate } = await req.json();

    if (!title || !studentId || !discussion || !deliverables || !actionItems) {
      return NextResponse.json({ error: 'Title, student, discussion, deliverables, and action items are required' }, { status: 400 });
    }

    const meeting = await prisma.meetingLog.create({
      data: {
        title,
        meetingDate: meetingDate ? new Date(meetingDate) : new Date(),
        discussion,
        deliverables,
        actionItems,
        nextMeetingDate: nextMeetingDate ? new Date(nextMeetingDate) : null,
        supervisorId: session.userId,
        studentId,
      },
      include: {
        supervisor: { select: { name: true } },
        student: { select: { name: true } },
      },
    });

    return NextResponse.json({ message: 'Meeting log recorded successfully', meeting });
  } catch (error: any) {
    console.error('Create meeting error:', error);
    return NextResponse.json({ error: 'Failed to save meeting log' }, { status: 500 });
  }
}

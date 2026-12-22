import { NextRequest, NextResponse } from 'next/server';
import { getSessionFromRequest } from '@/lib/auth';
import { prisma } from '@/lib/prisma';

// GET: List defense schedules & panel scores
export async function GET(req: NextRequest) {
  const session = getSessionFromRequest(req);
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  try {
    let where: any = {};
    if (session.role === 'FYP_MEMBER') {
      const user = await prisma.user.findUnique({ where: { id: session.userId } });
      if (!user?.groupId) return NextResponse.json({ defenses: [] });
      where = { groupId: user.groupId };
    }

    const defenses = await prisma.defenseSchedule.findMany({
      where,
      include: {
        group: {
          include: {
            members: { select: { id: true, name: true, email: true } },
            repository: { select: { id: true, name: true, fullName: true } },
          },
        },
        scores: {
          include: {
            evaluator: { select: { id: true, name: true, role: true } },
          },
        },
      },
      orderBy: { scheduledAt: 'asc' },
    });

    return NextResponse.json({ defenses });
  } catch (error) {
    console.error('GET /api/defenses error:', error);
    return NextResponse.json({ error: 'Failed to fetch defense schedules' }, { status: 500 });
  }
}

// POST: Schedule a defense (Coordinator/Admin or Supervisor)
export async function POST(req: NextRequest) {
  const session = getSessionFromRequest(req);
  if (!session || (session.role !== 'UNI_HEAD' && session.role !== 'SUPERVISOR')) {
    return NextResponse.json({ error: 'Only Coordinator/Admin or Supervisor can schedule defenses' }, { status: 403 });
  }

  try {
    const { title, groupId, scheduledAt, room, panelNames } = await req.json();
    if (!title || !groupId || !scheduledAt || !room || !panelNames) {
      return NextResponse.json({ error: 'All defense schedule fields are required' }, { status: 400 });
    }

    const defense = await prisma.defenseSchedule.create({
      data: {
        title,
        groupId,
        scheduledAt: new Date(scheduledAt),
        room,
        panelNames,
      },
      include: { group: { include: { members: { select: { id: true } } } } },
    });

    if (defense.group.members.length > 0) {
      await prisma.notification.createMany({
        data: defense.group.members.map((m) => ({
          userId: m.id,
          title: 'Defense Scheduled',
          message: `"${title}" scheduled on ${new Date(scheduledAt).toLocaleString()} in ${room}. Panel: ${panelNames}`,
          type: 'DEFENSE',
        })),
      });
    }

    return NextResponse.json({ message: 'Defense scheduled successfully!', defense });
  } catch (error) {
    console.error('POST /api/defenses error:', error);
    return NextResponse.json({ error: 'Failed to schedule defense' }, { status: 500 });
  }
}

// PATCH: Panel Member or Supervisor enters defense score
export async function PATCH(req: NextRequest) {
  const session = getSessionFromRequest(req);
  if (!session || session.role === 'FYP_MEMBER') {
    return NextResponse.json({ error: 'Only Panel Members, Supervisors, or Admin can score defenses' }, { status: 403 });
  }

  try {
    const { defenseId, technicalScore, presentationScore, qaScore, remarks } = await req.json();
    if (!defenseId) return NextResponse.json({ error: 'defenseId is required' }, { status: 400 });

    const tech = Math.min(40, Math.max(0, Number(technicalScore || 0)));
    const pres = Math.min(30, Math.max(0, Number(presentationScore || 0)));
    const qa = Math.min(30, Math.max(0, Number(qaScore || 0)));
    const totalScore = tech + pres + qa;

    const score = await prisma.panelScore.upsert({
      where: {
        defenseId_evaluatorId: {
          defenseId,
          evaluatorId: session.userId,
        },
      },
      update: { technicalScore: tech, presentationScore: pres, qaScore: qa, totalScore, remarks: remarks || '' },
      create: {
        defenseId,
        evaluatorId: session.userId,
        technicalScore: tech,
        presentationScore: pres,
        qaScore: qa,
        totalScore,
        remarks: remarks || '',
      },
    });

    await prisma.defenseSchedule.update({
      where: { id: defenseId },
      data: { status: 'COMPLETED' },
    });

    return NextResponse.json({ message: `Defense score (${totalScore}/100) recorded!`, score });
  } catch (error) {
    console.error('PATCH /api/defenses error:', error);
    return NextResponse.json({ error: 'Failed to record defense score' }, { status: 500 });
  }
}

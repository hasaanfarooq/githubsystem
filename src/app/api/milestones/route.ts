import { NextRequest, NextResponse } from 'next/server';
import { getSessionFromRequest } from '@/lib/auth';
import { prisma } from '@/lib/prisma';

// GET: Fetch all academic milestones
export async function GET(req: NextRequest) {
  const session = getSessionFromRequest(req);
  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const milestones = await prisma.milestone.findMany({
      include: {
        grades: {
          include: {
            group: {
              include: {
                members: { select: { id: true, name: true, email: true } },
                repository: true,
              },
            },
            supervisor: { select: { id: true, name: true } },
          },
        },
      },
      orderBy: { deadline: 'asc' },
    });

    return NextResponse.json({ milestones });
  } catch (error: any) {
    console.error('Fetch milestones error:', error);
    return NextResponse.json({ error: 'Failed to fetch milestones' }, { status: 500 });
  }
}

// POST: Create or schedule an academic milestone (Uni Head or Supervisor)
export async function POST(req: NextRequest) {
  const session = getSessionFromRequest(req);
  if (!session || (session.role !== 'UNI_HEAD' && session.role !== 'SUPERVISOR')) {
    return NextResponse.json({ error: 'Only Academic Supervisors and Head can create milestones' }, { status: 403 });
  }

  try {
    const { title, phase, deadline, description, isLocked } = await req.json();

    if (!title || !deadline) {
      return NextResponse.json({ error: 'Title and deadline are required' }, { status: 400 });
    }

    const milestone = await prisma.milestone.create({
      data: {
        title,
        phase: phase || 'MID_TERM_EVALUATION',
        deadline: new Date(deadline),
        description: description || '',
        isLocked: !!isLocked,
      },
    });

    return NextResponse.json({ message: 'Milestone created successfully', milestone });
  } catch (error: any) {
    console.error('Create milestone error:', error);
    return NextResponse.json({ error: 'Failed to create milestone' }, { status: 500 });
  }
}

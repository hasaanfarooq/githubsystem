import { NextRequest, NextResponse } from 'next/server';
import { getVerifiedSession, isAdminRole, isStaffRole } from '@/lib/auth';
import { prisma } from '@/lib/prisma';

// GET: Fetch academic milestones (grades scoped by role; internalNotes stripped for students)
export async function GET(req: NextRequest) {
  const session = await getVerifiedSession(req);
  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    let gradeWhere: any = undefined;
    if (session.role === 'FYP_MEMBER') {
      const me = await prisma.user.findUnique({ where: { id: session.userId }, select: { groupId: true } });
      gradeWhere = me?.groupId ? { groupId: me.groupId } : { groupId: '__none__' };
    } else if (session.role === 'SUPERVISOR') {
      gradeWhere = { group: { members: { some: { supervisorId: session.userId } } } };
    }

    const milestones = await prisma.milestone.findMany({
      include: {
        grades: {
          where: gradeWhere,
          include: {
            group: {
              include: {
                members: { select: { id: true, name: true, email: true } },
                repository: {
                  select: { id: true, name: true, fullName: true, htmlUrl: true, isLocked: true },
                },
              },
            },
            supervisor: { select: { id: true, name: true } },
          },
        },
      },
      orderBy: { deadline: 'asc' },
    });

    // Strictly strip confidential internalNotes for students
    const safeMilestones =
      session.role === 'FYP_MEMBER'
        ? milestones.map((m) => ({
            ...m,
            grades: m.grades.map(({ internalNotes: _omit, ...rest }) => rest),
          }))
        : milestones;

    return NextResponse.json({ milestones: safeMilestones });
  } catch (error: any) {
    console.error('Fetch milestones error:', error);
    return NextResponse.json({ error: 'Failed to fetch milestones' }, { status: 500 });
  }
}

// POST: Create or schedule an academic milestone (FYP Head, Admin, or Supervisor)
export async function POST(req: NextRequest) {
  const session = await getVerifiedSession(req);
  if (!session || !isStaffRole(session.role)) {
    return NextResponse.json({ error: 'Only Supervisors, FYP Head, or Admin can create milestones' }, { status: 403 });
  }

  try {
    const { title, phase, deadline, description, isLocked } = await req.json();

    if (!title || !deadline) {
      return NextResponse.json({ error: 'Title and deadline are required' }, { status: 400 });
    }

    const milestone = await prisma.milestone.create({
      data: {
        title: String(title).trim().slice(0, 120),
        phase: phase || 'MID_TERM_EVALUATION',
        deadline: new Date(deadline),
        description: String(description || '').slice(0, 500),
        isLocked: !!isLocked,
      },
    });

    return NextResponse.json({ message: 'Milestone created successfully', milestone });
  } catch (error: any) {
    console.error('Create milestone error:', error);
    return NextResponse.json({ error: 'Failed to create milestone' }, { status: 500 });
  }
}

// DELETE: Remove a milestone deadline (FYP Head or Admin)
export async function DELETE(req: NextRequest) {
  const session = await getVerifiedSession(req);
  if (!session || !isAdminRole(session.role)) {
    return NextResponse.json({ error: 'Only FYP Head or Admin can delete milestones' }, { status: 403 });
  }

  try {
    const { searchParams } = new URL(req.url);
    const id = searchParams.get('id');
    if (!id) {
      return NextResponse.json({ error: 'Milestone ID is required' }, { status: 400 });
    }

    await prisma.milestone.delete({ where: { id } });
    return NextResponse.json({ message: 'Deadline removed successfully' });
  } catch (error: any) {
    console.error('Delete milestone error:', error);
    return NextResponse.json({ error: 'Failed to delete milestone' }, { status: 500 });
  }
}

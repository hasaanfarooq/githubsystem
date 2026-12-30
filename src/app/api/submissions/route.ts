import { NextRequest, NextResponse } from 'next/server';
import { getVerifiedSession } from '@/lib/auth';
import { isSafeHttpUrl } from '@/lib/security';
import { prisma } from '@/lib/prisma';

// GET: List phase submissions (scoped by role)
export async function GET(req: NextRequest) {
  const session = await getVerifiedSession(req);
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  try {
    let where: any = {};
    if (session.role === 'FYP_MEMBER') {
      const user = await prisma.user.findUnique({ where: { id: session.userId }, select: { groupId: true } });
      if (!user?.groupId) return NextResponse.json({ submissions: [] });
      where = { groupId: user.groupId };
    } else if (session.role === 'SUPERVISOR') {
      where = { group: { members: { some: { supervisorId: session.userId } } } };
    }

    const submissions = await prisma.phaseSubmission.findMany({
      where,
      include: {
        group: { select: { id: true, name: true } },
        comments: {
          include: { author: { select: { id: true, name: true, role: true } } },
          orderBy: { createdAt: 'asc' },
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    return NextResponse.json({ submissions });
  } catch (error) {
    console.error('GET /api/submissions error:', error);
    return NextResponse.json({ error: 'Failed to fetch submissions' }, { status: 500 });
  }
}

// POST: Upload a new versioned phase document (strictly validates http/https URLs)
export async function POST(req: NextRequest) {
  const session = await getVerifiedSession(req);
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  try {
    const { phase, title, docType, fileUrl, notes, similarityScore, plagiarismUrl } = await req.json();
    if (!title || !fileUrl) {
      return NextResponse.json({ error: 'Title and Document URL/Link are required' }, { status: 400 });
    }

    if (!isSafeHttpUrl(String(fileUrl))) {
      return NextResponse.json({ error: 'Document URL must be a valid http:// or https:// link' }, { status: 400 });
    }
    if (plagiarismUrl && !isSafeHttpUrl(String(plagiarismUrl))) {
      return NextResponse.json({ error: 'Plagiarism report URL must be a valid http:// or https:// link' }, { status: 400 });
    }

    const user = await prisma.user.findUnique({ where: { id: session.userId }, select: { groupId: true } });
    if (!user?.groupId) {
      return NextResponse.json({ error: 'Create or join an FYP Group first' }, { status: 400 });
    }

    const prevVersions = await prisma.phaseSubmission.count({
      where: { groupId: user.groupId, phase: phase || 'SRS', docType: docType || 'REPORT' },
    });

    const sim = similarityScore !== undefined && similarityScore !== '' ? Number(similarityScore) : null;
    const plagStatus = sim === null ? 'PENDING' : sim <= 20 ? 'PASSED' : 'FLAGGED';

    const submission = await prisma.phaseSubmission.create({
      data: {
        phase: phase || 'SRS',
        title: String(title).trim().slice(0, 200),
        docType: docType || 'REPORT',
        fileUrl: String(fileUrl).trim(),
        notes: String(notes || '').slice(0, 2000),
        version: prevVersions + 1,
        similarityScore: sim,
        plagiarismUrl: plagiarismUrl ? String(plagiarismUrl).trim() : null,
        plagiarismStatus: plagStatus,
        groupId: user.groupId,
      },
    });

    return NextResponse.json({ message: `Document v${prevVersions + 1} submitted!`, submission });
  } catch (error) {
    console.error('POST /api/submissions error:', error);
    return NextResponse.json({ error: 'Failed to submit document' }, { status: 500 });
  }
}

// PATCH: Update Turnitin/Plagiarism check result
export async function PATCH(req: NextRequest) {
  const session = await getVerifiedSession(req);
  if (!session || session.role === 'FYP_MEMBER') {
    return NextResponse.json({ error: 'Only Supervisors/Admin can verify plagiarism checks' }, { status: 403 });
  }

  try {
    const { submissionId, similarityScore, plagiarismUrl } = await req.json();
    if (!submissionId) {
      return NextResponse.json({ error: 'submissionId is required' }, { status: 400 });
    }
    if (plagiarismUrl && !isSafeHttpUrl(String(plagiarismUrl))) {
      return NextResponse.json({ error: 'Plagiarism report URL must be a valid http:// or https:// link' }, { status: 400 });
    }

    const existing = await prisma.phaseSubmission.findUnique({
      where: { id: submissionId },
      include: { group: { include: { members: { select: { supervisorId: true } } } } },
    });
    if (!existing) {
      return NextResponse.json({ error: 'Submission not found' }, { status: 404 });
    }
    if (
      session.role === 'SUPERVISOR' &&
      !existing.group.members.some((m) => m.supervisorId === session.userId)
    ) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    const sim = Number(similarityScore);
    const plagiarismStatus = sim <= 20 ? 'PASSED' : 'FLAGGED';

    const updated = await prisma.phaseSubmission.update({
      where: { id: submissionId },
      data: {
        similarityScore: sim,
        plagiarismUrl: plagiarismUrl ? String(plagiarismUrl).trim() : null,
        plagiarismStatus,
      },
    });

    return NextResponse.json({ message: 'Plagiarism report updated', submission: updated });
  } catch (error) {
    console.error('PATCH /api/submissions error:', error);
    return NextResponse.json({ error: 'Failed to update plagiarism report' }, { status: 500 });
  }
}

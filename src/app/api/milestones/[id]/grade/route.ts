import { NextRequest, NextResponse } from 'next/server';
import { getVerifiedSession, isStaffRole } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { getRepoCommits } from '@/lib/github';

// POST: Submit Rubric Grade & Lock Commit SHA for a milestone
export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await getVerifiedSession(req);
  if (!session || !isStaffRole(session.role)) {
    return NextResponse.json({ error: 'Only Supervisors, FYP Head, and Admin can evaluate milestones' }, { status: 403 });
  }

  const { id } = await params; // milestoneId

  try {
    const {
      groupId,
      codeQualityScore,
      gitConsistencyScore,
      documentationScore,
      presentationScore,
      publicRemarks,
      internalNotes,
    } = await req.json();

    if (!groupId) {
      return NextResponse.json({ error: 'Group ID is required' }, { status: 400 });
    }

    const group = await prisma.fypGroup.findUnique({
      where: { id: groupId },
      include: { repository: true, members: { select: { supervisorId: true } } },
    });

    if (!group) {
      return NextResponse.json({ error: 'Group not found' }, { status: 404 });
    }

    if (
      session.role === 'SUPERVISOR' &&
      !group.members.some((m) => m.supervisorId === session.userId)
    ) {
      return NextResponse.json({ error: 'Forbidden: You can only evaluate groups you supervise' }, { status: 403 });
    }

    // Auto-fetch and capture the exact latest Git Commit SHA to freeze the submission
    let latestSha = null;
    if (group.repository) {
      const [owner, repoName] = group.repository.fullName.split('/');
      const commits = await getRepoCommits(owner, repoName);
      if (commits && commits.length > 0) {
        latestSha = commits[0].sha;
      }
    }

    const totalScore =
      Math.min(100, Math.max(0, Number(codeQualityScore || 0))) +
      Math.min(100, Math.max(0, Number(gitConsistencyScore || 0))) +
      Math.min(100, Math.max(0, Number(documentationScore || 0))) +
      Math.min(100, Math.max(0, Number(presentationScore || 0)));

    const grade = await prisma.milestoneGrade.upsert({
      where: {
        milestoneId_groupId: {
          milestoneId: id,
          groupId,
        },
      },
      update: {
        codeQualityScore: Number(codeQualityScore || 0),
        gitConsistencyScore: Number(gitConsistencyScore || 0),
        documentationScore: Number(documentationScore || 0),
        presentationScore: Number(presentationScore || 0),
        totalScore,
        lockedCommitSha: latestSha,
        publicRemarks: publicRemarks || '',
        internalNotes: internalNotes || '',
        supervisorId: session.userId,
      },
      create: {
        milestoneId: id,
        groupId,
        supervisorId: session.userId,
        lockedCommitSha: latestSha,
        codeQualityScore: Number(codeQualityScore || 0),
        gitConsistencyScore: Number(gitConsistencyScore || 0),
        documentationScore: Number(documentationScore || 0),
        presentationScore: Number(presentationScore || 0),
        totalScore,
        publicRemarks: publicRemarks || '',
        internalNotes: internalNotes || '',
      },
    });

    return NextResponse.json({
      message: 'Rubric evaluation saved & latest Git commit SHA frozen successfully!',
      grade,
    });
  } catch (error: any) {
    console.error('Submit grade error:', error);
    return NextResponse.json({ error: 'Failed to record rubric grade' }, { status: 500 });
  }
}

import { NextRequest, NextResponse } from 'next/server';
import { getSessionFromRequest } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { deleteGitHubRepo } from '@/lib/github';

export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = getSessionFromRequest(req);
  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  // Strictly University Head (Admin) has full authority to delete any repository
  if (session.role !== 'UNI_HEAD') {
    return NextResponse.json(
      { error: 'Forbidden: Only the University Head has authority to delete repositories.' },
      { status: 403 }
    );
  }

  const { id } = await params;

  try {
    const repo = await prisma.repository.findUnique({
      where: { id },
    });

    if (!repo) {
      return NextResponse.json({ error: 'Repository not found' }, { status: 404 });
    }

    const [owner, repoName] = repo.fullName.split('/');

    // Delete from GitHub
    try {
      await deleteGitHubRepo(owner, repoName);
    } catch (ghErr) {
      console.warn('GitHub deletion warning (may already be deleted on remote):', ghErr);
    }

    // Delete from Neon DB
    await prisma.repository.delete({
      where: { id },
    });

    return NextResponse.json({ message: 'Repository deleted successfully from GitHub and Database' });
  } catch (error: any) {
    console.error('Delete repo error:', error);
    return NextResponse.json({ error: 'Failed to delete repository' }, { status: 500 });
  }
}

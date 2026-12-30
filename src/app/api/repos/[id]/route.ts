import { NextRequest, NextResponse } from 'next/server';
import { getVerifiedSession, isAdminRole } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { deleteGitHubRepo } from '@/lib/github';

export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await getVerifiedSession(req);
  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  // University Head, FYP Head, and Admin have authority to delete repositories
  if (!isAdminRole(session.role)) {
    return NextResponse.json(
      { error: 'Forbidden: Only FYP Head or Admin has authority to delete repositories.' },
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

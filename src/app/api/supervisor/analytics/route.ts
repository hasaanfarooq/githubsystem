import { NextRequest, NextResponse } from 'next/server';
import { getVerifiedSession, isStaffRole } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { getRepoCommits } from '@/lib/github';
import { matchCommitAuthor } from '@/lib/commit-match';
import { checkRateLimit } from '@/lib/rateLimit';

export async function GET(req: NextRequest) {
  const session = await getVerifiedSession(req);
  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  if (!isStaffRole(session.role)) {
    return NextResponse.json({ error: 'Forbidden: Staff access required' }, { status: 403 });
  }

  try {
    let forceRefresh = new URL(req.url).searchParams.get('refresh') === '1';
    if (forceRefresh && !(await checkRateLimit(`gh-refresh:${session.userId}`, 5, 60_000))) {
      forceRefresh = false;
    }
    const whereClause =
      session.role === 'SUPERVISOR'
        ? { members: { some: { supervisorId: session.userId } } }
        : undefined;

    const groups = await prisma.fypGroup.findMany({
      where: whereClause,
      include: {
        members: { select: { id: true, name: true, email: true, githubUsername: true } },
        repository: true,
      },
    });

    const analyticsResults = (
      await Promise.all(
        groups.map(async (group) => {
          if (!group.repository) return null;

          const [owner, repoName] = group.repository.fullName.split('/');
          const rawCommits = await getRepoCommits(owner, repoName, forceRefresh);

          const memberStats = group.members.map((m) => ({
            id: m.id,
            name: m.name,
            email: m.email.toLowerCase(),
            githubUsername: (m.githubUsername || '').toLowerCase(),
            count: 0,
            percentage: 0,
          }));

          let totalLogged = 0;
          const unlinked: Record<string, number> = {};
          (rawCommits || []).forEach((c: any) => {
            const matched = matchCommitAuthor(c, memberStats);
            if (matched) {
              matched.count += 1;
            } else {
              const who = c.author?.login || c.commit?.author?.name || 'Unknown';
              unlinked[who] = (unlinked[who] || 0) + 1;
            }
            totalLogged += 1;
          });

          const contributionsList = [
            ...memberStats.map((m) => ({
              id: m.id,
              name: m.name,
              githubUsername: m.githubUsername || null,
              count: m.count,
              percentage: totalLogged > 0 ? Math.round((m.count / totalLogged) * 100) : 0,
              linked: true,
            })),
            ...Object.entries(unlinked).map(([who, count]) => ({
              id: `unlinked-${who}`,
              name: `${who} (not a member)`,
              githubUsername: who,
              count,
              percentage: totalLogged > 0 ? Math.round((count / totalLogged) * 100) : 0,
              linked: false,
            })),
          ];

          const commitActivity: Record<string, number> = {};
          const recentCommits = (rawCommits || []).slice(0, 10).map((c: any) => ({
            sha: c.sha.substring(0, 7),
            message: c.commit.message,
            author: c.commit.author?.name || c.author?.login || 'Unknown',
            date: c.commit.author?.date,
          }));

          (rawCommits || []).forEach((c: any) => {
            const dateStr = c.commit?.author?.date?.split('T')[0] || 'Unknown';
            commitActivity[dateStr] = (commitActivity[dateStr] || 0) + 1;
          });

          const timeline = Object.entries(commitActivity)
            .map(([date, count]) => ({ date, count }))
            .sort((a, b) => a.date.localeCompare(b.date));

          // Rolling 24-week calendar breakdown (auto-advances each week)
          const TOTAL_WEEKS = 24;
          const weeklyCounts = Array(TOTAL_WEEKS).fill(0);
          const nowMs = Date.now();
          const weekLabels = Array.from({ length: TOTAL_WEEKS }, (_, i) => {
            const weeksAgo = TOTAL_WEEKS - 1 - i;
            if (weeksAgo === 0) return 'This Wk';
            const d = new Date(nowMs - weeksAgo * 7 * 86_400_000);
            return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
          });
          (rawCommits || []).forEach((c: any, idx: number) => {
            const msg = String(c.commit?.message || '').trim().toLowerCase();
            if (idx === rawCommits.length - 1 && msg === 'initial commit') return;
            const dStr = c.commit?.author?.date;
            if (!dStr) return;
            const daysAgo = Math.max(0, Math.floor((nowMs - new Date(dStr).getTime()) / 86_400_000));
            const weeksAgo = Math.floor(daysAgo / 7);
            if (weeksAgo >= 0 && weeksAgo < TOTAL_WEEKS) {
              weeklyCounts[TOTAL_WEEKS - 1 - weeksAgo] += 1;
            }
          });
          const maxWeek = Math.max(1, ...weeklyCounts);
          const weeklyRetention = weeklyCounts.map((cnt) => Number((cnt / maxWeek).toFixed(2)));

          return {
            groupId: group.id,
            groupName: group.name,
            repoId: group.repository.id,
            repoName: group.repository.name,
            fullName: group.repository.fullName,
            htmlUrl: group.repository.htmlUrl,
            cloneUrl: group.repository.cloneUrl,
            isLocked: group.repository.isLocked,
            members: group.members.map(({ id, name, email, githubUsername }) => ({ id, name, email, githubUsername })),
            totalCommits: rawCommits.length,
            contributions: contributionsList,
            recentCommits,
            timeline,
            weekLabels,
            weeklyCounts,
            weeklyRetention,
            lastActivity: rawCommits.length > 0 ? rawCommits[0]?.commit?.author?.date : group.repository.updatedAt,
          };
        })
      )
    ).filter(Boolean);

    return NextResponse.json({
      analytics: analyticsResults,
      totalGroups: analyticsResults.length,
    });
  } catch (error: any) {
    console.error('Analytics error:', error);
    return NextResponse.json({ error: 'Failed to generate group analytics' }, { status: 500 });
  }
}

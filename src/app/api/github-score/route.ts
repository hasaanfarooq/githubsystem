import { NextRequest, NextResponse } from 'next/server';
import { getVerifiedSession } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { getRepoCommits } from '@/lib/github';
import { matchCommitAuthor } from '@/lib/commit-match';
import { checkRateLimit } from '@/lib/rateLimit';

// Standout Differentiator: Objective GitHub Activity-Based Progress Scoring (0 - 100)
export async function GET(req: NextRequest) {
  const session = await getVerifiedSession(req);
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  if (session.role === 'PANEL_MEMBER') return NextResponse.json({ error: 'Forbidden' }, { status: 403 });

  try {
    let forceRefresh = new URL(req.url).searchParams.get('refresh') === '1';
    if (forceRefresh && !(await checkRateLimit(`gh-refresh:${session.userId}`, 5, 60_000))) {
      forceRefresh = false;
    }

    let where: any = {};
    if (session.role === 'FYP_MEMBER') {
      const user = await prisma.user.findUnique({ where: { id: session.userId }, select: { groupId: true } });
      if (!user?.groupId) return NextResponse.json({ scores: [] });
      where = { id: user.groupId };
    } else if (session.role === 'SUPERVISOR') {
      where = { members: { some: { supervisorId: session.userId } } };
    }

    const groups = await prisma.fypGroup.findMany({
      where,
      include: {
        members: { select: { id: true, name: true, email: true, rollNumber: true, githubUsername: true } },
        repository: true,
      },
    });

    const scores = (
      await Promise.all(
        groups.map(async (g) => {
          if (!g.repository) return null;
          const [owner, repoName] = g.repository.fullName.split('/');
          const commits = await getRepoCommits(owner, repoName, forceRefresh);

          const totalCommits = commits.length;
          const uniqueDays = new Set(
            commits.map((c: any) => c.commit?.author?.date?.split('T')[0]).filter(Boolean)
          ).size;

          let daysSinceLast = 999;
          if (totalCommits > 0 && commits[0]?.commit?.author?.date) {
            const lastDate = new Date(commits[0].commit.author.date).getTime();
            daysSinceLast = Math.floor((Date.now() - lastDate) / (1000 * 60 * 60 * 24));
          }

          const volumeScore = Math.min(35, Math.round((totalCommits / 20) * 35));
          const consistencyScore = Math.min(35, Math.round((uniqueDays / 10) * 35));
          const recencyScore =
            totalCommits === 0 ? 0 : daysSinceLast <= 3 ? 30 : daysSinceLast <= 7 ? 22 : daysSinceLast <= 14 ? 12 : 5;

          const overallScore = volumeScore + consistencyScore + recencyScore;

          const activityMap: Record<string, number> = {};
          const authorMap: Record<string, number> = {};
          commits.forEach((c: any) => {
            const d = c.commit?.author?.date?.split('T')[0];
            if (d) activityMap[d] = (activityMap[d] || 0) + 1;
            const author = c.commit?.author?.name || c.author?.login || 'Unknown';
            authorMap[author] = (authorMap[author] || 0) + 1;
          });

          const timeline = Object.entries(activityMap)
            .map(([date, count]) => ({ date, count }))
            .sort((a, b) => a.date.localeCompare(b.date));

          // Compute 4-week activity breakdown (W0 = 3w ago, W1 = 2w ago, W2 = 1w ago, W3 = this week)
          const weekCounts = [0, 0, 0, 0];
          const nowMs = Date.now();
          commits.forEach((c: any) => {
            const dStr = c.commit?.author?.date;
            if (!dStr) return;
            const daysAgo = Math.floor((nowMs - new Date(dStr).getTime()) / 86_400_000);
            const weekIdx = 3 - Math.min(3, Math.floor(daysAgo / 7));
            if (weekIdx >= 0 && weekIdx <= 3) weekCounts[weekIdx] += 1;
          });
          const maxWeek = Math.max(1, ...weekCounts);
          const weeklyRetention = weekCounts.map((cnt) => Number((cnt / maxWeek).toFixed(2)));

          const contributors = Object.entries(authorMap).map(([name, count]) => ({ name, count }));

          const commitOwner = commits.map((c: any) => matchCommitAuthor(c, g.members)?.id || null);
          const studentReports = g.members.map((m) => {
            let mCommits = 0;
            let lastDate: string | null = null;
            commits.forEach((c: any, i: number) => {
              if (commitOwner[i] === m.id) {
                mCommits += 1;
                if (!lastDate && c.commit?.author?.date) lastDate = c.commit.author.date;
              }
            });
            return {
              id: m.id,
              name: m.name,
              email: m.email,
              rollNumber: m.rollNumber || 'N/A',
              githubUsername: m.githubUsername || null,
              commits: mCommits,
              percentage: totalCommits > 0 ? Math.round((mCommits / totalCommits) * 100) : 0,
              lastCommitDate: lastDate,
            };
          });

          const recentCommits = commits.slice(0, 6).map((c: any, idx: number) => ({
            id: c.sha || String(idx),
            who: c.commit?.author?.name || c.author?.login || 'Unknown',
            kind: 'commit' as const,
            text: `committed to ${g.repository!.name}`,
            detail: `${c.commit?.message || ''} (${new Date(c.commit?.author?.date || Date.now()).toLocaleString()})`,
            ago: c.commit?.author?.date ? new Date(c.commit.author.date).toLocaleDateString() : 'recent',
            unread: idx < 2,
          }));

          return {
            groupId: g.id,
            groupName: g.name,
            repoFullName: g.repository.fullName,
            totalCommits,
            activeDays: uniqueDays,
            daysSinceLastCommit: totalCommits === 0 ? null : daysSinceLast,
            volumeScore,
            consistencyScore,
            recencyScore,
            overallScore,
            timeline,
            weeklyRetention,
            recentCommits,
            contributors,
            studentReports,
            gradeLabel:
              overallScore >= 85
                ? 'Excellent Momentum'
                : overallScore >= 65
                ? 'Steady Progress'
                : overallScore >= 40
                ? 'Needs Consistency'
                : 'At Risk / Inactive',
          };
        })
      )
    ).filter(Boolean);

    return NextResponse.json({ scores });
  } catch (error) {
    console.error('GET /api/github-score error:', error);
    return NextResponse.json({ error: 'Failed to compute GitHub progress scores' }, { status: 500 });
  }
}

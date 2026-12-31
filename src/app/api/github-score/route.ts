import { NextRequest, NextResponse } from 'next/server';
import { getVerifiedSession } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { getRepoCommits } from '@/lib/github';
import { matchCommitAuthor } from '@/lib/commit-match';
import { checkRateLimit } from '@/lib/rateLimit';

// Objective GitHub Activity-Based FYP Progress Score (0 - 100)
// 1. Code Updates (/35)       — real commits excluding GitHub's auto "Initial commit"
// 2. Work Regularity (/30)    — distinct active days worked across the project
// 3. Team Participation (/20) — % of assigned group members who have committed
// 4. Recent Activity (/15)    — recency of last real commit, scaled by actual work done (so 1 commit today != full points)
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
          const allCommits = await getRepoCommits(owner, repoName, forceRefresh);

          // Exclude GitHub's auto-generated "Initial commit" (oldest commit created by auto_init)
          const commits = allCommits.filter((c: any, idx: number) => {
            const msg = String(c.commit?.message || '').trim().toLowerCase();
            const isOldest = idx === allCommits.length - 1;
            return !(isOldest && msg === 'initial commit');
          });

          const totalCommits = commits.length;
          const uniqueDays = new Set(
            commits.map((c: any) => c.commit?.author?.date?.split('T')[0]).filter(Boolean)
          ).size;

          let daysSinceLast = 999;
          if (totalCommits > 0 && commits[0]?.commit?.author?.date) {
            const lastDate = new Date(commits[0].commit.author.date).getTime();
            daysSinceLast = Math.max(0, Math.floor((Date.now() - lastDate) / (1000 * 60 * 60 * 24)));
          }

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

          // Compute rolling 24-week calendar history (full 6-month FYP semester, auto-advances every week)
          const TOTAL_WEEKS = 24;
          const weekCounts = Array(TOTAL_WEEKS).fill(0);
          const nowMs = Date.now();
          const weekLabels = Array.from({ length: TOTAL_WEEKS }, (_, i) => {
            const weeksAgo = TOTAL_WEEKS - 1 - i;
            if (weeksAgo === 0) return 'This Wk';
            const d = new Date(nowMs - weeksAgo * 7 * 86_400_000);
            return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
          });

          commits.forEach((c: any) => {
            const dStr = c.commit?.author?.date;
            if (!dStr) return;
            const daysAgo = Math.max(0, Math.floor((nowMs - new Date(dStr).getTime()) / 86_400_000));
            const weeksAgo = Math.floor(daysAgo / 7);
            if (weeksAgo >= 0 && weeksAgo < TOTAL_WEEKS) {
              const weekIdx = TOTAL_WEEKS - 1 - weeksAgo;
              weekCounts[weekIdx] += 1;
            }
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

          const totalMembers = g.members.length;
          const activeMembers = studentReports.filter((st) => st.commits > 0).length;

          // Fair, realistic 100-point FYP rubric:
          // 1. Code Updates (0 - 35): scales up to 25 real commits
          const volumeScore = Math.min(35, Math.round((totalCommits / 25) * 35));
          // 2. Work Regularity (0 - 30): scales up to 12 distinct active days
          const consistencyScore = Math.min(30, Math.round((uniqueDays / 12) * 30));
          // 3. Team Participation (0 - 20): share of assigned students who pushed commits
          const teamworkScore = totalMembers > 0 ? Math.round((activeMembers / totalMembers) * 20) : 0;
          // 4. Recent Activity (0 - 15): scaled by work done (needs >= 5 real commits to unlock full 15 pts)
          const rawRecency =
            totalCommits === 0 ? 0 : daysSinceLast <= 3 ? 15 : daysSinceLast <= 7 ? 11 : daysSinceLast <= 14 ? 6 : daysSinceLast <= 30 ? 3 : 0;
          const recencyScore = Math.round(rawRecency * Math.min(1, totalCommits / 5));

          const overallScore = volumeScore + consistencyScore + teamworkScore + recencyScore;

          const recentCommits = commits.slice(0, 6).map((c: any, idx: number) => ({
            id: c.sha || String(idx),
            who: c.commit?.author?.name || c.author?.login || 'Unknown',
            kind: 'commit' as const,
            text: `committed to ${g.repository!.name}`,
            detail: `${c.commit?.message || ''} (${new Date(c.commit?.author?.date || Date.now()).toLocaleString()})`,
            ago: c.commit?.author?.date ? new Date(c.commit.author.date).toLocaleDateString() : 'recent',
            unread: idx < 2,
          }));

          const gradeLabel =
            totalCommits === 0
              ? 'Not Started'
              : overallScore >= 75
              ? 'Strong Momentum'
              : overallScore >= 50
              ? 'Steady Progress'
              : overallScore >= 25
              ? 'Early Progress'
              : 'Just Started / At Risk';

          return {
            groupId: g.id,
            groupName: g.name,
            repoFullName: g.repository.fullName,
            totalCommits,
            activeDays: uniqueDays,
            activeMembers,
            totalMembers,
            daysSinceLastCommit: totalCommits === 0 ? null : daysSinceLast,
            volumeScore,
            consistencyScore,
            teamworkScore,
            recencyScore,
            overallScore,
            timeline,
            weekLabels,
            weeklyCounts: weekCounts,
            weeklyRetention,
            recentCommits,
            contributors,
            studentReports,
            gradeLabel,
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

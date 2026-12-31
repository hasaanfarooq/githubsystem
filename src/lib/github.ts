import { Octokit } from '@octokit/rest';
import { prisma } from '@/lib/prisma';

const GITHUB_PAT = (process.env.GITHUB_PAT || '').trim().replace(/^["']|["']$/g, '');

export const octokit = new Octokit({
  auth: GITHUB_PAT,
});

export async function getAuthenticatedUser() {
  const { data } = await octokit.users.getAuthenticated();
  return data;
}

// Resilient repo creation with retry on transient GitHub 502/503/504 edge errors
export async function createGitHubRepo(repoName: string, isPrivate: boolean = true) {
  const maxRetries = 3;
  let lastError: any = null;

  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    try {
      const { data } = await octokit.repos.createForAuthenticatedUser({
        name: repoName,
        description: 'FYP Project Repository managed by FYP Governance System',
        private: isPrivate,
        auto_init: true, // creates an initial README so commits/branches exist
      });
      return data;
    } catch (err: any) {
      lastError = err;
      // If error is transient (500, 502, 503, 504), wait and retry
      if (err.status >= 500 && attempt < maxRetries) {
        console.warn(`GitHub API transient error ${err.status} on attempt ${attempt}. Retrying in 1.5s...`);
        await new Promise((res) => setTimeout(res, 1500));
        
        // Check if repo was actually created despite 502 gateway timeout
        try {
          const authUser = await getAuthenticatedUser();
          const existing = await octokit.repos.get({
            owner: authUser.login,
            repo: repoName,
          });
          if (existing.data) {
            console.log(`Repo ${repoName} was successfully created on GitHub despite transient 502.`);
            return existing.data;
          }
        } catch {
          // not created yet, proceed to retry
        }
      } else {
        throw err;
      }
    }
  }

  throw lastError;
}

export async function deleteGitHubRepo(owner: string, repo: string) {
  const res = await octokit.repos.delete({
    owner,
    repo,
  });
  return res.data;
}

export async function addRepoCollaborator(owner: string, repo: string, username: string) {
  const { data } = await octokit.repos.addCollaborator({
    owner,
    repo,
    username: username.trim(),
    permission: 'push',
  });
  return data;
}

export async function removeRepoCollaborator(owner: string, repo: string, username: string) {
  const { data } = await octokit.repos.removeCollaborator({
    owner,
    repo,
    username: username.trim(),
  });
  return data;
}

const commitsCache = new Map<string, { data: any[]; expiresAt: number }>();
const CACHE_TTL_MS = 3 * 60_000;

export async function invalidateRepoCache(owner: string, repo: string) {
  const key = `commits:${owner}/${repo}`;
  commitsCache.delete(key);
  try {
    await prisma.githubCache.deleteMany({ where: { key } });
  } catch {
    // ignore cache deletion failure
  }
}

export async function getRepoCommits(owner: string, repo: string, forceRefresh = false) {
  const key = `commits:${owner}/${repo}`;
  const now = Date.now();

  if (!forceRefresh) {
    // L1: in-memory cache
    const memCached = commitsCache.get(key);
    if (memCached && memCached.expiresAt > now) {
      return memCached.data;
    }

    // L2: persistent PostgreSQL cache (shared across Vercel serverless instances)
    try {
      const dbCached = await prisma.githubCache.findUnique({ where: { key } });
      if (dbCached && dbCached.expiresAt.getTime() > now && Array.isArray(dbCached.payload)) {
        const rows = dbCached.payload as any[];
        commitsCache.set(key, { data: rows, expiresAt: dbCached.expiresAt.getTime() });
        return rows;
      }
    } catch {
      // fall through to live GitHub fetch
    }
  }

  try {
    const { data } = await octokit.repos.listCommits({
      owner,
      repo,
      per_page: 100,
    });
    const expiresAt = new Date(now + CACHE_TTL_MS);
    commitsCache.set(key, { data, expiresAt: expiresAt.getTime() });

    // Store slimmed commit payload in DB cache
    const slim = data.map((c: any) => ({
      sha: c.sha,
      html_url: c.html_url,
      author: c.author ? { login: c.author.login, avatar_url: c.author.avatar_url } : null,
      commit: {
        message: c.commit?.message || '',
        author: {
          name: c.commit?.author?.name || '',
          email: c.commit?.author?.email || '',
          date: c.commit?.author?.date || '',
        },
      },
    }));

    prisma.githubCache
      .upsert({
        where: { key },
        create: { key, payload: slim as any, expiresAt },
        update: { payload: slim as any, expiresAt },
      })
      .catch(() => {});

    return data;
  } catch {
    return [];
  }
}

export interface RepoAccessSnapshot {
  collaborators: string[];
  pendingInvites: Array<{ id: number; login: string; createdAt: string }>;
}

const accessCache = new Map<string, { data: RepoAccessSnapshot; expiresAt: number }>();

export async function getRepoAccessSnapshot(
  owner: string,
  repo: string,
  forceRefresh = false
): Promise<RepoAccessSnapshot> {
  const key = `access:${owner}/${repo}`;
  const now = Date.now();
  if (!forceRefresh) {
    const cached = accessCache.get(key);
    if (cached && cached.expiresAt > now) return cached.data;
  }

  const [collabRes, inviteRes] = await Promise.allSettled([
    octokit.repos.listCollaborators({ owner, repo, per_page: 50 }),
    octokit.repos.listInvitations({ owner, repo, per_page: 50 }),
  ]);

  const collaborators =
    collabRes.status === 'fulfilled'
      ? collabRes.value.data.map((u) => (u.login || '').toLowerCase()).filter(Boolean)
      : [];

  const pendingInvites =
    inviteRes.status === 'fulfilled'
      ? inviteRes.value.data
          .map((inv) => ({
            id: inv.id,
            login: (inv.invitee?.login || '').toLowerCase(),
            createdAt: inv.created_at || '',
          }))
          .filter((inv) => !!inv.login)
      : [];

  const snapshot: RepoAccessSnapshot = { collaborators, pendingInvites };
  accessCache.set(key, { data: snapshot, expiresAt: now + 60_000 });
  return snapshot;
}

export function invalidateAccessCache(owner: string, repo: string) {
  accessCache.delete(`access:${owner}/${repo}`);
}

export async function getRepoBranches(owner: string, repo: string) {
  try {
    const { data } = await octokit.repos.listBranches({
      owner,
      repo,
    });
    return data;
  } catch {
    return [];
  }
}

export async function getRepoContents(owner: string, repo: string, path: string = '') {
  try {
    const { data } = await octokit.repos.getContent({
      owner,
      repo,
      path,
    });
    return data;
  } catch {
    return null;
  }
}

export async function commitFileDirectly(
  owner: string,
  repo: string,
  path: string,
  message: string,
  content: string,
  sha?: string
) {
  let fileSha = sha;
  if (!fileSha) {
    try {
      const existing = await octokit.repos.getContent({ owner, repo, path });
      if (!Array.isArray(existing.data) && 'sha' in existing.data) {
        fileSha = existing.data.sha;
      }
    } catch {
      // File does not exist yet; creating a new file does not need sha
    }
  }

  const encodedContent = Buffer.from(content).toString('base64');
  const { data } = await octokit.repos.createOrUpdateFileContents({
    owner,
    repo,
    path,
    message,
    content: encodedContent,
    sha: fileSha || undefined,
  });
  await invalidateRepoCache(owner, repo);
  return data;
}

import { Octokit } from '@octokit/rest';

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

export async function getRepoCommits(owner: string, repo: string) {
  const key = `${owner}/${repo}`;
  const cached = commitsCache.get(key);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.data;
  }
  try {
    const { data } = await octokit.repos.listCommits({
      owner,
      repo,
      per_page: 50,
    });
    commitsCache.set(key, { data, expiresAt: Date.now() + 3 * 60_000 });
    return data;
  } catch {
    return [];
  }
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
  commitsCache.delete(`${owner}/${repo}`);
  return data;
}

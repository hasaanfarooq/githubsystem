export interface MatchableMember {
  id: string;
  name: string;
  email: string;
  githubUsername?: string | null;
}

/**
 * Finds which group member authored a GitHub commit.
 * Priority: GitHub login > commit email > exact git user.name / GitHub handle > full-name match.
 * Returns null when nobody matches, so commits are never silently credited to the wrong student.
 */
export function matchCommitAuthor<T extends MatchableMember>(commit: any, members: T[]): T | null {
  const login = String(commit?.author?.login || '').trim().toLowerCase();
  const email = String(commit?.commit?.author?.email || '').trim().toLowerCase();
  const name = String(commit?.commit?.author?.name || '').trim().toLowerCase();

  const gh = (m: T) => String(m.githubUsername || '').trim().toLowerCase();

  if (login) {
    const byLogin = members.find((m) => gh(m) && gh(m) === login);
    if (byLogin) return byLogin;
  }
  if (email) {
    const byEmail = members.find((m) => m.email && m.email.trim().toLowerCase() === email);
    if (byEmail) return byEmail;
    // GitHub noreply emails look like 12345+username@users.noreply.github.com
    const noreply = email.match(/^(?:\d+\+)?([^@]+)@users\.noreply\.github\.com$/);
    if (noreply) {
      const byNoreply = members.find((m) => gh(m) && gh(m) === noreply[1]);
      if (byNoreply) return byNoreply;
    }
  }
  if (name) {
    const byHandle = members.find((m) => gh(m) && gh(m) === name);
    if (byHandle) return byHandle;
    const byName = members.find((m) => m.name.trim().toLowerCase() === name);
    if (byName) return byName;
  }
  return null;
}

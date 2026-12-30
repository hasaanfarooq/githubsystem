export interface MatchableMember {
  id: string;
  name: string;
  email: string;
  githubUsername?: string | null;
}

const cleanHandle = (v?: string | null) =>
  String(v || '')
    .trim()
    .replace(/^@+/, '')
    .toLowerCase();

const normName = (v?: string | null) =>
  String(v || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();

/**
 * Finds which group member authored a GitHub commit.
 * Priority: GitHub login > commit email (incl. GitHub noreply) > git user.name matching GitHub handle > normalized full name.
 * Returns null when nobody matches, so commits are never silently credited to the wrong student.
 */
export function matchCommitAuthor<T extends MatchableMember>(commit: any, members: T[]): T | null {
  const login = cleanHandle(commit?.author?.login);
  const email = String(commit?.commit?.author?.email || '').trim().toLowerCase();
  const rawName = String(commit?.commit?.author?.name || '').trim().toLowerCase();
  const normalizedName = normName(rawName);

  if (login) {
    const byLogin = members.find((m) => cleanHandle(m.githubUsername) === login);
    if (byLogin) return byLogin;
  }
  if (email) {
    const byEmail = members.find((m) => m.email && m.email.trim().toLowerCase() === email);
    if (byEmail) return byEmail;
    // GitHub noreply emails look like 12345+username@users.noreply.github.com
    const noreply = email.match(/^(?:\d+\+)?([^@]+)@users\.noreply\.github\.com$/);
    if (noreply) {
      const nrHandle = cleanHandle(noreply[1]);
      const byNoreply = members.find((m) => cleanHandle(m.githubUsername) === nrHandle);
      if (byNoreply) return byNoreply;
    }
  }
  if (rawName) {
    const byHandle = members.find((m) => {
      const h = cleanHandle(m.githubUsername);
      return !!h && (h === cleanHandle(rawName) || h === normalizedName.replace(/\s+/g, ''));
    });
    if (byHandle) return byHandle;

    const byName = members.find((m) => normName(m.name) === normalizedName && normalizedName.length > 0);
    if (byName) return byName;
  }
  return null;
}

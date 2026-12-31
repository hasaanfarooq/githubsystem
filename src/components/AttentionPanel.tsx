'use client';

import { useState } from 'react';
import {
  AlertTriangle,
  CalendarClock,
  CheckCircle2,
  ChevronDown,
  Circle,
  ExternalLink,
  FileText,
  GitBranch,
  Plus,
  Trash2,
  UserX,
  X,
} from 'lucide-react';

type Tab = string;

interface AttentionItem {
  id: string;
  tone: 'red' | 'amber' | 'blue';
  icon: React.ReactNode;
  title: string;
  detail: string;
  action?: { label: string; tab?: Tab; onClick?: () => void };
}

const TONE: Record<AttentionItem['tone'], string> = {
  red: 'bg-rose-50 border-rose-200 text-rose-900',
  amber: 'bg-amber-50 border-amber-200 text-amber-900',
  blue: 'bg-sky-50 border-sky-200 text-sky-900',
};

const daysSince = (iso?: string | null) =>
  iso ? Math.floor((Date.now() - new Date(iso).getTime()) / 86_400_000) : Infinity;

/** Staff: things that need action right now, computed from live data, plus quick Deadline Manager for FYP Head/Admin. */
export function AttentionPanel({
  analytics,
  milestones,
  usersList,
  repos = [],
  isAdmin = false,
  onGo,
  onMilestonesChanged,
  onAssigned,
  onNotify,
}: {
  analytics: Array<{ groupName: string; totalCommits: number; lastActivity: string }>;
  milestones: Array<{ id: string; title: string; deadline: string; phase?: string }>;
  usersList: Array<{
    id?: string;
    name?: string;
    email?: string;
    rollNumber?: string | null;
    role: string;
    groupId?: string | null;
    group?: { id: string; name?: string } | null;
    supervisorId?: string | null;
    githubUsername?: string | null;
  }>;
  repos?: Array<{
    id: string;
    name: string;
    group?: { id: string; name: string; members: Array<{ id: string }> };
  }>;
  isAdmin?: boolean;
  onGo: (tab: Tab) => void;
  onMilestonesChanged?: () => void;
  onAssigned?: () => Promise<void> | void;
  onNotify?: (msg: { text: string; type: 'success' | 'error' }) => void;
}) {
  const [open, setOpen] = useState(true);
  const [hidden, setHidden] = useState(false);
  const [showDeadlines, setShowDeadlines] = useState(false);
  const [showQuickAssign, setShowQuickAssign] = useState(false);
  const [quickStudentSearch, setQuickStudentSearch] = useState('');
  const [quickGroupSearch, setQuickGroupSearch] = useState('');
  const [quickStudentId, setQuickStudentId] = useState('');
  const [quickGroupId, setQuickGroupId] = useState('');
  const [assigningQuick, setAssigningQuick] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newDeadline, setNewDeadline] = useState('');
  const [savingDeadline, setSavingDeadline] = useState(false);

  if (hidden) return null;

  const items: AttentionItem[] = [];

  const inactive = analytics.filter((a) => a.totalCommits === 0 || daysSince(a.lastActivity) > 7);
  if (inactive.length) {
    items.push({
      id: 'inactive',
      tone: 'red',
      icon: <GitBranch className="w-4 h-4" />,
      title: `${inactive.length} project${inactive.length > 1 ? 's' : ''} inactive for 7+ days`,
      detail: inactive.slice(0, 3).map((a) => a.groupName).join(', ') + (inactive.length > 3 ? '…' : ''),
      action: { label: 'View scores', tab: 'github_score' },
    });
  }

  const upcoming = milestones
    .map((m) => ({ ...m, days: Math.ceil((new Date(m.deadline).getTime() - Date.now()) / 86_400_000) }))
    .filter((m) => m.days >= 0 && m.days <= 14)
    .sort((a, b) => a.days - b.days);
  upcoming.forEach((m) =>
    items.push({
      id: `ms-${m.id}`,
      tone: m.days <= 3 ? 'red' : 'amber',
      icon: <CalendarClock className="w-4 h-4" />,
      title: `${m.title} ${m.days === 0 ? 'is due today' : `due in ${m.days} day${m.days > 1 ? 's' : ''}`}`,
      detail: new Date(m.deadline).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' }),
    })
  );

  const students = usersList.filter((u) => u.role === 'FYP_MEMBER');
  const unassignedStudents = students.filter((u) => !u.groupId && !u.group?.id);
  const noGroup = unassignedStudents.length;
  const openGroups = repos.filter((r) => r.group && (r.group.members?.length || 0) < 4);

  const sq = quickStudentSearch.trim().toLowerCase();
  const filteredUnassigned = unassignedStudents.filter((st) => {
    if (!sq) return true;
    return (
      (st.name || '').toLowerCase().includes(sq) ||
      (st.email || '').toLowerCase().includes(sq) ||
      (st.rollNumber || '').toLowerCase().includes(sq) ||
      (st.githubUsername || '').toLowerCase().includes(sq)
    );
  });

  const gq = quickGroupSearch.trim().toLowerCase();
  const filteredOpenGroups = openGroups.filter((r) => {
    if (!gq) return true;
    return (
      (r.group?.name || '').toLowerCase().includes(gq) ||
      (r.name || '').toLowerCase().includes(gq)
    );
  });

  if (noGroup) {
    items.push({
      id: 'nogroup',
      tone: 'amber',
      icon: <UserX className="w-4 h-4" />,
      title: `${noGroup} student${noGroup > 1 ? 's' : ''} not in any group`,
      detail: 'Assign them to a project repository.',
      action: {
        label: showQuickAssign ? 'Close' : 'Assign',
        onClick: () => setShowQuickAssign((v) => !v),
      },
    });
  }
  const noGithub = students.filter((u) => !u.githubUsername).length;
  if (noGithub) {
    items.push({
      id: 'nogithub',
      tone: 'blue',
      icon: <GitBranch className="w-4 h-4" />,
      title: `${noGithub} student${noGithub > 1 ? 's' : ''} without a GitHub username`,
      detail: 'Commits cannot be matched to students until their GitHub handle is linked.',
      action: isAdmin ? { label: 'Edit users', tab: 'manage_users' } : undefined,
    });
  }
  const noSup = students.filter((u) => !u.supervisorId).length;
  if (noSup) {
    items.push({
      id: 'nosup',
      tone: 'blue',
      icon: <FileText className="w-4 h-4" />,
      title: `${noSup} student${noSup > 1 ? 's' : ''} without a supervisor`,
      detail: 'Review supervision requests or assign directly.',
      action: { label: 'Open', tab: 'proposals' },
    });
  }

  const handleAddDeadline = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim() || !newDeadline) return;
    setSavingDeadline(true);
    try {
      const res = await fetch('/api/milestones', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: newTitle.trim(),
          deadline: new Date(newDeadline).toISOString(),
          phase: 'CUSTOM',
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to add deadline');
      setNewTitle('');
      setNewDeadline('');
      onNotify?.({ text: `Deadline "${data.milestone.title}" added!`, type: 'success' });
      onMilestonesChanged?.();
    } catch (err: any) {
      onNotify?.({ text: err.message, type: 'error' });
    } finally {
      setSavingDeadline(false);
    }
  };

  const handleQuickAssign = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!quickStudentId || !quickGroupId) return;
    setAssigningQuick(true);
    try {
      const res = await fetch('/api/admin/repos', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ groupId: quickGroupId, userId: quickStudentId, action: 'ADD' }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to assign student');
      setQuickStudentId('');
      setQuickStudentSearch('');
      onNotify?.({ text: data.message, type: 'success' });
      await onAssigned?.();
    } catch (err: any) {
      onNotify?.({ text: err.message, type: 'error' });
    } finally {
      setAssigningQuick(false);
    }
  };

  const handleDeleteDeadline = async (id: string) => {
    try {
      const res = await fetch(`/api/milestones?id=${encodeURIComponent(id)}`, { method: 'DELETE' });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to remove deadline');
      onNotify?.({ text: 'Deadline removed', type: 'success' });
      onMilestonesChanged?.();
    } catch (err: any) {
      onNotify?.({ text: err.message, type: 'error' });
    }
  };

  return (
    <section className="bg-white/80 backdrop-blur-md border border-slate-200 rounded-2xl shadow-xs">
      <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
        <button
          type="button"
          onClick={() => setOpen(!open)}
          className="flex items-center gap-2 text-sm font-bold text-slate-900"
          aria-expanded={open}
        >
          {items.length ? (
            <AlertTriangle className="w-4 h-4 text-amber-600" />
          ) : (
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
          )}
          Needs your attention
          <span
            className={`text-xs font-bold px-2 py-0.5 rounded-full ${
              items.length ? 'bg-amber-100 text-amber-800' : 'bg-emerald-100 text-emerald-800'
            }`}
          >
            {items.length}
          </span>
          <ChevronDown className={`w-4 h-4 text-slate-400 transition-transform ${open ? '' : '-rotate-90'}`} />
        </button>

        <div className="flex items-center gap-2">
          {isAdmin && (
            <button
              type="button"
              onClick={() => {
                setShowDeadlines(!showDeadlines);
                if (!open) setOpen(true);
              }}
              className="text-xs font-bold px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 flex items-center gap-1"
            >
              <CalendarClock className="w-3.5 h-3.5 text-[#005596]" />
              <span>{showDeadlines ? 'Close Deadlines' : `Deadlines (${milestones.length})`}</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => setHidden(true)}
            className="text-slate-400 hover:text-slate-700"
            aria-label="Hide panel"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {open && (
        <div className="px-4 pb-4 space-y-3">
          {showDeadlines && isAdmin && (
            <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
              <div className="text-xs font-bold text-slate-800">Manage Project Deadlines</div>
              <form onSubmit={handleAddDeadline} className="flex flex-wrap items-center gap-2">
                <input
                  type="text"
                  required
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  placeholder="e.g. Proposal Defense, Mid-Term..."
                  className="flex-1 min-w-[180px] bg-white border border-slate-200 rounded-lg px-3 py-1.5 text-xs text-slate-900"
                />
                <input
                  type="date"
                  required
                  value={newDeadline}
                  onChange={(e) => setNewDeadline(e.target.value)}
                  className="bg-white border border-slate-200 rounded-lg px-3 py-1.5 text-xs text-slate-900"
                />
                <button
                  type="submit"
                  disabled={savingDeadline}
                  className="px-3 py-1.5 rounded-lg bg-[#002147] hover:bg-[#003366] text-white text-xs font-bold flex items-center gap-1 disabled:opacity-50"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>{savingDeadline ? 'Saving...' : 'Add'}</span>
                </button>
              </form>
              {milestones.length === 0 ? (
                <p className="text-xs text-slate-500">No active deadlines scheduled yet.</p>
              ) : (
                <div className="divide-y divide-slate-200 bg-white rounded-lg border border-slate-200">
                  {milestones.map((m) => (
                    <div key={m.id} className="px-3 py-2 flex items-center justify-between text-xs">
                      <div>
                        <span className="font-bold text-slate-900">{m.title}</span>
                        <span className="ml-2 text-slate-500">
                          Due {new Date(m.deadline).toLocaleDateString()}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleDeleteDeadline(m.id)}
                        className="p-1 text-rose-600 hover:bg-rose-50 rounded"
                        title="Remove deadline"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {showQuickAssign && noGroup > 0 && (
            <div className="p-3.5 rounded-xl bg-amber-50/70 border border-amber-200 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-bold text-amber-950">
                  Quick Assign Unassigned Student ({noGroup} available)
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setShowQuickAssign(false);
                    onGo('all_repos_mgmt');
                  }}
                  className="text-xs font-bold text-[#005596] hover:underline"
                >
                  Open All Repos &amp; Users →
                </button>
              </div>
              {openGroups.length === 0 ? (
                <p className="text-xs text-amber-900">
                  All existing projects already have 4/4 members. Create a new project repository in{' '}
                  <button
                    type="button"
                    onClick={() => onGo('all_repos_mgmt')}
                    className="font-bold underline"
                  >
                    All Repos &amp; Users
                  </button>{' '}
                  first.
                </p>
              ) : (
                <form onSubmit={handleQuickAssign} className="space-y-2">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                    <div className="space-y-1">
                      <input
                        type="text"
                        value={quickStudentSearch}
                        onChange={(e) => {
                          const val = e.target.value;
                          setQuickStudentSearch(val);
                          const q = val.trim().toLowerCase();
                          const matches = unassignedStudents.filter(
                            (st) =>
                              !q ||
                              (st.name || '').toLowerCase().includes(q) ||
                              (st.email || '').toLowerCase().includes(q) ||
                              (st.rollNumber || '').toLowerCase().includes(q) ||
                              (st.githubUsername || '').toLowerCase().includes(q)
                          );
                          if (matches.length === 1 && matches[0].id) {
                            setQuickStudentId(matches[0].id);
                          }
                        }}
                        placeholder="Search student (name, roll no, email)..."
                        className="w-full bg-white border border-amber-300 rounded-lg px-3 py-1.5 text-xs text-slate-900 placeholder:text-slate-400"
                      />
                      <select
                        required
                        value={quickStudentId}
                        onChange={(e) => setQuickStudentId(e.target.value)}
                        className="w-full bg-white border border-amber-300 rounded-lg px-3 py-1.5 text-xs text-slate-900"
                      >
                        <option value="">
                          -- Select Unassigned Student ({filteredUnassigned.length} shown) --
                        </option>
                        {filteredUnassigned.map((st) => (
                          <option key={st.id} value={st.id}>
                            {st.name} {st.rollNumber ? `(${st.rollNumber})` : ''} — {st.email}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="space-y-1">
                      <input
                        type="text"
                        value={quickGroupSearch}
                        onChange={(e) => {
                          const val = e.target.value;
                          setQuickGroupSearch(val);
                          const q = val.trim().toLowerCase();
                          const matches = openGroups.filter(
                            (r) =>
                              !q ||
                              (r.group?.name || '').toLowerCase().includes(q) ||
                              (r.name || '').toLowerCase().includes(q)
                          );
                          if (matches.length === 1 && matches[0].group?.id) {
                            setQuickGroupId(matches[0].group.id);
                          }
                        }}
                        placeholder="Search project or repo name..."
                        className="w-full bg-white border border-amber-300 rounded-lg px-3 py-1.5 text-xs text-slate-900 placeholder:text-slate-400"
                      />
                      <div className="flex items-center gap-2">
                        <select
                          required
                          value={quickGroupId}
                          onChange={(e) => setQuickGroupId(e.target.value)}
                          className="flex-1 min-w-0 bg-white border border-amber-300 rounded-lg px-3 py-1.5 text-xs text-slate-900"
                        >
                          <option value="">
                            -- Select Project Group ({filteredOpenGroups.length} open) --
                          </option>
                          {filteredOpenGroups.map((r) => (
                            <option key={r.group!.id} value={r.group!.id}>
                              {r.group!.name} ({r.group!.members.length}/4 members)
                            </option>
                          ))}
                        </select>
                        <button
                          type="submit"
                          disabled={assigningQuick || !quickStudentId || !quickGroupId}
                          className="px-3.5 py-1.5 rounded-lg bg-[#002147] hover:bg-[#003366] text-white text-xs font-bold disabled:opacity-50 shrink-0"
                        >
                          {assigningQuick ? 'Assigning...' : 'Assign Now'}
                        </button>
                      </div>
                    </div>
                  </div>
                </form>
              )}
            </div>
          )}

          {items.length === 0 ? (
            <p className="text-sm text-slate-500">All caught up. Every project is active and nothing is due soon.</p>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
              {items.map((it) => (
                <div key={it.id} className={`flex items-start gap-3 p-3 rounded-xl border ${TONE[it.tone]}`}>
                  <span className="mt-0.5 shrink-0">{it.icon}</span>
                  <div className="flex-1 min-w-0">
                    <div className="text-sm font-semibold">{it.title}</div>
                    <div className="text-xs opacity-80 truncate">{it.detail}</div>
                  </div>
                  {it.action && (
                    <button
                      type="button"
                      onClick={() => {
                        if (it.action!.onClick) it.action!.onClick();
                        else if (it.action!.tab) onGo(it.action!.tab);
                      }}
                      className="shrink-0 text-xs font-bold px-2.5 py-1 rounded-lg bg-white/80 border border-current/20 hover:bg-white"
                    >
                      {it.action.label}
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </section>
  );
}

/** Students: a step-by-step setup checklist with live GitHub username linking & invite acceptance status. */
export function StudentSetupChecklist({
  hasGithub,
  githubUsername,
  githubAccessStatus,
  githubInviteUrl,
  inGroup,
  hasRepo,
  hasCommits,
  cloneUrl,
  onGo,
  onGithubLinked,
}: {
  hasGithub: boolean;
  githubUsername?: string | null;
  githubAccessStatus?: 'ACCEPTED' | 'PENDING' | 'NOT_INVITED' | 'NO_USERNAME' | null;
  githubInviteUrl?: string | null;
  inGroup: boolean;
  hasRepo: boolean;
  hasCommits: boolean;
  cloneUrl?: string;
  onGo: (tab: Tab) => void;
  onGithubLinked?: (msg: { text: string; type: 'success' | 'error' }) => void;
}) {
  const [handleInput, setHandleInput] = useState(githubUsername || '');
  const [savingGh, setSavingGh] = useState(false);

  const inviteAccepted = hasRepo && (githubAccessStatus === 'ACCEPTED' || (githubAccessStatus == null && hasGithub));

  const steps = [
    {
      key: 'github',
      done: hasGithub,
      label: hasGithub ? `GitHub linked (@${githubUsername})` : 'Link your GitHub username',
      hint: 'Required so your commits count toward your individual score and collaborator invite is sent.',
    },
    {
      key: 'group',
      done: inGroup,
      label: 'Join or create an FYP group',
      hint: 'Ask your FYP Head or create one in FYP Group.',
      tab: 'team_group',
    },
    {
      key: 'invite',
      done: inviteAccepted,
      label:
        githubAccessStatus === 'PENDING'
          ? 'Accept pending GitHub repository invite'
          : 'Accept the GitHub repository invite',
      hint:
        githubAccessStatus === 'PENDING'
          ? 'Your invite is waiting! Click Accept on GitHub to unlock VS Code git push.'
          : githubAccessStatus === 'NOT_INVITED'
          ? 'Ask your supervisor or FYP Head to click "Send Invite" on your repo.'
          : 'Check your email or github.com/notifications and click Accept.',
      externalUrl: githubInviteUrl || undefined,
      tab: !githubInviteUrl ? 'my_repo' : undefined,
    },
    {
      key: 'commit',
      done: hasCommits,
      label: 'Push your first commit',
      hint: cloneUrl ? `git clone ${cloneUrl}` : 'Clone the repo in VS Code and push.',
      tab: 'my_repo',
    },
  ];
  const doneCount = steps.filter((s) => s.done).length;
  if (doneCount === steps.length) return null;

  const handleLinkGithub = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!handleInput.trim()) return;
    setSavingGh(true);
    try {
      const res = await fetch('/api/auth/me', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ githubUsername: handleInput.trim() }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to link GitHub username');
      onGithubLinked?.({ text: data.message, type: 'success' });
    } catch (err: any) {
      onGithubLinked?.({ text: err.message, type: 'error' });
    } finally {
      setSavingGh(false);
    }
  };

  return (
    <section className="bg-white/80 backdrop-blur-md border border-slate-200 rounded-2xl shadow-xs p-4 space-y-3">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-bold text-slate-900">Get set up ({doneCount}/{steps.length})</h3>
        <div className="w-32 h-2 bg-slate-100 rounded-full overflow-hidden">
          <div
            className="h-full bg-emerald-500 transition-all"
            style={{ width: `${(doneCount / steps.length) * 100}%` }}
          />
        </div>
      </div>
      <ol className="grid grid-cols-1 md:grid-cols-2 gap-2">
        {steps.map((s, i) => (
          <li
            key={s.key}
            className={`flex items-start gap-3 p-3 rounded-xl border ${
              s.done ? 'bg-emerald-50 border-emerald-200' : 'bg-white border-slate-200'
            }`}
          >
            {s.done ? (
              <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
            ) : (
              <Circle className="w-5 h-5 text-slate-300 shrink-0" />
            )}
            <div className="flex-1 min-w-0 space-y-1.5">
              <div className={`text-sm font-semibold ${s.done ? 'text-emerald-900 line-through' : 'text-slate-900'}`}>
                {i + 1}. {s.label}
              </div>
              {!s.done && <div className="text-xs text-slate-500 break-all">{s.hint}</div>}
              {!s.done && s.key === 'github' && (
                <form onSubmit={handleLinkGithub} className="flex items-center gap-1.5 pt-1">
                  <input
                    type="text"
                    required
                    value={handleInput}
                    onChange={(e) => setHandleInput(e.target.value)}
                    placeholder="Your GitHub username"
                    className="flex-1 min-w-0 bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1 text-xs text-slate-900"
                  />
                  <button
                    type="submit"
                    disabled={savingGh}
                    className="shrink-0 text-xs font-bold px-2.5 py-1 rounded-lg bg-[#002147] text-white hover:bg-[#003366] disabled:opacity-50"
                  >
                    {savingGh ? 'Linking...' : 'Link'}
                  </button>
                </form>
              )}
            </div>
            {!s.done && s.externalUrl && (
              <a
                href={s.externalUrl}
                target="_blank"
                rel="noreferrer"
                className="shrink-0 text-xs font-bold px-2.5 py-1 rounded-lg bg-amber-500 text-white hover:bg-amber-600 inline-flex items-center gap-1"
              >
                <span>Accept</span>
                <ExternalLink className="w-3 h-3" />
              </a>
            )}
            {!s.done && !s.externalUrl && s.tab && (
              <button
                type="button"
                onClick={() => onGo(s.tab!)}
                className="shrink-0 text-xs font-bold px-2.5 py-1 rounded-lg bg-[#002147] text-white hover:bg-[#003366]"
              >
                Go
              </button>
            )}
          </li>
        ))}
      </ol>
    </section>
  );
}

/** Download rows as a CSV file (opens in Excel), neutralized against CSV formula injection. */
export function downloadCsv(filename: string, rows: Array<Record<string, unknown>>) {
  if (!rows.length) return;
  const headers = Object.keys(rows[0]);
  const esc = (v: unknown) => {
    let s = v == null ? '' : String(v);
    if (/^[=+\-@\t\r]/.test(s)) {
      s = `'${s}`;
    }
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const csv = [headers.join(','), ...rows.map((r) => headers.map((h) => esc(r[h])).join(','))].join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

/** Open a styled print-to-PDF evaluation report for defense / supervisor review. */
export function exportPdfReport(
  title: string,
  subtitle: string,
  rows: Array<Record<string, unknown>>
) {
  if (!rows.length) return;
  const headers = Object.keys(rows[0]);
  const escHtml = (v: unknown) =>
    String(v ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');

  const html = `<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <title>${escHtml(title)}</title>
  <style>
    body { font-family: 'Segoe UI', system-ui, sans-serif; color: #0f172a; margin: 28px; }
    header { display: flex; justify-content: space-between; align-items: flex-end; border-bottom: 3px solid #002147; padding-bottom: 12px; margin-bottom: 18px; }
    h1 { margin: 0; font-size: 20px; color: #002147; }
    p { margin: 4px 0 0; font-size: 12px; color: #475569; }
    .meta { text-align: right; font-size: 11px; color: #64748b; }
    table { width: 100%; border-collapse: collapse; font-size: 12px; }
    th { background: #002147; color: #fff; text-align: left; padding: 8px 10px; font-weight: 700; }
    td { padding: 7px 10px; border-bottom: 1px solid #e2e8f0; }
    tr:nth-child(even) td { background: #f8fafc; }
    @media print { body { margin: 12mm; } }
  </style>
</head>
<body>
  <header>
    <div>
      <h1>Iqra University — ${escHtml(title)}</h1>
      <p>${escHtml(subtitle)}</p>
    </div>
    <div class="meta">
      <div>Generated: ${escHtml(new Date().toLocaleString())}</div>
      <div>Total Rows: ${rows.length}</div>
    </div>
  </header>
  <table>
    <thead><tr>${headers.map((h) => `<th>${escHtml(h)}</th>`).join('')}</tr></thead>
    <tbody>
      ${rows
        .map(
          (r) =>
            `<tr>${headers.map((h) => `<td>${escHtml(r[h])}</td>`).join('')}</tr>`
        )
        .join('')}
    </tbody>
  </table>
  <script>window.onload = () => { window.print(); };</script>
</body>
</html>`;

  const w = window.open('', '_blank', 'width=980,height=720');
  if (!w) return;
  w.document.open();
  w.document.write(html);
  w.document.close();
}

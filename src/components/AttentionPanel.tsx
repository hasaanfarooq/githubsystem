'use client';

import { useState } from 'react';
import {
  AlertTriangle,
  CalendarClock,
  CheckCircle2,
  ChevronDown,
  Circle,
  FileText,
  GitBranch,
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
  action?: { label: string; tab: Tab };
}

const TONE: Record<AttentionItem['tone'], string> = {
  red: 'bg-rose-50 border-rose-200 text-rose-900',
  amber: 'bg-amber-50 border-amber-200 text-amber-900',
  blue: 'bg-sky-50 border-sky-200 text-sky-900',
};

const daysSince = (iso?: string | null) =>
  iso ? Math.floor((Date.now() - new Date(iso).getTime()) / 86_400_000) : Infinity;

/** Staff: things that need action right now, computed from live data. */
export function AttentionPanel({
  analytics,
  milestones,
  usersList,
  onGo,
}: {
  analytics: Array<{ groupName: string; totalCommits: number; lastActivity: string }>;
  milestones: Array<{ id: string; title: string; deadline: string }>;
  usersList: Array<{ role: string; groupId?: string | null; supervisorId?: string | null }>;
  onGo: (tab: Tab) => void;
}) {
  const [open, setOpen] = useState(true);
  const [hidden, setHidden] = useState(false);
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
  const noGroup = students.filter((u) => !u.groupId).length;
  if (noGroup) {
    items.push({
      id: 'nogroup',
      tone: 'amber',
      icon: <UserX className="w-4 h-4" />,
      title: `${noGroup} student${noGroup > 1 ? 's' : ''} not in any group`,
      detail: 'Assign them to a project repository.',
      action: { label: 'Assign', tab: 'all_repos_mgmt' },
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

  return (
    <section className="bg-white/80 backdrop-blur-md border border-slate-200 rounded-2xl shadow-xs">
      <div className="flex items-center justify-between px-4 py-3">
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
        <button
          type="button"
          onClick={() => setHidden(true)}
          className="text-slate-400 hover:text-slate-700"
          aria-label="Hide panel"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
      {open && (
        <div className="px-4 pb-4">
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
                      onClick={() => onGo(it.action!.tab)}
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

/** Students: a step-by-step setup checklist based on their real account state. */
export function StudentSetupChecklist({
  hasGithub,
  inGroup,
  hasRepo,
  hasCommits,
  cloneUrl,
  onGo,
}: {
  hasGithub: boolean;
  inGroup: boolean;
  hasRepo: boolean;
  hasCommits: boolean;
  cloneUrl?: string;
  onGo: (tab: Tab) => void;
}) {
  const steps = [
    { done: hasGithub, label: 'Link your GitHub username', hint: 'Needed so your commits are credited to you.' },
    { done: inGroup, label: 'Join or create an FYP group', hint: 'Ask your FYP Head or create one.', tab: 'team_group' },
    {
      done: hasRepo,
      label: 'Accept the GitHub repository invite',
      hint: 'Check your email or github.com/notifications and click Accept.',
      tab: 'my_repo',
    },
    {
      done: hasCommits,
      label: 'Push your first commit',
      hint: cloneUrl ? `git clone ${cloneUrl}` : 'Clone the repo in VS Code and push.',
      tab: 'my_repo',
    },
  ];
  const doneCount = steps.filter((s) => s.done).length;
  if (doneCount === steps.length) return null;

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
            key={i}
            className={`flex items-start gap-3 p-3 rounded-xl border ${
              s.done ? 'bg-emerald-50 border-emerald-200' : 'bg-white border-slate-200'
            }`}
          >
            {s.done ? (
              <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
            ) : (
              <Circle className="w-5 h-5 text-slate-300 shrink-0" />
            )}
            <div className="flex-1 min-w-0">
              <div className={`text-sm font-semibold ${s.done ? 'text-emerald-900 line-through' : 'text-slate-900'}`}>
                {i + 1}. {s.label}
              </div>
              {!s.done && <div className="text-xs text-slate-500 break-all">{s.hint}</div>}
            </div>
            {!s.done && s.tab && (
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

/** Download rows as a CSV file (opens in Excel). */
export function downloadCsv(filename: string, rows: Array<Record<string, unknown>>) {
  if (!rows.length) return;
  const headers = Object.keys(rows[0]);
  const esc = (v: unknown) => {
    const s = v == null ? '' : String(v);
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

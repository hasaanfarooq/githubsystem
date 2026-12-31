'use client';

import { useState, useEffect, useRef } from 'react';
import { useRouter } from 'next/navigation';
import {
  GitBranch,
  GitCommit,
  Plus,
  Trash2,
  ExternalLink,
  LogOut,
  Shield,
  Activity,
  Layers,
  Code2,
  CheckCircle2,
  AlertCircle,
  Clock,
  Send,
  Users,
  Copy,
  Check,
  GraduationCap,
  School,
  FolderGit2,
  FileCode2,
  ChevronRight,
  Terminal,
  UserPlus,
  CalendarDays,
  Award,
  Lock,
  Unlock,
  UserCheck,
  PieChart as PieIcon,
  UserMinus,
  Settings,
  Bell,
  FileText,
  Upload,
  Calendar,
  Sparkles,
  Menu,
  X
} from 'lucide-react';
import FypModulesTab from '@/components/FypModulesTab';
import PaperShredButton from '@/components/PaperShredButton';
import DiscoverButton from '@/components/DiscoverButton';
import QuickGotoFilter from '@/components/QuickGotoFilter';
import PetalChart from '@/components/PetalChart';
import CohortRetention from '@/components/CohortRetention';
import ActivityTimeline from '@/components/ActivityTimeline';
import Leaderboard3D from '@/components/Leaderboard3D';
import RadialPulseLoader from '@/components/ui/loading-animation';
import { AttentionPanel, StudentSetupChecklist, downloadCsv, exportPdfReport } from '@/components/AttentionPanel';
import ConfirmDialog from '@/components/ConfirmDialog';
import {
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  BarChart,
  Bar,
  PieChart,
  Pie,
  Cell
} from 'recharts';

interface User {
  id: string;
  name: string;
  email: string;
  rollNumber?: string | null;
  githubUsername?: string | null;
  githubAccessStatus?: 'ACCEPTED' | 'PENDING' | 'NOT_INVITED' | 'NO_USERNAME' | null;
  githubInviteUrl?: string | null;
  role: 'FYP_MEMBER' | 'SUPERVISOR' | 'UNI_HEAD' | 'ADMIN' | 'FYP_HEAD' | 'PANEL_MEMBER';
  groupId?: string | null;
  group?: FypGroup | null;
}

interface FypGroup {
  id: string;
  name: string;
  leaderId: string;
  leader: { id: string; name: string; email: string };
  members: Array<{ id: string; name: string; email: string; rollNumber?: string | null }>;
  repository?: Repository | null;
}

interface Repository {
  id: string;
  name: string;
  fullName: string;
  htmlUrl: string;
  cloneUrl: string;
  description: string;
  isPrivate: boolean;
  isLocked: boolean;
  createdAt: string;
  updatedAt: string;
  inviteUrl?: string;
  group?: {
    id: string;
    name: string;
    session?: string;
    leader: { id: string; name: string; email: string };
    members: Array<{
      id: string;
      name: string;
      email: string;
      githubUsername?: string | null;
      githubAccessStatus?: 'ACCEPTED' | 'PENDING' | 'NOT_INVITED' | 'NO_USERNAME';
      supervisorId?: string | null;
    }>;
  };
}

interface Commit {
  sha: string;
  commit: {
    message: string;
    author: {
      name: string;
      date: string;
    };
  };
}

interface Milestone {
  id: string;
  title: string;
  phase: string;
  deadline: string;
  description: string;
  isLocked: boolean;
  grades: Array<{
    id: string;
    groupId: string;
    lockedCommitSha?: string | null;
    codeQualityScore: number;
    gitConsistencyScore: number;
    documentationScore: number;
    presentationScore: number;
    totalScore: number;
    publicRemarks?: string | null;
    internalNotes?: string | null;
    group: {
      name: string;
      members: Array<{ name: string; email: string }>;
    };
    supervisor: { name: string };
  }>;
}

interface GroupAnalytics {
  groupId: string;
  groupName: string;
  repoId: string;
  repoName: string;
  fullName: string;
  htmlUrl: string;
  cloneUrl: string;
  isLocked: boolean;
  members: Array<{ id: string; name: string; email: string; githubUsername?: string | null }>;
  totalCommits: number;
  contributions: Array<{ id?: string; name: string; githubUsername?: string | null; count: number; percentage: number; linked?: boolean }>;
  recentCommits: Array<{
    sha: string;
    message: string;
    author: string;
    date: string;
  }>;
  timeline: Array<{ date: string; count: number }>;
  lastActivity: string;
}

interface MeetingLog {
  id: string;
  title: string;
  meetingDate: string;
  discussion: string;
  deliverables: string;
  actionItems: string;
  nextMeetingDate?: string | null;
  supervisor: { id: string; name: string; email: string };
  student: { id: string; name: string; email: string };
  createdAt: string;
}

export default function DashboardPage() {
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [repos, setRepos] = useState<Repository[]>([]);
  const [allAdminRepos, setAllAdminRepos] = useState<Repository[]>([]);
  const [groupData, setGroupData] = useState<FypGroup | null>(null);
  const [analytics, setAnalytics] = useState<GroupAnalytics[]>([]);
  const [milestones, setMilestones] = useState<Milestone[]>([]);
  const [meetings, setMeetings] = useState<MeetingLog[]>([]);
  const [usersList, setUsersList] = useState<any[]>([]);

  const [selectedRepo, setSelectedRepo] = useState<Repository | null>(null);
  const [commits, setCommits] = useState<Commit[]>([]);
  const [loadingCommits, setLoadingCommits] = useState(false);

  // Navigation tab
  const [activeTab, setActiveTab] = useState<'my_repo' | 'team_group' | 'all_repos_mgmt' | 'milestones' | 'analytics' | 'meetings' | 'manage_users' | 'proposals' | 'submissions' | 'defenses' | 'github_score'>('my_repo');
  const [globalSearch, setGlobalSearch] = useState('');
  const globalSearchRef = useRef<HTMLInputElement | null>(null);
  const [analyticsLoaded, setAnalyticsLoaded] = useState(false);
  const matchesSearch = (obj: unknown) => {
    const q = globalSearch.trim().toLowerCase();
    if (!q) return true;
    try {
      return JSON.stringify(obj).toLowerCase().includes(q);
    } catch {
      return true;
    }
  };
  const [notifications, setNotifications] = useState<any[]>([]);
  const [showNotifications, setShowNotifications] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Group Form states
  const [newGroupName, setNewGroupName] = useState('');
  const [newRepoName, setNewRepoName] = useState('');
  const [isCreatingGroup, setIsCreatingGroup] = useState(false);
  const [invitePartnerInput, setInvitePartnerInput] = useState('');
  const [isInvitingPartner, setIsInvitingPartner] = useState(false);

  // Direct Web Commit State
  const [commitFilePath, setCommitFilePath] = useState('src/index.js');
  const [commitMessage, setCommitMessage] = useState('feat: complete project milestone');
  const [commitContent, setCommitContent] = useState('// FYP Code Submission\nconsole.log("FYP milestone completed!");\n');
  const [isPushingCommit, setIsPushingCommit] = useState(false);
  const [feedbackMsg, setFeedbackMsg] = useState<{
    text: string;
    type: 'success' | 'error';
    undoLabel?: string;
    onUndo?: () => void;
  } | null>(null);
  const [confirmModal, setConfirmModal] = useState<{
    title: string;
    message: string;
    confirmLabel?: string;
    onConfirm: () => void;
  } | null>(null);
  const [showPasswordModal, setShowPasswordModal] = useState(false);
  const [currentPwd, setCurrentPwd] = useState('');
  const [newPwd, setNewPwd] = useState('');
  const [confirmPwd, setConfirmPwd] = useState('');
  const [savingPwd, setSavingPwd] = useState(false);
  const pendingUndoTimerRef = useRef<number | null>(null);
  const filtersHydratedRef = useRef(false);
  const [copiedClone, setCopiedClone] = useState(false);

  // Milestone Creation & Grading States
  const [newMilestoneTitle, setNewMilestoneTitle] = useState('');
  const [newMilestonePhase, setNewMilestonePhase] = useState('MID_TERM_EVALUATION');
  const [newMilestoneDeadline, setNewMilestoneDeadline] = useState('');
  const [isCreatingMilestone, setIsCreatingMilestone] = useState(false);

  // Rubric Grading Modal State
  const [gradingMilestoneId, setGradingMilestoneId] = useState<string | null>(null);
  const [gradingGroupId, setGradingGroupId] = useState<string>('');
  const [codeQualityScore, setCodeQualityScore] = useState<number>(20);
  const [gitConsistencyScore, setGitConsistencyScore] = useState<number>(20);
  const [documentationScore, setDocumentationScore] = useState<number>(20);
  const [presentationScore, setPresentationScore] = useState<number>(20);
  const [publicRemarks, setPublicRemarks] = useState<string>('');
  const [internalNotes, setInternalNotes] = useState<string>('');
  const [isSubmittingGrade, setIsSubmittingGrade] = useState(false);

  // Assign user to repo state in All Repos Management
  const [selectedRepoForUserAssign, setSelectedRepoForUserAssign] = useState<string | null>(null);
  const [assignTargetUserId, setAssignTargetUserId] = useState<string>('');
  const [assignStudentSearch, setAssignStudentSearch] = useState<string>('');
  const [sessionFilter, setSessionFilter] = useState<string>('ALL');
  const [sortOrder, setSortOrder] = useState<'desc' | 'asc'>('desc');
  const [adminNewGroupName, setAdminNewGroupName] = useState('');
  const [adminNewRepoName, setAdminNewRepoName] = useState('');
  const [adminNewSession, setAdminNewSession] = useState('Fall 2026');
  const [isAdminCreatingRepo, setIsAdminCreatingRepo] = useState(false);

  // Meeting logger state
  const [meetingTitle, setMeetingTitle] = useState('');
  const [meetingStudentId, setMeetingStudentId] = useState('');
  const [meetingDate, setMeetingDate] = useState('');
  const [meetingDiscussion, setMeetingDiscussion] = useState('');
  const [meetingDeliverables, setMeetingDeliverables] = useState('');
  const [meetingActionItems, setMeetingActionItems] = useState('');
  const [meetingNextDate, setMeetingNextDate] = useState('');
  const [isSavingMeeting, setIsSavingMeeting] = useState(false);

  // New User Creation State (for UNI_HEAD)
  const [newUserName, setNewUserName] = useState('');
  const [newUserEmail, setNewUserEmail] = useState('');
  const [newUserGithub, setNewUserGithub] = useState('');
  const [newUserPassword, setNewUserPassword] = useState('');
  const [newUserRole, setNewUserRole] = useState<'FYP_MEMBER' | 'SUPERVISOR' | 'UNI_HEAD' | 'ADMIN' | 'FYP_HEAD'>('FYP_MEMBER');
  const [newUserSupervisorId, setNewUserSupervisorId] = useState('');
  const [isCreatingUser, setIsCreatingUser] = useState(false);
  const [userSearch, setUserSearch] = useState('');
  const [userRoleFilter, setUserRoleFilter] = useState('ALL');
  const [userSessionFilter, setUserSessionFilter] = useState('ALL');
  const [userSortBy, setUserSortBy] = useState<'newest' | 'oldest' | 'name'>('newest');
  const [selectedUserIds, setSelectedUserIds] = useState<string[]>([]);
  const [selectedRepoIds, setSelectedRepoIds] = useState<string[]>([]);

  const router = useRouter();

  useEffect(() => {
    // Restore persisted filter & sort settings before fetching
    let initSession = 'ALL';
    let initSort: 'desc' | 'asc' = 'desc';
    try {
      const raw = localStorage.getItem('iu_fyp_filters_v1');
      if (raw) {
        const saved = JSON.parse(raw);
        if (saved.sessionFilter) {
          initSession = saved.sessionFilter;
          setSessionFilter(saved.sessionFilter);
        }
        if (saved.sortOrder === 'asc' || saved.sortOrder === 'desc') {
          initSort = saved.sortOrder;
          setSortOrder(saved.sortOrder);
        }
        if (saved.userRoleFilter) setUserRoleFilter(saved.userRoleFilter);
        if (saved.userSessionFilter) setUserSessionFilter(saved.userSessionFilter);
        if (saved.userSortBy) setUserSortBy(saved.userSortBy);
      }
    } catch {
      // ignore storage errors
    } finally {
      filtersHydratedRef.current = true;
    }
    fetchSessionAndData(initSession, initSort);
  }, []);

  // Persist filters & sort selections across page reloads
  useEffect(() => {
    if (!filtersHydratedRef.current) return;
    try {
      localStorage.setItem(
        'iu_fyp_filters_v1',
        JSON.stringify({ sessionFilter, sortOrder, userRoleFilter, userSessionFilter, userSortBy })
      );
    } catch {
      // ignore quota/private mode errors
    }
  }, [sessionFilter, sortOrder, userRoleFilter, userSessionFilter, userSortBy]);

  const scheduleUndoableAction = (pendingText: string, execute: () => Promise<void>) => {
    if (pendingUndoTimerRef.current) {
      window.clearTimeout(pendingUndoTimerRef.current);
      pendingUndoTimerRef.current = null;
    }
    const timer = window.setTimeout(async () => {
      pendingUndoTimerRef.current = null;
      await execute();
    }, 5000);
    pendingUndoTimerRef.current = timer;

    setFeedbackMsg({
      text: `${pendingText} (5s to undo)`,
      type: 'success',
      undoLabel: 'Undo',
      onUndo: () => {
        if (pendingUndoTimerRef.current) {
          window.clearTimeout(pendingUndoTimerRef.current);
          pendingUndoTimerRef.current = null;
        }
        setFeedbackMsg({ text: 'Action cancelled — nothing was deleted.', type: 'success' });
      },
    });
  };

  // Ctrl+K / Cmd+K focuses the global search; Escape clears it
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        globalSearchRef.current?.focus();
        globalSearchRef.current?.select();
      } else if (e.key === 'Escape' && document.activeElement === globalSearchRef.current) {
        setGlobalSearch('');
        globalSearchRef.current?.blur();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // Keep the Account Creator search in sync with the global search
  useEffect(() => {
    setUserSearch(globalSearch);
  }, [globalSearch]);

  // Toasts auto-dismiss (Undo toasts & errors stay slightly longer)
  useEffect(() => {
    if (!feedbackMsg) return;
    const ms = feedbackMsg.onUndo ? 5500 : feedbackMsg.type === 'error' ? 7000 : 4000;
    const t = window.setTimeout(() => setFeedbackMsg(null), ms);
    return () => window.clearTimeout(t);
  }, [feedbackMsg]);

  const fetchSessionAndData = async (initSession = sessionFilter, initSort = sortOrder) => {
    try {
      setLoading(true);
      const res = await fetch('/api/auth/me');
      if (!res.ok) {
        router.push('/login');
        return;
      }
      const data = await res.json();
      setCurrentUser(data.user);

      // Check URL ?tab= param first, otherwise default by role
      const urlTab = new URLSearchParams(window.location.search).get('tab') as any;
      if (urlTab) {
        setActiveTab(urlTab);
      } else if (['SUPERVISOR', 'UNI_HEAD', 'FYP_HEAD', 'ADMIN'].includes(data.user.role)) {
        setActiveTab('all_repos_mgmt');
      } else if (data.user.role === 'PANEL_MEMBER') {
        setActiveTab('defenses');
      } else {
        setActiveTab('my_repo');
      }

      // Render dashboard shell immediately, load data in parallel
      setLoading(false);

      const tasks: Promise<any>[] = [
        loadGroupData(),
        loadMilestones(),
        loadNotifications(),
      ];
      if (['SUPERVISOR', 'UNI_HEAD', 'FYP_HEAD', 'ADMIN'].includes(data.user.role)) {
        tasks.push(loadAnalytics(), loadUsers(), loadAllAdminRepos(initSession, initSort));
      }
      await Promise.all(tasks);
    } catch {
      router.push('/login');
      setLoading(false);
    }
  };

  const switchTab = (tab: typeof activeTab) => {
    setActiveTab(tab);
    setMobileMenuOpen(false);
    const url = new URL(window.location.href);
    url.searchParams.set('tab', tab);
    window.history.replaceState({}, '', url.toString());
  };

  const loadGroupData = async () => {
    const res = await fetch('/api/groups');
    if (res.ok) {
      const data = await res.json();
      if (data.group) {
        setGroupData(data.group);
        if (data.group.repository) {
          setSelectedRepo(data.group.repository);
          loadCommits(data.group.repository.id);
        }
      }
    }
  };

  const loadAllAdminRepos = async (sess = sessionFilter, sort = sortOrder) => {
    const res = await fetch(`/api/admin/repos?session=${encodeURIComponent(sess)}&sort=${sort}`);
    if (res.ok) {
      const data = await res.json();
      setAllAdminRepos(data.repos || []);
    }
  };

  const loadMilestones = async () => {
    const res = await fetch('/api/milestones');
    if (res.ok) {
      const data = await res.json();
      setMilestones(data.milestones || []);
    }
  };

  const loadUsers = async () => {
    const res = await fetch('/api/users');
    if (res.ok) {
      const data = await res.json();
      setUsersList(data.users || []);
    }
  };

  const loadAnalytics = async (forceRefresh = false) => {
    try {
      const res = await fetch(forceRefresh ? '/api/supervisor/analytics?refresh=1' : '/api/supervisor/analytics');
      if (res.ok) {
        const data = await res.json();
        setAnalytics(data.analytics || []);
      }
    } finally {
      setAnalyticsLoaded(true);
    }
  };

  const loadMeetings = async () => {
    const res = await fetch('/api/meetings');
    if (res.ok) {
      const data = await res.json();
      setMeetings(data.meetings || []);
    }
  };

  const loadNotifications = async () => {
    const res = await fetch('/api/notifications');
    if (res.ok) {
      const data = await res.json();
      setNotifications(data.notifications || []);
    }
  };

  const markNotificationsRead = async () => {
    await fetch('/api/notifications', { method: 'PATCH' });
    setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
  };

  const loadCommits = async (repoId: string) => {
    setLoadingCommits(true);
    try {
      const res = await fetch(`/api/repos/${repoId}/commits`);
      if (res.ok) {
        const data = await res.json();
        setCommits(data.commits || []);
      }
    } finally {
      setLoadingCommits(false);
    }
  };

  const handleAdminCreateRepo = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adminNewGroupName.trim() || !adminNewRepoName.trim()) return;
    setIsAdminCreatingRepo(true);
    setFeedbackMsg(null);
    try {
      const res = await fetch('/api/groups', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          groupName: adminNewGroupName,
          repoName: adminNewRepoName,
          session: adminNewSession,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      setFeedbackMsg({ text: data.message, type: 'success' });
      setAdminNewGroupName('');
      setAdminNewRepoName('');
      await loadAllAdminRepos(sessionFilter, sortOrder);
    } catch (err: any) {
      setFeedbackMsg({ text: err.message, type: 'error' });
    } finally {
      setIsAdminCreatingRepo(false);
    }
  };

  const handleToggleRepoLock = async (repoId: string, currentStatus: boolean, skipUndo = false) => {
    try {
      const res = await fetch('/api/admin/repos', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ repoId, isLocked: !currentStatus }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);

      setFeedbackMsg({
        text: data.message,
        type: 'success',
        ...(skipUndo
          ? {}
          : {
              undoLabel: 'Undo',
              onUndo: () => handleToggleRepoLock(repoId, !currentStatus, true),
            }),
      });
      await loadAllAdminRepos();
      await loadGroupData();
    } catch (err: any) {
      setFeedbackMsg({ text: err.message, type: 'error' });
    }
  };

  const handleResendInvite = async (groupId: string, userId: string) => {
    try {
      const res = await fetch('/api/admin/repos', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ groupId, userId, action: 'RESEND_INVITE' }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      setFeedbackMsg({ text: data.message, type: 'success' });
      await loadAllAdminRepos();
    } catch (err: any) {
      setFeedbackMsg({ text: err.message, type: 'error' });
    }
  };

  const handleAssignUserToRepo = async (groupId: string) => {
    if (!assignTargetUserId) return;
    try {
      const res = await fetch('/api/admin/repos', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ groupId, userId: assignTargetUserId, action: 'ADD' }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);

      setFeedbackMsg({ text: data.message, type: 'success' });
      setSelectedRepoForUserAssign(null);
      setAssignTargetUserId('');
      setAssignStudentSearch('');
      await loadAllAdminRepos();
      await loadUsers();
    } catch (err: any) {
      setFeedbackMsg({ text: err.message, type: 'error' });
    }
  };

  const handleRemoveUserFromRepo = (groupId: string, userId: string) => {
    setConfirmModal({
      title: 'Remove Member from Team',
      message: 'Remove this student from the repository team and revoke their GitHub collaborator access?',
      confirmLabel: 'Remove Member',
      onConfirm: async () => {
        setConfirmModal(null);
        try {
          const res = await fetch('/api/admin/repos', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ groupId, userId, action: 'REMOVE' }),
          });
          const data = await res.json();
          if (!res.ok) throw new Error(data.error);

          setFeedbackMsg({
            text: data.message,
            type: 'success',
            undoLabel: 'Undo',
            onUndo: async () => {
              const undoRes = await fetch('/api/admin/repos', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ groupId, userId, action: 'ADD' }),
              });
              if (undoRes.ok) {
                setFeedbackMsg({ text: 'Member restored to repository team.', type: 'success' });
                await loadAllAdminRepos();
                await loadUsers();
              }
            },
          });
          await loadAllAdminRepos();
          await loadUsers();
        } catch (err: any) {
          setFeedbackMsg({ text: err.message, type: 'error' });
        }
      },
    });
  };

  const handleDeleteRepoPermanent = (repoId: string, repoName: string) => {
    setConfirmModal({
      title: 'Delete Repository',
      message: `Permanently delete "${repoName}" from GitHub and the database? You will have 5 seconds to undo after confirming.`,
      confirmLabel: 'Delete Repo',
      onConfirm: () => {
        setConfirmModal(null);
        scheduleUndoableAction(`Deleting "${repoName}"…`, async () => {
          try {
            const res = await fetch(`/api/repos/${repoId}`, { method: 'DELETE' });
            const data = await res.json();
            if (!res.ok) throw new Error(data.error);
            setFeedbackMsg({ text: 'Repository deleted successfully from GitHub and Database', type: 'success' });
            await loadAllAdminRepos();
            await loadGroupData();
          } catch (err: any) {
            setFeedbackMsg({ text: err.message, type: 'error' });
          }
        });
      },
    });
  };

  const handleCreateGroupWithRepo = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newGroupName.trim() || !newRepoName.trim()) return;

    setIsCreatingGroup(true);
    setFeedbackMsg(null);
    try {
      const res = await fetch('/api/groups', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ groupName: newGroupName, repoName: newRepoName }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);

      setFeedbackMsg({ text: 'FYP Group and Repository created successfully!', type: 'success' });
      setNewGroupName('');
      setNewRepoName('');
      await loadGroupData();
    } catch (err: any) {
      setFeedbackMsg({ text: err.message, type: 'error' });
    } finally {
      setIsCreatingGroup(false);
    }
  };

  const handleInvitePartner = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!groupData || !invitePartnerInput.trim()) return;

    setIsInvitingPartner(true);
    setFeedbackMsg(null);
    try {
      const res = await fetch(`/api/groups/${groupData.id}/members`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ emailOrRoll: invitePartnerInput }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);

      setFeedbackMsg({ text: data.message, type: 'success' });
      setInvitePartnerInput('');
      await loadGroupData();
    } catch (err: any) {
      setFeedbackMsg({ text: err.message, type: 'error' });
    } finally {
      setIsInvitingPartner(false);
    }
  };

  const handleCreateMilestone = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newMilestoneTitle.trim() || !newMilestoneDeadline) return;

    setIsCreatingMilestone(true);
    try {
      const res = await fetch('/api/milestones', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: newMilestoneTitle,
          phase: newMilestonePhase,
          deadline: newMilestoneDeadline,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);

      setFeedbackMsg({ text: 'Milestone scheduled successfully!', type: 'success' });
      setNewMilestoneTitle('');
      setNewMilestoneDeadline('');
      await loadMilestones();
    } catch (err: any) {
      setFeedbackMsg({ text: err.message, type: 'error' });
    } finally {
      setIsCreatingMilestone(false);
    }
  };

  const handleSubmitRubricGrade = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!gradingMilestoneId || !gradingGroupId) return;

    setIsSubmittingGrade(true);
    try {
      const res = await fetch(`/api/milestones/${gradingMilestoneId}/grade`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          groupId: gradingGroupId,
          codeQualityScore,
          gitConsistencyScore,
          documentationScore,
          presentationScore,
          publicRemarks,
          internalNotes,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);

      setFeedbackMsg({ text: data.message, type: 'success' });
      setGradingMilestoneId(null);
      await loadMilestones();
    } catch (err: any) {
      setFeedbackMsg({ text: err.message, type: 'error' });
    } finally {
      setIsSubmittingGrade(false);
    }
  };

  const handlePushCommit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedRepo) return;

    setIsPushingCommit(true);
    setFeedbackMsg(null);
    try {
      const res = await fetch(`/api/repos/${selectedRepo.id}/commits`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          filePath: commitFilePath,
          commitMessage,
          content: commitContent,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);

      setFeedbackMsg({ text: 'Code pushed directly to GitHub repository!', type: 'success' });
      await loadCommits(selectedRepo.id);
      if (currentUser?.role !== 'FYP_MEMBER') {
        loadAnalytics();
      }
    } catch (err: any) {
      setFeedbackMsg({ text: err.message, type: 'error' });
    } finally {
      setIsPushingCommit(false);
    }
  };

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newUserName.trim() || !newUserEmail.trim() || !newUserPassword.trim()) return;

    setIsCreatingUser(true);
    setFeedbackMsg(null);
    try {
      const res = await fetch('/api/users', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: newUserName,
          email: newUserEmail,
          githubUsername: newUserGithub,
          password: newUserPassword,
          role: newUserRole,
          supervisorId: newUserRole === 'FYP_MEMBER' ? newUserSupervisorId || null : null,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);

      setFeedbackMsg({ text: data.message, type: 'success' });
      setNewUserName('');
      setNewUserEmail('');
      setNewUserGithub('');
      setNewUserPassword('');
      setNewUserSupervisorId('');
      await loadUsers();
    } catch (err: any) {
      setFeedbackMsg({ text: err.message, type: 'error' });
    } finally {
      setIsCreatingUser(false);
    }
  };

  const handleDeleteUser = (userId: string, userName: string) => {
    setConfirmModal({
      title: 'Delete User Account',
      message: `Delete account "${userName}"? You will have 5 seconds to undo after confirming.`,
      confirmLabel: 'Delete User',
      onConfirm: () => {
        setConfirmModal(null);
        scheduleUndoableAction(`Deleting "${userName}"…`, async () => {
          try {
            const res = await fetch(`/api/users?id=${userId}`, { method: 'DELETE' });
            const data = await res.json();
            if (!res.ok) throw new Error(data.error);
            setFeedbackMsg({ text: 'User deleted successfully', type: 'success' });
            await loadUsers();
            await loadAllAdminRepos();
          } catch (err: any) {
            setFeedbackMsg({ text: err.message, type: 'error' });
          }
        });
      },
    });
  };

  const handleCopyClone = (url: string) => {
    navigator.clipboard.writeText(url);
    setCopiedClone(true);
    setTimeout(() => setCopiedClone(false), 2000);
  };

  const handleLogout = async () => {
    await fetch('/api/auth/logout', { method: 'POST' });
    router.push('/login');
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center text-slate-600">
        <div className="flex flex-col items-center gap-3">
          <RadialPulseLoader size={120} color="#005596" text="Loading FYP Workspace..." />
        </div>
      </div>
    );
  }

  const roleMeta = {
    FYP_MEMBER: { label: 'Student', icon: Code2, badge: 'bg-cyan-100 text-cyan-900 border-cyan-300' },
    SUPERVISOR: { label: 'Supervisor', icon: GraduationCap, badge: 'bg-amber-100 text-amber-900 border-amber-300' },
    UNI_HEAD: { label: 'FYP Head', icon: School, badge: 'bg-teal-100 text-teal-900 border-teal-300' },
    ADMIN: { label: 'Admin', icon: Shield, badge: 'bg-teal-100 text-teal-900 border-teal-300' },
    FYP_HEAD: { label: 'FYP Head', icon: School, badge: 'bg-teal-100 text-teal-900 border-teal-300' },
    PANEL_MEMBER: { label: 'Panel / Committee', icon: Shield, badge: 'bg-indigo-100 text-indigo-900 border-indigo-300' },
  }[currentUser?.role || 'FYP_MEMBER'];

  const RoleIcon = roleMeta.icon;
  const PIE_COLORS = ['#06b6d4', '#f59e0b', '#10b981', '#6366f1'];
  const unassignedStudents = usersList.filter((u) => u.role === 'FYP_MEMBER' && !u.groupId && !u.group?.id);

  return (
    <div className="h-screen overflow-hidden bg-slate-100/60 flex font-sans">
      {/* MOBILE BACKDROP */}
      {mobileMenuOpen && (
        <div
          onClick={() => setMobileMenuOpen(false)}
          className="fixed inset-0 bg-slate-900/40 z-30 md:hidden"
        />
      )}

      {/* LEFT SIDEBAR */}
      <aside
        className={`fixed inset-y-0 left-0 z-40 w-64 bg-white border-r border-slate-200 flex flex-col justify-between shrink-0 transform transition-transform duration-200 md:static md:translate-x-0 ${
          mobileMenuOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div>
          <div className="h-16 px-4 border-b border-slate-200 bg-white flex items-center justify-center">
            <img src="/images.png" alt="Iqra University" className="h-11 w-auto object-contain" />
          </div>

          <div className="p-3 space-y-1">
            <div className="px-3 pt-3 pb-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-400">
              Workspace Menu
            </div>

            <button
              onClick={() => switchTab('my_repo')}
              className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-semibold transition ${
                activeTab === 'my_repo'
                  ? 'bg-cyan-50 text-cyan-900 font-bold border border-cyan-200'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              <FolderGit2 className={`w-4 h-4 ${activeTab === 'my_repo' ? 'text-cyan-700' : 'text-slate-400'}`} />
              <span>Project Repository</span>
            </button>

            {/* Team / Group Hub */}
            <button
              onClick={() => switchTab('team_group')}
              className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-semibold transition ${
                activeTab === 'team_group'
                  ? 'bg-cyan-50 text-cyan-900 font-bold border border-cyan-200'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              <Users className={`w-4 h-4 ${activeTab === 'team_group' ? 'text-cyan-700' : 'text-slate-400'}`} />
              <span>FYP Group (2-4 Members)</span>
            </button>

            <button
              onClick={() => switchTab('proposals')}
              className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-semibold transition ${
                activeTab === 'proposals'
                  ? 'bg-cyan-50 text-cyan-900 font-bold border border-cyan-200'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              <FileText className={`w-4 h-4 ${activeTab === 'proposals' ? 'text-cyan-700' : 'text-slate-400'}`} />
              <span>Proposals & Supervisor</span>
            </button>

            <button
              onClick={() => switchTab('github_score')}
              className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-semibold transition ${
                activeTab === 'github_score'
                  ? 'bg-amber-50 text-amber-900 font-bold border border-amber-200'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              <Sparkles className={`w-4 h-4 ${activeTab === 'github_score' ? 'text-amber-700' : 'text-slate-400'}`} />
              <span>GitHub Progress Score</span>
            </button>

            {/* All Repositories Master Management (Supervisor & Uni Head) */}
            {(currentUser?.role === 'SUPERVISOR' || currentUser?.role === 'UNI_HEAD' || currentUser?.role === 'ADMIN' || currentUser?.role === 'FYP_HEAD') && (
              <button
                onClick={() => switchTab('all_repos_mgmt')}
                className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-semibold transition ${
                  activeTab === 'all_repos_mgmt'
                    ? 'bg-teal-50 text-teal-900 font-bold border border-teal-200'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                <Settings className={`w-4 h-4 ${activeTab === 'all_repos_mgmt' ? 'text-teal-700' : 'text-slate-400'}`} />
                <span>All Repos & Users</span>
              </button>
            )}

            {(currentUser?.role === 'SUPERVISOR' || currentUser?.role === 'UNI_HEAD' || currentUser?.role === 'ADMIN' || currentUser?.role === 'FYP_HEAD') && (
              <button
                onClick={() => switchTab('analytics')}
                className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-semibold transition ${
                  activeTab === 'analytics'
                    ? 'bg-cyan-50 text-cyan-900 font-bold border border-cyan-200'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                <Activity className={`w-4 h-4 ${activeTab === 'analytics' ? 'text-cyan-700' : 'text-slate-400'}`} />
                <span>Contributions & Analytics</span>
              </button>
            )}

            {(currentUser?.role === 'UNI_HEAD' || currentUser?.role === 'ADMIN' || currentUser?.role === 'FYP_HEAD') && (
              <button
                onClick={() => switchTab('manage_users')}
                className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-semibold transition ${
                  activeTab === 'manage_users'
                    ? 'bg-teal-50 text-teal-900 font-bold border border-teal-200'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                <UserPlus className={`w-4 h-4 ${activeTab === 'manage_users' ? 'text-teal-700' : 'text-slate-400'}`} />
                <span>Account Creator</span>
              </button>
            )}
          </div>
        </div>
      </aside>

      {/* RIGHT MAIN CONTENT AREA */}
      <div className="flex-1 flex flex-col min-w-0 overflow-y-auto">
        <header className="h-16 mx-4 sm:mx-8 mt-3 rounded-2xl bg-white/60 backdrop-blur-xl border border-white/80 shadow-md px-4 sm:px-6 flex items-center justify-between sticky top-3 z-20 transition-all">
          <div className="flex items-center gap-2 text-xs text-slate-500">
            <button
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
              className="p-2 rounded-lg bg-white/70 border border-slate-200 text-slate-700 md:hidden mr-1"
              aria-label="Toggle Menu"
            >
              {mobileMenuOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
            </button>
            <span className="hidden sm:inline font-medium text-slate-400">IU Portal</span>
            <ChevronRight className="w-3.5 h-3.5 text-slate-400 hidden sm:inline" />
            <span className="font-bold text-[#002147] bg-white/70 px-3 py-1 rounded-full border border-white/90 shadow-xs">
              {activeTab === 'my_repo'
                ? 'Team Repository & Push'
                : activeTab === 'all_repos_mgmt'
                ? 'All Repositories & User Management'
                : activeTab === 'team_group'
                ? 'Multi-Member Group Management'
                : activeTab === 'proposals'
                ? 'Proposals & Supervisor Allocation'
                : activeTab === 'github_score'
                ? 'GitHub Progress Score'
                : activeTab === 'manage_users'
                ? 'Account Creator'
                : activeTab === 'analytics'
                ? 'Individual Contributions & Analytics'
                : 'Workspace'}
            </span>
          </div>

          <div className="flex items-center gap-3 relative">
            <button
              onClick={() => {
                setShowNotifications(!showNotifications);
                if (!showNotifications) markNotificationsRead();
              }}
              className="relative p-2 rounded-lg bg-slate-50 hover:bg-slate-100 border border-slate-200 text-slate-700"
              title="Notifications"
            >
              <Bell className="w-4 h-4" />
              {notifications.filter((n) => !n.isRead).length > 0 && (
                <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-rose-600 text-white text-[10px] font-bold flex items-center justify-center">
                  {notifications.filter((n) => !n.isRead).length}
                </span>
              )}
            </button>

            {showNotifications && (
              <div className="absolute right-0 top-12 w-80 bg-white border border-slate-200 rounded-xl shadow-lg p-3 z-50 space-y-2 max-h-80 overflow-y-auto">
                <div className="text-xs font-bold text-slate-800 pb-1.5 border-b border-slate-100">Notifications</div>
                {notifications.length === 0 ? (
                  <p className="text-xs text-slate-400 py-4 text-center">No notifications yet.</p>
                ) : (
                  notifications.map((n) => (
                    <div key={n.id} className="p-2 rounded-lg bg-slate-50 border border-slate-100 text-xs">
                      <span className="font-bold text-slate-900 block">{n.title}</span>
                      <span className="text-[11px] text-slate-600">{n.message}</span>
                    </div>
                  ))
                )}
              </div>
            )}

            <span className="hidden sm:inline-flex text-[11px] font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 px-2.5 py-1 rounded-full items-center gap-1.5">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-600 animate-pulse" />
              GitHub Connected
            </span>

            {/* Profile & Sign Out in Navbar */}
            <div className="flex items-center gap-2 pl-2 border-l border-slate-200">
              <div className="w-8 h-8 rounded-full bg-[#002147] text-white flex items-center justify-center shrink-0" title={currentUser?.email}>
                <RoleIcon className="w-4 h-4 text-amber-300" />
              </div>
              <div className="hidden md:block leading-tight">
                <div className="text-xs font-bold text-slate-900">{currentUser?.name}</div>
                <span className={`inline-block px-1.5 py-0.2 rounded text-[10px] font-bold border ${roleMeta.badge}`}>
                  {roleMeta.label}
                </span>
              </div>
              <button
                onClick={() => setShowPasswordModal(true)}
                title="Change Password"
                className="p-2 rounded-lg text-slate-700 hover:bg-slate-100 border border-transparent hover:border-slate-200 transition"
              >
                <Lock className="w-4 h-4" />
              </button>
              <button
                onClick={handleLogout}
                title="Sign Out"
                className="p-2 rounded-lg text-rose-700 hover:bg-rose-50 border border-transparent hover:border-rose-200 transition"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </div>
          </div>
        </header>

        <main className="p-4 sm:p-6 lg:p-8 space-y-6 max-w-7xl w-full">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex-1 min-w-0">
              <QuickGotoFilter
            activeId={activeTab}
            onSelect={(id) => switchTab(id)}
            options={[
              { id: 'my_repo', label: 'Project Repo' },
              { id: 'team_group', label: 'FYP Group' },
              { id: 'proposals', label: 'Proposals' },
              { id: 'github_score', label: 'GitHub Score' },
              ...(['SUPERVISOR', 'UNI_HEAD', 'ADMIN', 'FYP_HEAD'].includes(currentUser?.role || '')
                ? [
                    { id: 'all_repos_mgmt', label: 'All Repos & Users' },
                    { id: 'analytics', label: 'Analytics' },
                  ]
                : []),
              ...(['UNI_HEAD', 'ADMIN', 'FYP_HEAD'].includes(currentUser?.role || '')
                ? [{ id: 'manage_users', label: 'Account Creator' }]
                : []),
            ]}
          />
            </div>
            <div className="relative w-full sm:w-72 shrink-0">
              <input
                ref={globalSearchRef}
                type="text"
                value={globalSearch}
                onChange={(e) => setGlobalSearch(e.target.value)}
                placeholder="Search projects, repos, members..."
                aria-label="Search (Ctrl+K)"
                className="w-full bg-white/80 backdrop-blur-md border border-slate-200/80 rounded-full pl-4 pr-16 py-2.5 text-sm text-slate-800 placeholder:text-slate-400 focus:outline-none focus:border-[#005596] shadow-xs transition"
              />
              {!globalSearch && (
                <kbd
                  className="hidden sm:inline text-[10px] font-semibold text-slate-400 bg-slate-100 border border-slate-200 rounded px-1.5 py-0.5 pointer-events-none"
                  style={{ position: 'absolute', right: '12px', top: '50%', transform: 'translateY(-50%)' }}
                >
                  Ctrl K
                </kbd>
              )}
              {globalSearch && (
                <button
                  type="button"
                  onClick={() => setGlobalSearch('')}
                  className="text-slate-400 hover:text-slate-700 text-xs font-bold"
                  style={{ position: 'absolute', right: '12px', top: '50%', transform: 'translateY(-50%)' }}
                  aria-label="Clear search"
                >
                  ✕
                </button>
              )}
            </div>
          </div>
          {currentUser && ['SUPERVISOR', 'UNI_HEAD', 'ADMIN', 'FYP_HEAD'].includes(currentUser.role) && analyticsLoaded && (
            <AttentionPanel
              analytics={analytics}
              milestones={milestones}
              usersList={usersList}
              repos={allAdminRepos}
              isAdmin={['UNI_HEAD', 'ADMIN', 'FYP_HEAD'].includes(currentUser.role)}
              onGo={(t) => switchTab(t as typeof activeTab)}
              onMilestonesChanged={loadMilestones}
              onAssigned={async () => {
                await Promise.all([loadAllAdminRepos(sessionFilter, sortOrder), loadUsers(), loadAnalytics()]);
              }}
              onNotify={(msg) => setFeedbackMsg(msg)}
            />
          )}
          {currentUser?.role === 'FYP_MEMBER' && (
            <StudentSetupChecklist
              hasGithub={!!currentUser.githubUsername}
              githubUsername={currentUser.githubUsername}
              githubAccessStatus={currentUser.githubAccessStatus}
              githubInviteUrl={currentUser.githubInviteUrl}
              inGroup={!!groupData}
              hasRepo={!!selectedRepo}
              hasCommits={commits.length > 1}
              cloneUrl={selectedRepo?.cloneUrl}
              onGo={(t) => switchTab(t as typeof activeTab)}
              onGithubLinked={async (msg) => {
                setFeedbackMsg(msg);
                const meRes = await fetch('/api/auth/me');
                if (meRes.ok) {
                  const meData = await meRes.json();
                  setCurrentUser(meData.user);
                }
              }}
            />
          )}

          {feedbackMsg && (
            <div
              role="status"
              aria-live="polite"
              className={`fixed bottom-6 right-6 z-[100] max-w-md p-3.5 rounded-xl border flex items-center gap-3 text-sm shadow-lg backdrop-blur-md animate-in slide-in-from-bottom-4 fade-in ${
                feedbackMsg.type === 'success'
                  ? 'bg-white/95 border-emerald-200 text-emerald-900'
                  : 'bg-white/95 border-rose-200 text-rose-800'
              }`}
            >
              {feedbackMsg.type === 'success' ? (
                <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
              ) : (
                <AlertCircle className="w-5 h-5 text-rose-600 shrink-0" />
              )}
              <span className="font-semibold flex-1">{feedbackMsg.text}</span>
              {feedbackMsg.onUndo && (
                <button
                  type="button"
                  onClick={feedbackMsg.onUndo}
                  className="px-2.5 py-1 rounded-lg bg-[#002147] hover:bg-[#003366] text-white text-xs font-bold shrink-0"
                >
                  {feedbackMsg.undoLabel || 'Undo'}
                </button>
              )}
              <button
                type="button"
                onClick={() => setFeedbackMsg(null)}
                className="text-slate-400 hover:text-slate-700 shrink-0"
                aria-label="Dismiss"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          {(activeTab === 'proposals' || activeTab === 'submissions' || activeTab === 'defenses' || activeTab === 'github_score') && currentUser && (
            <FypModulesTab
              currentUser={currentUser}
              activeSection={activeTab}
              onFeedback={(msg) => setFeedbackMsg(msg)}
              globalSearch={globalSearch}
            />
          )}

          {/* MASTER TAB: ALL REPOSITORIES & USERS MANAGEMENT */}
          {activeTab === 'all_repos_mgmt' && (
            <div className="space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-base font-bold text-slate-900">Institutional Repositories & User Governance</h2>
                  <p className="text-xs text-slate-500">
                    Sorted by academic session and last updated date/time.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <select
                    value={sessionFilter}
                    onChange={(e) => {
                      setSessionFilter(e.target.value);
                      loadAllAdminRepos(e.target.value, sortOrder);
                    }}
                    className="px-3 py-1.5 rounded-lg bg-white text-xs font-semibold border border-slate-200"
                  >
                    <option value="ALL">All Sessions</option>
                    <option value="Fall 2026">Fall 2026</option>
                    <option value="Spring 2026">Spring 2026</option>
                    <option value="Fall 2025">Fall 2025</option>
                    <option value="Spring 2025">Spring 2025</option>
                  </select>
                  <select
                    value={sortOrder}
                    onChange={(e) => {
                      const nextSort = e.target.value as 'desc' | 'asc';
                      setSortOrder(nextSort);
                      loadAllAdminRepos(sessionFilter, nextSort);
                    }}
                    className="px-3 py-1.5 rounded-lg bg-white text-xs font-semibold border border-slate-200"
                  >
                    <option value="desc">Latest Updated First</option>
                    <option value="asc">Oldest Updated First</option>
                  </select>
                  <DiscoverButton
                    onClick={() => loadAllAdminRepos(sessionFilter, sortOrder)}
                    label="Refresh Repos"
                  />
                  {['UNI_HEAD', 'FYP_HEAD', 'ADMIN'].includes(currentUser?.role || '') && allAdminRepos.length > 0 && (
                    <>
                      <button
                        onClick={() =>
                          setSelectedRepoIds(
                            selectedRepoIds.length === allAdminRepos.length ? [] : allAdminRepos.map((r) => r.id)
                          )
                        }
                        className="px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-xs font-semibold text-slate-800"
                      >
                        {selectedRepoIds.length === allAdminRepos.length ? 'Deselect All' : 'Select All Filtered'}
                      </button>
                      {selectedRepoIds.length > 0 && (
                        <button
                          onClick={() => {
                            const idsToDelete = [...selectedRepoIds];
                            setConfirmModal({
                              title: 'Mass Delete Repositories',
                              message: `Permanently delete ${idsToDelete.length} selected repository(ies) from GitHub and the database? You will have 5 seconds to undo.`,
                              confirmLabel: `Delete ${idsToDelete.length} Repo(s)`,
                              onConfirm: () => {
                                setConfirmModal(null);
                                scheduleUndoableAction(`Deleting ${idsToDelete.length} repository(ies)…`, async () => {
                                  const res = await fetch('/api/admin/repos', {
                                    method: 'DELETE',
                                    headers: { 'Content-Type': 'application/json' },
                                    body: JSON.stringify({ repoIds: idsToDelete }),
                                  });
                                  const data = await res.json();
                                  if (res.ok) {
                                    setFeedbackMsg({ text: data.message, type: 'success' });
                                    setSelectedRepoIds([]);
                                    loadAllAdminRepos(sessionFilter, sortOrder);
                                  } else {
                                    setFeedbackMsg({ text: data.error, type: 'error' });
                                  }
                                });
                              },
                            });
                          }}
                          className="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold flex items-center gap-1"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Mass Delete ({selectedRepoIds.length})</span>
                        </button>
                      )}
                    </>
                  )}
                </div>
              </div>

              {/* Create New Repository Form (FYP Head / Admin) */}
              {['UNI_HEAD', 'FYP_HEAD', 'ADMIN'].includes(currentUser?.role || '') && (
                <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-xs space-y-3">
                  <div className="flex items-center gap-2 text-xs font-bold text-slate-800 pb-2 border-b border-slate-100">
                    <Plus className="w-4 h-4 text-cyan-700" />
                    <span>Create New FYP Repository</span>
                  </div>
                  <form onSubmit={handleAdminCreateRepo} className="grid grid-cols-1 md:grid-cols-4 gap-3 text-xs">
                    <input
                      type="text"
                      required
                      value={adminNewGroupName}
                      onChange={(e) => setAdminNewGroupName(e.target.value)}
                      placeholder="Group / Project Title"
                      className="bg-slate-50 border border-slate-200 rounded-lg px-3 py-2"
                    />
                    <input
                      type="text"
                      required
                      value={adminNewRepoName}
                      onChange={(e) => setAdminNewRepoName(e.target.value)}
                      placeholder="GitHub Repo Name (e.g. smart-campus)"
                      className="bg-slate-50 border border-slate-200 rounded-lg px-3 py-2"
                    />
                    <select
                      value={adminNewSession}
                      onChange={(e) => setAdminNewSession(e.target.value)}
                      className="bg-slate-50 border border-slate-200 rounded-lg px-3 py-2"
                    >
                      <option value="Fall 2026">Fall 2026</option>
                      <option value="Spring 2026">Spring 2026</option>
                      <option value="Fall 2025">Fall 2025</option>
                      <option value="Spring 2025">Spring 2025</option>
                    </select>
                    <button
                      type="submit"
                      disabled={isAdminCreatingRepo}
                      className="bg-cyan-600 hover:bg-cyan-700 disabled:opacity-50 text-white font-bold py-2 rounded-lg"
                    >
                      {isAdminCreatingRepo ? 'Creating...' : 'Create Repository'}
                    </button>
                  </form>
                </div>
              )}

              {allAdminRepos.length === 0 ? (
                <div className="bg-white border border-slate-200 rounded-xl p-12 text-center text-slate-400 text-xs">
                  No repositories have been created in the system yet.
                </div>
              ) : (
                <div className="space-y-4">
                  {allAdminRepos.filter(matchesSearch).length === 0 && (
                    <div className="bg-white border border-slate-200 rounded-xl p-8 text-center text-slate-500 text-sm">
                      No repositories match "{globalSearch}".
                    </div>
                  )}
                  {allAdminRepos.filter(matchesSearch).map((repo) => (
                    <div
                      key={repo.id}
                      className="bg-white border border-slate-200 rounded-xl p-5 shadow-xs space-y-4 hover:border-slate-300 transition"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-100">
                        <div className="space-y-0.5">
                          <div className="flex items-center gap-2">
                            {['UNI_HEAD', 'FYP_HEAD', 'ADMIN'].includes(currentUser?.role || '') && (
                              <input
                                type="checkbox"
                                checked={selectedRepoIds.includes(repo.id)}
                                onChange={(e) =>
                                  setSelectedRepoIds((prev) =>
                                    e.target.checked ? [...prev, repo.id] : prev.filter((id) => id !== repo.id)
                                  )
                                }
                                className="w-4 h-4 rounded border-slate-300"
                              />
                            )}
                            <FolderGit2 className="w-4 h-4 text-cyan-700" />
                            <h3 className="font-bold text-sm text-slate-900">{repo.name}</h3>
                            <span className="text-[10px] font-bold bg-slate-100 text-slate-600 px-2 py-0.5 rounded border border-slate-200">
                              Private
                            </span>
                            {repo.isLocked ? (
                              <span className="text-[10px] font-bold bg-rose-100 text-rose-800 border border-rose-200 px-2 py-0.5 rounded flex items-center gap-1">
                                <Lock className="w-3 h-3 text-rose-600" />
                                Code Frozen
                              </span>
                            ) : (
                              <span className="text-[10px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-200 px-2 py-0.5 rounded flex items-center gap-1">
                                <Unlock className="w-3 h-3 text-emerald-600" />
                                Pushes Active
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-slate-500 font-mono">
                            {repo.fullName} • <span className="font-sans font-semibold text-cyan-800">{repo.group?.session || 'Fall 2026'}</span> • <span className="font-sans text-slate-600">Updated: {new Date(repo.updatedAt).toLocaleString()}</span>
                          </p>
                        </div>

                        <div className="flex items-center gap-2">
                          {/* Freeze / Unfreeze Code Pushes Toggle */}
                          <button
                            onClick={() => handleToggleRepoLock(repo.id, repo.isLocked)}
                            className={`px-3 py-1.5 rounded-lg text-xs font-semibold border flex items-center gap-1.5 transition ${
                              repo.isLocked
                                ? 'bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border-emerald-300'
                                : 'bg-amber-50 hover:bg-amber-100 text-amber-900 border-amber-300'
                            }`}
                          >
                            {repo.isLocked ? <Unlock className="w-3.5 h-3.5" /> : <Lock className="w-3.5 h-3.5" />}
                            <span>{repo.isLocked ? 'Unlock Code Pushes' : 'Freeze Repo (Code Lock)'}</span>
                          </button>

                          <a
                            href={repo.htmlUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="px-3 py-1.5 rounded-lg bg-slate-50 hover:bg-slate-100 text-slate-700 border border-slate-200 text-xs font-semibold flex items-center gap-1"
                          >
                            <ExternalLink className="w-3.5 h-3.5" />
                            <span>GitHub</span>
                          </a>

                          {/* FYP Head / Admin Permanent Deletion Authority */}
                          {['UNI_HEAD', 'FYP_HEAD', 'ADMIN'].includes(currentUser?.role || '') && (
                            <PaperShredButton
                              onClick={() => handleDeleteRepoPermanent(repo.id, repo.name)}
                              label="Delete"
                            />
                          )}
                        </div>
                      </div>

                      {/* Team Members assigned to this Repo */}
                      <div className="space-y-2">
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
                            <Users className="w-3.5 h-3.5 text-cyan-700" />
                            <span>Team Group: {repo.group?.name || 'Assigned Group'} ({repo.group?.members.length || 0} / 4 Members)</span>
                          </span>

                          {/* Add User to this Repo Button */}
                          <div className="flex flex-wrap items-center gap-2">
                            {['UNI_HEAD', 'FYP_HEAD', 'ADMIN'].includes(currentUser?.role || '') && repo.group && (
                              <select
                                value={repo.group.members?.[0]?.supervisorId || ''}
                                onChange={async (e) => {
                                  const res = await fetch('/api/admin/repos', {
                                    method: 'POST',
                                    headers: { 'Content-Type': 'application/json' },
                                    body: JSON.stringify({
                                      groupId: repo.group!.id,
                                      supervisorId: e.target.value || null,
                                      action: 'ASSIGN_SUPERVISOR',
                                    }),
                                  });
                                  const data = await res.json();
                                  if (res.ok) {
                                    setFeedbackMsg({ text: data.message, type: 'success' });
                                    loadAllAdminRepos(sessionFilter, sortOrder);
                                  } else {
                                    setFeedbackMsg({ text: data.error, type: 'error' });
                                  }
                                }}
                                className="text-[11px] font-semibold bg-amber-50 border border-amber-200 text-amber-900 rounded px-2 py-0.5"
                              >
                                <option value="">-- Assign Supervisor --</option>
                                {usersList
                                  .filter((u) => u.role === 'SUPERVISOR')
                                  .map((sup) => (
                                    <option key={sup.id} value={sup.id}>
                                      Sup: {sup.name}
                                    </option>
                                  ))}
                              </select>
                            )}
                            {repo.group && (
                              <button
                                onClick={() => setSelectedRepoForUserAssign(repo.group?.id || null)}
                                className="text-[11px] font-bold text-teal-700 hover:text-teal-900 bg-teal-50 border border-teal-200 px-2 py-0.5 rounded flex items-center gap-1"
                              >
                                <UserPlus className="w-3 h-3" />
                                <span>Assign User to this Repo</span>
                              </button>
                            )}
                          </div>
                        </div>

                        {/* Member Roster with GitHub Access Status & Remove Action */}
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
                          {repo.group?.members.map((m) => (
                            <div
                              key={m.id}
                              className="p-2.5 rounded-lg bg-slate-50 border border-slate-200 flex flex-col justify-between gap-1.5 text-xs"
                            >
                              <div className="flex items-start justify-between gap-1">
                                <div className="truncate">
                                  <span className="font-bold text-slate-900 block truncate">{m.name}</span>
                                  <span className="text-[10px] text-slate-500 truncate block">{m.email}</span>
                                </div>
                                <button
                                  onClick={() => handleRemoveUserFromRepo(repo.group!.id, m.id)}
                                  title="Remove user from this repo"
                                  className="p-1 hover:bg-rose-100 text-rose-600 rounded transition shrink-0"
                                >
                                  <UserMinus className="w-3.5 h-3.5" />
                                </button>
                              </div>
                              <div className="flex items-center justify-between gap-1 pt-1 border-t border-slate-200/70">
                                {m.githubAccessStatus === 'ACCEPTED' ? (
                                  <span className="text-[10px] font-bold text-emerald-800 bg-emerald-50 border border-emerald-200 px-1.5 py-0.5 rounded truncate">
                                    Push Ready (@{m.githubUsername})
                                  </span>
                                ) : m.githubAccessStatus === 'PENDING' ? (
                                  <>
                                    <span className="text-[10px] font-bold text-amber-800 bg-amber-50 border border-amber-200 px-1.5 py-0.5 rounded truncate">
                                      Invite Pending
                                    </span>
                                    <button
                                      type="button"
                                      onClick={() => handleResendInvite(repo.group!.id, m.id)}
                                      className="text-[10px] font-bold text-[#005596] hover:underline shrink-0"
                                    >
                                      Resend
                                    </button>
                                  </>
                                ) : m.githubAccessStatus === 'NOT_INVITED' ? (
                                  <>
                                    <span className="text-[10px] font-semibold text-slate-600 bg-slate-100 px-1.5 py-0.5 rounded truncate">
                                      Not Invited
                                    </span>
                                    <button
                                      type="button"
                                      onClick={() => handleResendInvite(repo.group!.id, m.id)}
                                      className="text-[10px] font-bold text-[#005596] hover:underline shrink-0"
                                    >
                                      Send Invite
                                    </button>
                                  </>
                                ) : (
                                  <span className="text-[10px] font-semibold text-rose-700 bg-rose-50 border border-rose-200 px-1.5 py-0.5 rounded truncate">
                                    No GitHub linked
                                  </span>
                                )}
                              </div>
                            </div>
                          ))}
                        </div>

                        {/* Assign User Dropdown Form if clicked */}
                        {selectedRepoForUserAssign === repo.group?.id && (() => {
                          const aq = assignStudentSearch.trim().toLowerCase();
                          const filteredAssignStudents = unassignedStudents.filter(
                            (s) =>
                              !aq ||
                              (s.name || '').toLowerCase().includes(aq) ||
                              (s.email || '').toLowerCase().includes(aq) ||
                              (s.rollNumber || '').toLowerCase().includes(aq)
                          );
                          return (
                            <div className="p-3 rounded-lg bg-teal-50/60 border border-teal-200 space-y-2 text-xs">
                              <span className="font-bold text-teal-950 block">Select Unassigned Student to Add:</span>
                              <input
                                type="text"
                                value={assignStudentSearch}
                                onChange={(e) => {
                                  const val = e.target.value;
                                  setAssignStudentSearch(val);
                                  const q = val.trim().toLowerCase();
                                  const matches = unassignedStudents.filter(
                                    (s) =>
                                      !q ||
                                      (s.name || '').toLowerCase().includes(q) ||
                                      (s.email || '').toLowerCase().includes(q) ||
                                      (s.rollNumber || '').toLowerCase().includes(q)
                                  );
                                  if (matches.length === 1) setAssignTargetUserId(matches[0].id);
                                }}
                                placeholder="Search student by name, roll no, or email..."
                                className="w-full bg-white border border-slate-200 rounded-md px-2.5 py-1.5 text-xs text-slate-800 placeholder:text-slate-400"
                              />
                              <div className="flex items-center gap-2">
                                <select
                                  value={assignTargetUserId}
                                  onChange={(e) => setAssignTargetUserId(e.target.value)}
                                  className="w-full bg-white border border-slate-200 rounded-md p-1.5 text-xs text-slate-800"
                                >
                                  <option value="">-- Choose Student ({filteredAssignStudents.length} shown) --</option>
                                  {filteredAssignStudents.map((s) => (
                                    <option key={s.id} value={s.id}>
                                      {s.name} {s.rollNumber ? `(${s.rollNumber})` : ''} — {s.email}
                                    </option>
                                  ))}
                                </select>
                                <button
                                  onClick={() => handleAssignUserToRepo(repo.group!.id)}
                                  className="px-3 py-1.5 bg-teal-600 hover:bg-teal-700 text-white font-bold rounded-md shrink-0"
                                >
                                  Confirm Add
                                </button>
                                <button
                                  onClick={() => {
                                    setSelectedRepoForUserAssign(null);
                                    setAssignStudentSearch('');
                                  }}
                                  className="px-2 py-1.5 text-slate-500 hover:text-slate-800 shrink-0"
                                >
                                  Cancel
                                </button>
                              </div>
                            </div>
                          );
                        })()}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* TAB 1: TEAM / GROUP HUB (2 to 4 members) */}
          {activeTab === 'team_group' && (
            <div className="space-y-6">
              <div>
                <h2 className="text-base font-bold text-slate-900">FYP Group & Multi-Member Setup</h2>
                <p className="text-xs text-slate-500">
                  Form your FYP project group (2 to 4 students) and connect your partners by email or roll number.
                </p>
              </div>

              {!groupData ? (
                <div className="bg-white border border-slate-200 rounded-xl p-8 max-w-lg mx-auto shadow-xs text-center space-y-4">
                  <div className="w-12 h-12 mx-auto rounded-xl bg-cyan-50 border border-cyan-200 text-cyan-700 flex items-center justify-center">
                    <Users className="w-6 h-6" />
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-slate-900">Create Your FYP Team Group</h3>
                    <p className="text-xs text-slate-500 mt-1">
                      As Group Leader, create the group and initialize the single shared GitHub repository. You can then invite up to 3 partners.
                    </p>
                  </div>

                  <form onSubmit={handleCreateGroupWithRepo} className="space-y-3 pt-2 text-left text-xs">
                    <div>
                      <label className="font-bold text-slate-700 block mb-1">Group Project Title</label>
                      <input
                        type="text"
                        required
                        value={newGroupName}
                        onChange={(e) => setNewGroupName(e.target.value)}
                        placeholder="e.g. AI Smart Campus Portal"
                        className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-slate-800 focus:bg-white focus:border-cyan-600 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="font-bold text-slate-700 block mb-1">Repository Name</label>
                      <input
                        type="text"
                        required
                        value={newRepoName}
                        onChange={(e) => setNewRepoName(e.target.value)}
                        placeholder="e.g. smart-campus-ai"
                        className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-slate-800 focus:bg-white focus:border-cyan-600 focus:outline-none"
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={isCreatingGroup}
                      className="w-full bg-cyan-600 hover:bg-cyan-700 text-white font-bold py-2 rounded-lg flex items-center justify-center gap-1.5 transition text-xs shadow-xs"
                    >
                      {isCreatingGroup ? (
                        <div className="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                      ) : (
                        <>
                          <Plus className="w-4 h-4" />
                          <span>Initialize Team & Shared Repo</span>
                        </>
                      )}
                    </button>
                  </form>
                </div>
              ) : (
                <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                  {/* Left: Group Roster */}
                  <div className="lg:col-span-2 bg-white border border-slate-200 rounded-xl p-5 shadow-xs space-y-4">
                    <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                      <div>
                        <div className="flex items-center gap-2">
                          <Users className="w-4 h-4 text-cyan-700" />
                          <h3 className="font-bold text-sm text-slate-900">{groupData.name}</h3>
                          <span className="text-[10px] font-bold bg-cyan-50 text-cyan-800 border border-cyan-200 px-2 py-0.5 rounded">
                            {groupData.members.length} / 4 Members
                          </span>
                        </div>
                        <p className="text-xs text-slate-500 mt-0.5">
                          Leader: <span className="font-semibold text-slate-700">{groupData.leader.name}</span>
                        </p>
                      </div>
                    </div>

                    <div className="space-y-2">
                      <h4 className="text-xs font-bold text-slate-700">Group Members:</h4>
                      <div className="divide-y divide-slate-100 border border-slate-200 rounded-lg overflow-hidden">
                        {groupData.members.map((member, idx) => (
                          <div key={member.id} className="p-3 bg-slate-50/50 flex items-center justify-between text-xs">
                            <div className="flex items-center gap-2.5">
                              <span className="w-6 h-6 rounded-full bg-cyan-100 text-cyan-800 font-bold flex items-center justify-center text-[10px]">
                                {idx + 1}
                              </span>
                              <div>
                                <span className="font-bold text-slate-900 block">{member.name}</span>
                                <span className="text-[11px] text-slate-500">{member.email}</span>
                              </div>
                            </div>
                            <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-white border border-slate-200 text-slate-600">
                              {member.id === groupData.leaderId ? 'Group Leader' : 'Partner'}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>

                    {/* Shared Repository Card */}
                    {groupData.repository && (
                      <div className="p-3.5 rounded-lg bg-cyan-50/40 border border-cyan-200 flex items-center justify-between text-xs">
                        <div className="space-y-0.5">
                          <span className="font-bold text-cyan-900 block flex items-center gap-1.5">
                            <FolderGit2 className="w-4 h-4 text-cyan-700" />
                            Shared GitHub Repository
                          </span>
                          <span className="text-[11px] font-mono text-slate-600">{groupData.repository.fullName}</span>
                        </div>
                        <a
                          href={groupData.repository.htmlUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="px-2.5 py-1 bg-white hover:bg-cyan-50 border border-cyan-300 rounded text-cyan-800 font-semibold text-[11px] flex items-center gap-1"
                        >
                          <ExternalLink className="w-3 h-3" />
                          <span>Inspect</span>
                        </a>
                      </div>
                    )}
                  </div>

                  {/* Right: Invite Partner Box */}
                  <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-xs space-y-3">
                    <div className="flex items-center gap-2 text-xs font-bold text-slate-900">
                      <UserPlus className="w-4 h-4 text-cyan-700" />
                      <span>Invite Partner to Group</span>
                    </div>
                    <p className="text-xs text-slate-500 leading-relaxed">
                      Add up to 4 group partners. They will automatically gain access to your group's shared repository.
                    </p>

                    <form onSubmit={handleInvitePartner} className="space-y-3 text-xs">
                      <div>
                        <label className="font-bold text-slate-700 block mb-1">
                          Partner's Email Address
                        </label>
                        <input
                          type="text"
                          required
                          value={invitePartnerInput}
                          onChange={(e) => setInvitePartnerInput(e.target.value)}
                          placeholder="student2@uni.edu"
                          className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-slate-800 focus:bg-white focus:border-cyan-600 focus:outline-none"
                        />
                      </div>
                      <button
                        type="submit"
                        disabled={isInvitingPartner || groupData.members.length >= 4}
                        className="w-full bg-cyan-600 hover:bg-cyan-700 text-white font-bold py-2 rounded-lg flex items-center justify-center gap-1.5 transition disabled:opacity-50 text-xs shadow-xs"
                      >
                        {isInvitingPartner ? (
                          <div className="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                        ) : (
                          <>
                            <UserCheck className="w-3.5 h-3.5" />
                            <span>Add Partner to FYP Team</span>
                          </>
                        )}
                      </button>
                    </form>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* TAB 2: MILESTONES & RUBRIC GRADING */}
          {activeTab === 'milestones' && (
            <div className="space-y-6">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-base font-bold text-slate-900">Milestone Scheduling & Rubric Grading</h2>
                  <p className="text-xs text-slate-500">
                    Deadlines, Git Commit freezing, and supervisor grading across Code Quality, Git Consistency, and Documentation.
                  </p>
                </div>
              </div>

              {/* Create Milestone (Supervisor & Uni Head) */}
              {(currentUser?.role === 'SUPERVISOR' || currentUser?.role === 'UNI_HEAD') && (
                <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-xs space-y-3">
                  <div className="flex items-center gap-2 text-xs font-bold text-slate-800 pb-2 border-b border-slate-100">
                    <Award className="w-4 h-4 text-amber-700" />
                    <span>Schedule Academic Project Milestone</span>
                  </div>

                  <form onSubmit={handleCreateMilestone} className="grid grid-cols-1 md:grid-cols-4 gap-3 text-xs">
                    <div>
                      <label className="font-semibold text-slate-700 block mb-1">Milestone Title</label>
                      <input
                        type="text"
                        required
                        value={newMilestoneTitle}
                        onChange={(e) => setNewMilestoneTitle(e.target.value)}
                        placeholder="e.g. Mid-Term Evaluation"
                        className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-slate-800 focus:bg-white focus:border-amber-500 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="font-semibold text-slate-700 block mb-1">Phase</label>
                      <select
                        value={newMilestonePhase}
                        onChange={(e) => setNewMilestonePhase(e.target.value)}
                        className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-slate-800 focus:bg-white focus:border-amber-500 focus:outline-none"
                      >
                        <option value="PROPOSAL_DEFENSE">Proposal Defense</option>
                        <option value="MID_TERM_EVALUATION">Mid-Term Evaluation</option>
                        <option value="FINAL_CODE_FREEZE">Final Code Freeze</option>
                      </select>
                    </div>
                    <div>
                      <label className="font-semibold text-slate-700 block mb-1">Deadline Date</label>
                      <input
                        type="date"
                        required
                        value={newMilestoneDeadline}
                        onChange={(e) => setNewMilestoneDeadline(e.target.value)}
                        className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-slate-800 focus:bg-white focus:border-amber-500 focus:outline-none"
                      />
                    </div>
                    <div className="flex items-end">
                      <button
                        type="submit"
                        disabled={isCreatingMilestone}
                        className="w-full bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold py-2 rounded-lg flex items-center justify-center gap-1.5 transition text-xs shadow-xs"
                      >
                        <Plus className="w-4 h-4" />
                        <span>Publish Milestone</span>
                      </button>
                    </div>
                  </form>
                </div>
              )}

              {/* Milestones List */}
              <div className="space-y-4">
                {milestones.length === 0 ? (
                  <div className="bg-white border border-slate-200 rounded-xl p-12 text-center text-slate-400 text-xs">
                    No academic milestones scheduled yet.
                  </div>
                ) : (
                  milestones.map((m) => (
                    <div
                      key={m.id}
                      className="bg-white border border-slate-200 rounded-xl p-5 shadow-xs space-y-4 hover:border-amber-300 transition"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-100">
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="font-bold text-sm text-slate-900">{m.title}</span>
                            <span className="text-[10px] font-bold bg-amber-100 text-amber-900 px-2 py-0.5 rounded border border-amber-200">
                              {m.phase.replace(/_/g, ' ')}
                            </span>
                          </div>
                          <span className="text-[11px] text-slate-500">
                            Deadline: {new Date(m.deadline).toLocaleDateString()}
                          </span>
                        </div>

                        {['SUPERVISOR', 'UNI_HEAD', 'FYP_HEAD', 'ADMIN'].includes(currentUser?.role || '') && (
                          <button
                            onClick={() => {
                              setGradingMilestoneId(m.id);
                              if (allAdminRepos.length > 0 && allAdminRepos[0].group) {
                                setGradingGroupId(allAdminRepos[0].group.id);
                              }
                            }}
                            className="px-3 py-1.5 bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold rounded-lg text-xs flex items-center gap-1.5 shadow-xs transition"
                          >
                            <Award className="w-3.5 h-3.5" />
                            <span>Grade FYP Group</span>
                          </button>
                        )}
                      </div>

                      {/* Display Rubric Grades under this milestone */}
                      {m.grades.length > 0 ? (
                        <div className="space-y-2">
                          <h4 className="text-xs font-bold text-slate-700">Evaluated Submissions:</h4>
                          {m.grades.map((grade) => (
                            <div
                              key={grade.id}
                              className="p-3.5 rounded-lg bg-slate-50 border border-slate-200 text-xs space-y-2"
                            >
                              <div className="flex items-center justify-between">
                                <span className="font-bold text-slate-900">
                                  {grade.group.name} (Graded by: {grade.supervisor.name})
                                </span>
                                <span className="font-black text-sm text-cyan-800 bg-cyan-100 px-2 py-0.5 rounded">
                                  Score: {grade.totalScore} / 100
                                </span>
                              </div>

                              {/* Rubric Breakdown Grid */}
                              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-center text-[11px]">
                                <div className="bg-white p-1.5 rounded border border-slate-200">
                                  <span className="text-slate-500 block">Code Quality</span>
                                  <span className="font-bold text-slate-800">{grade.codeQualityScore} / 25</span>
                                </div>
                                <div className="bg-white p-1.5 rounded border border-slate-200">
                                  <span className="text-slate-500 block">Git Consistency</span>
                                  <span className="font-bold text-slate-800">{grade.gitConsistencyScore} / 25</span>
                                </div>
                                <div className="bg-white p-1.5 rounded border border-slate-200">
                                  <span className="text-slate-500 block">Documentation</span>
                                  <span className="font-bold text-slate-800">{grade.documentationScore} / 25</span>
                                </div>
                                <div className="bg-white p-1.5 rounded border border-slate-200">
                                  <span className="text-slate-500 block">Defense & Presentation</span>
                                  <span className="font-bold text-slate-800">{grade.presentationScore} / 25</span>
                                </div>
                              </div>

                              {/* Frozen Commit SHA */}
                              {grade.lockedCommitSha && (
                                <div className="text-[10px] text-slate-500 flex items-center gap-1 font-mono">
                                  <Lock className="w-3 h-3 text-amber-600" />
                                  <span>Frozen Git SHA at Evaluation: {grade.lockedCommitSha}</span>
                                </div>
                              )}

                              {grade.publicRemarks && (
                                <p className="text-[11px] text-slate-700 bg-white p-2 rounded border border-slate-200">
                                  <strong>Supervisor Remarks:</strong> {grade.publicRemarks}
                                </p>
                              )}

                              {/* Internal Notes: Visible only to Supervisor & Uni Head */}
                              {grade.internalNotes && ['SUPERVISOR', 'UNI_HEAD', 'FYP_HEAD', 'ADMIN'].includes(currentUser?.role || '') && (
                                <p className="text-[11px] text-amber-900 bg-amber-50 p-2 rounded border border-amber-200">
                                  <strong>Confidential Department Notes:</strong> {grade.internalNotes}
                                </p>
                              )}
                            </div>
                          ))}
                        </div>
                      ) : (
                        <p className="text-xs text-slate-400">No evaluations submitted for this milestone yet.</p>
                      )}
                    </div>
                  ))
                )}
              </div>

              {/* Rubric Evaluation Modal */}
              {gradingMilestoneId && (
                <div className="bg-amber-50/80 border border-amber-200 rounded-xl p-5 shadow-xs space-y-4 text-xs">
                  <div className="flex items-center justify-between pb-2 border-b border-amber-200">
                    <span className="font-bold text-slate-900 flex items-center gap-1.5">
                      <Award className="w-4 h-4 text-amber-700" />
                      Milestone Evaluation & Code Freeze Form
                    </span>
                    <button onClick={() => setGradingMilestoneId(null)} className="text-slate-500 hover:text-slate-800">
                      Cancel
                    </button>
                  </div>

                  <form onSubmit={handleSubmitRubricGrade} className="space-y-4">
                    <div>
                      <label className="font-bold text-slate-700 block mb-1">Select FYP Group</label>
                      <select
                        required
                        value={gradingGroupId}
                        onChange={(e) => setGradingGroupId(e.target.value)}
                        className="w-full bg-white border border-slate-200 rounded-lg px-3 py-2 text-slate-800 focus:outline-none"
                      >
                        <option value="">-- Choose Group --</option>
                        {allAdminRepos.map((a) => (
                          <option key={a.group?.id || a.id} value={a.group?.id || a.id}>
                            {a.group?.name || a.name} ({a.fullName})
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                      <div>
                        <label className="font-semibold text-slate-700 block mb-1">Code Quality (25)</label>
                        <input
                          type="number"
                          max={25}
                          min={0}
                          value={codeQualityScore}
                          onChange={(e) => setCodeQualityScore(Number(e.target.value))}
                          className="w-full bg-white border border-slate-200 rounded-lg p-2 text-slate-800"
                        />
                      </div>
                      <div>
                        <label className="font-semibold text-slate-700 block mb-1">Git Consistency (25)</label>
                        <input
                          type="number"
                          max={25}
                          min={0}
                          value={gitConsistencyScore}
                          onChange={(e) => setGitConsistencyScore(Number(e.target.value))}
                          className="w-full bg-white border border-slate-200 rounded-lg p-2 text-slate-800"
                        />
                      </div>
                      <div>
                        <label className="font-semibold text-slate-700 block mb-1">Documentation (25)</label>
                        <input
                          type="number"
                          max={25}
                          min={0}
                          value={documentationScore}
                          onChange={(e) => setDocumentationScore(Number(e.target.value))}
                          className="w-full bg-white border border-slate-200 rounded-lg p-2 text-slate-800"
                        />
                      </div>
                      <div>
                        <label className="font-semibold text-slate-700 block mb-1">Presentation (25)</label>
                        <input
                          type="number"
                          max={25}
                          min={0}
                          value={presentationScore}
                          onChange={(e) => setPresentationScore(Number(e.target.value))}
                          className="w-full bg-white border border-slate-200 rounded-lg p-2 text-slate-800"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="font-semibold text-slate-700 block mb-1">Public Remarks (Visible to Students)</label>
                      <textarea
                        rows={2}
                        value={publicRemarks}
                        onChange={(e) => setPublicRemarks(e.target.value)}
                        placeholder="Feedback on what was completed well..."
                        className="w-full bg-white border border-slate-200 rounded-lg p-2 text-slate-800"
                      />
                    </div>

                    <div>
                      <label className="font-semibold text-amber-900 block mb-1">
                        Internal Notes (Strictly Confidential - Supervisor & Head only)
                      </label>
                      <textarea
                        rows={2}
                        value={internalNotes}
                        onChange={(e) => setInternalNotes(e.target.value)}
                        placeholder="Internal assessment notes for accreditation..."
                        className="w-full bg-white border border-slate-200 rounded-lg p-2 text-slate-800"
                      />
                    </div>

                    <button
                      type="submit"
                      disabled={isSubmittingGrade}
                      className="w-full bg-amber-600 hover:bg-amber-700 text-white font-bold py-2 rounded-lg flex items-center justify-center gap-1.5 transition text-xs shadow-xs"
                    >
                      {isSubmittingGrade ? (
                        <div className="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                      ) : (
                        <>
                          <Lock className="w-3.5 h-3.5" />
                          <span>Submit Grade & Freeze Git SHA</span>
                        </>
                      )}
                    </button>
                  </form>
                </div>
              )}
            </div>
          )}

          {/* TAB 3: ANALYTICS & INDIVIDUAL CONTRIBUTION BREAKDOWN */}
          {activeTab === 'analytics' && (
            <div className="space-y-6">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-base font-bold text-slate-900">Group Analytics & Individual Contribution Breakdown</h2>
                  <p className="text-xs text-slate-500">
                    Individual percentage breakdown of commits and lines contributed per team member.
                  </p>
                </div>
                <div className="flex items-center gap-2">
                <button
                  onClick={() =>
                    downloadCsv(
                      `fyp-contributions-${new Date().toISOString().slice(0, 10)}.csv`,
                      analytics.flatMap((a) =>
                        a.contributions.map((c) => ({
                          Project: a.groupName,
                          Repository: a.fullName,
                          Status: a.isLocked ? 'Frozen' : 'Active',
                          'Total Commits': a.totalCommits,
                          Contributor: c.name,
                          Commits: c.count,
                          'Share %': c.percentage,
                          'Last Activity': a.lastActivity ? new Date(a.lastActivity).toLocaleDateString() : '',
                        }))
                      )
                    )
                  }
                  disabled={analytics.length === 0}
                  className="px-3 py-1.5 rounded-lg bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 border border-slate-200 shadow-xs transition flex items-center gap-1.5 disabled:opacity-50"
                >
                  <FileText className="w-3.5 h-3.5 text-cyan-700" />
                  <span>Export CSV</span>
                </button>
                <button
                  onClick={() =>
                    exportPdfReport(
                      'Group Analytics & Contribution Breakdown',
                      'Individual commit attribution and repository activity report.',
                      analytics.flatMap((a) =>
                        a.contributions.map((c) => ({
                          Project: a.groupName,
                          Repository: a.fullName,
                          Status: a.isLocked ? 'Frozen' : 'Active',
                          Contributor: c.name,
                          GitHub: c.githubUsername ? `@${c.githubUsername}` : 'Not linked',
                          Commits: c.count,
                          Share: `${c.percentage}%`,
                          'Last Activity': a.lastActivity ? new Date(a.lastActivity).toLocaleDateString() : '—',
                        }))
                      )
                    )
                  }
                  disabled={analytics.length === 0}
                  className="px-3 py-1.5 rounded-lg bg-[#002147] hover:bg-[#003366] text-xs font-semibold text-white shadow-xs transition flex items-center gap-1.5 disabled:opacity-50"
                >
                  <FileText className="w-3.5 h-3.5 text-amber-300" />
                  <span>Export PDF</span>
                </button>
                <button
                  onClick={() => loadAnalytics(true)}
                  className="px-3 py-1.5 rounded-lg bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 border border-slate-200 shadow-xs transition flex items-center gap-1.5"
                >
                  <Activity className="w-3.5 h-3.5 text-cyan-700" />
                  <span>Refresh</span>
                </button>
                </div>
              </div>

              {!analyticsLoaded ? (
                <div className="grid grid-cols-1 xl:grid-cols-2 gap-6" aria-busy="true">
                  {[0, 1, 2, 3].map((i) => (
                    <div key={i} className="bg-white/70 border border-slate-200 rounded-xl p-5 space-y-4 animate-pulse">
                      <div className="h-4 w-1/2 bg-slate-200 rounded" />
                      <div className="h-3 w-1/3 bg-slate-200 rounded" />
                      <div className="grid grid-cols-2 gap-3">
                        <div className="h-24 bg-slate-100 rounded-lg" />
                        <div className="h-24 bg-slate-100 rounded-lg" />
                      </div>
                      <div className="h-28 bg-slate-100 rounded-lg" />
                    </div>
                  ))}
                </div>
              ) : analytics.length === 0 ? (
                <div className="bg-white border border-slate-200 rounded-xl p-12 text-center text-slate-500 text-sm space-y-2">
                  <p className="font-semibold text-slate-700">No FYP group repositories yet.</p>
                  <p>Create a group and repository from <strong>All Repos &amp; Users</strong> to start tracking contributions.</p>
                </div>
              ) : (
                <div className="space-y-6">
                  {/* Oversight Widgets Overview */}
                  <div className="grid grid-cols-1 xl:grid-cols-2 gap-6 items-start">
                    <Leaderboard3D
                      theme="light"
                      accent="#8b5cff"
                      title="Top Active Groups"
                      unit="commits"
                      players={analytics.map((a) => ({
                        id: a.repoId,
                        name: a.groupName,
                        scores: [a.totalCommits, a.totalCommits, a.totalCommits],
                      }))}
                    />
                    <CohortRetention
                      theme="light"
                      accent="#2cc4ea"
                      title="Weekly Commit Report"
                      periodLabel="W"
                      highlight={3}
                      cohorts={analytics.map((a) => {
                        const recent = a.timeline.slice(-4);
                        const maxC = Math.max(1, ...recent.map((t) => t.count));
                        const retention = recent.length
                          ? recent.map((t) => t.count / maxC)
                          : [0, 0, 0, 0];
                        return {
                          label: a.groupName,
                          size: a.totalCommits || 1,
                          retention,
                        };
                      })}
                    />
                  </div>

                  <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
                  {analytics
                    .filter((item) => {
                      const q = globalSearch.trim().toLowerCase();
                      if (!q) return true;
                      return (
                        item.groupName.toLowerCase().includes(q) ||
                        item.fullName.toLowerCase().includes(q) ||
                        item.members.some((m) => m.name.toLowerCase().includes(q))
                      );
                    })
                    .map((item) => (
                    <div
                      key={item.repoId}
                      className="bg-white border border-slate-200 rounded-xl p-4 shadow-xs space-y-3"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-4 pb-3 border-b border-slate-100">
                        <div>
                          <div className="flex items-center gap-2 mb-0.5">
                            <span className="text-sm font-bold text-slate-900">{item.groupName}</span>
                            <span className="text-xs text-cyan-800 font-mono">({item.fullName})</span>
                          </div>
                          <div className="text-xs text-slate-500 flex items-center gap-1">
                            <span>Members:</span>
                            {item.members.map((m) => (
                              <span key={m.id} className="font-semibold text-slate-700 bg-slate-100 px-1.5 py-0.2 rounded">
                                {m.name}
                              </span>
                            ))}
                          </div>
                        </div>

                        <div className="flex items-center gap-3">
                          <div className="bg-cyan-50 px-3.5 py-1.5 rounded-lg border border-cyan-200 text-center">
                            <div className="text-[10px] uppercase font-bold text-cyan-800">Total Commits</div>
                            <div className="text-base font-bold text-cyan-900">{item.totalCommits}</div>
                          </div>
                          <div className="bg-amber-50 px-3.5 py-1.5 rounded-lg border border-amber-200 text-center">
                            <div className="text-[10px] uppercase font-bold text-amber-800">Status</div>
                            <div className="text-xs font-bold text-amber-950 mt-0.5">
                              {item.isLocked ? 'Frozen' : 'Active'}
                            </div>
                          </div>
                        </div>
                      </div>

                      {/* INDIVIDUAL CONTRIBUTION BREAKDOWN */}
                      <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
                        <h4 className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                          <PieIcon className="w-4 h-4 text-cyan-700" />
                          <span>Individual Contribution Breakdown (% of Total Commits)</span>
                        </h4>

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-center">
                          <div className="space-y-2">
                            {item.contributions.map((c, idx) => (
                              <div key={c.id || c.name} className="space-y-1">
                                <div className="flex flex-wrap justify-between items-center gap-1 text-xs font-semibold text-slate-700">
                                  <span className="flex items-center gap-1.5">
                                    <span>{c.name}</span>
                                    {c.linked !== false && !c.githubUsername && (
                                      <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-amber-50 text-amber-800 border border-amber-200">
                                        No GitHub linked
                                      </span>
                                    )}
                                  </span>
                                  <span>{c.percentage}% ({c.count} commits)</span>
                                </div>
                                <div className="w-full bg-slate-200 rounded-full h-2 overflow-hidden">
                                  <div
                                    className="h-2 rounded-full transition-all"
                                    style={{
                                      width: `${c.percentage}%`,
                                      backgroundColor: PIE_COLORS[idx % PIE_COLORS.length],
                                    }}
                                  />
                                </div>
                              </div>
                            ))}
                          </div>

                          <div className="h-32 flex items-center justify-center">
                            <ResponsiveContainer width="100%" height="100%">
                              <PieChart>
                                <Pie
                                  data={item.contributions}
                                  dataKey="count"
                                  nameKey="name"
                                  cx="50%"
                                  cy="50%"
                                  innerRadius={25}
                                  outerRadius={45}
                                  paddingAngle={3}
                                >
                                  {item.contributions.map((entry, index) => (
                                    <Cell key={`cell-${index}`} fill={PIE_COLORS[index % PIE_COLORS.length]} />
                                  ))}
                                </Pie>
                                <Tooltip
                                  contentStyle={{
                                    backgroundColor: '#ffffff',
                                    borderColor: '#cbd5e1',
                                    fontSize: '11px',
                                    borderRadius: '6px',
                                  }}
                                />
                              </PieChart>
                            </ResponsiveContainer>
                          </div>
                        </div>
                      </div>

                      {/* Commit Frequency Timeline */}
                      <div className="space-y-1">
                        <h4 className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
                          <Activity className="w-3.5 h-3.5 text-cyan-700" />
                          <span>Commit Timeline</span>
                        </h4>
                        <div className="h-32 w-full bg-slate-50 rounded-lg p-2 border border-slate-200">
                          {item.timeline.length > 0 ? (
                            <ResponsiveContainer width="100%" height="100%">
                              <BarChart data={item.timeline}>
                                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                                <XAxis dataKey="date" stroke="#64748b" fontSize={10} />
                                <YAxis stroke="#64748b" fontSize={10} allowDecimals={false} />
                                <Tooltip
                                  contentStyle={{
                                    backgroundColor: '#ffffff',
                                    borderColor: '#cbd5e1',
                                    fontSize: '11px',
                                    borderRadius: '6px',
                                  }}
                                />
                                <Bar dataKey="count" fill="#0891b2" radius={[3, 3, 0, 0]} />
                              </BarChart>
                            </ResponsiveContainer>
                          ) : (
                            <div className="h-full flex items-center justify-center text-xs text-slate-400">
                              No chronological activity recorded yet.
                            </div>
                          )}
                        </div>
                      </div>

                      {/* Oversight Widgets: PetalChart + ActivityTimeline */}
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-start pt-1">
                        <PetalChart
                          theme="light"
                          accent="#6366f1"
                          title="Member Contributions"
                          unit="commits"
                          period={item.isLocked ? 'Frozen' : 'Active'}
                          petals={item.contributions.map((c) => ({
                            label: c.name.split(' ')[0],
                            value: c.count,
                          }))}
                        />
                        <ActivityTimeline
                          theme="light"
                          accent="#2cc4ea"
                          title="Recent Commit Days"
                          live={false}
                          max={3}
                          items={item.timeline
                            .slice(-3)
                            .reverse()
                            .map((t, i) => ({
                              id: `${item.repoId}-${i}`,
                              who: item.groupName,
                              kind: 'commit' as const,
                              text: `pushed ${t.count} commit${t.count === 1 ? '' : 's'}`,
                              ago: t.date,
                            }))}
                        />
                      </div>
                    </div>
                  ))}
                </div>
                </div>
              )}
            </div>
          )}

          {/* TAB 0: REPOSITORY WORKSPACE */}
          {activeTab === 'my_repo' && (
            <div className="space-y-6">
              {!selectedRepo ? (
                <div className="bg-white border border-slate-200 rounded-xl p-8 max-w-xl mx-auto shadow-xs text-center space-y-4">
                  <div className="w-12 h-12 mx-auto rounded-xl bg-cyan-50 border border-cyan-200 text-cyan-700 flex items-center justify-center">
                    <FolderGit2 className="w-6 h-6" />
                  </div>
                  <div>
                    <h2 className="text-base font-bold text-slate-900">No Group Repository Setup Yet</h2>
                    <p className="text-xs text-slate-500 mt-1 max-w-sm mx-auto">
                      Head to the <strong>FYP Group</strong> tab to create your team and initialize the single shared repository!
                    </p>
                  </div>
                  <button
                    onClick={() => setActiveTab('team_group')}
                    className="px-4 py-2 bg-cyan-600 hover:bg-cyan-700 text-white font-bold rounded-lg text-xs"
                  >
                    Go to FYP Group Setup
                  </button>
                </div>
              ) : (
                <div className="space-y-6">
                  {/* Top Repo Header Card */}
                  <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-xs flex flex-wrap items-center justify-between gap-4">
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <FolderGit2 className="w-5 h-5 text-cyan-700" />
                        <h2 className="text-base font-bold text-slate-900">{selectedRepo?.name}</h2>
                        <span className="text-[10px] font-bold bg-slate-100 text-slate-600 px-2 py-0.5 rounded border border-slate-200">
                          Shared Group Repo
                        </span>
                        {selectedRepo?.isLocked && (
                          <span className="text-[10px] font-bold bg-rose-100 text-rose-800 px-2 py-0.5 rounded border border-rose-200 flex items-center gap-1">
                            <Lock className="w-3 h-3" />
                            Frozen
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-slate-500 font-mono">{selectedRepo?.fullName}</p>
                    </div>

                    <div className="flex items-center gap-2">
                      <a
                        href={selectedRepo?.htmlUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="px-3 py-1.5 rounded-lg bg-slate-50 hover:bg-slate-100 text-xs font-semibold text-slate-700 border border-slate-200 flex items-center gap-1.5 transition"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                        <span>View on GitHub</span>
                      </a>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                    {/* Left: Clone commands & Browser commit */}
                    <div className="space-y-5 lg:col-span-1">
                      <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-xs space-y-3">
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
                            <Terminal className="w-3.5 h-3.5 text-cyan-700" />
                            Clone & CLI Setup
                          </span>
                          <button
                            onClick={() => handleCopyClone(selectedRepo?.cloneUrl || '')}
                            className="text-[11px] font-semibold text-cyan-800 hover:text-cyan-950 flex items-center gap-1"
                          >
                            {copiedClone ? <Check className="w-3 h-3 text-emerald-600" /> : <Copy className="w-3 h-3" />}
                            <span>{copiedClone ? 'Copied' : 'Copy'}</span>
                          </button>
                        </div>
                        <code className="text-[11px] font-mono text-slate-800 bg-slate-50 p-2 rounded-lg border border-slate-200 block break-all">
                          {selectedRepo?.cloneUrl}
                        </code>
                      </div>

                      {/* Browser Commit Box */}
                      <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-xs space-y-3">
                        <div className="flex items-center gap-2 text-xs font-bold text-slate-800">
                          <FileCode2 className="w-4 h-4 text-amber-600" />
                          <span>Push Commit as {currentUser?.name}</span>
                        </div>

                        <form onSubmit={handlePushCommit} className="space-y-2.5">
                          <div>
                            <label className="text-[11px] font-semibold text-slate-600 block mb-0.5">File Path</label>
                            <input
                              type="text"
                              required
                              value={commitFilePath}
                              onChange={(e) => setCommitFilePath(e.target.value)}
                              className="w-full bg-slate-50 border border-slate-200 rounded-md px-2.5 py-1.5 text-xs text-slate-800 font-mono focus:bg-white focus:outline-none focus:border-cyan-600"
                            />
                          </div>

                          <div>
                            <label className="text-[11px] font-semibold text-slate-600 block mb-0.5">Commit Message</label>
                            <input
                              type="text"
                              required
                              value={commitMessage}
                              onChange={(e) => setCommitMessage(e.target.value)}
                              className="w-full bg-slate-50 border border-slate-200 rounded-md px-2.5 py-1.5 text-xs text-slate-800 focus:bg-white focus:outline-none focus:border-cyan-600"
                            />
                          </div>

                          <div>
                            <label className="text-[11px] font-semibold text-slate-600 block mb-0.5">File Content</label>
                            <textarea
                              rows={3}
                              value={commitContent}
                              onChange={(e) => setCommitContent(e.target.value)}
                              className="w-full bg-slate-50 border border-slate-200 rounded-md p-2 text-xs text-slate-800 font-mono focus:bg-white focus:outline-none focus:border-cyan-600"
                            />
                          </div>

                          <button
                            type="submit"
                            disabled={isPushingCommit || selectedRepo?.isLocked}
                            className="w-full bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold py-2 rounded-md flex items-center justify-center gap-1.5 text-xs transition disabled:opacity-50"
                          >
                            {isPushingCommit ? (
                              <div className="w-3.5 h-3.5 border-2 border-slate-900/30 border-t-slate-900 rounded-full animate-spin" />
                            ) : (
                              <>
                                <Send className="w-3.5 h-3.5 text-slate-950" />
                                <span>Commit & Push Code</span>
                              </>
                            )}
                          </button>
                        </form>
                      </div>
                    </div>

                    {/* Right: Commit History */}
                    <div className="lg:col-span-2 bg-white border border-slate-200 rounded-xl p-5 shadow-xs">
                      <div className="flex items-center justify-between pb-3 mb-3 border-b border-slate-100">
                        <div className="flex items-center gap-2">
                          <GitCommit className="w-4 h-4 text-cyan-700" />
                          <h3 className="font-bold text-xs text-slate-800">Team Commit Log</h3>
                        </div>
                        <span className="text-[11px] font-bold text-slate-600 bg-slate-100 px-2 py-0.5 rounded">
                          {commits.length} commits
                        </span>
                      </div>

                      {loadingCommits ? (
                        <div className="py-12 flex justify-center text-slate-400 text-xs">
                          Loading commits from GitHub...
                        </div>
                      ) : commits.length === 0 ? (
                        <div className="py-12 text-center text-slate-400 text-xs">
                          No commits yet. Push your first commit to see the log here!
                        </div>
                      ) : (
                        <div className="space-y-2">
                          {commits.map((c) => (
                            <div
                              key={c.sha}
                              className="p-3 rounded-lg bg-slate-50 border border-slate-200 flex items-start justify-between gap-3 hover:border-cyan-300 transition"
                            >
                              <div className="space-y-0.5">
                                <p className="text-xs font-semibold text-slate-900">{c.commit.message}</p>
                                <div className="flex items-center gap-2 text-[11px] text-slate-500">
                                  <span>{c.commit.author?.name}</span>
                                  <span>•</span>
                                  <span className="flex items-center gap-1">
                                    <Clock className="w-3 h-3 text-slate-400" />
                                    {new Date(c.commit.author?.date).toLocaleString()}
                                  </span>
                                </div>
                              </div>
                              <span className="font-mono text-[10px] font-bold px-2 py-0.5 rounded bg-white border border-slate-200 text-cyan-800">
                                {c.sha.substring(0, 7)}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* TAB 4: MEETINGS DIARY */}
          {activeTab === 'meetings' && (
            <div className="space-y-6">
              <div>
                <h2 className="text-base font-bold text-slate-900">Weekly Meeting Diary & Deliverables</h2>
                <p className="text-xs text-slate-500">Official record of weekly student-supervisor meetings.</p>
              </div>

              <div className="space-y-4">
                {meetings.length === 0 ? (
                  <div className="bg-white border border-slate-200 rounded-xl p-12 text-center text-slate-400 text-xs">
                    No meeting logs recorded yet.
                  </div>
                ) : (
                  meetings.map((m) => (
                    <div
                      key={m.id}
                      className="bg-white border border-slate-200 rounded-xl p-5 shadow-xs space-y-4"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-100">
                        <div>
                          <div className="flex items-center gap-2">
                            <CalendarDays className="w-4 h-4 text-amber-700" />
                            <h3 className="font-bold text-sm text-slate-900">{m.title}</h3>
                          </div>
                          <div className="text-[11px] text-slate-500 flex items-center gap-2 mt-0.5">
                            <span className="font-semibold text-slate-700">Student: {m.student?.name}</span>
                            <span>•</span>
                            <span>Supervisor: {m.supervisor?.name}</span>
                            <span>•</span>
                            <span>Date: {new Date(m.meetingDate).toLocaleDateString()}</span>
                          </div>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
                        <div className="p-3 rounded-lg bg-slate-50 border border-slate-200/80 space-y-1">
                          <span className="font-bold text-slate-700">Discussion Minutes</span>
                          <p className="text-slate-600 leading-relaxed whitespace-pre-wrap">{m.discussion}</p>
                        </div>
                        <div className="p-3 rounded-lg bg-emerald-50/40 border border-emerald-200/80 space-y-1">
                          <span className="font-bold text-emerald-900">Verified Deliverables</span>
                          <p className="text-slate-700 leading-relaxed whitespace-pre-wrap">{m.deliverables}</p>
                        </div>
                        <div className="p-3 rounded-lg bg-rose-50/40 border border-rose-200/80 space-y-1">
                          <span className="font-bold text-rose-900">Next Action Items</span>
                          <p className="text-slate-700 leading-relaxed whitespace-pre-wrap">{m.actionItems}</p>
                        </div>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {/* TAB 5: ACCOUNT CREATOR (UNI HEAD / FYP HEAD / ADMIN) */}
          {activeTab === 'manage_users' && ['UNI_HEAD', 'FYP_HEAD', 'ADMIN'].includes(currentUser?.role || '') && (
            <div className="space-y-6">
              <div>
                <h2 className="text-base font-bold text-slate-900">System Account Creator</h2>
                <p className="text-xs text-slate-500">Register new students, supervisors, or administrators.</p>
              </div>

              <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-xs space-y-4">
                <form onSubmit={handleCreateUser} className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
                  <div>
                    <label className="font-semibold text-slate-700 block mb-1">Full Name</label>
                    <input
                      type="text"
                      required
                      value={newUserName}
                      onChange={(e) => setNewUserName(e.target.value)}
                      placeholder="e.g. Usman Ali"
                      className="w-full bg-slate-50 border border-slate-200 rounded-lg p-2 text-slate-800"
                    />
                  </div>
                  <div>
                    <label className="font-semibold text-slate-700 block mb-1">Email</label>
                    <input
                      type="email"
                      required
                      value={newUserEmail}
                      onChange={(e) => setNewUserEmail(e.target.value)}
                      placeholder="usman@uni.edu"
                      className="w-full bg-slate-50 border border-slate-200 rounded-lg p-2 text-slate-800"
                    />
                  </div>
                  <div>
                    <label className="font-semibold text-slate-700 block mb-1">GitHub Username (for Repo Invites)</label>
                    <input
                      type="text"
                      value={newUserGithub}
                      onChange={(e) => setNewUserGithub(e.target.value)}
                      placeholder="e.g. hasaanfarooq"
                      className="w-full bg-slate-50 border border-slate-200 rounded-lg p-2 text-slate-800"
                    />
                  </div>
                  <div>
                    <label className="font-semibold text-slate-700 block mb-1">Password</label>
                    <input
                      type="password"
                      required
                      value={newUserPassword}
                      onChange={(e) => setNewUserPassword(e.target.value)}
                      placeholder="••••••••"
                      className="w-full bg-slate-50 border border-slate-200 rounded-lg p-2 text-slate-800"
                    />
                  </div>
                  <div>
                    <label className="font-semibold text-slate-700 block mb-1">Role</label>
                    <select
                      value={newUserRole}
                      onChange={(e) => setNewUserRole(e.target.value as any)}
                      className="w-full bg-slate-50 border border-slate-200 rounded-lg p-2 text-slate-800"
                    >
                      <option value="FYP_MEMBER">Student</option>
                      <option value="SUPERVISOR">Supervisor</option>
                      <option value="ADMIN">Admin</option>
                      <option value="FYP_HEAD">FYP Head</option>
                    </select>
                  </div>
                  <div className="flex items-end">
                    <button
                      type="submit"
                      disabled={isCreatingUser}
                      className="w-full bg-teal-600 hover:bg-teal-700 text-white font-bold py-2 rounded-lg text-xs"
                    >
                      Create Account
                    </button>
                  </div>
                </form>
              </div>

              {/* Registered Users Table */}
              <div className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-xs">
                <div className="p-3.5 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-bold uppercase tracking-wider text-slate-600">
                    Registered Users ({usersList.length})
                  </span>
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <input
                      type="text"
                      value={userSearch}
                      onChange={(e) => setUserSearch(e.target.value)}
                      placeholder="Search name or email..."
                      className="bg-white border border-slate-200 rounded-lg px-2.5 py-1 text-xs"
                    />
                    <select
                      value={userRoleFilter}
                      onChange={(e) => setUserRoleFilter(e.target.value)}
                      className="bg-white border border-slate-200 rounded-lg px-2 py-1 text-xs font-semibold"
                    >
                      <option value="ALL">All Roles</option>
                      <option value="FYP_MEMBER">Student</option>
                      <option value="SUPERVISOR">Supervisor</option>
                      <option value="ADMIN">Admin</option>
                      <option value="FYP_HEAD">FYP Head</option>
                    </select>
                    <select
                      value={userSessionFilter}
                      onChange={(e) => setUserSessionFilter(e.target.value)}
                      className="bg-white border border-slate-200 rounded-lg px-2 py-1 text-xs font-semibold"
                    >
                      <option value="ALL">All Sessions</option>
                      <option value="Fall 2026">Fall 2026</option>
                      <option value="Spring 2026">Spring 2026</option>
                      <option value="Fall 2025">Fall 2025</option>
                      <option value="Spring 2025">Spring 2025</option>
                    </select>
                    <select
                      value={userSortBy}
                      onChange={(e) => setUserSortBy(e.target.value as any)}
                      className="bg-white border border-slate-200 rounded-lg px-2 py-1 text-xs font-semibold"
                    >
                      <option value="newest">Newest First</option>
                      <option value="oldest">Oldest First</option>
                      <option value="name">Name (A-Z)</option>
                    </select>
                    <button
                      onClick={() => {
                        const filteredIds = usersList
                          .filter((u) => {
                            const q = userSearch.toLowerCase();
                            const matchSearch = !q || u.name?.toLowerCase().includes(q) || u.email?.toLowerCase().includes(q);
                            const matchRole = userRoleFilter === 'ALL' || u.role === userRoleFilter;
                            const matchSession = userSessionFilter === 'ALL' || (u.session || 'Fall 2026') === userSessionFilter;
                            return matchSearch && matchRole && matchSession && u.id !== currentUser?.id;
                          })
                          .map((u) => u.id);
                        setSelectedUserIds(selectedUserIds.length === filteredIds.length && filteredIds.length > 0 ? [] : filteredIds);
                      }}
                      className="px-2.5 py-1 rounded-lg bg-slate-200 hover:bg-slate-300 text-slate-800 font-semibold text-xs"
                    >
                      Select Filtered
                    </button>
                    {selectedUserIds.length > 0 && (
                      <button
                        onClick={() => {
                          const idsToDelete = [...selectedUserIds];
                          setConfirmModal({
                            title: 'Mass Delete Users',
                            message: `Permanently delete ${idsToDelete.length} selected user account(s)? You will have 5 seconds to undo.`,
                            confirmLabel: `Delete ${idsToDelete.length} User(s)`,
                            onConfirm: () => {
                              setConfirmModal(null);
                              scheduleUndoableAction(`Deleting ${idsToDelete.length} user(s)…`, async () => {
                                const res = await fetch('/api/users', {
                                  method: 'PUT',
                                  headers: { 'Content-Type': 'application/json' },
                                  body: JSON.stringify({ userIds: idsToDelete }),
                                });
                                const data = await res.json();
                                if (res.ok) {
                                  setFeedbackMsg({ text: data.message, type: 'success' });
                                  setSelectedUserIds([]);
                                  loadUsers();
                                } else {
                                  setFeedbackMsg({ text: data.error, type: 'error' });
                                }
                              });
                            },
                          });
                        }}
                        className="px-2.5 py-1 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-bold text-xs flex items-center gap-1"
                      >
                        <Trash2 className="w-3 h-3" /> Mass Delete ({selectedUserIds.length})
                      </button>
                    )}
                  </div>
                </div>
                <div className="divide-y divide-slate-100">
                  {usersList
                    .filter((u) => {
                      const q = userSearch.toLowerCase();
                      const matchSearch = !q || u.name?.toLowerCase().includes(q) || u.email?.toLowerCase().includes(q);
                      const matchRole = userRoleFilter === 'ALL' || u.role === userRoleFilter;
                      const matchSession = userSessionFilter === 'ALL' || (u.session || 'Fall 2026') === userSessionFilter;
                      return matchSearch && matchRole && matchSession;
                    })
                    .sort((a, b) => {
                      if (userSortBy === 'name') return (a.name || '').localeCompare(b.name || '');
                      const ta = new Date(a.createdAt || 0).getTime();
                      const tb = new Date(b.createdAt || 0).getTime();
                      return userSortBy === 'newest' ? tb - ta : ta - tb;
                    })
                    .map((u) => (
                    <div key={u.id} className="p-3.5 flex flex-wrap items-center justify-between gap-3 text-xs hover:bg-slate-50">
                      <div className="flex items-center gap-3">
                        {u.id !== currentUser?.id && (
                          <input
                            type="checkbox"
                            checked={selectedUserIds.includes(u.id)}
                            onChange={(e) =>
                              setSelectedUserIds((prev) =>
                                e.target.checked ? [...prev, u.id] : prev.filter((id) => id !== u.id)
                              )
                            }
                            className="w-4 h-4 rounded border-slate-300"
                          />
                        )}
                        <div className="space-y-0.5">
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-slate-900">{u.name}</span>
                          <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-slate-100 text-slate-700 border border-slate-200">
                            {u.role}
                          </span>
                          {u.githubUsername && (
                            <span className="px-2 py-0.5 rounded text-[10px] font-mono bg-cyan-50 text-cyan-800 border border-cyan-200">
                              @{u.githubUsername}
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-slate-500">
                          {u.email}
                          {u.group?.name ? ` • Group: ${u.group.name}` : ''}
                        </div>
                      </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          onClick={async () => {
                            const gh = prompt(`Set GitHub Username for ${u.name}:`, u.githubUsername || '');
                            if (gh === null) return;
                            const res = await fetch('/api/users', {
                              method: 'PATCH',
                              headers: { 'Content-Type': 'application/json' },
                              body: JSON.stringify({ userId: u.id, githubUsername: gh }),
                            });
                            if (res.ok) {
                              setFeedbackMsg({ text: 'GitHub username updated!', type: 'success' });
                              loadUsers();
                            }
                          }}
                          className="px-2.5 py-1 rounded bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold text-[11px]"
                        >
                          Edit GitHub
                        </button>
                        {u.id !== currentUser?.id && (
                          <PaperShredButton
                            onClick={() => handleDeleteUser(u.id, u.name)}
                            label="Delete"
                            className="px-2.5 py-1 text-[11px]"
                          />
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </main>
      </div>
      <ConfirmDialog
        open={!!confirmModal}
        title={confirmModal?.title || ''}
        message={confirmModal?.message || ''}
        confirmLabel={confirmModal?.confirmLabel}
        onConfirm={() => confirmModal?.onConfirm()}
        onCancel={() => setConfirmModal(null)}
      />

      {showPasswordModal && (
        <div
          className="fixed inset-0 z-[120] bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white border border-slate-200 border-t-4 border-t-[#002147] rounded-2xl max-w-md w-full p-5 shadow-2xl space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                <Lock className="w-4 h-4 text-[#005596]" />
                <span>Change Account Password</span>
              </h3>
              <button
                type="button"
                onClick={() => setShowPasswordModal(false)}
                className="text-slate-400 hover:text-slate-700"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (newPwd.length < 8) {
                  setFeedbackMsg({ text: 'New password must be at least 8 characters.', type: 'error' });
                  return;
                }
                if (newPwd !== confirmPwd) {
                  setFeedbackMsg({ text: 'New passwords do not match.', type: 'error' });
                  return;
                }
                setSavingPwd(true);
                try {
                  const res = await fetch('/api/auth/me', {
                    method: 'PATCH',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ currentPassword: currentPwd, newPassword: newPwd }),
                  });
                  const data = await res.json();
                  if (!res.ok) throw new Error(data.error || 'Failed to update password');
                  setFeedbackMsg({ text: data.message, type: 'success' });
                  setCurrentPwd('');
                  setNewPwd('');
                  setConfirmPwd('');
                  setShowPasswordModal(false);
                } catch (err: any) {
                  setFeedbackMsg({ text: err.message, type: 'error' });
                } finally {
                  setSavingPwd(false);
                }
              }}
              className="space-y-3"
            >
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Current Password</label>
                <input
                  type="password"
                  required
                  value={currentPwd}
                  onChange={(e) => setCurrentPwd(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-sm text-slate-900"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">New Password (min 8 chars)</label>
                <input
                  type="password"
                  required
                  minLength={8}
                  value={newPwd}
                  onChange={(e) => setNewPwd(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-sm text-slate-900"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Confirm New Password</label>
                <input
                  type="password"
                  required
                  minLength={8}
                  value={confirmPwd}
                  onChange={(e) => setConfirmPwd(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-sm text-slate-900"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowPasswordModal(false)}
                  className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingPwd}
                  className="px-4 py-2 rounded-xl bg-[#002147] hover:bg-[#003366] text-white text-xs font-bold disabled:opacity-50"
                >
                  {savingPwd ? 'Updating...' : 'Update Password'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

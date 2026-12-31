'use client';

import { useState, useEffect } from 'react';
import {
  FileText,
  Upload,
  MessageSquare,
  Calendar,
  Award,
  CheckCircle2,
  AlertTriangle,
  Send,
  ShieldCheck,
  Sparkles,
  UserCheck,
  ExternalLink,
  RefreshCw,
  GitBranch
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  PieChart,
  Pie,
  Cell,
  RadarChart,
  PolarGrid,
  PolarAngleAxis,
  PolarRadiusAxis,
  Radar,
  Legend,
  AreaChart,
  Area
} from 'recharts';
import DiscoverButton from '@/components/DiscoverButton';
import PetalChart from '@/components/PetalChart';
import CohortRetention from '@/components/CohortRetention';
import ActivityTimeline from '@/components/ActivityTimeline';
import Leaderboard3D from '@/components/Leaderboard3D';
import RadialPulseLoader from '@/components/ui/loading-animation';
import { downloadCsv, exportPdfReport } from '@/components/AttentionPanel';

interface FypModulesProps {
  currentUser: {
    id: string;
    name: string;
    email: string;
    role: 'FYP_MEMBER' | 'SUPERVISOR' | 'UNI_HEAD' | 'ADMIN' | 'FYP_HEAD' | 'PANEL_MEMBER';
    groupId?: string | null;
  };
  activeSection: 'proposals' | 'submissions' | 'defenses' | 'github_score';
  onFeedback: (msg: { text: string; type: 'success' | 'error' }) => void;
  globalSearch?: string;
}

export default function FypModulesTab({ currentUser, activeSection, onFeedback, globalSearch = '' }: FypModulesProps) {
  const [proposals, setProposals] = useState<any[]>([]);
  const [requests, setRequests] = useState<any[]>([]);
  const [supervisors, setSupervisors] = useState<any[]>([]);
  const [submissions, setSubmissions] = useState<any[]>([]);
  const [defenses, setDefenses] = useState<any[]>([]);
  const [groups, setGroups] = useState<any[]>([]);
  const [githubScores, setGithubScores] = useState<any[]>([]);
  const [sectionLoading, setSectionLoading] = useState(false);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [scoreSearch, setScoreSearch] = useState('');
  useEffect(() => {
    setScoreSearch(globalSearch);
  }, [globalSearch]);
  const visibleProposals = proposals.filter((p) => {
    const q = globalSearch.trim().toLowerCase();
    if (!q) return true;
    try {
      return JSON.stringify(p).toLowerCase().includes(q);
    } catch {
      return true;
    }
  });
  const [selectedScoreGroupId, setSelectedScoreGroupId] = useState<string>('ALL');

  // Proper Proposal Evaluation Modal
  const [evalModal, setEvalModal] = useState<{ proposalId: string; title: string; status: string } | null>(null);
  const [evalNotes, setEvalNotes] = useState('');

  // Proposal Form
  const [propTitle, setPropTitle] = useState('');
  const [propDomain, setPropDomain] = useState('AI / Machine Learning');
  const [propAbstract, setPropAbstract] = useState('');
  const [propObjectives, setPropObjectives] = useState('');

  // Supervisor Request Form
  const [reqSupervisorId, setReqSupervisorId] = useState('');
  const [reqMessage, setReqMessage] = useState('');

  // Phase Submission Form
  const [subPhase, setSubPhase] = useState('SRS');
  const [subTitle, setSubTitle] = useState('');
  const [subDocType, setSubDocType] = useState('SRS');
  const [subFileUrl, setSubFileUrl] = useState('');
  const [subSimilarity, setSubSimilarity] = useState('');
  const [subPlagUrl, setSubPlagUrl] = useState('');

  // PR-style Comment
  const [commentText, setCommentText] = useState<Record<string, string>>({});

  // Defense Schedule Form
  const [defTitle, setDefTitle] = useState('Final FYP Defense');
  const [defGroupId, setDefGroupId] = useState('');
  const [defDate, setDefDate] = useState('');
  const [defRoom, setDefRoom] = useState('Seminar Hall A');
  const [defPanel, setDefPanel] = useState('Dr. Kamran, Prof. Tariq');

  // Panel Scoring
  const [scoringDefId, setScoringDefId] = useState<string | null>(null);
  const [techScore, setTechScore] = useState(32);
  const [presScore, setPresScore] = useState(24);
  const [qaScore, setQaScore] = useState(25);
  const [scoreRemarks, setScoreRemarks] = useState('');

  useEffect(() => {
    loadSectionData();
  }, [activeSection]);

  const loadSectionData = async (force = false) => {
    const hasData =
      (activeSection === 'proposals' && proposals.length > 0) ||
      (activeSection === 'submissions' && submissions.length > 0) ||
      (activeSection === 'defenses' && defenses.length > 0) ||
      (activeSection === 'github_score' && githubScores.length > 0);

    if (!hasData && !force) setSectionLoading(true);
    try {
      if (activeSection === 'proposals') {
        const [pRes, rRes, uRes] = await Promise.all([
          fetch('/api/proposals'),
          fetch('/api/supervisor-requests'),
          fetch('/api/users'),
        ]);
        if (pRes.ok) setProposals((await pRes.json()).proposals || []);
        if (rRes.ok) setRequests((await rRes.json()).requests || []);
        if (uRes.ok) {
          const users = (await uRes.json()).users || [];
          setSupervisors(users.filter((u: any) => u.role === 'SUPERVISOR'));
        }
      } else if (activeSection === 'submissions') {
        const res = await fetch('/api/submissions');
        if (res.ok) setSubmissions((await res.json()).submissions || []);
      } else if (activeSection === 'defenses') {
        const [dRes, gRes] = await Promise.all([fetch('/api/defenses'), fetch('/api/groups')]);
        if (dRes.ok) setDefenses((await dRes.json()).defenses || []);
        if (gRes.ok) {
          const gData = await gRes.json();
          setGroups(gData.groups || (gData.group ? [gData.group] : []));
        }
      } else if (activeSection === 'github_score') {
        const res = await fetch(force ? '/api/github-score?refresh=1' : '/api/github-score');
        if (res.ok) setGithubScores((await res.json()).scores || []);
      }
    } finally {
      setSectionLoading(false);
    }
  };

  const handleSubmitProposal = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusyKey('submit-proposal');
    try {
      const res = await fetch('/api/proposals', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title: propTitle, domain: propDomain, abstract: propAbstract, objectives: propObjectives }),
      });
      const data = await res.json();
      if (!res.ok) return onFeedback({ text: data.error, type: 'error' });
      onFeedback({ text: data.message, type: 'success' });
      setPropTitle('');
      setPropAbstract('');
      setPropObjectives('');
      await loadSectionData();
    } finally {
      setBusyKey(null);
    }
  };

  const handleEvaluateProposal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!evalModal) return;
    setBusyKey('eval-proposal');
    try {
      const res = await fetch('/api/proposals', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          proposalId: evalModal.proposalId,
          status: evalModal.status,
          committeeNotes: evalNotes,
        }),
      });
      const data = await res.json();
      if (!res.ok) return onFeedback({ text: data.error, type: 'error' });
      onFeedback({ text: data.message, type: 'success' });
      setEvalModal(null);
      setEvalNotes('');
      await loadSectionData();
    } finally {
      setBusyKey(null);
    }
  };

  const handleSendSupRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch('/api/supervisor-requests', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ supervisorId: reqSupervisorId, message: reqMessage }),
    });
    const data = await res.json();
    if (!res.ok) return onFeedback({ text: data.error, type: 'error' });
    onFeedback({ text: data.message, type: 'success' });
    setReqMessage('');
    loadSectionData();
  };

  const handleRespondSupRequest = async (requestId: string, status: 'ACCEPTED' | 'REJECTED') => {
    const res = await fetch('/api/supervisor-requests', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ requestId, status }),
    });
    const data = await res.json();
    if (!res.ok) return onFeedback({ text: data.error, type: 'error' });
    onFeedback({ text: data.message, type: 'success' });
    loadSectionData();
  };

  const handleUploadSubmission = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusyKey('upload-sub');
    try {
      const res = await fetch('/api/submissions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          phase: subPhase,
          title: subTitle,
          docType: subDocType,
          fileUrl: subFileUrl,
          similarityScore: subSimilarity,
          plagiarismUrl: subPlagUrl,
        }),
      });
      const data = await res.json();
      if (!res.ok) return onFeedback({ text: data.error, type: 'error' });
      onFeedback({ text: data.message, type: 'success' });
      setSubTitle('');
      setSubFileUrl('');
      setSubSimilarity('');
      setSubPlagUrl('');
      await loadSectionData();
    } finally {
      setBusyKey(null);
    }
  };

  const handleAddComment = async (submissionId: string) => {
    const body = commentText[submissionId];
    if (!body?.trim()) return;
    const res = await fetch(`/api/submissions/${submissionId}/comments`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ body }),
    });
    if (res.ok) {
      setCommentText((prev) => ({ ...prev, [submissionId]: '' }));
      loadSectionData();
    }
  };

  const handleScheduleDefense = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch('/api/defenses', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title: defTitle, groupId: defGroupId, scheduledAt: defDate, room: defRoom, panelNames: defPanel }),
    });
    const data = await res.json();
    if (!res.ok) return onFeedback({ text: data.error, type: 'error' });
    onFeedback({ text: data.message, type: 'success' });
    loadSectionData();
  };

  const handleSubmitPanelScore = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!scoringDefId) return;
    const res = await fetch('/api/defenses', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        defenseId: scoringDefId,
        technicalScore: techScore,
        presentationScore: presScore,
        qaScore,
        remarks: scoreRemarks,
      }),
    });
    const data = await res.json();
    if (!res.ok) return onFeedback({ text: data.error, type: 'error' });
    onFeedback({ text: data.message, type: 'success' });
    setScoringDefId(null);
    loadSectionData();
  };

  // 1. PROPOSALS & SUPERVISOR ALLOCATION
  if (sectionLoading) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-12 flex flex-col items-center justify-center gap-3 text-slate-500">
        <RadialPulseLoader size={110} color="#005596" text="Loading data..." />
      </div>
    );
  }

  const CHART_COLORS = ['#0891b2', '#f59e0b', '#10b981', '#e11d48'];

  if (activeSection === 'proposals') {
    const proposalStats = [
      { name: 'Approved', value: proposals.filter((p) => p.status === 'APPROVED').length },
      { name: 'Submitted', value: proposals.filter((p) => p.status === 'SUBMITTED').length },
      { name: 'Revision', value: proposals.filter((p) => p.status === 'REVISION_REQUIRED').length },
      { name: 'Rejected', value: proposals.filter((p) => p.status === 'REJECTED').length },
    ].filter((d) => d.value > 0);

    return (
      <div className="space-y-6">
        <div>
          <h2 className="text-base font-bold text-slate-900">Project Proposals & Supervisor Allocation</h2>
          <p className="text-xs text-slate-500">
            Submit project proposals (with revise/resubmit cycle), request supervisors, and manage committee approvals.
          </p>
        </div>

        {/* Proposal Status Visualization */}
        {proposals.length > 0 && (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-xs flex flex-col justify-center gap-2">
              <span className="text-xs font-bold text-slate-500 uppercase">Proposal Pipeline</span>
              <div className="grid grid-cols-2 gap-2 text-xs">
                <div className="p-2.5 rounded-lg bg-cyan-50 border border-cyan-200">
                  <span className="text-slate-500 block">Total</span>
                  <span className="text-lg font-black text-cyan-900">{proposals.length}</span>
                </div>
                <div className="p-2.5 rounded-lg bg-emerald-50 border border-emerald-200">
                  <span className="text-slate-500 block">Approved</span>
                  <span className="text-lg font-black text-emerald-900">{proposals.filter((p) => p.status === 'APPROVED').length}</span>
                </div>
              </div>
            </div>
            <div className="md:col-span-2 bg-white border border-slate-200 rounded-xl p-4 shadow-xs">
              <span className="text-xs font-bold text-slate-700 block mb-2">Proposal Status Distribution</span>
              <div className="h-36">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie data={proposalStats} dataKey="value" nameKey="name" cx="50%" cy="50%" innerRadius={30} outerRadius={52} paddingAngle={4}>
                      {proposalStats.map((_, i) => (
                        <Cell key={i} fill={CHART_COLORS[i % CHART_COLORS.length]} />
                      ))}
                    </Pie>
                    <Tooltip />
                    <Legend wrapperStyle={{ fontSize: '11px' }} />
                  </PieChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>
        )}

        {currentUser.role === 'FYP_MEMBER' && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Submit Proposal */}
            <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-xs space-y-3">
              <div className="flex items-center gap-2 text-xs font-bold text-slate-800 pb-2 border-b border-slate-100">
                <FileText className="w-4 h-4 text-cyan-700" />
                <span>Submit / Resubmit Project Proposal</span>
              </div>
              <form onSubmit={handleSubmitProposal} className="space-y-3 text-xs">
                <input
                  type="text"
                  required
                  value={propTitle}
                  onChange={(e) => setPropTitle(e.target.value)}
                  placeholder="Project Title"
                  className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2"
                />
                <input
                  type="text"
                  required
                  value={propDomain}
                  onChange={(e) => setPropDomain(e.target.value)}
                  placeholder="Domain (e.g. AI, FinTech, IoT)"
                  className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2"
                />
                <textarea
                  rows={2}
                  required
                  value={propAbstract}
                  onChange={(e) => setPropAbstract(e.target.value)}
                  placeholder="Project Abstract..."
                  className="w-full bg-slate-50 border border-slate-200 rounded-lg p-2.5"
                />
                <textarea
                  rows={2}
                  required
                  value={propObjectives}
                  onChange={(e) => setPropObjectives(e.target.value)}
                  placeholder="Key Objectives..."
                  className="w-full bg-slate-50 border border-slate-200 rounded-lg p-2.5"
                />
                <button type="submit" disabled={busyKey === 'submit-proposal'} className="w-full bg-cyan-600 hover:bg-cyan-700 disabled:opacity-50 text-white font-bold py-2 rounded-lg flex items-center justify-center gap-2">
                  {busyKey === 'submit-proposal' ? 'Submitting...' : 'Submit Proposal to Committee'}
                </button>
              </form>
            </div>

            {/* Request Supervisor */}
            <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-xs space-y-3">
              <div className="flex items-center gap-2 text-xs font-bold text-slate-800 pb-2 border-b border-slate-100">
                <UserCheck className="w-4 h-4 text-amber-700" />
                <span>Request Supervisor Allocation</span>
              </div>
              <form onSubmit={handleSendSupRequest} className="space-y-3 text-xs">
                <select
                  required
                  value={reqSupervisorId}
                  onChange={(e) => setReqSupervisorId(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2"
                >
                  <option value="">-- Select Supervisor --</option>
                  {supervisors.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} ({s.email})
                    </option>
                  ))}
                </select>
                <textarea
                  rows={3}
                  value={reqMessage}
                  onChange={(e) => setReqMessage(e.target.value)}
                  placeholder="Brief pitch to the supervisor..."
                  className="w-full bg-slate-50 border border-slate-200 rounded-lg p-2.5"
                />
                <button type="submit" className="w-full bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold py-2 rounded-lg">
                  Send Supervision Request
                </button>
              </form>
            </div>
          </div>
        )}

        {/* Proposals List */}
        <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-xs space-y-3">
          <h3 className="text-xs font-bold text-slate-800 uppercase tracking-wider">Submitted Proposals ({proposals.length})</h3>
          {proposals.length === 0 ? (
            <p className="text-xs text-slate-400">No proposals submitted yet.</p>
          ) : (
            <div className="space-y-3">
              {visibleProposals.map((p) => (
                <div key={p.id} className="p-4 rounded-lg bg-slate-50 border border-slate-200 space-y-2 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <span className="font-bold text-sm text-slate-900">{p.title}</span>
                      <span className="ml-2 text-[10px] font-bold bg-slate-200 text-slate-700 px-2 py-0.5 rounded">v{p.version}</span>
                      <span className="ml-2 text-[10px] font-bold bg-cyan-100 text-cyan-800 px-2 py-0.5 rounded">{p.domain}</span>
                    </div>
                    <span
                      className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                        p.status === 'APPROVED'
                          ? 'bg-emerald-100 text-emerald-800'
                          : p.status === 'REVISION_REQUIRED'
                          ? 'bg-amber-100 text-amber-800'
                          : p.status === 'REJECTED'
                          ? 'bg-rose-100 text-rose-800'
                          : 'bg-cyan-100 text-cyan-800'
                      }`}
                    >
                      {p.status}
                    </span>
                  </div>
                  <p className="text-slate-600"><strong>Abstract:</strong> {p.abstract}</p>
                  <p className="text-slate-600"><strong>Objectives:</strong> {p.objectives}</p>
                  {p.committeeNotes && (
                    <p className="p-2 rounded bg-amber-50 border border-amber-200 text-amber-900">
                      <strong>Committee Feedback:</strong> {p.committeeNotes}
                    </p>
                  )}
                  {currentUser.role !== 'FYP_MEMBER' && (
                    <div className="flex gap-2 pt-1">
                      <button onClick={() => { setEvalModal({ proposalId: p.id, title: p.title, status: 'APPROVED' }); setEvalNotes(''); }} className="px-2.5 py-1 bg-emerald-600 hover:bg-emerald-700 text-white rounded font-semibold">
                        Approve
                      </button>
                      <button onClick={() => { setEvalModal({ proposalId: p.id, title: p.title, status: 'REVISION_REQUIRED' }); setEvalNotes(''); }} className="px-2.5 py-1 bg-amber-500 hover:bg-amber-600 text-slate-950 rounded font-semibold">
                        Request Revision
                      </button>
                      <button onClick={() => { setEvalModal({ proposalId: p.id, title: p.title, status: 'REJECTED' }); setEvalNotes(''); }} className="px-2.5 py-1 bg-rose-600 hover:bg-rose-700 text-white rounded font-semibold">
                        Reject
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Supervisor Requests */}
        <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-xs space-y-3">
          <h3 className="text-xs font-bold text-slate-800 uppercase tracking-wider">Supervisor Allocation Requests ({requests.length})</h3>
          {requests.length === 0 ? (
            <p className="text-xs text-slate-400">No supervision requests found.</p>
          ) : (
            <div className="space-y-2">
              {requests.map((r) => (
                <div key={r.id} className="p-3 rounded-lg bg-slate-50 border border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div>
                    <span className="font-bold text-slate-900">{r.group?.name}</span> — Student: {r.student?.name} → Supervisor: {r.supervisor?.name}
                    <p className="text-[11px] text-slate-500">{r.message}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="px-2 py-0.5 rounded bg-slate-200 font-bold text-[10px]">{r.status}</span>
                    {['SUPERVISOR', 'UNI_HEAD', 'FYP_HEAD', 'ADMIN'].includes(currentUser.role) && r.status === 'PENDING' && (
                      <>
                        <button onClick={() => handleRespondSupRequest(r.id, 'ACCEPTED')} className="px-2.5 py-1 bg-emerald-600 text-white rounded font-semibold">
                          Accept
                        </button>
                        <button onClick={() => handleRespondSupRequest(r.id, 'REJECTED')} className="px-2.5 py-1 bg-rose-600 text-white rounded font-semibold">
                          Reject
                        </button>
                      </>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Proper Proposal Evaluation Modal */}
        {evalModal && (
          <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
            <div className="bg-white border border-slate-200 border-t-4 border-t-[#002147] rounded-2xl max-w-md w-full p-6 shadow-xl space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-slate-900">Committee Proposal Evaluation</h3>
                <button onClick={() => setEvalModal(null)} className="text-xs text-slate-400 hover:text-slate-700 font-semibold">
                  Close
                </button>
              </div>
              <div className="text-xs text-slate-600">
                Project: <span className="font-bold text-slate-900">{evalModal.title}</span>
                <span className="ml-2 px-2 py-0.5 rounded bg-slate-100 font-bold text-[10px]">{evalModal.status}</span>
              </div>
              <form onSubmit={handleEvaluateProposal} className="space-y-3 text-xs">
                <div>
                  <label className="font-semibold text-slate-700 block mb-1">Committee Notes / Feedback</label>
                  <textarea
                    rows={3}
                    value={evalNotes}
                    onChange={(e) => setEvalNotes(e.target.value)}
                    placeholder="Enter feedback or instructions for the student group..."
                    className="w-full bg-slate-50 border border-slate-200 rounded-lg p-2.5 focus:bg-white focus:border-[#002147] focus:outline-none"
                  />
                </div>
                <div className="flex justify-end gap-2 pt-1">
                  <button type="button" onClick={() => setEvalModal(null)} className="px-3.5 py-2 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold">
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={busyKey === 'eval-proposal'}
                    className="px-4 py-2 rounded-lg bg-[#002147] hover:bg-[#0a3161] text-white font-bold disabled:opacity-50"
                  >
                    {busyKey === 'eval-proposal' ? 'Saving...' : `Confirm ${evalModal.status.replace('_', ' ')}`}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
      </div>
    );
  }

  // 2. PHASE DOCUMENTS, VERSIONING, PLAGIARISM & PR COMMENTS
  if (activeSection === 'submissions') {
    const plagData = submissions
      .filter((s) => s.similarityScore !== null)
      .map((s) => ({
        name: s.title.length > 16 ? s.title.slice(0, 16) + '…' : s.title,
        similarity: s.similarityScore,
      }));

    return (
      <div className="space-y-6">
        <div>
          <h2 className="text-base font-bold text-slate-900">Phase Document Submissions, Plagiarism & PR Reviews</h2>
          <p className="text-xs text-slate-500">
            Upload versioned deliverables (Proposal → SRS → Design → Development → Testing → Defense), attach Turnitin similarity reports, and discuss via PR-style threads.
          </p>
        </div>

        {plagData.length > 0 && (
          <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-xs">
            <span className="text-xs font-bold text-slate-700 block mb-2">Turnitin Similarity % Across Submissions (Threshold: 20%)</span>
            <div className="h-44">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={plagData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="name" fontSize={10} stroke="#64748b" />
                  <YAxis domain={[0, 100]} fontSize={10} stroke="#64748b" />
                  <Tooltip />
                  <Bar dataKey="similarity" fill="#0891b2" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        )}

        <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-xs space-y-3">
          <div className="flex items-center gap-2 text-xs font-bold text-slate-800 pb-2 border-b border-slate-100">
            <Upload className="w-4 h-4 text-cyan-700" />
            <span>Submit Phase Document (Auto-Versioned)</span>
          </div>
          <form onSubmit={handleUploadSubmission} className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
            <select value={subPhase} onChange={(e) => setSubPhase(e.target.value)} className="bg-slate-50 border border-slate-200 rounded-lg px-3 py-2">
              <option value="PROPOSAL">Phase 1: Proposal</option>
              <option value="SRS">Phase 2: SRS</option>
              <option value="DESIGN">Phase 3: Design / UML</option>
              <option value="DEVELOPMENT">Phase 4: Development</option>
              <option value="TESTING">Phase 5: Testing</option>
              <option value="DEFENSE">Phase 6: Final Defense</option>
            </select>
            <select value={subDocType} onChange={(e) => setSubDocType(e.target.value)} className="bg-slate-50 border border-slate-200 rounded-lg px-3 py-2">
              <option value="SRS">SRS Document</option>
              <option value="REPORT">Project Report</option>
              <option value="DIAGRAM">Architecture / UML Diagram</option>
              <option value="PRESENTATION">Defense Slides</option>
            </select>
            <input
              type="text"
              required
              value={subTitle}
              onChange={(e) => setSubTitle(e.target.value)}
              placeholder="Document Title"
              className="bg-slate-50 border border-slate-200 rounded-lg px-3 py-2"
            />
            <input
              type="url"
              required
              value={subFileUrl}
              onChange={(e) => setSubFileUrl(e.target.value)}
              placeholder="Document URL (Drive / GitHub / PDF link)"
              className="bg-slate-50 border border-slate-200 rounded-lg px-3 py-2"
            />
            <input
              type="number"
              min={0}
              max={100}
              value={subSimilarity}
              onChange={(e) => setSubSimilarity(e.target.value)}
              placeholder="Turnitin Similarity % (e.g. 12)"
              className="bg-slate-50 border border-slate-200 rounded-lg px-3 py-2"
            />
            <input
              type="url"
              value={subPlagUrl}
              onChange={(e) => setSubPlagUrl(e.target.value)}
              placeholder="Turnitin Report URL (optional)"
              className="bg-slate-50 border border-slate-200 rounded-lg px-3 py-2"
            />
            <button type="submit" disabled={busyKey === 'upload-sub'} className="md:col-span-3 bg-cyan-600 hover:bg-cyan-700 disabled:opacity-50 text-white font-bold py-2 rounded-lg">
              {busyKey === 'upload-sub' ? 'Uploading...' : 'Upload New Version'}
            </button>
          </form>
        </div>

        {/* Submissions & PR Comment Threads */}
        <div className="space-y-4">
          {submissions.map((s) => (
            <div key={s.id} className="bg-white border border-slate-200 rounded-xl p-5 shadow-xs space-y-3 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-100">
                <div>
                  <span className="font-bold text-sm text-slate-900">{s.title}</span>
                  <span className="ml-2 px-2 py-0.5 rounded bg-cyan-100 text-cyan-800 font-bold text-[10px]">{s.phase}</span>
                  <span className="ml-2 px-2 py-0.5 rounded bg-slate-200 text-slate-700 font-bold text-[10px]">v{s.version} ({s.docType})</span>
                  <p className="text-[11px] text-slate-500 mt-0.5">Group: {s.group?.name}</p>
                </div>
                <div className="flex items-center gap-2">
                  {s.similarityScore !== null && (
                    <span
                      className={`px-2.5 py-1 rounded font-bold text-[11px] flex items-center gap-1 ${
                        s.plagiarismStatus === 'PASSED' ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-800'
                      }`}
                    >
                      {s.plagiarismStatus === 'PASSED' ? <ShieldCheck className="w-3.5 h-3.5" /> : <AlertTriangle className="w-3.5 h-3.5" />}
                      Turnitin: {s.similarityScore}% ({s.plagiarismStatus})
                    </span>
                  )}
                  <a href={s.fileUrl} target="_blank" rel="noreferrer" className="px-2.5 py-1 bg-slate-100 hover:bg-slate-200 rounded font-semibold flex items-center gap-1">
                    <ExternalLink className="w-3 h-3" /> Open Doc
                  </a>
                </div>
              </div>

              {/* PR-style Comment Thread */}
              <div className="space-y-2 bg-slate-50 p-3 rounded-lg border border-slate-200">
                <span className="font-bold text-slate-700 flex items-center gap-1">
                  <MessageSquare className="w-3.5 h-3.5 text-cyan-700" />
                  Review Thread ({s.comments?.length || 0})
                </span>
                {s.comments?.map((c: any) => (
                  <div key={c.id} className="bg-white p-2 rounded border border-slate-200">
                    <span className="font-bold text-slate-900">{c.author?.name}</span>{' '}
                    <span className="text-[10px] text-slate-400">({c.author?.role})</span>: {c.body}
                  </div>
                ))}
                <div className="flex gap-2 pt-1">
                  <input
                    type="text"
                    value={commentText[s.id] || ''}
                    onChange={(e) => setCommentText((prev) => ({ ...prev, [s.id]: e.target.value }))}
                    placeholder="Add inline review comment..."
                    className="flex-1 bg-white border border-slate-200 rounded px-2.5 py-1.5"
                  />
                  <button onClick={() => handleAddComment(s.id)} className="px-3 py-1.5 bg-cyan-600 text-white rounded font-semibold flex items-center gap-1">
                    <Send className="w-3 h-3" /> Comment
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  // 3. DEFENSE SCHEDULING & PANEL SCORING
  if (activeSection === 'defenses') {
    return (
      <div className="space-y-6">
        <div>
          <h2 className="text-base font-bold text-slate-900">Defense Scheduling & Panel Evaluation</h2>
          <p className="text-xs text-slate-500">
            Schedule defense slots, assign rooms and committee panels, and record panelist rubric scores.
          </p>
        </div>

        {['UNI_HEAD', 'FYP_HEAD', 'ADMIN', 'SUPERVISOR'].includes(currentUser.role) && (
          <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-xs space-y-3">
            <div className="flex items-center gap-2 text-xs font-bold text-slate-800 pb-2 border-b border-slate-100">
              <Calendar className="w-4 h-4 text-amber-700" />
              <span>Schedule Defense Session</span>
            </div>
            <form onSubmit={handleScheduleDefense} className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
              <input type="text" required value={defTitle} onChange={(e) => setDefTitle(e.target.value)} placeholder="Defense Title" className="bg-slate-50 border border-slate-200 rounded-lg px-3 py-2" />
              <select required value={defGroupId} onChange={(e) => setDefGroupId(e.target.value)} className="bg-slate-50 border border-slate-200 rounded-lg px-3 py-2">
                <option value="">-- Select FYP Group --</option>
                {groups.map((g) => (
                  <option key={g.id} value={g.id}>{g.name}</option>
                ))}
              </select>
              <input type="datetime-local" required value={defDate} onChange={(e) => setDefDate(e.target.value)} className="bg-slate-50 border border-slate-200 rounded-lg px-3 py-2" />
              <input type="text" required value={defRoom} onChange={(e) => setDefRoom(e.target.value)} placeholder="Room / Hall" className="bg-slate-50 border border-slate-200 rounded-lg px-3 py-2" />
              <input type="text" required value={defPanel} onChange={(e) => setDefPanel(e.target.value)} placeholder="Panel Members" className="bg-slate-50 border border-slate-200 rounded-lg px-3 py-2" />
              <button type="submit" className="bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold py-2 rounded-lg">
                Schedule Defense
              </button>
            </form>
          </div>
        )}

        <div className="space-y-4">
          {defenses.map((d) => (
            <div key={d.id} className="bg-white border border-slate-200 rounded-xl p-5 shadow-xs space-y-3 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-100">
                <div>
                  <span className="font-bold text-sm text-slate-900">{d.title}</span> — <span className="font-semibold text-cyan-800">{d.group?.name}</span>
                  <p className="text-[11px] text-slate-500">
                    {new Date(d.scheduledAt).toLocaleString()} • Room: {d.room} • Panel: {d.panelNames}
                  </p>
                </div>
                {currentUser.role !== 'FYP_MEMBER' && (
                  <button
                    onClick={() => setScoringDefId(d.id)}
                    className="px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white font-bold rounded-lg flex items-center gap-1"
                  >
                    <Award className="w-3.5 h-3.5" /> Enter Panel Score
                  </button>
                )}
              </div>

              {d.scores?.length > 0 && (
                <div className="space-y-1.5">
                  <span className="font-bold text-slate-700">Panelist Scores:</span>
                  {d.scores.map((sc: any) => (
                    <div key={sc.id} className="p-2.5 rounded bg-slate-50 border border-slate-200 flex justify-between items-center">
                      <div>
                        <span className="font-bold">{sc.evaluator?.name}</span> ({sc.evaluator?.role}) — Tech: {sc.technicalScore}/40, Pres: {sc.presentationScore}/30, Q&A: {sc.qaScore}/30
                        {sc.remarks && <p className="text-[11px] text-slate-500">{sc.remarks}</p>}
                      </div>
                      <span className="font-black text-indigo-800 bg-indigo-100 px-2.5 py-1 rounded">{sc.totalScore} / 100</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>

        {scoringDefId && (
          <div className="bg-indigo-50 border border-indigo-200 rounded-xl p-5 space-y-3 text-xs">
            <div className="flex justify-between items-center font-bold text-indigo-950">
              <span>Panel Defense Evaluation Form</span>
              <button onClick={() => setScoringDefId(null)} className="text-slate-500">Cancel</button>
            </div>
            <form onSubmit={handleSubmitPanelScore} className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div>
                <label className="font-semibold block mb-1">Technical Depth (0-40)</label>
                <input type="number" min={0} max={40} value={techScore} onChange={(e) => setTechScore(Number(e.target.value))} className="w-full bg-white border border-slate-200 rounded p-2" />
              </div>
              <div>
                <label className="font-semibold block mb-1">Presentation (0-30)</label>
                <input type="number" min={0} max={30} value={presScore} onChange={(e) => setPresScore(Number(e.target.value))} className="w-full bg-white border border-slate-200 rounded p-2" />
              </div>
              <div>
                <label className="font-semibold block mb-1">Q&A Defense (0-30)</label>
                <input type="number" min={0} max={30} value={qaScore} onChange={(e) => setQaScore(Number(e.target.value))} className="w-full bg-white border border-slate-200 rounded p-2" />
              </div>
              <input type="text" value={scoreRemarks} onChange={(e) => setScoreRemarks(e.target.value)} placeholder="Panelist remarks..." className="md:col-span-3 bg-white border border-slate-200 rounded p-2" />
              <button type="submit" className="md:col-span-3 bg-indigo-600 hover:bg-indigo-700 text-white font-bold py-2 rounded-lg">
                Save Defense Score
              </button>
            </form>
          </div>
        )}
      </div>
    );
  }

  // 4. STANDOUT DIFFERENTIATOR: GITHUB ACTIVITY-BASED PROGRESS SCORING
  const filteredScores = githubScores.filter((s) => {
    const q = scoreSearch.toLowerCase();
    const matchSearch = !q || s.groupName?.toLowerCase().includes(q) || s.repoFullName?.toLowerCase().includes(q);
    const matchSelect = selectedScoreGroupId === 'ALL' || s.groupId === selectedScoreGroupId;
    return matchSearch && matchSelect;
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-amber-600" />
            GitHub Activity-Based Progress Scoring
          </h2>
          <p className="text-xs text-slate-500">
            Real FYP score out of 100 (ignores empty auto-generated Initial commits): <strong>Code Updates</strong> (35 pts, 25+ commits = full),{' '}
            <strong>Work Regularity</strong> (30 pts, 12+ active days = full), <strong>Team Participation</strong> (20 pts, % of group members committing), and{' '}
            <strong>Recent Activity</strong> (15 pts, unlocked as real commits grow).
            <span className="block mt-1">
              <span className="inline-block w-2 h-2 rounded-full bg-emerald-500 mr-1" />75+ Strong
              <span className="inline-block w-2 h-2 rounded-full bg-sky-500 ml-3 mr-1" />50+ Steady
              <span className="inline-block w-2 h-2 rounded-full bg-amber-500 ml-3 mr-1" />25+ Early Progress
              <span className="inline-block w-2 h-2 rounded-full bg-rose-500 ml-3 mr-1" />Below 25 Just Started / At Risk
            </span>
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <input
            type="text"
            value={scoreSearch}
            onChange={(e) => setScoreSearch(e.target.value)}
            placeholder="Search project or repo..."
            className="bg-white border border-slate-200 rounded-lg px-3 py-1.5 text-xs"
          />
          <select
            value={selectedScoreGroupId}
            onChange={(e) => setSelectedScoreGroupId(e.target.value)}
            className="bg-white border border-slate-200 rounded-lg px-3 py-1.5 text-xs font-semibold"
          >
            <option value="ALL">All Projects ({githubScores.length})</option>
            {githubScores.map((s) => (
              <option key={s.groupId} value={s.groupId}>
                {s.groupName} ({s.overallScore}/100)
              </option>
            ))}
          </select>
          <DiscoverButton onClick={() => loadSectionData(true)} label="Refresh Scores" />
          <button
            type="button"
            disabled={githubScores.length === 0}
            onClick={() =>
              downloadCsv(
                `fyp-github-scores-${new Date().toISOString().slice(0, 10)}.csv`,
                githubScores.flatMap((s: any) =>
                  (s.studentReports?.length ? s.studentReports : [{}]).map((r: any) => ({
                    Project: s.groupName,
                    Repository: s.repoFullName,
                    'Overall Score': s.overallScore,
                    'Code Updates (/35)': s.volumeScore,
                    'Work Regularity (/30)': s.consistencyScore,
                    'Team Participation (/20)': s.teamworkScore ?? 0,
                    'Recent Activity (/15)': s.recencyScore,
                    Status: s.gradeLabel,
                    Student: r.name || '',
                    'GitHub Handle': r.githubUsername || 'Not linked',
                    'Roll No': r.rollNumber || '',
                    'Student Commits': r.commits ?? '',
                    'Student Share %': r.percentage ?? '',
                  }))
                )
              )
            }
            className="px-3 py-2 rounded-full bg-white/80 border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-white disabled:opacity-50"
          >
            Export CSV
          </button>
          <button
            type="button"
            disabled={githubScores.length === 0}
            onClick={() =>
              exportPdfReport(
                'GitHub Progress Score Report',
                'Objective 0-100 progress scores and individual student commit attribution.',
                githubScores.flatMap((s: any) =>
                  (s.studentReports?.length ? s.studentReports : [{}]).map((r: any) => ({
                    Project: s.groupName,
                    Score: `${s.overallScore}/100`,
                    Status: s.gradeLabel,
                    Student: r.name || '—',
                    GitHub: r.githubUsername ? `@${r.githubUsername}` : 'Not linked',
                    Commits: r.commits ?? 0,
                    Share: `${r.percentage ?? 0}%`,
                  }))
                )
              )
            }
            className="px-3 py-2 rounded-full bg-[#002147] text-white text-xs font-semibold hover:bg-[#003366] disabled:opacity-50"
          >
            Export PDF
          </button>
        </div>
      </div>

      {filteredScores.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-12 text-center text-xs text-slate-400">
          No matching GitHub repositories found.
        </div>
      ) : (
        <div className={selectedScoreGroupId === 'ALL' ? 'grid grid-cols-1 xl:grid-cols-2 gap-4 items-start' : 'space-y-6'}>
          {/* Left Column: Comparative Bar Chart + Cohort Retention Heatmap */}
          <div className="space-y-4">
            <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-xs">
              <h3 className="text-xs font-bold text-slate-700 mb-2">Project Score Comparison (Out of 100)</h3>
              <div className="h-44">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={filteredScores}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis dataKey="groupName" fontSize={10} stroke="#64748b" />
                    <YAxis domain={[0, 100]} fontSize={10} stroke="#64748b" />
                    <Tooltip />
                    <Legend wrapperStyle={{ fontSize: '11px' }} />
                    <Bar dataKey="volumeScore" name="Code Updates (35)" stackId="a" fill="#0891b2" />
                    <Bar dataKey="consistencyScore" name="Work Regularity (30)" stackId="a" fill="#f59e0b" />
                    <Bar dataKey="teamworkScore" name="Team Participation (20)" stackId="a" fill="#6366f1" />
                    <Bar dataKey="recencyScore" name="Recent Activity (15)" stackId="a" fill="#10b981" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <CohortRetention
              theme="light"
              accent="#2cc4ea"
              title="Weekly Commit Report"
              defaultWeeks={4}
              columnLabels={filteredScores[0]?.weekLabels}
              cohorts={filteredScores.map((s) => ({
                label: s.groupName,
                size: s.totalCommits,
                retention: s.weeklyRetention || [0, 0, 0, 0],
                counts: s.weeklyCounts,
              }))}
            />

            <ActivityTimeline
              theme="light"
              accent="#2cc4ea"
              title="Recent Commits & Who Committed"
              items={filteredScores.flatMap((s) => s.recentCommits || []).slice(0, 5)}
            />

            <Leaderboard3D
              theme="light"
              accent="#8b5cff"
              title="FYP Group Leaderboard"
              unit="pts"
              players={githubScores.map((s) => ({
                id: s.groupId,
                name: s.groupName,
                scores: [s.recencyScore, s.consistencyScore + s.volumeScore, s.overallScore],
              }))}
            />
          </div>

          {filteredScores.map((s) => {
            const teamwork = s.teamworkScore ?? 0;
            return (
            <div key={s.groupId} className="bg-white border border-slate-200 rounded-xl p-5 shadow-xs space-y-5">
              <div className="flex flex-wrap items-start justify-between gap-3 pb-3 border-b border-slate-100">
                <div>
                  <h3 className="font-bold text-base text-slate-900">{s.groupName}</h3>
                  <p className="text-xs font-mono text-cyan-800 flex items-center gap-1">
                    <GitBranch className="w-3.5 h-3.5" /> {s.repoFullName}
                  </p>
                </div>
                <div className="text-right">
                  <div className="text-3xl font-black text-[#002147]">{s.overallScore}<span className="text-xs text-slate-400">/100</span></div>
                  <span className={`text-[10px] font-bold px-2.5 py-0.5 rounded ${
                    s.overallScore >= 75
                      ? 'bg-emerald-100 text-emerald-800'
                      : s.overallScore >= 50
                      ? 'bg-sky-100 text-sky-800'
                      : s.overallScore >= 25
                      ? 'bg-amber-100 text-amber-800'
                      : 'bg-rose-100 text-rose-800'
                  }`}>
                    {s.gradeLabel}
                  </span>
                </div>
              </div>

              {/* Simple, Easy-to-Read Visuals */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 space-y-2.5">
                  <span className="text-xs font-bold text-slate-700 block">1. Progress Breakdown (Easy View)</span>
                  <div className="space-y-2.5 text-[11px]">
                    <div>
                      <div className="flex justify-between font-semibold text-slate-700 mb-0.5">
                        <span>Code Updates ({s.totalCommits} commits)</span>
                        <span>{s.volumeScore} / 35</span>
                      </div>
                      <div className="w-full bg-slate-200 rounded-full h-2.5">
                        <div className="bg-cyan-600 h-2.5 rounded-full" style={{ width: `${Math.round((s.volumeScore / 35) * 100)}%` }} />
                      </div>
                    </div>
                    <div>
                      <div className="flex justify-between font-semibold text-slate-700 mb-0.5">
                        <span>Work Regularity ({s.activeDays} days)</span>
                        <span>{s.consistencyScore} / 30</span>
                      </div>
                      <div className="w-full bg-slate-200 rounded-full h-2.5">
                        <div className="bg-amber-500 h-2.5 rounded-full" style={{ width: `${Math.round((s.consistencyScore / 30) * 100)}%` }} />
                      </div>
                    </div>
                    <div>
                      <div className="flex justify-between font-semibold text-slate-700 mb-0.5">
                        <span>Team Participation ({s.activeMembers ?? 0}/{s.totalMembers ?? 0} students)</span>
                        <span>{teamwork} / 20</span>
                      </div>
                      <div className="w-full bg-slate-200 rounded-full h-2.5">
                        <div className="bg-indigo-500 h-2.5 rounded-full" style={{ width: `${Math.round((teamwork / 20) * 100)}%` }} />
                      </div>
                    </div>
                    <div>
                      <div className="flex justify-between font-semibold text-slate-700 mb-0.5">
                        <span>Recent Activity ({s.daysSinceLastCommit !== null ? `${s.daysSinceLastCommit}d ago` : 'No commits'})</span>
                        <span>{s.recencyScore} / 15</span>
                      </div>
                      <div className="w-full bg-slate-200 rounded-full h-2.5">
                        <div className="bg-emerald-500 h-2.5 rounded-full" style={{ width: `${Math.round((s.recencyScore / 15) * 100)}%` }} />
                      </div>
                    </div>
                  </div>
                </div>

                <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 flex items-center justify-center">
                  <PetalChart
                    theme="light"
                    accent="#6366f1"
                    title="Score Breakdown"
                    unit="/ 100 pts"
                    period={s.gradeLabel}
                    petals={[
                      { label: 'Code', value: s.volumeScore },
                      { label: 'Regularity', value: s.consistencyScore },
                      { label: 'Teamwork', value: teamwork },
                      { label: 'Recent', value: s.recencyScore },
                    ]}
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-center text-xs">
                <div className="bg-slate-50 p-2 rounded border border-slate-200">
                  <span className="text-[10px] text-slate-500 block">Code Updates</span>
                  <span className="font-bold text-slate-900">{s.volumeScore} / 35</span>
                  <span className="text-[10px] text-slate-400 block">({s.totalCommits} real commits)</span>
                </div>
                <div className="bg-slate-50 p-2 rounded border border-slate-200">
                  <span className="text-[10px] text-slate-500 block">Work Regularity</span>
                  <span className="font-bold text-slate-900">{s.consistencyScore} / 30</span>
                  <span className="text-[10px] text-slate-400 block">({s.activeDays} active days)</span>
                </div>
                <div className="bg-slate-50 p-2 rounded border border-slate-200">
                  <span className="text-[10px] text-slate-500 block">Teamwork</span>
                  <span className="font-bold text-slate-900">{teamwork} / 20</span>
                  <span className="text-[10px] text-slate-400 block">({s.activeMembers ?? 0}/{s.totalMembers ?? 0} active)</span>
                </div>
                <div className="bg-slate-50 p-2 rounded border border-slate-200">
                  <span className="text-[10px] text-slate-500 block">Recent Activity</span>
                  <span className="font-bold text-slate-900">{s.recencyScore} / 15</span>
                  <span className="text-[10px] text-slate-400 block">
                    {s.daysSinceLastCommit !== null ? `${s.daysSinceLastCommit}d ago` : 'None yet'}
                  </span>
                </div>
              </div>

              {/* Individual Student Report */}
              {s.studentReports?.length > 0 && (
                <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 space-y-2">
                  <span className="text-xs font-bold text-slate-800 block">Individual Student Report</span>
                  <div className="divide-y divide-slate-200 bg-white rounded-lg border border-slate-200">
                    {s.studentReports.map((st: any) => (
                      <div key={st.id} className="p-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                        <div>
                          <span className="font-bold text-slate-900">{st.name}</span>
                          <span className="ml-2 text-[10px] text-slate-500 font-mono">{st.rollNumber}</span>
                          {st.githubUsername ? (
                            <span className="ml-2 text-[10px] font-mono px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200">
                              @{st.githubUsername}
                            </span>
                          ) : (
                            <span className="ml-2 text-[10px] font-semibold px-1.5 py-0.5 rounded bg-amber-50 text-amber-800 border border-amber-200">
                              No GitHub linked
                            </span>
                          )}
                          <p className="text-[11px] text-slate-500">{st.email}</p>
                        </div>
                        <div className="flex items-center gap-3 text-right">
                          <div>
                            <span className="font-bold text-[#002147] block">{st.commits} commits ({st.percentage}%)</span>
                            <span className="text-[10px] text-slate-400">
                              {st.lastCommitDate ? `Last: ${new Date(st.lastCommitDate).toLocaleDateString()}` : 'No commits matched'}
                            </span>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )})}
        </div>
      )}
    </div>
  );
}

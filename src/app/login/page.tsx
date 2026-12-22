'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Shield, Lock, Mail, ArrowRight, Code2, GraduationCap, School, User, Hash, GitBranch, Eye, EyeOff } from 'lucide-react';

export default function LoginPage() {
  const [mode, setMode] = useState<'login' | 'signup'>('login');
  const [email, setEmail] = useState('student1@uni.edu');
  const [password, setPassword] = useState('fyp123456');

  // Student Sign Up fields
  const [name, setName] = useState('');
  const [rollNumber, setRollNumber] = useState('');
  const [githubUsername, setGithubUsername] = useState('');
  const [session, setSession] = useState('Fall 2026');

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const router = useRouter();

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError('');

    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to login');

      router.push('/dashboard');
      router.refresh();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleSignup = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError('');

    try {
      const res = await fetch('/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, email, password, rollNumber, githubUsername, session }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to register');

      router.push('/dashboard');
      router.refresh();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const setPresetUser = (presetEmail: string) => {
    setMode('login');
    setEmail(presetEmail);
    setPassword('fyp123456');
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-800 flex flex-col justify-center items-center px-4 py-12">
      <div className="max-w-md w-full">
        <div className="text-center mb-6">
          <img
            src="/images.png"
            alt="Iqra University Logo"
            className="h-16 w-auto object-contain mx-auto mb-2"
          />
          <p className="text-xs font-bold text-[#002147] uppercase tracking-widest mt-1">
            FYP Git Governance Portal
          </p>
        </div>

        {/* Mode Switcher: Sign In vs Student Sign Up */}
        <div className="grid grid-cols-2 gap-2 bg-slate-200/70 p-1 rounded-xl mb-5">
          <button
            type="button"
            onClick={() => { setMode('login'); setError(''); }}
            className={`py-2 rounded-lg text-xs font-bold transition ${
              mode === 'login' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Sign In
          </button>
          <button
            type="button"
            onClick={() => { setMode('signup'); setError(''); }}
            className={`py-2 rounded-lg text-xs font-bold transition ${
              mode === 'signup' ? 'bg-white text-cyan-800 shadow-xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Student Sign Up
          </button>
        </div>

        {mode === 'login' && (
          <div className="bg-white border border-slate-200 rounded-xl p-4 mb-5 shadow-xs">
            <div className="flex items-center justify-between mb-2.5 px-1">
              <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                Select Demo Profile
              </span>
              <span className="text-[11px] text-amber-800 font-semibold bg-amber-50 px-2 py-0.5 rounded border border-amber-200">
                Pass: fyp123456
              </span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              <button
                type="button"
                onClick={() => setPresetUser('student1@uni.edu')}
                className={`text-xs p-2.5 rounded-lg border text-center transition flex flex-col items-center gap-1.5 font-semibold ${
                  email === 'student1@uni.edu'
                    ? 'bg-cyan-50 border-cyan-500 text-cyan-900'
                    : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                }`}
              >
                <div className="p-1 rounded-md bg-cyan-100 text-cyan-700">
                  <Code2 className="w-4 h-4" />
                </div>
                <span>Student</span>
              </button>

              <button
                type="button"
                onClick={() => setPresetUser('supervisor@uni.edu')}
                className={`text-xs p-2.5 rounded-lg border text-center transition flex flex-col items-center gap-1.5 font-semibold ${
                  email === 'supervisor@uni.edu'
                    ? 'bg-amber-50 border-amber-500 text-amber-900'
                    : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                }`}
              >
                <div className="p-1 rounded-md bg-amber-100 text-amber-700">
                  <GraduationCap className="w-4 h-4" />
                </div>
                <span>Supervisor</span>
              </button>

              <button
                type="button"
                onClick={() => setPresetUser('admin@uni.edu')}
                className={`text-xs p-2.5 rounded-lg border text-center transition flex flex-col items-center gap-1.5 font-semibold ${
                  email === 'admin@uni.edu'
                    ? 'bg-teal-50 border-teal-500 text-teal-900'
                    : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                }`}
              >
                <div className="p-1 rounded-md bg-teal-100 text-teal-700">
                  <Shield className="w-4 h-4" />
                </div>
                <span>Admin</span>
              </button>

              <button
                type="button"
                onClick={() => setPresetUser('head@uni.edu')}
                className={`text-xs p-2.5 rounded-lg border text-center transition flex flex-col items-center gap-1.5 font-semibold ${
                  email === 'head@uni.edu'
                    ? 'bg-indigo-50 border-indigo-500 text-indigo-900'
                    : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                }`}
              >
                <div className="p-1 rounded-md bg-indigo-100 text-indigo-700">
                  <School className="w-4 h-4" />
                </div>
                <span>FYP Head</span>
              </button>
            </div>
          </div>
        )}

        {/* Form Box */}
        <div className="bg-white border border-slate-200 border-t-4 border-t-[#002147] rounded-2xl p-6 shadow-md transition-all">
          {error && (
            <div className="mb-4 p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-xs font-medium">
              {error}
            </div>
          )}

          {mode === 'login' ? (
            <form onSubmit={handleLogin} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  University Email Address
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-cyan-700 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="name@uni.edu"
                    className="w-full bg-slate-50 border border-slate-200 rounded-lg pl-10 pr-4 py-2 text-sm text-slate-800 placeholder:text-slate-400 focus:outline-none focus:border-cyan-600 focus:bg-white transition"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Password
                </label>
                <div className="relative flex items-center">
                  <Lock
                    className="w-4 h-4 text-cyan-700 pointer-events-none"
                    style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', zIndex: 10 }}
                  />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full bg-slate-50 border border-slate-200 rounded-lg pl-10 pr-10 py-2 text-sm text-slate-800 placeholder:text-slate-400 focus:outline-none focus:border-[#002147] focus:bg-white transition"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="text-slate-400 hover:text-slate-700 p-1"
                    style={{ position: 'absolute', right: '10px', top: '50%', transform: 'translateY(-50%)', zIndex: 10 }}
                    aria-label="Toggle password visibility"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full mt-2 bg-[#002147] hover:bg-[#0a3161] text-white font-semibold py-2.5 px-4 rounded-lg flex items-center justify-center gap-2 transition disabled:opacity-50 text-sm shadow-xs"
              >
                {loading ? (
                  <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                ) : (
                  <>
                    <span>Sign In</span>
                    <ArrowRight className="w-4 h-4" />
                  </>
                )}
              </button>
            </form>
          ) : (
            <form onSubmit={handleSignup} className="space-y-3.5">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Full Name</label>
                <div className="relative">
                  <User className="w-4 h-4 text-cyan-700 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g. Ayesha Siddiqui"
                    className="w-full bg-slate-50 border border-slate-200 rounded-lg pl-9 pr-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">University Email</label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-cyan-700 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="student@uni.edu"
                    className="w-full bg-slate-50 border border-slate-200 rounded-lg pl-9 pr-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Roll Number</label>
                  <div className="relative">
                    <Hash className="w-4 h-4 text-cyan-700 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={rollNumber}
                      onChange={(e) => setRollNumber(e.target.value)}
                      placeholder="BSCS-22-045"
                      className="w-full bg-slate-50 border border-slate-200 rounded-lg pl-9 pr-2 py-2 text-sm"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Academic Session</label>
                  <select
                    value={session}
                    onChange={(e) => setSession(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-2 text-sm"
                  >
                    <option value="Fall 2026">Fall 2026</option>
                    <option value="Spring 2026">Spring 2026</option>
                    <option value="Fall 2025">Fall 2025</option>
                    <option value="Spring 2025">Spring 2025</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">GitHub Username *</label>
                <div className="relative">
                  <GitBranch className="w-4 h-4 text-cyan-700 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    required
                    value={githubUsername}
                    onChange={(e) => setGithubUsername(e.target.value)}
                    placeholder="e.g. ayesha-dev"
                    className="w-full bg-slate-50 border border-slate-200 rounded-lg pl-9 pr-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Password</label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-cyan-700 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full bg-slate-50 border border-slate-200 rounded-lg pl-9 pr-3 py-2 text-sm"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full mt-2 bg-[#002147] hover:bg-[#0a3161] text-white font-semibold py-2.5 px-4 rounded-lg flex items-center justify-center gap-2 transition disabled:opacity-50 text-sm shadow-xs"
              >
                {loading ? 'Creating Account...' : 'Create Student Account'}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}

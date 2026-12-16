import { useState } from 'react';
import {
  ArrowRight,
  Award,
  BookOpen,
  Briefcase,
  Cpu,
  GraduationCap,
  Loader2,
  QrCode,
  Sparkles,
  TrendingUp,
  Users,
} from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { authFetch } from '../../lib/firebase.ts';
import type {
  CourseItem,
  DashboardPage,
  InterviewSession,
  PortfolioItem,
  SkillItem,
  StudentProfile,
} from '../../types/student.ts';

interface HomeDashboardProps {
  profile: StudentProfile;
  skills: SkillItem[];
  courses: CourseItem[];
  projects: PortfolioItem[];
  interviews: InterviewSession[];
  readinessScore: number;
  seeding: boolean;
  onSeedSample: () => Promise<void>;
  onNavigate: (page: DashboardPage) => void;
}

interface PulseData {
  headline: string;
  quickTips: string[];
  focusSkill: string;
}

export function HomeDashboard({
  profile,
  skills,
  courses,
  projects,
  interviews,
  readinessScore,
  seeding,
  onSeedSample,
  onNavigate,
}: HomeDashboardProps) {
  const [pulse, setPulse] = useState<PulseData | null>(null);
  const [loadingPulse, setLoadingPulse] = useState(false);
  const [pulseError, setPulseError] = useState<string | null>(null);

  const totalHours = courses.reduce((sum, c) => sum + (c.hoursCompleted || 0), 0);
  const completedCourses = courses.filter((c) => c.status === 'completed').length;
  const avgSkillProficiency =
    skills.length > 0 ? Math.round(skills.reduce((sum, s) => sum + s.proficiency, 0) / skills.length) : 0;
  const avgInterview =
    interviews.length > 0
      ? Math.round(interviews.reduce((sum, i) => sum + i.score, 0) / interviews.length)
      : 0;

  // Positive peer learning benchmark metrics (comparing constructively vs. cohort median)
  const peerBenchmarks = [
    {
      label: 'Skill Depth',
      student: avgSkillProficiency,
      cohortMedian: 68,
    },
    {
      label: 'Learning Hours (scaled)',
      student: Math.min(100, Math.round((totalHours / 150) * 100)),
      cohortMedian: 62,
    },
    {
      label: 'Portfolio Output',
      student: Math.min(100, projects.length * 20),
      cohortMedian: 55,
    },
    {
      label: 'Academic Standing',
      student: Math.min(100, Math.round(((profile.cgpa || 0) / 10) * 100)),
      cohortMedian: 78,
    },
  ];

  const shareUrl = `${window.location.origin}/?card=${encodeURIComponent(profile.uid)}`;

  const handleFetchFastPulse = async () => {
    setLoadingPulse(true);
    setPulseError(null);
    try {
      const res = await authFetch('/api/ai/fast-pulse', {
        method: 'POST',
        body: JSON.stringify({
          profile: {
            targetRole: profile.targetRole,
            department: profile.department,
            semester: profile.semester,
            cgpa: profile.cgpa,
          },
          skillsSummary: skills.slice(0, 8).map((s) => `${s.name}:${s.proficiency}%`),
          coursesSummary: { total: courses.length, completed: completedCourses, totalHours },
          readinessScore,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not load AI pulse.');
      setPulse(data as PulseData);
    } catch (err) {
      setPulseError(err instanceof Error ? err.message : 'Unable to fetch fast AI pulse.');
    } finally {
      setLoadingPulse(false);
    }
  };

  const radius = 52;
  const circumference = 2 * Math.PI * radius;
  const strokeOffset = circumference - (readinessScore / 100) * circumference;

  return (
    <div className="space-y-8">
      {/* Sample Portfolio Onboarding Banner when profile has no data yet */}
      {!profile.sampleSeeded && skills.length === 0 && courses.length === 0 && (
        <div className="bg-white border border-indigo-200 rounded-2xl p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <h2 className="text-lg font-bold text-slate-900">Welcome to Your Student Digital Identity</h2>
            <p className="text-sm text-slate-600 mt-1 max-w-2xl">
              Your workspace is ready. Start adding your own courses, skills, and projects, or load a realistic Computer Science sample portfolio to explore all charts and AI tools immediately.
            </p>
          </div>
          <button
            type="button"
            onClick={onSeedSample}
            disabled={seeding}
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-gradient-to-r from-blue-600 to-violet-600 hover:from-blue-700 hover:to-violet-700 rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
          >
            {seeding ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
            {seeding ? 'Populating Portfolio...' : 'Load Sample Student Data'}
          </button>
        </div>
      )}

      {/* Hero Overview: Student Identity + Career Readiness Score */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <div className="lg:col-span-8 bg-gradient-to-br from-blue-600 via-indigo-600 to-violet-700 rounded-2xl p-7 text-white flex flex-col justify-between">
          <div className="flex flex-col sm:flex-row sm:items-center gap-5">
            {profile.photoUrl ? (
              <img
                src={profile.photoUrl}
                alt={profile.fullName}
                referrerPolicy="no-referrer"
                className="w-16 h-16 rounded-2xl object-cover border-2 border-white/30 shrink-0"
              />
            ) : (
              <div className="w-16 h-16 rounded-2xl bg-white/15 border border-white/25 flex items-center justify-center text-2xl font-bold shrink-0">
                {(profile.fullName || 'S').charAt(0).toUpperCase()}
              </div>
            )}
            <div className="min-w-0">
              <p className="text-xs font-medium text-blue-100 mb-1">
                {profile.college || 'University Profile'} · Semester{' '}
                <span className="font-mono-num">{profile.semester}</span>
              </p>
              <h2 className="text-2xl font-extrabold tracking-tight truncate">{profile.fullName}</h2>
              <p className="text-sm text-blue-100 mt-0.5 truncate">
                {profile.degree || 'Undergraduate'} · {profile.department || 'Set your department in My Profile'}
              </p>
            </div>
          </div>

          <p className="text-sm text-blue-50/95 leading-relaxed mt-5 max-w-2xl">
            {profile.bio ||
              'Add a personal introduction and target career role in My Profile to personalize your AI Career Assistant, Mock Interviews, and Resume.'}
          </p>

          <div className="mt-6 pt-5 border-t border-white/15 flex flex-wrap items-center justify-between gap-4">
            <div className="text-xs text-blue-100">
              Target Role:{' '}
              <strong className="text-white font-semibold">
                {profile.targetRole || 'Not specified yet'}
              </strong>
            </div>
            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={() => onNavigate('profile')}
                className="px-3.5 py-2 text-xs font-semibold text-indigo-950 bg-white hover:bg-blue-50 rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Edit Profile
              </button>
              <button
                type="button"
                onClick={() => onNavigate('resume')}
                className="px-3.5 py-2 text-xs font-semibold text-white bg-white/15 hover:bg-white/25 rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Build Resume
              </button>
            </div>
          </div>
        </div>

        <div className="lg:col-span-4 bg-white border border-slate-200 rounded-2xl p-6 flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-base font-bold text-slate-900">Career Readiness Score</h3>
              <p className="text-xs text-slate-500 mt-0.5">Academics, skills, courses & projects</p>
            </div>
            <TrendingUp className="w-5 h-5 text-indigo-600" />
          </div>

          <div className="flex items-center justify-center my-4">
            <div className="relative w-32 h-32 flex items-center justify-center">
              <svg className="w-32 h-32 -rotate-90" viewBox="0 0 120 120">
                <circle cx="60" cy="60" r={radius} fill="none" stroke="#e2e8f0" strokeWidth="10" />
                <circle
                  cx="60"
                  cy="60"
                  r={radius}
                  fill="none"
                  stroke="url(#readinessGrad)"
                  strokeWidth="10"
                  strokeLinecap="round"
                  strokeDasharray={circumference}
                  strokeDashoffset={strokeOffset}
                />
                <defs>
                  <linearGradient id="readinessGrad" x1="0%" y1="0%" x2="100%" y2="0%">
                    <stop offset="0%" stopColor="#2563EB" />
                    <stop offset="100%" stopColor="#7C3AED" />
                  </linearGradient>
                </defs>
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center">
                <span className="text-3xl font-extrabold text-slate-900 font-mono-num">
                  {readinessScore}%
                </span>
                <span className="text-xs text-slate-500">
                  {readinessScore >= 80 ? 'Strong' : readinessScore >= 55 ? 'Growing' : 'Starter'}
                </span>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => onNavigate('career')}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-indigo-700 bg-indigo-50 hover:bg-indigo-100 rounded-xl transition-colors cursor-pointer"
          >
            Boost Score with AI Roadmap
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* 4-Column KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
        <button
          type="button"
          onClick={() => onNavigate('academics')}
          className="text-left bg-white border border-slate-200 hover:border-indigo-300 rounded-2xl p-5 transition-colors cursor-pointer"
        >
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-semibold text-slate-500">Cumulative GPA</span>
            <GraduationCap className="w-4 h-4 text-blue-600" />
          </div>
          <p className="text-2xl font-extrabold text-slate-900 font-mono-num">
            {Number(profile.cgpa || 0).toFixed(2)}
            <span className="text-sm font-normal text-slate-400"> / 10</span>
          </p>
          <p className="text-xs text-slate-500 mt-1">Semester {profile.semester} standing</p>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('skills')}
          className="text-left bg-white border border-slate-200 hover:border-indigo-300 rounded-2xl p-5 transition-colors cursor-pointer"
        >
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-semibold text-slate-500">Tracked Skills</span>
            <Cpu className="w-4 h-4 text-indigo-600" />
          </div>
          <p className="text-2xl font-extrabold text-slate-900 font-mono-num">{skills.length}</p>
          <p className="text-xs text-slate-500 mt-1">
            Avg mastery <span className="font-mono-num">{avgSkillProficiency}%</span>
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('learning')}
          className="text-left bg-white border border-slate-200 hover:border-indigo-300 rounded-2xl p-5 transition-colors cursor-pointer"
        >
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-semibold text-slate-500">Learning Hours</span>
            <BookOpen className="w-4 h-4 text-violet-600" />
          </div>
          <p className="text-2xl font-extrabold text-slate-900 font-mono-num">{totalHours}h</p>
          <p className="text-xs text-slate-500 mt-1">
            <span className="font-mono-num">{completedCourses}</span> of{' '}
            <span className="font-mono-num">{courses.length}</span> courses completed
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('projects')}
          className="text-left bg-white border border-slate-200 hover:border-indigo-300 rounded-2xl p-5 transition-colors cursor-pointer"
        >
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-semibold text-slate-500">Portfolio & Interviews</span>
            <Award className="w-4 h-4 text-blue-600" />
          </div>
          <p className="text-2xl font-extrabold text-slate-900 font-mono-num">{projects.length}</p>
          <p className="text-xs text-slate-500 mt-1">
            {interviews.length > 0
              ? `Mock avg ${avgInterview}% (${interviews.length} sessions)`
              : 'Projects & achievements'}
          </p>
        </button>
      </div>

      {/* Low-Latency AI Career Pulse + Positive Peer Progress Comparison + QR Card */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-2xl p-6 flex flex-col justify-between space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-indigo-600" />
                Instant AI Career Pulse
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Low-latency personalized next steps based on your profile
              </p>
            </div>
            <button
              type="button"
              onClick={handleFetchFastPulse}
              disabled={loadingPulse}
              className="px-3.5 py-2 text-xs font-semibold text-white bg-gradient-to-r from-blue-600 to-violet-600 hover:from-blue-700 hover:to-violet-700 rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
            >
              {loadingPulse ? 'Thinking...' : pulse ? 'Refresh Pulse' : 'Generate Pulse'}
            </button>
          </div>

          {pulseError && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700">
              {pulseError}
            </div>
          )}

          {pulse ? (
            <div className="space-y-3 flex-1">
              <p className="text-sm font-semibold text-slate-900">{pulse.headline}</p>
              <ul className="space-y-2 text-sm text-slate-600">
                {pulse.quickTips.map((tip, i) => (
                  <li key={i} className="flex items-start gap-2">
                    <span className="font-mono-num text-xs font-bold text-indigo-600 mt-0.5">0{i + 1}.</span>
                    <span>{tip}</span>
                  </li>
                ))}
              </ul>
              <p className="text-xs text-slate-500 pt-2 border-t border-slate-100">
                Priority Focus Skill: <strong className="text-slate-900">{pulse.focusSkill}</strong>
              </p>
            </div>
          ) : (
            <div className="py-6 text-sm text-slate-500 flex-1 flex flex-col justify-center">
              Click <strong>Generate Pulse</strong> to get fast, actionable recommendations tailored to your current skills and semester goals.
            </div>
          )}

          <div className="flex items-center gap-3 pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={() => onNavigate('interview')}
              className="text-xs font-semibold text-indigo-600 hover:text-indigo-800 inline-flex items-center gap-1 cursor-pointer"
            >
              <Briefcase className="w-3.5 h-3.5" /> Practice Mock Interview
            </button>
            <span className="text-slate-300" aria-hidden="true">·</span>
            <button
              type="button"
              onClick={() => onNavigate('jobs')}
              className="text-xs font-semibold text-blue-600 hover:text-blue-800 inline-flex items-center gap-1 cursor-pointer"
            >
              Explore Internships
            </button>
          </div>
        </div>

        {/* Positive Peer Learning Progress Comparison */}
        <div className="lg:col-span-4 bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                <Users className="w-4 h-4 text-blue-600" />
                Peer Progress Benchmark
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Constructive comparison against department cohort medians
              </p>
            </div>
          </div>

          <div className="space-y-4 pt-1">
            {peerBenchmarks.map((row) => {
              const ahead = row.student >= row.cohortMedian;
              return (
                <div key={row.label} className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-slate-700">{row.label}</span>
                    <span className="font-mono-num text-slate-600">
                      You <strong className="text-slate-900">{row.student}%</strong> · Peer Median{' '}
                      {row.cohortMedian}%
                    </span>
                  </div>
                  <div className="relative h-2.5 bg-slate-100 rounded-full overflow-hidden">
                    <div
                      className="absolute top-0 bottom-0 w-0.5 bg-slate-400 z-10"
                      style={{ left: `${row.cohortMedian}%` }}
                      title={`Cohort Median: ${row.cohortMedian}%`}
                    />
                    <div
                      className={`h-full rounded-full transition-all duration-300 ${
                        ahead
                          ? 'bg-gradient-to-r from-blue-600 to-violet-600'
                          : 'bg-blue-400'
                      }`}
                      style={{ width: `${row.student}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>

          <p className="text-xs text-slate-500 pt-2 border-t border-slate-100">
            Vertical marker shows cohort median. Steady weekly learning hours push every pillar above median.
          </p>
        </div>

        {/* QR Code Student Card Preview */}
        <div className="lg:col-span-3 bg-white border border-slate-200 rounded-2xl p-6 flex flex-col items-center justify-between text-center">
          <div className="w-full flex items-center justify-between">
            <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
              <QrCode className="w-4 h-4 text-violet-600" />
              QR Profile
            </h3>
            <button
              type="button"
              onClick={() => onNavigate('profile')}
              className="text-xs font-semibold text-indigo-600 hover:text-indigo-800 cursor-pointer"
            >
              Manage
            </button>
          </div>

          <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl my-3">
            <QRCodeSVG value={shareUrl} size={132} level="M" fgColor="#1e1b4b" />
          </div>

          <p className="text-xs text-slate-500">
            Scan to view {profile.fullName.split(' ')[0]}’s public digital student portfolio card.
          </p>
        </div>
      </div>
    </div>
  );
}

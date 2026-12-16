import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Compass, ExternalLink, Globe, Loader2, Map, Send, Sparkles, Trash2 } from 'lucide-react';
import { authFetch } from '../../lib/firebase.ts';
import type {
  CareerChatMessage,
  CourseItem,
  GroundedSource,
  PortfolioItem,
  SkillItem,
  StudentProfile,
} from '../../types/student.ts';

interface CareerAssistantPageProps {
  profile: StudentProfile;
  skills: SkillItem[];
  courses: CourseItem[];
  projects: PortfolioItem[];
  messages: CareerChatMessage[];
  onSaveMessage: (role: 'user' | 'assistant', content: string) => Promise<void>;
  onClearMessages: () => Promise<void>;
}

interface CareerRoadmapData {
  careerPaths: Array<{
    title: string;
    matchPercentage: number;
    whyItFits: string;
    requiredSkills: string[];
    missingSkills: string[];
  }>;
  roadmap: Array<{
    phase: string;
    timeframe: string;
    focus: string;
    milestones: string[];
  }>;
}

export function CareerAssistantPage({
  profile,
  skills,
  courses,
  projects,
  messages,
  onSaveMessage,
  onClearMessages,
}: CareerAssistantPageProps) {
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [useSearch, setUseSearch] = useState(true);
  const [chatError, setChatError] = useState<string | null>(null);
  const [lastSources, setLastSources] = useState<GroundedSource[]>([]);

  const [roadmapLoading, setRoadmapLoading] = useState(false);
  const [roadmapData, setRoadmapData] = useState<CareerRoadmapData | null>(null);
  const [roadmapError, setRoadmapError] = useState<string | null>(null);

  const threadEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    threadEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, sending]);

  const handleSend = async (e: FormEvent) => {
    e.preventDefault();
    const trimmed = input.trim();
    if (!trimmed || sending) return;

    setInput('');
    setSending(true);
    setChatError(null);

    try {
      await onSaveMessage('user', trimmed);
      const historyPayload = [
        ...messages.map((m) => ({ role: m.role, content: m.content })),
        { role: 'user', content: trimmed },
      ];

      const res = await authFetch('/api/ai/career-chat', {
        method: 'POST',
        body: JSON.stringify({
          messages: historyPayload,
          useSearchGrounding: useSearch,
          studentContext: {
            fullName: profile.fullName,
            college: profile.college,
            department: profile.department,
            semester: profile.semester,
            cgpa: profile.cgpa,
            targetRole: profile.targetRole,
            interests: profile.interests || [],
            topSkills: skills.slice(0, 10).map((s) => `${s.name} (${s.proficiency}%)`),
            projectCount: projects.length,
          },
        }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Career assistant failed to reply.');
      await onSaveMessage('assistant', data.reply);
      setLastSources(Array.isArray(data.sources) ? data.sources : []);
    } catch (err) {
      setChatError(err instanceof Error ? err.message : 'Unable to send message.');
    } finally {
      setSending(false);
    }
  };

  const handleGenerateRoadmap = async () => {
    setRoadmapLoading(true);
    setRoadmapError(null);
    try {
      const res = await authFetch('/api/ai/career-roadmap', {
        method: 'POST',
        body: JSON.stringify({
          profile,
          skills: skills.map((s) => ({ name: s.name, category: s.category, proficiency: s.proficiency })),
          courses: courses.map((c) => ({ title: c.title, status: c.status, progress: c.progress })),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to generate career roadmap.');
      setRoadmapData(data as CareerRoadmapData);
    } catch (err) {
      setRoadmapError(err instanceof Error ? err.message : 'Unable to generate roadmap.');
    } finally {
      setRoadmapLoading(false);
    }
  };

  const quickPrompts = [
    'What career paths best match my current skills and semester?',
    'What 2 portfolio projects should I build next to stand out for internships?',
    'How should I close my biggest technical skill gaps over the next 8 weeks?',
  ];

  return (
    <div className="space-y-8">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Multi-turn AI Career Chatbot */}
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-2xl flex flex-col h-[640px]">
          <div className="p-5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
                <Compass className="w-5 h-5 text-indigo-600" />
                AI Career Mentor Chat
              </h2>
              <p className="text-xs text-slate-500">
                Multi-turn career advisor grounded in your student profile
              </p>
            </div>
            <div className="flex items-center gap-3">
              <label className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={useSearch}
                  onChange={(e) => setUseSearch(e.target.checked)}
                  className="rounded accent-indigo-600"
                />
                <Globe className="w-3.5 h-3.5 text-blue-600" />
                Live Search
              </label>
              {messages.length > 0 && (
                <button
                  type="button"
                  onClick={onClearMessages}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-500 hover:text-rose-600 rounded-lg hover:bg-slate-100 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Clear
                </button>
              )}
            </div>
          </div>

          <div className="flex-1 overflow-y-auto p-5 space-y-4">
            {messages.length === 0 ? (
              <div className="h-full flex flex-col items-center justify-center text-center max-w-md mx-auto space-y-4">
                <div className="w-12 h-12 rounded-2xl bg-indigo-50 text-indigo-600 flex items-center justify-center">
                  <Sparkles className="w-6 h-6" />
                </div>
                <div>
                  <p className="text-sm font-bold text-slate-900">Ask Your Career Mentor Anything</p>
                  <p className="text-xs text-slate-500 mt-1">
                    Get tailored advice on internships, project ideas, electives, and job market trends.
                  </p>
                </div>
                <div className="w-full space-y-2">
                  {quickPrompts.map((prompt) => (
                    <button
                      key={prompt}
                      type="button"
                      onClick={() => setInput(prompt)}
                      className="w-full text-left px-3.5 py-2.5 text-xs font-medium text-slate-700 bg-slate-50 hover:bg-indigo-50 border border-slate-200 rounded-xl transition-colors cursor-pointer"
                    >
                      {prompt}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              messages.map((msg) => (
                <div
                  key={msg.id}
                  className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
                >
                  <div
                    className={`max-w-[85%] rounded-2xl px-4 py-3 text-sm leading-relaxed whitespace-pre-wrap ${
                      msg.role === 'user'
                        ? 'bg-gradient-to-r from-blue-600 to-violet-600 text-white'
                        : 'bg-slate-100 text-slate-800 border border-slate-200'
                    }`}
                  >
                    {msg.content}
                  </div>
                </div>
              ))
            )}

            {sending && (
              <div className="flex justify-start">
                <div className="px-4 py-3 rounded-2xl bg-slate-100 border border-slate-200 text-sm text-slate-500 inline-flex items-center gap-2">
                  <Loader2 className="w-4 h-4 animate-spin text-indigo-600" />
                  Thinking...
                </div>
              </div>
            )}

            {lastSources.length > 0 && (
              <div className="p-3 rounded-xl bg-blue-50 border border-blue-100 space-y-1.5">
                <p className="text-xs font-semibold text-blue-900">Grounded Web Sources</p>
                <div className="flex flex-wrap gap-3">
                  {lastSources.map((src) => (
                    <a
                      key={src.url}
                      href={src.url}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-xs text-blue-700 hover:underline"
                    >
                      {src.title || new URL(src.url).hostname}
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  ))}
                </div>
              </div>
            )}
            <div ref={threadEndRef} />
          </div>

          {chatError && (
            <div className="mx-5 mb-2 p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700">
              {chatError}
            </div>
          )}

          <form onSubmit={handleSend} className="p-4 border-t border-slate-200 flex items-center gap-2">
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask about career paths, required skills, or study roadmaps..."
              className="flex-1 px-4 py-2.5 text-sm border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
            <button
              type="submit"
              disabled={sending || !input.trim()}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-gradient-to-r from-blue-600 to-violet-600 hover:from-blue-700 hover:to-violet-700 rounded-xl transition-colors cursor-pointer disabled:opacity-50"
            >
              <Send className="w-4 h-4" />
              Send
            </button>
          </form>
        </div>

        {/* Personalized Career Path & Learning Roadmap Generator */}
        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-2xl p-6 space-y-5 h-[640px] overflow-y-auto">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                <Map className="w-5 h-5 text-violet-600" />
                Career Paths & Roadmap
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                AI-matched roles and a 4-phase personalized study plan
              </p>
            </div>
            <button
              type="button"
              onClick={handleGenerateRoadmap}
              disabled={roadmapLoading}
              className="px-3.5 py-2 text-xs font-semibold text-white bg-gradient-to-r from-blue-600 to-violet-600 hover:from-blue-700 hover:to-violet-700 rounded-xl whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
            >
              {roadmapLoading ? 'Building...' : roadmapData ? 'Regenerate' : 'Generate Roadmap'}
            </button>
          </div>

          {roadmapError && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700">
              {roadmapError}
            </div>
          )}

          {!roadmapData && !roadmapLoading && (
            <div className="py-12 text-center text-sm text-slate-500 border border-dashed border-slate-200 rounded-xl px-4">
              Click <strong>Generate Roadmap</strong> to discover top career paths based on your skills, courses, and interests, plus a concrete week-by-week plan.
            </div>
          )}

          {roadmapLoading && (
            <div className="py-12 flex flex-col items-center justify-center gap-3 text-sm text-slate-500">
              <Loader2 className="w-6 h-6 animate-spin text-indigo-600" />
              Mapping your skills and building a personalized roadmap...
            </div>
          )}

          {roadmapData && (
            <div className="space-y-6">
              <div className="space-y-3">
                <h4 className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
                  Recommended Career Paths
                </h4>
                {roadmapData.careerPaths.map((path, idx) => (
                  <div key={idx} className="p-4 rounded-xl border border-slate-200 bg-slate-50 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-bold text-slate-900">{path.title}</span>
                      <span className="text-xs font-mono-num font-bold text-indigo-600">
                        {path.matchPercentage}% match
                      </span>
                    </div>
                    <p className="text-xs text-slate-600">{path.whyItFits}</p>
                    <p className="text-xs text-slate-500">
                      <strong className="text-slate-700">Required:</strong> {path.requiredSkills.join(' · ')}
                    </p>
                    {path.missingSkills.length > 0 && (
                      <p className="text-xs text-amber-700">
                        <strong>Build Next:</strong> {path.missingSkills.join(' · ')}
                      </p>
                    )}
                  </div>
                ))}
              </div>

              <div className="space-y-3">
                <h4 className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
                  Personalized Learning Roadmap
                </h4>
                {roadmapData.roadmap.map((step, idx) => (
                  <div key={idx} className="p-4 rounded-xl border border-slate-200 space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-bold text-indigo-600">{step.phase}</span>
                      <span className="font-mono-num text-slate-500">{step.timeframe}</span>
                    </div>
                    <p className="text-sm font-semibold text-slate-900">{step.focus}</p>
                    <ul className="list-disc pl-4 space-y-1 text-xs text-slate-600">
                      {step.milestones.map((m, mIdx) => (
                        <li key={mIdx}>{m}</li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

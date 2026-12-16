import { useState, type FormEvent } from 'react';
import { CheckCircle2, HelpCircle, Loader2, MessageSquareCode, Play, Trash2 } from 'lucide-react';
import { authFetch } from '../../lib/firebase.ts';
import { ConfirmDialog } from '../ConfirmDialog.tsx';
import type { InterviewSession, SkillItem, StudentProfile } from '../../types/student.ts';

interface MockInterviewPageProps {
  profile: StudentProfile;
  skills: SkillItem[];
  interviews: InterviewSession[];
  onSaveInterview: (session: Omit<InterviewSession, 'id' | 'ownerId' | 'createdAt'>) => Promise<void>;
  onDeleteInterview: (id: string) => Promise<void>;
}

interface GeneratedQuestion {
  question: string;
  focusArea: string;
  expectedKeyPoints: string[];
}

interface EvaluationResult {
  score: number;
  clarityScore: number;
  depthScore: number;
  feedback: string;
  strengths: string[];
  improvements: string;
  sampleStrongOutline: string;
}

const DOMAINS = [
  'Technical Software Engineering',
  'Behavioral & HR',
  'Data Structures & Algorithms',
  'System Design',
  'Data Science & AI',
];

export function MockInterviewPage({
  profile,
  skills,
  interviews,
  onSaveInterview,
  onDeleteInterview,
}: MockInterviewPageProps) {
  const [domain, setDomain] = useState(DOMAINS[0]);
  const [difficulty, setDifficulty] = useState<'Beginner' | 'Intermediate' | 'Advanced'>('Intermediate');
  const [activeQuestion, setActiveQuestion] = useState<GeneratedQuestion | null>(null);
  const [answer, setAnswer] = useState('');
  const [hint, setHint] = useState<string | null>(null);
  const [evaluation, setEvaluation] = useState<EvaluationResult | null>(null);

  const [loadingQuestion, setLoadingQuestion] = useState(false);
  const [loadingHint, setLoadingHint] = useState(false);
  const [evaluating, setEvaluating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<InterviewSession | null>(null);

  const handleStartQuestion = async () => {
    setLoadingQuestion(true);
    setError(null);
    setHint(null);
    setEvaluation(null);
    setAnswer('');
    try {
      const res = await authFetch('/api/ai/interview/question', {
        method: 'POST',
        body: JSON.stringify({
          domain,
          difficulty,
          profile,
          skills,
          previousQuestions: interviews.slice(0, 5).map((i) => i.question),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not generate question.');
      setActiveQuestion(data as GeneratedQuestion);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to start interview question.');
    } finally {
      setLoadingQuestion(false);
    }
  };

  const handleGetHint = async () => {
    if (!activeQuestion) return;
    setLoadingHint(true);
    try {
      const res = await authFetch('/api/ai/interview/hint', {
        method: 'POST',
        body: JSON.stringify({ domain, question: activeQuestion.question }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not load hint.');
      setHint(data.hint || '');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load quick hint.');
    } finally {
      setLoadingHint(false);
    }
  };

  const handleSubmitAnswer = async (e: FormEvent) => {
    e.preventDefault();
    if (!activeQuestion || !answer.trim()) return;
    setEvaluating(true);
    setError(null);
    try {
      const res = await authFetch('/api/ai/interview/evaluate', {
        method: 'POST',
        body: JSON.stringify({
          domain,
          question: activeQuestion.question,
          answer: answer.trim(),
          targetRole: profile.targetRole,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Evaluation failed.');
      const evalData = data as EvaluationResult;
      setEvaluation(evalData);
      await onSaveInterview({
        domain,
        question: activeQuestion.question,
        answer: answer.trim(),
        score: evalData.score,
        feedback: evalData.feedback,
        improvements: evalData.improvements,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to evaluate answer.');
    } finally {
      setEvaluating(false);
    }
  };

  return (
    <div className="space-y-8">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Active Interview Simulator */}
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-2xl p-6 space-y-5">
          <div>
            <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
              <MessageSquareCode className="w-5 h-5 text-indigo-600" />
              AI Mock Interview Studio
            </h2>
            <p className="text-sm text-slate-500">
              Practice domain-specific technical and HR questions with instant AI evaluation.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
            <div className="sm:col-span-6">
              <label className="block text-xs font-semibold text-slate-600 mb-1">Interview Domain</label>
              <select
                value={domain}
                onChange={(e) => setDomain(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
              >
                {DOMAINS.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
            </div>
            <div className="sm:col-span-3">
              <label className="block text-xs font-semibold text-slate-600 mb-1">Difficulty</label>
              <select
                value={difficulty}
                onChange={(e) => setDifficulty(e.target.value as 'Beginner' | 'Intermediate' | 'Advanced')}
                className="w-full px-3 py-2.5 text-sm border border-slate-200 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
              >
                <option value="Beginner">Beginner</option>
                <option value="Intermediate">Intermediate</option>
                <option value="Advanced">Advanced</option>
              </select>
            </div>
            <div className="sm:col-span-3">
              <button
                type="button"
                onClick={handleStartQuestion}
                disabled={loadingQuestion}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-gradient-to-r from-blue-600 to-violet-600 hover:from-blue-700 hover:to-violet-700 rounded-xl cursor-pointer disabled:opacity-60"
              >
                {loadingQuestion ? <Loader2 className="w-4 h-4 animate-spin" /> : <Play className="w-4 h-4" />}
                {activeQuestion ? 'Next Q' : 'Ask Question'}
              </button>
            </div>
          </div>

          {error && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700">{error}</div>
          )}

          {activeQuestion ? (
            <div className="space-y-4 pt-2">
              <div className="p-5 rounded-2xl bg-slate-50 border border-slate-200 space-y-2">
                <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
                  <span className="font-semibold text-indigo-600">{domain} · {activeQuestion.focusArea}</span>
                  <button
                    type="button"
                    onClick={handleGetHint}
                    disabled={loadingHint}
                    className="inline-flex items-center gap-1 font-semibold text-slate-600 hover:text-indigo-600 cursor-pointer"
                  >
                    <HelpCircle className="w-3.5 h-3.5" />
                    {loadingHint ? 'Loading hint...' : 'Quick Hint'}
                  </button>
                </div>
                <p className="text-base font-bold text-slate-900 leading-snug">{activeQuestion.question}</p>
                {hint && (
                  <p className="text-xs text-indigo-800 bg-indigo-50 border border-indigo-100 rounded-xl p-3 mt-2">
                    <strong>Hint:</strong> {hint}
                  </p>
                )}
              </div>

              <form onSubmit={handleSubmitAnswer} className="space-y-3">
                <label className="block text-xs font-semibold text-slate-600">Your Answer</label>
                <textarea
                  rows={5}
                  required
                  value={answer}
                  onChange={(e) => setAnswer(e.target.value)}
                  placeholder="Write your response clearly. For behavioral questions, use Situation-Task-Action-Result; for technical questions, explain trade-offs and complexity..."
                  className="w-full px-4 py-3 text-sm border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
                <button
                  type="submit"
                  disabled={evaluating || !answer.trim()}
                  className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-gradient-to-r from-blue-600 to-violet-600 hover:from-blue-700 hover:to-violet-700 rounded-xl cursor-pointer disabled:opacity-50"
                >
                  {evaluating ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />}
                  {evaluating ? 'Analyzing Answer...' : 'Submit & Evaluate'}
                </button>
              </form>

              {evaluation && (
                <div className="p-5 rounded-2xl bg-slate-50 border border-indigo-200 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-4 pb-3 border-b border-slate-200">
                    <h4 className="text-sm font-bold text-slate-900">AI Interview Feedback</h4>
                    <div className="flex items-center gap-4 text-xs font-mono-num">
                      <span>
                        Overall: <strong className="text-indigo-600 text-sm">{evaluation.score}/100</strong>
                      </span>
                      <span>Clarity: {evaluation.clarityScore}%</span>
                      <span>Depth: {evaluation.depthScore}%</span>
                    </div>
                  </div>

                  <p className="text-sm text-slate-700 leading-relaxed">{evaluation.feedback}</p>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                    <div>
                      <p className="font-semibold text-emerald-700 mb-1">What Worked Well</p>
                      <ul className="list-disc pl-4 space-y-1 text-slate-600">
                        {evaluation.strengths.map((s, idx) => (
                          <li key={idx}>{s}</li>
                        ))}
                      </ul>
                    </div>
                    <div>
                      <p className="font-semibold text-amber-700 mb-1">How to Improve</p>
                      <p className="text-slate-600 leading-relaxed">{evaluation.improvements}</p>
                    </div>
                  </div>

                  <div className="pt-3 border-t border-slate-200 text-xs text-slate-600">
                    <p className="font-semibold text-slate-800 mb-1">Strong Answer Outline</p>
                    <p className="leading-relaxed">{evaluation.sampleStrongOutline}</p>
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div className="py-14 text-center text-sm text-slate-500 border border-dashed border-slate-200 rounded-xl">
              Choose an interview domain and click <strong>Ask Question</strong> to begin your mock session.
            </div>
          )}
        </div>

        {/* Saved Interview History */}
        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-2xl p-6 space-y-4 h-fit">
          <div className="flex items-center justify-between">
            <h3 className="text-base font-bold text-slate-900">Saved Interview History</h3>
            <span className="text-xs font-mono-num text-slate-500">{interviews.length} sessions</span>
          </div>

          {interviews.length === 0 ? (
            <div className="py-10 text-center text-sm text-slate-500 border border-dashed border-slate-200 rounded-xl">
              Completed mock interview evaluations will appear here so you can track improvement over time.
            </div>
          ) : (
            <div className="space-y-3 max-h-[540px] overflow-y-auto pr-1">
              {interviews.map((item) => (
                <div key={item.id} className="p-4 rounded-xl border border-slate-200 space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-xs font-semibold text-indigo-600">{item.domain}</p>
                      <p className="text-sm font-bold text-slate-900 mt-0.5">{item.question}</p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="text-sm font-mono-num font-bold text-slate-900">{item.score}%</span>
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(item)}
                        className="p-1 text-slate-400 hover:text-rose-600 cursor-pointer"
                        aria-label="Delete interview session"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                  <p className="text-xs text-slate-600 line-clamp-3">{item.feedback}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete Interview Session?"
        description="Remove this mock interview record from your saved history?"
        confirmLabel="Delete"
        danger
        onCancel={() => setDeleteTarget(null)}
        onConfirm={async () => {
          if (!deleteTarget) return;
          await onDeleteInterview(deleteTarget.id);
          setDeleteTarget(null);
        }}
      />
    </div>
  );
}

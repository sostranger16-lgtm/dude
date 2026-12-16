import { useEffect, useState } from 'react';
import { ArrowLeft, Award, BookOpen, GraduationCap, Target } from 'lucide-react';
import { getPublicStudentCard } from '../lib/firestoreService.ts';
import type { PublicStudentCard } from '../types/student.ts';

interface PublicCardViewProps {
  uid: string;
  onExit: () => void;
}

export function PublicCardView({ uid, onExit }: PublicCardViewProps) {
  const [card, setCard] = useState<PublicStudentCard | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    getPublicStudentCard(uid)
      .then((res) => {
        if (!active) return;
        setCard(res);
        setLoading(false);
      })
      .catch(() => {
        if (!active) return;
        setError('Unable to load this student card right now.');
        setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [uid]);

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center p-6">
      <div className="max-w-xl w-full">
        <button
          type="button"
          onClick={onExit}
          className="inline-flex items-center gap-2 text-sm font-medium text-slate-600 hover:text-slate-900 mb-5 cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to Smart Student Profile Dashboard
        </button>

        {loading ? (
          <div className="bg-white border border-slate-200 rounded-2xl p-8 animate-pulse space-y-4">
            <div className="h-24 bg-slate-100 rounded-xl" />
            <div className="h-6 bg-slate-100 rounded w-1/2" />
            <div className="h-4 bg-slate-100 rounded w-3/4" />
          </div>
        ) : error || !card ? (
          <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center">
            <h2 className="text-lg font-bold text-slate-900 mb-2">Student Card Not Found</h2>
            <p className="text-sm text-slate-600 mb-6">
              {error || 'This digital student identity card is unavailable or has not been published yet.'}
            </p>
            <button
              type="button"
              onClick={onExit}
              className="px-5 py-2.5 rounded-xl text-sm font-semibold text-white bg-gradient-to-r from-blue-600 to-violet-600 cursor-pointer"
            >
              Open Dashboard
            </button>
          </div>
        ) : (
          <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-sm">
            <div className="bg-gradient-to-r from-blue-600 via-indigo-600 to-violet-600 p-7 text-white">
              <p className="text-xs font-medium text-blue-100 mb-1">Verified Student Digital Identity</p>
              <h1 className="text-2xl font-extrabold tracking-tight mb-1">{card.fullName}</h1>
              <p className="text-sm text-blue-100">
                {card.degree || 'Undergraduate'} · {card.department || 'Engineering'} · Semester{' '}
                <span className="font-mono-num">{card.semester}</span>
              </p>
              {card.college && <p className="text-xs text-blue-200 mt-1">{card.college}</p>}
            </div>

            <div className="p-7 space-y-6">
              {card.targetRole && (
                <div className="flex items-center gap-2.5 text-sm text-slate-700">
                  <Target className="w-4 h-4 text-indigo-600 shrink-0" />
                  <span>
                    Target Role: <strong className="font-semibold text-slate-900">{card.targetRole}</strong>
                  </span>
                </div>
              )}

              {card.bio && <p className="text-sm text-slate-600 leading-relaxed">{card.bio}</p>}

              <div className="grid grid-cols-3 gap-4 py-4 border-y border-slate-100 text-center">
                <div>
                  <p className="text-xs text-slate-500 mb-1">Readiness</p>
                  <p className="text-xl font-bold text-indigo-600 font-mono-num">{card.readinessScore}%</p>
                </div>
                <div>
                  <p className="text-xs text-slate-500 mb-1">Projects</p>
                  <p className="text-xl font-bold text-slate-900 font-mono-num">{card.projectCount}</p>
                </div>
                <div>
                  <p className="text-xs text-slate-500 mb-1">Courses</p>
                  <p className="text-xl font-bold text-slate-900 font-mono-num">{card.courseCount}</p>
                </div>
              </div>

              {card.topSkills && card.topSkills.length > 0 && (
                <div>
                  <h2 className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-2.5">
                    Core Verified Skills
                  </h2>
                  <p className="text-sm text-slate-800 leading-relaxed">
                    {card.topSkills.join(' · ')}
                  </p>
                </div>
              )}

              <div className="flex items-center justify-between text-xs text-slate-400 pt-2">
                <span className="inline-flex items-center gap-1.5">
                  <GraduationCap className="w-3.5 h-3.5" /> Public Portfolio Card
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <BookOpen className="w-3.5 h-3.5" /> <Award className="w-3.5 h-3.5" /> No PII Exposed
                </span>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

import { useState } from 'react';
import { Briefcase, ExternalLink, Globe, Loader2, Search } from 'lucide-react';
import { authFetch } from '../../lib/firebase.ts';
import type { GroundedSource, SkillItem, StudentProfile } from '../../types/student.ts';

interface OpportunitiesPageProps {
  profile: StudentProfile;
  skills: SkillItem[];
}

export function OpportunitiesPage({ profile, skills }: OpportunitiesPageProps) {
  const [locationPref, setLocationPref] = useState(profile.location || 'Remote / Hybrid');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [markdown, setMarkdown] = useState<string>('');
  const [sources, setSources] = useState<GroundedSource[]>([]);

  const handleFindOpportunities = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await authFetch('/api/ai/opportunities', {
        method: 'POST',
        body: JSON.stringify({
          profile,
          skills: skills.map((s) => ({ name: s.name, proficiency: s.proficiency })),
          locationPreference: locationPref,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to fetch grounded opportunities.');
      setMarkdown(data.recommendationsMarkdown || '');
      setSources(Array.isArray(data.sources) ? data.sources : []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to search internships & jobs.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-8">
      <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-5">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
              <Briefcase className="w-5 h-5 text-blue-600" />
              Internship & Job Recommendations
            </h2>
            <p className="text-sm text-slate-500">
              Live Google Search grounded role matching tailored to your skills, identifying missing skills and readiness steps.
            </p>
          </div>
          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-blue-700 bg-blue-50 px-3 py-1.5 rounded-lg shrink-0">
            <Globe className="w-3.5 h-3.5" />
            Google Search Grounded
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-end">
          <div className="md:col-span-4">
            <label className="block text-xs font-semibold text-slate-600 mb-1">Target Role</label>
            <input
              type="text"
              readOnly
              value={profile.targetRole || 'Software Engineering Intern'}
              className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-xl bg-slate-50 text-slate-700"
            />
          </div>
          <div className="md:col-span-5">
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              Preferred Location / Work Mode
            </label>
            <input
              type="text"
              value={locationPref}
              onChange={(e) => setLocationPref(e.target.value)}
              placeholder="e.g., San Francisco, Remote, Bengaluru"
              className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>
          <div className="md:col-span-3">
            <button
              type="button"
              onClick={handleFindOpportunities}
              disabled={loading}
              className="w-full inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-gradient-to-r from-blue-600 to-violet-600 hover:from-blue-700 hover:to-violet-700 rounded-xl cursor-pointer disabled:opacity-60"
            >
              {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Search className="w-4 h-4" />}
              {loading ? 'Searching Live Roles...' : 'Find Matching Roles'}
            </button>
          </div>
        </div>

        <div className="text-xs text-slate-500">
          Matching against{' '}
          <strong className="text-slate-800">{skills.length} tracked skill(s)</strong>
          {skills.length > 0
            ? `: ${skills
                .slice(0, 6)
                .map((s) => s.name)
                .join(' · ')}`
            : ' — add skills in Skills Overview for sharper role matching.'}
        </div>
      </div>

      {error && (
        <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-sm text-rose-700">{error}</div>
      )}

      {!markdown && !loading && (
        <div className="bg-white border border-dashed border-slate-200 rounded-2xl p-12 text-center space-y-2">
          <p className="text-base font-bold text-slate-900">Discover Live Internships & Career Opportunities</p>
          <p className="text-sm text-slate-500 max-w-xl mx-auto">
            Click <strong>Find Matching Roles</strong> to run a live search grounded in current 2026 hiring programs, missing skill gaps, and preparation checklists.
          </p>
        </div>
      )}

      {loading && (
        <div className="bg-white border border-slate-200 rounded-2xl p-12 flex flex-col items-center justify-center gap-3 text-sm text-slate-600">
          <Loader2 className="w-7 h-7 animate-spin text-indigo-600" />
          Searching live internship programs and comparing skill requirements...
        </div>
      )}

      {markdown && !loading && (
        <div className="space-y-6">
          <div className="bg-white border border-slate-200 rounded-2xl p-6">
            <h3 className="text-base font-bold text-slate-900 mb-4">Matched Roles & Readiness Analysis</h3>
            <div className="prose prose-sm max-w-none text-slate-700 whitespace-pre-wrap leading-relaxed">
              {markdown}
            </div>
          </div>

          {sources.length > 0 && (
            <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-3">
              <h4 className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
                Live Search Citations & Career Sources
              </h4>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {sources.map((src) => (
                  <a
                    key={src.url}
                    href={src.url}
                    target="_blank"
                    rel="noreferrer"
                    className="flex items-center justify-between gap-2 p-3 rounded-xl border border-slate-200 hover:border-indigo-300 bg-slate-50 text-xs font-medium text-blue-700"
                  >
                    <span className="truncate">{src.title || src.url}</span>
                    <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                  </a>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

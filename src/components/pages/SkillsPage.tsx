import { useState, type FormEvent } from 'react';
import { BarChart3, Edit3, Plus, Sparkles, Trash2 } from 'lucide-react';
import { authFetch } from '../../lib/firebase.ts';
import { ConfirmDialog } from '../ConfirmDialog.tsx';
import type { SkillItem, StudentProfile } from '../../types/student.ts';

interface SkillsPageProps {
  profile: StudentProfile;
  skills: SkillItem[];
  onAddSkill: (skill: Omit<SkillItem, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>) => Promise<void>;
  onUpdateSkill: (id: string, updates: Partial<SkillItem>) => Promise<void>;
  onDeleteSkill: (id: string) => Promise<void>;
}

interface SkillAnalysisReport {
  overallAssessment: string;
  topStrengths: string[];
  improvementAreas: string[];
  recommendedNewSkills: Array<{ name: string; category: 'technical' | 'soft'; reason: string }>;
  weeklyActionPlan: string[];
}

export function SkillsPage({
  profile,
  skills,
  onAddSkill,
  onUpdateSkill,
  onDeleteSkill,
}: SkillsPageProps) {
  const [filter, setFilter] = useState<'all' | 'technical' | 'soft'>('all');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [category, setCategory] = useState<'technical' | 'soft'>('technical');
  const [proficiency, setProficiency] = useState(75);
  const [targetProficiency, setTargetProficiency] = useState(90);
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<SkillItem | null>(null);

  const [analyzing, setAnalyzing] = useState(false);
  const [analysis, setAnalysis] = useState<SkillAnalysisReport | null>(null);
  const [analysisError, setAnalysisError] = useState<string | null>(null);

  const filteredSkills = skills.filter((s) => (filter === 'all' ? true : s.category === filter));
  const techSkills = skills.filter((s) => s.category === 'technical');
  const softSkills = skills.filter((s) => s.category === 'soft');
  const techAvg = techSkills.length
    ? Math.round(techSkills.reduce((a, b) => a + b.proficiency, 0) / techSkills.length)
    : 0;
  const softAvg = softSkills.length
    ? Math.round(softSkills.reduce((a, b) => a + b.proficiency, 0) / softSkills.length)
    : 0;

  const strengths = [...skills].sort((a, b) => b.proficiency - a.proficiency).slice(0, 3);
  const improvements = [...skills]
    .sort((a, b) => (b.targetProficiency - b.proficiency) - (a.targetProficiency - a.proficiency))
    .slice(0, 3);

  const resetForm = () => {
    setEditingId(null);
    setName('');
    setCategory('technical');
    setProficiency(75);
    setTargetProficiency(90);
    setNotes('');
    setFormError(null);
  };

  const startEdit = (skill: SkillItem) => {
    setEditingId(skill.id);
    setName(skill.name);
    setCategory(skill.category);
    setProficiency(skill.proficiency);
    setTargetProficiency(skill.targetProficiency);
    setNotes(skill.notes || '');
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setFormError('Skill name is required.');
      return;
    }
    setSaving(true);
    setFormError(null);
    try {
      if (editingId) {
        await onUpdateSkill(editingId, {
          name: name.trim(),
          category,
          proficiency,
          targetProficiency,
          notes: notes.trim(),
        });
      } else {
        await onAddSkill({
          name: name.trim(),
          category,
          proficiency,
          targetProficiency,
          notes: notes.trim(),
        });
      }
      resetForm();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Failed to save skill.');
    } finally {
      setSaving(false);
    }
  };

  const handleAnalyzeSkills = async () => {
    setAnalyzing(true);
    setAnalysisError(null);
    try {
      const res = await authFetch('/api/ai/skill-analyzer', {
        method: 'POST',
        body: JSON.stringify({ profile, skills }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Skill analysis failed.');
      setAnalysis(data as SkillAnalysisReport);
    } catch (err) {
      setAnalysisError(err instanceof Error ? err.message : 'Unable to run AI Skill Analyzer.');
    } finally {
      setAnalyzing(false);
    }
  };

  return (
    <div className="space-y-8">
      {/* Top Category Comparison & AI Trigger */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-4 bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
          <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
            <BarChart3 className="w-4 h-4 text-blue-600" />
            Category Balance
          </h3>
          <div className="space-y-4">
            <div>
              <div className="flex justify-between text-xs mb-1.5">
                <span className="font-medium text-slate-700">Technical Skills ({techSkills.length})</span>
                <span className="font-mono-num font-bold text-blue-600">{techAvg}%</span>
              </div>
              <div className="h-3 bg-slate-100 rounded-full overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-blue-600 to-indigo-600 rounded-full"
                  style={{ width: `${techAvg}%` }}
                />
              </div>
            </div>
            <div>
              <div className="flex justify-between text-xs mb-1.5">
                <span className="font-medium text-slate-700">Soft Skills ({softSkills.length})</span>
                <span className="font-mono-num font-bold text-violet-600">{softAvg}%</span>
              </div>
              <div className="h-3 bg-slate-100 rounded-full overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-indigo-500 to-violet-600 rounded-full"
                  style={{ width: `${softAvg}%` }}
                />
              </div>
            </div>
          </div>
        </div>

        <div className="lg:col-span-4 bg-white border border-slate-200 rounded-2xl p-6 space-y-3">
          <h3 className="text-base font-bold text-slate-900">Top Strengths vs. Growth Areas</h3>
          <div className="grid grid-cols-2 gap-4 text-xs">
            <div>
              <p className="font-semibold text-emerald-700 mb-1.5">Strongest</p>
              {strengths.length > 0 ? (
                <ul className="space-y-1 text-slate-700">
                  {strengths.map((s) => (
                    <li key={s.id} className="truncate">
                      {s.name} (<span className="font-mono-num">{s.proficiency}%</span>)
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-slate-400">No skills yet</p>
              )}
            </div>
            <div>
              <p className="font-semibold text-amber-700 mb-1.5">Biggest Gaps</p>
              {improvements.length > 0 ? (
                <ul className="space-y-1 text-slate-700">
                  {improvements.map((s) => (
                    <li key={s.id} className="truncate">
                      {s.name} (<span className="font-mono-num">+{Math.max(0, s.targetProficiency - s.proficiency)}%</span>)
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-slate-400">No skills yet</p>
              )}
            </div>
          </div>
        </div>

        <div className="lg:col-span-4 bg-gradient-to-br from-blue-600 to-violet-700 rounded-2xl p-6 text-white flex flex-col justify-between">
          <div>
            <h3 className="text-base font-bold flex items-center gap-2">
              <Sparkles className="w-4 h-4" />
              AI Skill Analyzer
            </h3>
            <p className="text-xs text-blue-100 mt-1">
              Evaluate your skill matrix against {profile.targetRole || 'your target role'} and discover missing competencies.
            </p>
          </div>
          <button
            type="button"
            onClick={handleAnalyzeSkills}
            disabled={analyzing}
            className="mt-4 w-full px-4 py-2.5 text-sm font-semibold text-indigo-950 bg-white hover:bg-blue-50 rounded-xl transition-colors cursor-pointer disabled:opacity-60"
          >
            {analyzing ? 'Analyzing Skill Matrix...' : 'Run AI Skill Analyzer'}
          </button>
        </div>
      </div>

      {analysisError && (
        <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-sm text-rose-700">
          {analysisError}
        </div>
      )}

      {analysis && (
        <div className="bg-white border border-indigo-200 rounded-2xl p-6 space-y-5">
          <div className="flex items-center justify-between">
            <h3 className="text-lg font-bold text-slate-900">AI Skill Analyzer Report</h3>
            <button
              type="button"
              onClick={() => setAnalysis(null)}
              className="text-xs font-medium text-slate-500 hover:text-slate-800 cursor-pointer"
            >
              Dismiss
            </button>
          </div>
          <p className="text-sm text-slate-700 leading-relaxed">{analysis.overallAssessment}</p>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div>
              <h4 className="text-xs font-semibold text-emerald-700 uppercase tracking-wider mb-2">
                Verified Strengths
              </h4>
              <ul className="space-y-1.5 text-sm text-slate-700 list-disc pl-5">
                {analysis.topStrengths.map((item, idx) => (
                  <li key={idx}>{item}</li>
                ))}
              </ul>
            </div>
            <div>
              <h4 className="text-xs font-semibold text-amber-700 uppercase tracking-wider mb-2">
                Areas for Improvement
              </h4>
              <ul className="space-y-1.5 text-sm text-slate-700 list-disc pl-5">
                {analysis.improvementAreas.map((item, idx) => (
                  <li key={idx}>{item}</li>
                ))}
              </ul>
            </div>
          </div>

          {analysis.recommendedNewSkills && analysis.recommendedNewSkills.length > 0 && (
            <div className="pt-4 border-t border-slate-100">
              <h4 className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-3">
                Recommended Skills to Add
              </h4>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                {analysis.recommendedNewSkills.map((rec, idx) => (
                  <div key={idx} className="p-3.5 rounded-xl border border-slate-200 bg-slate-50 flex flex-col justify-between gap-2">
                    <div>
                      <p className="text-sm font-bold text-slate-900">{rec.name}</p>
                      <p className="text-xs text-slate-500 capitalize mb-1">{rec.category}</p>
                      <p className="text-xs text-slate-600">{rec.reason}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        onAddSkill({
                          name: rec.name,
                          category: rec.category,
                          proficiency: 25,
                          targetProficiency: 85,
                          notes: rec.reason.slice(0, 280),
                        })
                      }
                      className="text-xs font-semibold text-indigo-600 hover:text-indigo-800 text-left cursor-pointer"
                    >
                      + Add to Tracker
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Main Skills List + Add/Edit Form */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-8 bg-white border border-slate-200 rounded-2xl p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <h2 className="text-lg font-bold text-slate-900">Skills Progress Matrix</h2>
            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-xl">
              {(['all', 'technical', 'soft'] as const).map((tab) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setFilter(tab)}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors capitalize cursor-pointer ${
                    filter === tab ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {tab}
                </button>
              ))}
            </div>
          </div>

          {filteredSkills.length === 0 ? (
            <div className="py-12 text-center text-sm text-slate-500 border border-dashed border-slate-200 rounded-xl">
              No skills recorded in this category yet. Add your first skill using the form.
            </div>
          ) : (
            <div className="space-y-4">
              {filteredSkills.map((skill) => (
                <div key={skill.id} className="p-4 rounded-xl border border-slate-200 hover:border-indigo-200 transition-colors">
                  <div className="flex items-start justify-between gap-3 mb-2">
                    <div>
                      <h4 className="text-sm font-bold text-slate-900">{skill.name}</h4>
                      <p className="text-xs text-slate-500 capitalize">
                        {skill.category} Skill{skill.notes ? ` · ${skill.notes}` : ''}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="text-xs font-mono-num font-bold text-indigo-600">
                        {skill.proficiency}% / {skill.targetProficiency}%
                      </span>
                      <button
                        type="button"
                        onClick={() => startEdit(skill)}
                        className="p-1 text-slate-400 hover:text-indigo-600 cursor-pointer"
                        aria-label={`Edit ${skill.name}`}
                      >
                        <Edit3 className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(skill)}
                        className="p-1 text-slate-400 hover:text-rose-600 cursor-pointer"
                        aria-label={`Delete ${skill.name}`}
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                  <div className="relative h-2.5 bg-slate-100 rounded-full overflow-hidden">
                    <div
                      className="absolute top-0 bottom-0 w-0.5 bg-slate-400 z-10"
                      style={{ left: `${skill.targetProficiency}%` }}
                      title={`Target: ${skill.targetProficiency}%`}
                    />
                    <div
                      className={`h-full rounded-full ${
                        skill.category === 'technical'
                          ? 'bg-gradient-to-r from-blue-600 to-indigo-600'
                          : 'bg-gradient-to-r from-indigo-500 to-violet-600'
                      }`}
                      style={{ width: `${skill.proficiency}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <form
          onSubmit={handleSubmit}
          className="lg:col-span-4 bg-white border border-slate-200 rounded-2xl p-6 space-y-4 h-fit"
        >
          <h3 className="text-base font-bold text-slate-900">
            {editingId ? 'Update Skill' : 'Add New Skill'}
          </h3>

          {formError && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700">
              {formError}
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Skill Name *</label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g., TypeScript, Public Speaking"
              className="w-full px-3.5 py-2 text-sm border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Category</label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value as 'technical' | 'soft')}
              className="w-full px-3.5 py-2 text-sm border border-slate-200 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
            >
              <option value="technical">Technical Skill</option>
              <option value="soft">Soft Skill</option>
            </select>
          </div>

          <div>
            <div className="flex justify-between text-xs font-semibold text-slate-600 mb-1">
              <span>Current Proficiency</span>
              <span className="font-mono-num text-indigo-600">{proficiency}%</span>
            </div>
            <input
              type="range"
              min={0}
              max={100}
              value={proficiency}
              onChange={(e) => setProficiency(Number(e.target.value))}
              className="w-full accent-indigo-600"
            />
          </div>

          <div>
            <div className="flex justify-between text-xs font-semibold text-slate-600 mb-1">
              <span>Target Proficiency</span>
              <span className="font-mono-num text-violet-600">{targetProficiency}%</span>
            </div>
            <input
              type="range"
              min={0}
              max={100}
              value={targetProficiency}
              onChange={(e) => setTargetProficiency(Number(e.target.value))}
              className="w-full accent-violet-600"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Evidence / Notes</label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="e.g., Built 3 full-stack apps"
              className="w-full px-3.5 py-2 text-sm border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>

          <div className="flex items-center gap-2 pt-2">
            <button
              type="submit"
              disabled={saving}
              className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-gradient-to-r from-blue-600 to-violet-600 hover:from-blue-700 hover:to-violet-700 rounded-xl cursor-pointer disabled:opacity-60"
            >
              <Plus className="w-4 h-4" />
              {saving ? 'Saving...' : editingId ? 'Save Changes' : 'Add Skill'}
            </button>
            {editingId && (
              <button
                type="button"
                onClick={resetForm}
                className="px-4 py-2.5 text-sm font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl cursor-pointer"
              >
                Cancel
              </button>
            )}
          </div>
        </form>
      </div>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete Skill?"
        description={`Remove "${deleteTarget?.name}" from your skill profile?`}
        confirmLabel="Delete"
        danger
        onCancel={() => setDeleteTarget(null)}
        onConfirm={async () => {
          if (!deleteTarget) return;
          await onDeleteSkill(deleteTarget.id);
          setDeleteTarget(null);
        }}
      />
    </div>
  );
}

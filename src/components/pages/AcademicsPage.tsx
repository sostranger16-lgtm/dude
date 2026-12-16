import { useState, type FormEvent } from 'react';
import { BookMarked, Edit3, GraduationCap, Plus, Trash2 } from 'lucide-react';
import { ConfirmDialog } from '../ConfirmDialog.tsx';
import { DocumentAnalyzerPanel } from '../DocumentAnalyzerPanel.tsx';
import type { AcademicRecord, StudentProfile } from '../../types/student.ts';

interface AcademicsPageProps {
  profile: StudentProfile;
  academics: AcademicRecord[];
  onAddAcademic: (record: Omit<AcademicRecord, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>) => Promise<void>;
  onUpdateAcademic: (id: string, updates: Partial<AcademicRecord>) => Promise<void>;
  onDeleteAcademic: (id: string) => Promise<void>;
  onAddExtractedSkills: (names: string[]) => Promise<void>;
}

export function AcademicsPage({
  profile,
  academics,
  onAddAcademic,
  onUpdateAcademic,
  onDeleteAcademic,
  onAddExtractedSkills,
}: AcademicsPageProps) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [semesterLabel, setSemesterLabel] = useState('');
  const [semesterNumber, setSemesterNumber] = useState(1);
  const [gpa, setGpa] = useState(8.5);
  const [credits, setCredits] = useState(22);
  const [highlights, setHighlights] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<AcademicRecord | null>(null);
  const [skillAddedNotice, setSkillAddedNotice] = useState<string | null>(null);

  const totalCredits = academics.reduce((sum, a) => sum + (a.credits || 0), 0);
  const computedAvgGpa =
    academics.length > 0
      ? academics.reduce((sum, a) => sum + a.gpa, 0) / academics.length
      : profile.cgpa || 0;

  const resetForm = () => {
    setEditingId(null);
    setSemesterLabel('');
    setSemesterNumber(academics.length + 1);
    setGpa(8.5);
    setCredits(22);
    setHighlights('');
    setError(null);
  };

  const startEdit = (rec: AcademicRecord) => {
    setEditingId(rec.id);
    setSemesterLabel(rec.semesterLabel);
    setSemesterNumber(rec.semesterNumber);
    setGpa(rec.gpa);
    setCredits(rec.credits);
    setHighlights(rec.highlights || '');
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!semesterLabel.trim()) {
      setError('Semester label is required (e.g., Sem 6).');
      return;
    }
    if (gpa < 0 || gpa > 10) {
      setError('GPA must be between 0 and 10.');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      if (editingId) {
        await onUpdateAcademic(editingId, {
          semesterLabel: semesterLabel.trim(),
          semesterNumber,
          gpa,
          credits,
          highlights: highlights.trim(),
        });
      } else {
        await onAddAcademic({
          semesterLabel: semesterLabel.trim(),
          semesterNumber,
          gpa,
          credits,
          highlights: highlights.trim(),
        });
      }
      resetForm();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save semester record.');
    } finally {
      setSaving(false);
    }
  };

  const handleApplySkills = async (names: string[]) => {
    await onAddExtractedSkills(names);
    setSkillAddedNotice(`Added ${names.length} extracted skill(s) to your Skills Overview.`);
    setTimeout(() => setSkillAddedNotice(null), 3500);
  };

  // SVG GPA Trend Chart Geometry
  const sorted = [...academics].sort((a, b) => a.semesterNumber - b.semesterNumber);
  const chartW = 520;
  const chartH = 180;
  const padX = 36;
  const padY = 24;
  const points = sorted.map((rec, idx) => {
    const x =
      sorted.length === 1
        ? chartW / 2
        : padX + (idx / (sorted.length - 1)) * (chartW - padX * 2);
    const y = chartH - padY - (Math.min(10, Math.max(0, rec.gpa)) / 10) * (chartH - padY * 2);
    return { x, y, rec };
  });
  const polylinePoints = points.map((p) => `${p.x},${p.y}`).join(' ');

  return (
    <div className="space-y-8">
      {/* Top Summary Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-5">
        <div className="bg-white border border-slate-200 rounded-2xl p-5">
          <p className="text-xs font-semibold text-slate-500">University & Program</p>
          <p className="text-base font-bold text-slate-900 mt-1 truncate">
            {profile.college || 'Set University in My Profile'}
          </p>
          <p className="text-xs text-slate-500 mt-1 truncate">
            {profile.degree || 'Undergraduate'} · {profile.department || 'Department'}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-2xl p-5">
          <p className="text-xs font-semibold text-slate-500">Average Recorded GPA</p>
          <p className="text-2xl font-extrabold text-indigo-600 font-mono-num mt-1">
            {computedAvgGpa.toFixed(2)} <span className="text-sm font-normal text-slate-400">/ 10</span>
          </p>
          <p className="text-xs text-slate-500 mt-1">Across {academics.length} semester records</p>
        </div>
        <div className="bg-white border border-slate-200 rounded-2xl p-5">
          <p className="text-xs font-semibold text-slate-500">Total Earned Credits</p>
          <p className="text-2xl font-extrabold text-slate-900 font-mono-num mt-1">{totalCredits}</p>
          <p className="text-xs text-slate-500 mt-1">Current Semester: {profile.semester}</p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* GPA Trend Chart + Table */}
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-2xl p-6 space-y-6">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
                <GraduationCap className="w-5 h-5 text-blue-600" />
                Semester GPA Trajectory
              </h2>
              <p className="text-xs text-slate-500">Visual academic progression across completed terms</p>
            </div>
          </div>

          {sorted.length > 0 ? (
            <div className="w-full overflow-x-auto">
              <svg viewBox={`0 0 ${chartW} ${chartH}`} className="w-full h-48 min-w-[360px]">
                <defs>
                  <linearGradient id="gpaStroke" x1="0%" y1="0%" x2="100%" y2="0%">
                    <stop offset="0%" stopColor="#2563EB" />
                    <stop offset="100%" stopColor="#7C3AED" />
                  </linearGradient>
                </defs>
                {[0, 2.5, 5, 7.5, 10].map((tick) => {
                  const y = chartH - padY - (tick / 10) * (chartH - padY * 2);
                  return (
                    <g key={tick}>
                      <line x1={padX} y1={y} x2={chartW - padX} y2={y} stroke="#e2e8f0" strokeDasharray="4 4" />
                      <text x={8} y={y + 4} fontSize="10" fill="#64748b" fontFamily="JetBrains Mono, monospace">
                        {tick}
                      </text>
                    </g>
                  );
                })}
                {points.length > 1 && (
                  <polyline
                    fill="none"
                    stroke="url(#gpaStroke)"
                    strokeWidth="3"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    points={polylinePoints}
                  />
                )}
                {points.map((p) => (
                  <g key={p.rec.id}>
                    <circle cx={p.x} cy={p.y} r="5.5" fill="#4f46e5" stroke="#ffffff" strokeWidth="2" />
                    <text
                      x={p.x}
                      y={p.y - 10}
                      textAnchor="middle"
                      fontSize="11"
                      fontWeight="600"
                      fill="#1e293b"
                      fontFamily="JetBrains Mono, monospace"
                    >
                      {p.rec.gpa.toFixed(2)}
                    </text>
                    <text x={p.x} y={chartH - 4} textAnchor="middle" fontSize="11" fill="#475569">
                      {p.rec.semesterLabel}
                    </text>
                  </g>
                ))}
              </svg>
            </div>
          ) : (
            <div className="py-10 text-center text-sm text-slate-500 border border-dashed border-slate-200 rounded-xl">
              Add your semester GPA records on the right to visualize your academic trend.
            </div>
          )}

          {/* Records Table */}
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-xs font-semibold text-slate-500">
                  <th className="py-2.5 pr-4">Semester</th>
                  <th className="py-2.5 px-3 text-right">GPA</th>
                  <th className="py-2.5 px-3 text-right">Credits</th>
                  <th className="py-2.5 px-3">Key Coursework / Highlights</th>
                  <th className="py-2.5 pl-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {sorted.map((rec) => (
                  <tr key={rec.id} className="border-b border-slate-100 hover:bg-slate-50">
                    <td className="py-3 pr-4 font-semibold text-slate-900 whitespace-nowrap">
                      {rec.semesterLabel}
                    </td>
                    <td className="py-3 px-3 text-right font-mono-num font-semibold text-indigo-600">
                      {rec.gpa.toFixed(2)}
                    </td>
                    <td className="py-3 px-3 text-right font-mono-num text-slate-600">{rec.credits}</td>
                    <td className="py-3 px-3 text-slate-600 max-w-xs truncate">{rec.highlights || '—'}</td>
                    <td className="py-3 pl-3 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => startEdit(rec)}
                        className="p-1.5 text-slate-500 hover:text-indigo-600 cursor-pointer"
                        aria-label={`Edit ${rec.semesterLabel}`}
                      >
                        <Edit3 className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(rec)}
                        className="p-1.5 text-slate-500 hover:text-rose-600 cursor-pointer"
                        aria-label={`Delete ${rec.semesterLabel}`}
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Add / Edit Semester Record */}
        <form
          onSubmit={handleSubmit}
          className="lg:col-span-5 bg-white border border-slate-200 rounded-2xl p-6 space-y-4 h-fit"
        >
          <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
            <BookMarked className="w-4 h-4 text-indigo-600" />
            {editingId ? 'Edit Semester Record' : 'Add Semester Record'}
          </h3>

          {error && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700">{error}</div>
          )}

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Semester Label *</label>
              <input
                type="text"
                required
                value={semesterLabel}
                onChange={(e) => setSemesterLabel(e.target.value)}
                placeholder="e.g., Sem 6"
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Order # (1-12)</label>
              <input
                type="number"
                min={1}
                max={12}
                value={semesterNumber}
                onChange={(e) => setSemesterNumber(Number(e.target.value))}
                className="w-full px-3 py-2 text-sm font-mono-num border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">GPA (0-10)</label>
              <input
                type="number"
                step="0.01"
                min={0}
                max={10}
                value={gpa}
                onChange={(e) => setGpa(Number(e.target.value))}
                className="w-full px-3 py-2 text-sm font-mono-num border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Credits</label>
              <input
                type="number"
                min={0}
                max={60}
                value={credits}
                onChange={(e) => setCredits(Number(e.target.value))}
                className="w-full px-3 py-2 text-sm font-mono-num border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Core Subjects & Highlights</label>
            <textarea
              rows={3}
              value={highlights}
              onChange={(e) => setHighlights(e.target.value)}
              placeholder="e.g., Distributed Systems, Compiler Design, Honors Project"
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>

          <div className="flex items-center gap-2 pt-2">
            <button
              type="submit"
              disabled={saving}
              className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-gradient-to-r from-blue-600 to-violet-600 hover:from-blue-700 hover:to-violet-700 rounded-xl cursor-pointer disabled:opacity-60"
            >
              <Plus className="w-4 h-4" />
              {saving ? 'Saving...' : editingId ? 'Update Record' : 'Add Semester'}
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

      {/* Document & Transcript / Syllabus Analyzer */}
      {skillAddedNotice && (
        <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-sm text-emerald-700">
          {skillAddedNotice}
        </div>
      )}
      <DocumentAnalyzerPanel
        mode="transcript"
        title="Academic Transcript & Syllabus Analyzer"
        subtitle="Upload your transcript, syllabus, or academic report (.pdf, .docx, .xlsx, .pptx) to extract grades, coursework insights, and skills."
        onApplyExtractedSkills={handleApplySkills}
      />

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete Semester Record?"
        description={`Are you sure you want to remove "${deleteTarget?.semesterLabel}" from your academic history?`}
        confirmLabel="Delete"
        danger
        onCancel={() => setDeleteTarget(null)}
        onConfirm={async () => {
          if (!deleteTarget) return;
          await onDeleteAcademic(deleteTarget.id);
          setDeleteTarget(null);
        }}
      />
    </div>
  );
}

import { useState, type FormEvent } from 'react';
import {
  BookOpen,
  Clock,
  Edit3,
  ExternalLink,
  FileSpreadsheet,
  Loader2,
  Plus,
  RefreshCw,
  Trash2,
} from 'lucide-react';
import {
  deleteWorkspaceFile,
  exportLearningToGoogleSheet,
  listWorkspaceFiles,
  readGoogleSheetPreview,
  updateGoogleSheetCourses,
} from '../../lib/workspaceService.ts';
import { ConfirmDialog } from '../ConfirmDialog.tsx';
import type { CourseItem, SkillItem, StudentProfile, WorkspaceFileItem } from '../../types/student.ts';

interface LearningPageProps {
  profile: StudentProfile;
  courses: CourseItem[];
  skills: SkillItem[];
  onAddCourse: (course: Omit<CourseItem, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>) => Promise<void>;
  onUpdateCourse: (id: string, updates: Partial<CourseItem>) => Promise<void>;
  onDeleteCourse: (id: string) => Promise<void>;
  onReconnectWorkspace: () => Promise<void>;
}

export function LearningPage({
  profile,
  courses,
  skills,
  onAddCourse,
  onUpdateCourse,
  onDeleteCourse,
  onReconnectWorkspace,
}: LearningPageProps) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [platform, setPlatform] = useState('');
  const [category, setCategory] = useState('');
  const [hoursCompleted, setHoursCompleted] = useState(10);
  const [totalHours, setTotalHours] = useState(40);
  const [status, setStatus] = useState<'in_progress' | 'completed' | 'planned'>('in_progress');
  const [completedDate, setCompletedDate] = useState('');
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<CourseItem | null>(null);

  // Google Sheets state
  const [sheets, setSheets] = useState<WorkspaceFileItem[]>([]);
  const [loadingSheets, setLoadingSheets] = useState(false);
  const [sheetBusy, setSheetBusy] = useState(false);
  const [sheetError, setSheetError] = useState<string | null>(null);
  const [needsReauth, setNeedsReauth] = useState(false);
  const [createdSheetUrl, setCreatedSheetUrl] = useState<string | null>(null);
  const [previewSheet, setPreviewSheet] = useState<{ title: string; sheetTitle: string; rows: string[][] } | null>(
    null
  );
  const [confirmSheetAction, setConfirmSheetAction] = useState<
    | { type: 'update'; file: WorkspaceFileItem }
    | { type: 'delete'; file: WorkspaceFileItem }
    | null
  >(null);

  const totalCompletedHours = courses.reduce((sum, c) => sum + (c.hoursCompleted || 0), 0);
  const completedCount = courses.filter((c) => c.status === 'completed').length;
  const avgProgress = courses.length
    ? Math.round(courses.reduce((sum, c) => sum + c.progress, 0) / courses.length)
    : 0;

  const resetForm = () => {
    setEditingId(null);
    setTitle('');
    setPlatform('');
    setCategory('');
    setHoursCompleted(10);
    setTotalHours(40);
    setStatus('in_progress');
    setCompletedDate('');
    setFormError(null);
  };

  const startEdit = (c: CourseItem) => {
    setEditingId(c.id);
    setTitle(c.title);
    setPlatform(c.platform);
    setCategory(c.category);
    setHoursCompleted(c.hoursCompleted);
    setTotalHours(c.totalHours);
    setStatus(c.status);
    setCompletedDate(c.completedDate || '');
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !platform.trim() || !category.trim()) {
      setFormError('Course title, platform, and category are required.');
      return;
    }
    const safeTotal = Math.max(1, totalHours);
    const computedProgress =
      status === 'completed' ? 100 : Math.min(100, Math.round((hoursCompleted / safeTotal) * 100));

    setSaving(true);
    setFormError(null);
    try {
      if (editingId) {
        await onUpdateCourse(editingId, {
          title: title.trim(),
          platform: platform.trim(),
          category: category.trim(),
          hoursCompleted: status === 'completed' ? safeTotal : hoursCompleted,
          totalHours: safeTotal,
          progress: computedProgress,
          status,
          completedDate: completedDate.trim(),
        });
      } else {
        await onAddCourse({
          title: title.trim(),
          platform: platform.trim(),
          category: category.trim(),
          hoursCompleted: status === 'completed' ? safeTotal : hoursCompleted,
          totalHours: safeTotal,
          progress: computedProgress,
          status,
          completedDate: completedDate.trim(),
        });
      }
      resetForm();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Failed to save course.');
    } finally {
      setSaving(false);
    }
  };

  const handleWorkspaceErr = (err: unknown) => {
    const msg = err instanceof Error ? err.message : 'Google Sheets request failed.';
    if (msg === 'WORKSPACE_REAUTH_REQUIRED') {
      setNeedsReauth(true);
      setSheetError('Connect Google Workspace to create, read, or update Google Sheets.');
    } else {
      setSheetError(msg);
    }
  };

  const handleLoadSheets = async () => {
    setLoadingSheets(true);
    setSheetError(null);
    setNeedsReauth(false);
    try {
      const files = await listWorkspaceFiles('application/vnd.google-apps.spreadsheet');
      setSheets(files);
    } catch (err) {
      handleWorkspaceErr(err);
    } finally {
      setLoadingSheets(false);
    }
  };

  const handleExportSheet = async () => {
    setSheetBusy(true);
    setSheetError(null);
    setNeedsReauth(false);
    try {
      const created = await exportLearningToGoogleSheet(profile, courses, skills);
      setCreatedSheetUrl(created.url);
      await handleLoadSheets();
    } catch (err) {
      handleWorkspaceErr(err);
    } finally {
      setSheetBusy(false);
    }
  };

  const handlePreviewSheet = async (fileId: string) => {
    setSheetBusy(true);
    setSheetError(null);
    try {
      const preview = await readGoogleSheetPreview(fileId);
      setPreviewSheet(preview);
    } catch (err) {
      handleWorkspaceErr(err);
    } finally {
      setSheetBusy(false);
    }
  };

  return (
    <div className="space-y-8">
      {/* KPI Summary */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-5">
        <div className="bg-white border border-slate-200 rounded-2xl p-5">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            <span>Completed Courses</span>
            <BookOpen className="w-4 h-4 text-blue-600" />
          </div>
          <p className="text-2xl font-extrabold text-slate-900 font-mono-num mt-1">
            {completedCount} <span className="text-sm font-normal text-slate-400">/ {courses.length}</span>
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-2xl p-5">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            <span>Total Learning Hours</span>
            <Clock className="w-4 h-4 text-indigo-600" />
          </div>
          <p className="text-2xl font-extrabold text-indigo-600 font-mono-num mt-1">
            {totalCompletedHours} hrs
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-2xl p-5">
          <p className="text-xs font-semibold text-slate-500">Average Course Completion</p>
          <p className="text-2xl font-extrabold text-slate-900 font-mono-num mt-1">{avgProgress}%</p>
        </div>
      </div>

      {/* Courses List & Form */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-8 bg-white border border-slate-200 rounded-2xl p-6 space-y-5">
          <h2 className="text-lg font-bold text-slate-900">Courses & Learning History</h2>

          {courses.length === 0 ? (
            <div className="py-12 text-center text-sm text-slate-500 border border-dashed border-slate-200 rounded-xl">
              No courses tracked yet. Add a course on the right to monitor hours and progress.
            </div>
          ) : (
            <div className="space-y-4">
              {courses.map((course) => (
                <div key={course.id} className="p-4 rounded-xl border border-slate-200 space-y-2.5">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <h4 className="text-sm font-bold text-slate-900">{course.title}</h4>
                      <p className="text-xs text-slate-500 mt-0.5">
                        {course.platform} · {course.category} ·{' '}
                        <span className="capitalize">{course.status.replace('_', ' ')}</span>
                        {course.completedDate ? ` · Completed ${course.completedDate}` : ''}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="text-xs font-mono-num font-bold text-indigo-600">
                        {course.hoursCompleted}/{course.totalHours}h ({course.progress}%)
                      </span>
                      <button
                        type="button"
                        onClick={() => startEdit(course)}
                        className="p-1 text-slate-400 hover:text-indigo-600 cursor-pointer"
                        aria-label={`Edit ${course.title}`}
                      >
                        <Edit3 className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(course)}
                        className="p-1 text-slate-400 hover:text-rose-600 cursor-pointer"
                        aria-label={`Delete ${course.title}`}
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                  <div className="h-2.5 bg-slate-100 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-gradient-to-r from-blue-600 to-violet-600 rounded-full transition-all duration-300"
                      style={{ width: `${course.progress}%` }}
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
            {editingId ? 'Edit Course' : 'Log Course Progress'}
          </h3>

          {formError && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700">
              {formError}
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Course Title *</label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g., Distributed Systems"
              className="w-full px-3.5 py-2 text-sm border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Platform *</label>
              <input
                type="text"
                required
                value={platform}
                onChange={(e) => setPlatform(e.target.value)}
                placeholder="Coursera / Core"
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Category *</label>
              <input
                type="text"
                required
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                placeholder="AI & ML / Cloud"
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Hours Done</label>
              <input
                type="number"
                min={0}
                max={2000}
                value={hoursCompleted}
                onChange={(e) => setHoursCompleted(Number(e.target.value))}
                className="w-full px-3 py-2 text-sm font-mono-num border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Total Hours</label>
              <input
                type="number"
                min={1}
                max={2000}
                value={totalHours}
                onChange={(e) => setTotalHours(Number(e.target.value))}
                className="w-full px-3 py-2 text-sm font-mono-num border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Status</label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as 'in_progress' | 'completed' | 'planned')}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
              >
                <option value="in_progress">In Progress</option>
                <option value="completed">Completed</option>
                <option value="planned">Planned</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Completed Date</label>
              <input
                type="date"
                value={completedDate}
                onChange={(e) => setCompletedDate(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>
          </div>

          <div className="flex items-center gap-2 pt-2">
            <button
              type="submit"
              disabled={saving}
              className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-gradient-to-r from-blue-600 to-violet-600 hover:from-blue-700 hover:to-violet-700 rounded-xl cursor-pointer disabled:opacity-60"
            >
              <Plus className="w-4 h-4" />
              {saving ? 'Saving...' : editingId ? 'Save Course' : 'Add Course'}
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

      {/* Google Sheets Integration */}
      <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
              <FileSpreadsheet className="w-5 h-5 text-emerald-600" />
              Google Sheets Learning & Skills Sync
            </h3>
            <p className="text-sm text-slate-500">
              Export your courses and skills into a live Google Sheet or browse and update existing trackers.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleLoadSheets}
              disabled={loadingSheets}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl cursor-pointer"
            >
              <RefreshCw className={`w-4 h-4 ${loadingSheets ? 'animate-spin' : ''}`} />
              List My Sheets
            </button>
            <button
              type="button"
              onClick={handleExportSheet}
              disabled={sheetBusy}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-gradient-to-r from-blue-600 to-violet-600 hover:from-blue-700 hover:to-violet-700 rounded-xl cursor-pointer disabled:opacity-60"
            >
              {sheetBusy ? <Loader2 className="w-4 h-4 animate-spin" /> : <FileSpreadsheet className="w-4 h-4" />}
              Create New Tracker Sheet
            </button>
          </div>
        </div>

        {sheetError && (
          <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 flex flex-wrap items-center justify-between gap-3 text-sm text-amber-900">
            <span>{sheetError}</span>
            {needsReauth && (
              <button
                type="button"
                onClick={async () => {
                  await onReconnectWorkspace();
                  setNeedsReauth(false);
                  setSheetError(null);
                }}
                className="px-3.5 py-1.5 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg cursor-pointer"
              >
                Reconnect Google Workspace
              </button>
            )}
          </div>
        )}

        {createdSheetUrl && (
          <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center justify-between text-sm text-emerald-800">
            <span>Learning & Skills Tracker Sheet created in Google Drive.</span>
            <a
              href={createdSheetUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 font-semibold underline"
            >
              Open in Google Sheets <ExternalLink className="w-3.5 h-3.5" />
            </a>
          </div>
        )}

        {sheets.length > 0 && (
          <div className="space-y-2 pt-2">
            {sheets.map((file) => (
              <div
                key={file.id}
                className="flex flex-wrap items-center justify-between gap-3 p-3 rounded-xl border border-slate-200 bg-slate-50"
              >
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-slate-900 truncate">{file.name}</p>
                  <p className="text-xs text-slate-500">
                    {file.modifiedTime ? `Updated ${new Date(file.modifiedTime).toLocaleDateString()}` : 'Google Sheet'}
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => handlePreviewSheet(file.id)}
                    className="px-3 py-1.5 text-xs font-semibold text-slate-700 bg-white border border-slate-200 hover:bg-slate-100 rounded-lg cursor-pointer"
                  >
                    Preview Rows
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmSheetAction({ type: 'update', file })}
                    className="px-3 py-1.5 text-xs font-semibold text-indigo-700 bg-indigo-50 hover:bg-indigo-100 rounded-lg cursor-pointer"
                  >
                    Sync Courses
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmSheetAction({ type: 'delete', file })}
                    className="p-1.5 text-slate-400 hover:text-rose-600 cursor-pointer"
                    aria-label={`Delete ${file.name}`}
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        {previewSheet && (
          <div className="mt-4 p-4 rounded-xl border border-slate-200 bg-slate-50 overflow-x-auto">
            <p className="text-xs font-bold text-slate-800 mb-2">
              {previewSheet.title} — Tab: {previewSheet.sheetTitle}
            </p>
            {previewSheet.rows.length === 0 ? (
              <p className="text-xs text-slate-500">No rows found in this tab.</p>
            ) : (
              <table className="w-full text-xs text-left border-collapse">
                <tbody>
                  {previewSheet.rows.map((row, rIdx) => (
                    <tr key={rIdx} className={rIdx === 0 ? 'font-bold border-b border-slate-300' : 'border-b border-slate-200'}>
                      {row.map((cell, cIdx) => (
                        <td key={cIdx} className="py-1.5 pr-4 whitespace-nowrap">
                          {cell}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        )}
      </div>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete Course?"
        description={`Remove "${deleteTarget?.title}" from your learning history?`}
        confirmLabel="Delete"
        danger
        onCancel={() => setDeleteTarget(null)}
        onConfirm={async () => {
          if (!deleteTarget) return;
          await onDeleteCourse(deleteTarget.id);
          setDeleteTarget(null);
        }}
      />

      <ConfirmDialog
        open={Boolean(confirmSheetAction)}
        title={
          confirmSheetAction?.type === 'delete'
            ? 'Delete Google Sheet from Drive?'
            : 'Overwrite Google Sheet Tab?'
        }
        description={
          confirmSheetAction?.type === 'delete'
            ? `Are you sure you want to permanently delete "${confirmSheetAction.file.name}" from your Google Drive?`
            : `This will update "${confirmSheetAction?.file.name}" with your current ${courses.length} course records.`
        }
        confirmLabel={confirmSheetAction?.type === 'delete' ? 'Delete File' : 'Confirm Sync'}
        danger={confirmSheetAction?.type === 'delete'}
        busy={sheetBusy}
        onCancel={() => setConfirmSheetAction(null)}
        onConfirm={async () => {
          if (!confirmSheetAction) return;
          setSheetBusy(true);
          try {
            if (confirmSheetAction.type === 'delete') {
              await deleteWorkspaceFile(confirmSheetAction.file.id);
              setPreviewSheet(null);
            } else {
              await updateGoogleSheetCourses(confirmSheetAction.file.id, courses);
            }
            await handleLoadSheets();
          } catch (err) {
            handleWorkspaceErr(err);
          } finally {
            setSheetBusy(false);
            setConfirmSheetAction(null);
          }
        }}
      />
    </div>
  );
}

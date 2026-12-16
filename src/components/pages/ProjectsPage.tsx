import { useState, type FormEvent } from 'react';
import {
  Award,
  Edit3,
  ExternalLink,
  FolderGit2,
  Loader2,
  Plus,
  Presentation,
  RefreshCw,
  Trash2,
} from 'lucide-react';
import {
  deleteWorkspaceFile,
  exportPortfolioToGoogleSlides,
  listWorkspaceFiles,
  readGoogleSlidesPreview,
} from '../../lib/workspaceService.ts';
import { ConfirmDialog } from '../ConfirmDialog.tsx';
import { DocumentAnalyzerPanel } from '../DocumentAnalyzerPanel.tsx';
import type { PortfolioItem, SkillItem, StudentProfile, WorkspaceFileItem } from '../../types/student.ts';

interface ProjectsPageProps {
  profile: StudentProfile;
  projects: PortfolioItem[];
  skills: SkillItem[];
  onAddPortfolioItem: (
    item: Omit<PortfolioItem, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>
  ) => Promise<void>;
  onUpdatePortfolioItem: (id: string, updates: Partial<PortfolioItem>) => Promise<void>;
  onDeletePortfolioItem: (id: string) => Promise<void>;
  onAddExtractedSkills: (names: string[]) => Promise<void>;
  onReconnectWorkspace: () => Promise<void>;
}

const IMAGE_PRESETS = [
  { label: 'None (Typographic Card)', value: '' },
  { label: 'AI & Analytics Visual', value: '/src/assets/images/project_ai_analytics_1797416576176.jpg' },
  { label: 'Cloud Architecture Visual', value: '/src/assets/images/project_cloud_system_1797416576156.jpg' },
  { label: 'Mobile App Prototype Visual', value: '/src/assets/images/project_mobile_app_1797416576970.jpg' },
];

export function ProjectsPage({
  profile,
  projects,
  skills,
  onAddPortfolioItem,
  onUpdatePortfolioItem,
  onDeletePortfolioItem,
  onAddExtractedSkills,
  onReconnectWorkspace,
}: ProjectsPageProps) {
  const [filter, setFilter] = useState<'all' | 'project' | 'achievement'>('all');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [kind, setKind] = useState<'project' | 'achievement'>('project');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [issuerOrRole, setIssuerOrRole] = useState('');
  const [techInput, setTechInput] = useState('');
  const [dateLabel, setDateLabel] = useState('');
  const [linkUrl, setLinkUrl] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<PortfolioItem | null>(null);

  // Google Slides state
  const [presentations, setPresentations] = useState<WorkspaceFileItem[]>([]);
  const [loadingSlides, setLoadingSlides] = useState(false);
  const [slidesBusy, setSlidesBusy] = useState(false);
  const [slidesError, setSlidesError] = useState<string | null>(null);
  const [needsReauth, setNeedsReauth] = useState(false);
  const [createdDeckUrl, setCreatedDeckUrl] = useState<string | null>(null);
  const [deckPreview, setDeckPreview] = useState<{
    title: string;
    slides: Array<{ index: number; texts: string[] }>;
  } | null>(null);
  const [deleteDeckTarget, setDeleteDeckTarget] = useState<WorkspaceFileItem | null>(null);

  const filtered = projects.filter((p) => (filter === 'all' ? true : p.kind === filter));

  const resetForm = () => {
    setEditingId(null);
    setKind('project');
    setTitle('');
    setDescription('');
    setIssuerOrRole('');
    setTechInput('');
    setDateLabel('');
    setLinkUrl('');
    setImageUrl('');
    setFormError(null);
  };

  const startEdit = (item: PortfolioItem) => {
    setEditingId(item.id);
    setKind(item.kind);
    setTitle(item.title);
    setDescription(item.description);
    setIssuerOrRole(item.issuerOrRole || '');
    setTechInput((item.technologies || []).join(', '));
    setDateLabel(item.dateLabel || '');
    setLinkUrl(item.linkUrl || '');
    setImageUrl(item.imageUrl || '');
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !description.trim()) {
      setFormError('Title and description are required.');
      return;
    }
    const technologies = techInput
      .split(',')
      .map((t) => t.trim())
      .filter(Boolean)
      .slice(0, 12);

    setSaving(true);
    setFormError(null);
    try {
      if (editingId) {
        await onUpdatePortfolioItem(editingId, {
          kind,
          title: title.trim(),
          description: description.trim(),
          issuerOrRole: issuerOrRole.trim(),
          technologies,
          dateLabel: dateLabel.trim(),
          linkUrl: linkUrl.trim(),
          imageUrl: imageUrl.trim(),
        });
      } else {
        await onAddPortfolioItem({
          kind,
          title: title.trim(),
          description: description.trim(),
          issuerOrRole: issuerOrRole.trim(),
          technologies,
          dateLabel: dateLabel.trim(),
          linkUrl: linkUrl.trim(),
          imageUrl: imageUrl.trim(),
        });
      }
      resetForm();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Failed to save portfolio item.');
    } finally {
      setSaving(false);
    }
  };

  const handleWorkspaceErr = (err: unknown) => {
    const msg = err instanceof Error ? err.message : 'Google Slides error.';
    if (msg === 'WORKSPACE_REAUTH_REQUIRED') {
      setNeedsReauth(true);
      setSlidesError('Connect Google Workspace to create or inspect Google Slides decks.');
    } else {
      setSlidesError(msg);
    }
  };

  const handleListDecks = async () => {
    setLoadingSlides(true);
    setSlidesError(null);
    setNeedsReauth(false);
    try {
      const files = await listWorkspaceFiles('application/vnd.google-apps.presentation');
      setPresentations(files);
    } catch (err) {
      handleWorkspaceErr(err);
    } finally {
      setLoadingSlides(false);
    }
  };

  const handleCreateDeck = async () => {
    setSlidesBusy(true);
    setSlidesError(null);
    setNeedsReauth(false);
    try {
      const created = await exportPortfolioToGoogleSlides(profile, projects, skills);
      setCreatedDeckUrl(created.url);
      await handleListDecks();
    } catch (err) {
      handleWorkspaceErr(err);
    } finally {
      setSlidesBusy(false);
    }
  };

  const handlePreviewDeck = async (id: string) => {
    setSlidesBusy(true);
    setSlidesError(null);
    try {
      const preview = await readGoogleSlidesPreview(id);
      setDeckPreview(preview);
    } catch (err) {
      handleWorkspaceErr(err);
    } finally {
      setSlidesBusy(false);
    }
  };

  return (
    <div className="space-y-8">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Portfolio Grid */}
        <div className="lg:col-span-8 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-4 bg-white border border-slate-200 rounded-2xl p-5">
            <div>
              <h2 className="text-lg font-bold text-slate-900">Projects & Verified Achievements</h2>
              <p className="text-xs text-slate-500">
                Showcase academic capstones, side projects, hackathons, and certifications
              </p>
            </div>
            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-xl">
              {(['all', 'project', 'achievement'] as const).map((tab) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setFilter(tab)}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors capitalize cursor-pointer ${
                    filter === tab ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {tab === 'all' ? 'All' : tab === 'project' ? 'Projects' : 'Achievements'}
                </button>
              ))}
            </div>
          </div>

          {filtered.length === 0 ? (
            <div className="bg-white border border-dashed border-slate-200 rounded-2xl p-12 text-center text-sm text-slate-500">
              No portfolio items match this filter yet. Add a project or certificate using the form.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              {filtered.map((item) => (
                <article
                  key={item.id}
                  className="bg-white border border-slate-200 rounded-2xl overflow-hidden flex flex-col justify-between"
                >
                  <div>
                    {item.imageUrl && (
                      <div className="h-44 bg-slate-100 overflow-hidden">
                        <img
                          src={item.imageUrl}
                          alt={item.title}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover"
                        />
                      </div>
                    )}
                    <div className="p-5 space-y-2.5">
                      <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
                        <span className="inline-flex items-center gap-1.5 font-semibold text-indigo-600">
                          {item.kind === 'achievement' ? (
                            <Award className="w-3.5 h-3.5" />
                          ) : (
                            <FolderGit2 className="w-3.5 h-3.5" />
                          )}
                          {item.kind === 'achievement' ? 'Achievement / Certificate' : 'Project'}
                        </span>
                        {item.dateLabel && <span>{item.dateLabel}</span>}
                      </div>

                      <h3 className="text-base font-bold text-slate-900 leading-snug">{item.title}</h3>
                      {item.issuerOrRole && (
                        <p className="text-xs font-medium text-slate-600">{item.issuerOrRole}</p>
                      )}
                      <p className="text-sm text-slate-600 leading-relaxed">{item.description}</p>

                      {item.technologies && item.technologies.length > 0 && (
                        <p className="text-xs text-slate-500 pt-1">
                          Stack: <span className="text-slate-700 font-medium">{item.technologies.join(' · ')}</span>
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="px-5 py-3 border-t border-slate-100 flex items-center justify-between text-xs">
                    {item.linkUrl ? (
                      <a
                        href={item.linkUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 font-semibold text-blue-600 hover:text-blue-800"
                      >
                        View Link <ExternalLink className="w-3.5 h-3.5" />
                      </a>
                    ) : (
                      <span className="text-slate-400">Stored in portfolio</span>
                    )}
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => startEdit(item)}
                        className="p-1.5 text-slate-400 hover:text-indigo-600 cursor-pointer"
                        aria-label={`Edit ${item.title}`}
                      >
                        <Edit3 className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(item)}
                        className="p-1.5 text-slate-400 hover:text-rose-600 cursor-pointer"
                        aria-label={`Delete ${item.title}`}
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          )}
        </div>

        {/* Add / Edit Portfolio Item Form */}
        <form
          onSubmit={handleSubmit}
          className="lg:col-span-4 bg-white border border-slate-200 rounded-2xl p-6 space-y-4 h-fit"
        >
          <h3 className="text-base font-bold text-slate-900">
            {editingId ? 'Edit Portfolio Item' : 'Add Project or Achievement'}
          </h3>

          {formError && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700">
              {formError}
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Type</label>
            <select
              value={kind}
              onChange={(e) => setKind(e.target.value as 'project' | 'achievement')}
              className="w-full px-3.5 py-2 text-sm border border-slate-200 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
            >
              <option value="project">Academic / Personal Project</option>
              <option value="achievement">Certificate / Achievement</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Title *</label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g., CampusPulse AI"
              className="w-full px-3.5 py-2 text-sm border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Role / Issuer</label>
              <input
                type="text"
                value={issuerOrRole}
                onChange={(e) => setIssuerOrRole(e.target.value)}
                placeholder="Lead Dev / AWS"
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Date</label>
              <input
                type="text"
                value={dateLabel}
                onChange={(e) => setDateLabel(e.target.value)}
                placeholder="Oct 2026"
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Description *</label>
            <textarea
              rows={3}
              required
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Describe what you built, outcomes, or what this achievement recognizes..."
              className="w-full px-3.5 py-2 text-sm border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              Technologies (comma-separated)
            </label>
            <input
              type="text"
              value={techInput}
              onChange={(e) => setTechInput(e.target.value)}
              placeholder="React, Python, Docker"
              className="w-full px-3.5 py-2 text-sm border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Repository or Credential URL</label>
            <input
              type="url"
              value={linkUrl}
              onChange={(e) => setLinkUrl(e.target.value)}
              placeholder="https://..."
              className="w-full px-3.5 py-2 text-sm border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Showcase Visual Preset</label>
            <select
              value={imageUrl}
              onChange={(e) => setImageUrl(e.target.value)}
              className="w-full px-3.5 py-2 text-sm border border-slate-200 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
            >
              {IMAGE_PRESETS.map((preset) => (
                <option key={preset.label} value={preset.value}>
                  {preset.label}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-2 pt-2">
            <button
              type="submit"
              disabled={saving}
              className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-gradient-to-r from-blue-600 to-violet-600 hover:from-blue-700 hover:to-violet-700 rounded-xl cursor-pointer disabled:opacity-60"
            >
              <Plus className="w-4 h-4" />
              {saving ? 'Saving...' : editingId ? 'Update Item' : 'Add to Portfolio'}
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

      {/* Certificate Document Analyzer */}
      <DocumentAnalyzerPanel
        mode="certificate"
        title="Certificate & Achievement Document Analyzer"
        subtitle="Upload a certificate PDF, PPTX, DOCX, or screenshot to verify details and extract verified skills into your profile."
        onApplyExtractedSkills={onAddExtractedSkills}
      />

      {/* Google Slides Portfolio Pitch Deck */}
      <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
              <Presentation className="w-5 h-5 text-amber-600" />
              Google Slides Portfolio Pitch Deck
            </h3>
            <p className="text-sm text-slate-500">
              Turn your projects and achievements into an editable Google Slides showcase deck for interviews.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleListDecks}
              disabled={loadingSlides}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl cursor-pointer"
            >
              <RefreshCw className={`w-4 h-4 ${loadingSlides ? 'animate-spin' : ''}`} />
              List My Decks
            </button>
            <button
              type="button"
              onClick={handleCreateDeck}
              disabled={slidesBusy}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-gradient-to-r from-blue-600 to-violet-600 hover:from-blue-700 hover:to-violet-700 rounded-xl cursor-pointer disabled:opacity-60"
            >
              {slidesBusy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Presentation className="w-4 h-4" />}
              Create Google Slides Deck
            </button>
          </div>
        </div>

        {slidesError && (
          <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 flex flex-wrap items-center justify-between gap-3 text-sm text-amber-900">
            <span>{slidesError}</span>
            {needsReauth && (
              <button
                type="button"
                onClick={async () => {
                  await onReconnectWorkspace();
                  setNeedsReauth(false);
                  setSlidesError(null);
                }}
                className="px-3.5 py-1.5 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg cursor-pointer"
              >
                Reconnect Google Workspace
              </button>
            )}
          </div>
        )}

        {createdDeckUrl && (
          <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center justify-between text-sm text-emerald-800">
            <span>Portfolio Pitch Deck created in Google Slides.</span>
            <a
              href={createdDeckUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 font-semibold underline"
            >
              Open in Google Slides <ExternalLink className="w-3.5 h-3.5" />
            </a>
          </div>
        )}

        {presentations.length > 0 && (
          <div className="space-y-2 pt-2">
            {presentations.map((deck) => (
              <div
                key={deck.id}
                className="flex flex-wrap items-center justify-between gap-3 p-3 rounded-xl border border-slate-200 bg-slate-50"
              >
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-slate-900 truncate">{deck.name}</p>
                  <p className="text-xs text-slate-500">
                    {deck.modifiedTime ? `Updated ${new Date(deck.modifiedTime).toLocaleDateString()}` : 'Google Slides'}
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => handlePreviewDeck(deck.id)}
                    className="px-3 py-1.5 text-xs font-semibold text-slate-700 bg-white border border-slate-200 hover:bg-slate-100 rounded-lg cursor-pointer"
                  >
                    Inspect Slides
                  </button>
                  {deck.webViewLink && (
                    <a
                      href={deck.webViewLink}
                      target="_blank"
                      rel="noreferrer"
                      className="px-3 py-1.5 text-xs font-semibold text-indigo-700 bg-indigo-50 hover:bg-indigo-100 rounded-lg"
                    >
                      Open
                    </a>
                  )}
                  <button
                    type="button"
                    onClick={() => setDeleteDeckTarget(deck)}
                    className="p-1.5 text-slate-400 hover:text-rose-600 cursor-pointer"
                    aria-label={`Delete ${deck.name}`}
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        {deckPreview && (
          <div className="mt-4 p-4 rounded-xl border border-slate-200 bg-slate-50 space-y-3">
            <p className="text-xs font-bold text-slate-800">Deck Preview: {deckPreview.title}</p>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {deckPreview.slides.map((slide) => (
                <div key={slide.index} className="p-3 rounded-lg bg-white border border-slate-200 text-xs space-y-1">
                  <p className="font-semibold text-indigo-600">Slide {slide.index}</p>
                  {slide.texts.length > 0 ? (
                    slide.texts.map((t, i) => (
                      <p key={i} className="text-slate-700 whitespace-pre-line">
                        {t}
                      </p>
                    ))
                  ) : (
                    <p className="text-slate-400">Empty slide</p>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete Portfolio Item?"
        description={`Remove "${deleteTarget?.title}" from your projects and achievements?`}
        confirmLabel="Delete"
        danger
        onCancel={() => setDeleteTarget(null)}
        onConfirm={async () => {
          if (!deleteTarget) return;
          await onDeletePortfolioItem(deleteTarget.id);
          setDeleteTarget(null);
        }}
      />

      <ConfirmDialog
        open={Boolean(deleteDeckTarget)}
        title="Delete Google Slides Presentation?"
        description={`Are you sure you want to permanently delete "${deleteDeckTarget?.name}" from Google Drive?`}
        confirmLabel="Delete Deck"
        danger
        busy={slidesBusy}
        onCancel={() => setDeleteDeckTarget(null)}
        onConfirm={async () => {
          if (!deleteDeckTarget) return;
          setSlidesBusy(true);
          try {
            await deleteWorkspaceFile(deleteDeckTarget.id);
            setDeckPreview(null);
            await handleListDecks();
          } catch (err) {
            handleWorkspaceErr(err);
          } finally {
            setSlidesBusy(false);
            setDeleteDeckTarget(null);
          }
        }}
      />
    </div>
  );
}

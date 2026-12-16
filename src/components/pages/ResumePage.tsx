import { useState } from 'react';
import {
  ExternalLink,
  FileText,
  Loader2,
  Printer,
  RefreshCw,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { authFetch } from '../../lib/firebase.ts';
import {
  deleteWorkspaceFile,
  exportResumeToGoogleDoc,
  listWorkspaceFiles,
  readGoogleDocText,
  updateGoogleDocText,
} from '../../lib/workspaceService.ts';
import { ConfirmDialog } from '../ConfirmDialog.tsx';
import type {
  AcademicRecord,
  PortfolioItem,
  SkillItem,
  StudentProfile,
  WorkspaceFileItem,
} from '../../types/student.ts';

interface ResumePageProps {
  profile: StudentProfile;
  skills: SkillItem[];
  academics: AcademicRecord[];
  projects: PortfolioItem[];
  onReconnectWorkspace: () => Promise<void>;
}

interface PolishedResume {
  professionalSummary: string;
  highlightedSkills: string[];
  polishedProjects: Array<{ title: string; bullets: string[] }>;
  atsTips: string[];
}

export function ResumePage({
  profile,
  skills,
  academics,
  projects,
  onReconnectWorkspace,
}: ResumePageProps) {
  const [polishing, setPolishing] = useState(false);
  const [polished, setPolished] = useState<PolishedResume | null>(null);
  const [aiError, setAiError] = useState<string | null>(null);

  // Google Docs state
  const [docs, setDocs] = useState<WorkspaceFileItem[]>([]);
  const [loadingDocs, setLoadingDocs] = useState(false);
  const [docsBusy, setDocsBusy] = useState(false);
  const [docsError, setDocsError] = useState<string | null>(null);
  const [needsReauth, setNeedsReauth] = useState(false);
  const [createdDocUrl, setCreatedDocUrl] = useState<string | null>(null);
  const [previewDoc, setPreviewDoc] = useState<{ id: string; title: string; text: string } | null>(null);
  const [confirmDocAction, setConfirmDocAction] = useState<
    | { type: 'update'; file: WorkspaceFileItem }
    | { type: 'delete'; file: WorkspaceFileItem }
    | null
  >(null);

  const summaryText =
    polished?.professionalSummary ||
    profile.bio ||
    `Motivated ${profile.department || 'Computer Science'} student (Semester ${profile.semester}) seeking opportunities in ${profile.targetRole || 'software engineering'}.`;

  const techSkills = skills.filter((s) => s.category === 'technical');
  const softSkills = skills.filter((s) => s.category === 'soft');
  const projectItems = projects.filter((p) => p.kind === 'project');
  const achievementItems = projects.filter((p) => p.kind === 'achievement');

  const handlePolishResume = async () => {
    setPolishing(true);
    setAiError(null);
    try {
      const res = await authFetch('/api/ai/resume-polish', {
        method: 'POST',
        body: JSON.stringify({
          profile,
          skills,
          projects,
          academics,
          targetJobTitle: profile.targetRole,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Resume polish failed.');
      setPolished(data as PolishedResume);
    } catch (err) {
      setAiError(err instanceof Error ? err.message : 'Unable to polish resume.');
    } finally {
      setPolishing(false);
    }
  };

  const handleWorkspaceErr = (err: unknown) => {
    const msg = err instanceof Error ? err.message : 'Google Docs error.';
    if (msg === 'WORKSPACE_REAUTH_REQUIRED') {
      setNeedsReauth(true);
      setDocsError('Connect Google Workspace to create, read, or update Google Docs.');
    } else {
      setDocsError(msg);
    }
  };

  const handleListDocs = async () => {
    setLoadingDocs(true);
    setDocsError(null);
    setNeedsReauth(false);
    try {
      const files = await listWorkspaceFiles('application/vnd.google-apps.document');
      setDocs(files);
    } catch (err) {
      handleWorkspaceErr(err);
    } finally {
      setLoadingDocs(false);
    }
  };

  const handleExportToGoogleDoc = async () => {
    setDocsBusy(true);
    setDocsError(null);
    setNeedsReauth(false);
    try {
      const res = await exportResumeToGoogleDoc(profile, summaryText, skills, projects, academics);
      setCreatedDocUrl(res.url);
      await handleListDocs();
    } catch (err) {
      handleWorkspaceErr(err);
    } finally {
      setDocsBusy(false);
    }
  };

  const handleReadDoc = async (fileId: string) => {
    setDocsBusy(true);
    setDocsError(null);
    try {
      const res = await readGoogleDocText(fileId);
      setPreviewDoc({ id: fileId, title: res.title, text: res.text });
    } catch (err) {
      handleWorkspaceErr(err);
    } finally {
      setDocsBusy(false);
    }
  };

  const buildPlainResumeText = () => {
    return [
      profile.fullName,
      `${profile.email}${profile.phone ? ` | ${profile.phone}` : ''}${profile.location ? ` | ${profile.location}` : ''}`,
      '',
      'SUMMARY',
      summaryText,
      '',
      'EDUCATION',
      `${profile.college || 'University'} — ${profile.degree || 'Undergraduate'} in ${profile.department || 'Engineering'} (CGPA: ${profile.cgpa})`,
      '',
      'SKILLS',
      skills.map((s) => `${s.name} (${s.proficiency}%)`).join(', '),
      '',
      'PROJECTS & ACHIEVEMENTS',
      ...projects.map((p) => `• ${p.title}: ${p.description}`),
    ].join('\n');
  };

  return (
    <div className="space-y-8">
      {/* Toolbar */}
      <div className="no-print bg-white border border-slate-200 rounded-2xl p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-bold text-slate-900">Automatic Resume Generator</h2>
          <p className="text-sm text-slate-500">
            Generated live from your profile, academics, skills, and verified portfolio.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={handlePolishResume}
            disabled={polishing}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-indigo-700 bg-indigo-50 hover:bg-indigo-100 rounded-xl cursor-pointer disabled:opacity-60"
          >
            {polishing ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
            {polishing ? 'Polishing...' : 'AI ATS Polish'}
          </button>
          <button
            type="button"
            onClick={handleExportToGoogleDoc}
            disabled={docsBusy}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-gradient-to-r from-blue-600 to-violet-600 hover:from-blue-700 hover:to-violet-700 rounded-xl cursor-pointer disabled:opacity-60"
          >
            {docsBusy ? <Loader2 className="w-4 h-4 animate-spin" /> : <FileText className="w-4 h-4" />}
            Export to Google Docs
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl cursor-pointer"
          >
            <Printer className="w-4 h-4" />
            Print / Save PDF
          </button>
        </div>
      </div>

      {aiError && (
        <div className="no-print p-3 rounded-xl bg-rose-50 border border-rose-200 text-sm text-rose-700">
          {aiError}
        </div>
      )}

      {polished?.atsTips && polished.atsTips.length > 0 && (
        <div className="no-print bg-white border border-indigo-200 rounded-2xl p-5 space-y-2">
          <p className="text-xs font-bold text-indigo-700 uppercase tracking-wider">ATS Optimization Notes</p>
          <ul className="list-disc pl-5 text-sm text-slate-700 space-y-1">
            {polished.atsTips.map((tip, idx) => (
              <li key={idx}>{tip}</li>
            ))}
          </ul>
        </div>
      )}

      {/* Printable Resume Sheet */}
      <div className="print-only-container bg-white border border-slate-200 rounded-2xl p-8 lg:p-12 max-w-4xl mx-auto shadow-xs space-y-7">
        <header className="border-b border-slate-200 pb-5">
          <h1 className="text-3xl font-extrabold text-slate-900 tracking-tight">{profile.fullName}</h1>
          {profile.targetRole && (
            <p className="text-sm font-semibold text-indigo-600 mt-1">{profile.targetRole}</p>
          )}
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600 mt-2.5">
            <span>{profile.email}</span>
            {profile.phone && (
              <>
                <span aria-hidden="true">·</span>
                <span>{profile.phone}</span>
              </>
            )}
            {profile.location && (
              <>
                <span aria-hidden="true">·</span>
                <span>{profile.location}</span>
              </>
            )}
            {profile.githubUrl && (
              <>
                <span aria-hidden="true">·</span>
                <span>{profile.githubUrl}</span>
              </>
            )}
            {profile.linkedinUrl && (
              <>
                <span aria-hidden="true">·</span>
                <span>{profile.linkedinUrl}</span>
              </>
            )}
          </div>
        </header>

        <section className="space-y-2">
          <h2 className="text-xs font-bold text-slate-500 uppercase tracking-wider">Professional Summary</h2>
          <p className="text-sm text-slate-800 leading-relaxed">{summaryText}</p>
        </section>

        <section className="space-y-2">
          <h2 className="text-xs font-bold text-slate-500 uppercase tracking-wider">Education</h2>
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <div>
              <p className="text-sm font-bold text-slate-900">{profile.college || 'University'}</p>
              <p className="text-sm text-slate-700">
                {profile.degree || 'Undergraduate Degree'} in {profile.department || 'Engineering'}
              </p>
            </div>
            <div className="text-right text-xs font-mono-num text-slate-600">
              <p>Semester {profile.semester}</p>
              <p>CGPA: {Number(profile.cgpa || 0).toFixed(2)} / 10</p>
            </div>
          </div>
          {academics.length > 0 && (
            <p className="text-xs text-slate-600 pt-1">
              Recent Coursework:{' '}
              {academics
                .slice(-2)
                .map((a) => a.highlights)
                .filter(Boolean)
                .join(' · ')}
            </p>
          )}
        </section>

        <section className="space-y-2">
          <h2 className="text-xs font-bold text-slate-500 uppercase tracking-wider">Skills</h2>
          {techSkills.length > 0 && (
            <p className="text-sm text-slate-800">
              <strong className="font-semibold">Technical: </strong>
              {techSkills.map((s) => s.name).join(' · ')}
            </p>
          )}
          {softSkills.length > 0 && (
            <p className="text-sm text-slate-800">
              <strong className="font-semibold">Soft Skills: </strong>
              {softSkills.map((s) => s.name).join(' · ')}
            </p>
          )}
          {skills.length === 0 && <p className="text-sm text-slate-500">Add skills in Skills Overview.</p>}
        </section>

        <section className="space-y-4">
          <h2 className="text-xs font-bold text-slate-500 uppercase tracking-wider">Projects</h2>
          {projectItems.length === 0 ? (
            <p className="text-sm text-slate-500">Add projects in Projects & Achievements.</p>
          ) : (
            projectItems.map((proj) => {
              const polishedMatch = polished?.polishedProjects?.find(
                (pp) => pp.title.toLowerCase() === proj.title.toLowerCase()
              );
              return (
                <div key={proj.id} className="space-y-1">
                  <div className="flex items-baseline justify-between gap-2">
                    <h3 className="text-sm font-bold text-slate-900">
                      {proj.title}
                      {proj.issuerOrRole ? ` — ${proj.issuerOrRole}` : ''}
                    </h3>
                    {proj.dateLabel && (
                      <span className="text-xs font-mono-num text-slate-500">{proj.dateLabel}</span>
                    )}
                  </div>
                  {polishedMatch ? (
                    <ul className="list-disc pl-5 text-sm text-slate-700 space-y-0.5">
                      {polishedMatch.bullets.map((b, i) => (
                        <li key={i}>{b}</li>
                      ))}
                    </ul>
                  ) : (
                    <p className="text-sm text-slate-700 leading-relaxed">{proj.description}</p>
                  )}
                  {proj.technologies && proj.technologies.length > 0 && (
                    <p className="text-xs text-slate-500">
                      Technologies: {proj.technologies.join(', ')}
                    </p>
                  )}
                </div>
              );
            })
          )}
        </section>

        {achievementItems.length > 0 && (
          <section className="space-y-2">
            <h2 className="text-xs font-bold text-slate-500 uppercase tracking-wider">
              Achievements & Certifications
            </h2>
            <ul className="list-disc pl-5 text-sm text-slate-700 space-y-1">
              {achievementItems.map((ach) => (
                <li key={ach.id}>
                  <strong className="text-slate-900">{ach.title}</strong>
                  {ach.issuerOrRole ? ` (${ach.issuerOrRole})` : ''} — {ach.description}
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>

      {/* Google Docs Management Panel */}
      <div className="no-print bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
              <FileText className="w-5 h-5 text-blue-600" />
              Google Docs Resume Manager
            </h3>
            <p className="text-sm text-slate-500">
              Browse, preview, update, or remove your exported Google Docs resumes.
            </p>
          </div>
          <button
            type="button"
            onClick={handleListDocs}
            disabled={loadingDocs}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl cursor-pointer"
          >
            <RefreshCw className={`w-4 h-4 ${loadingDocs ? 'animate-spin' : ''}`} />
            List My Google Docs
          </button>
        </div>

        {docsError && (
          <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 flex flex-wrap items-center justify-between gap-3 text-sm text-amber-900">
            <span>{docsError}</span>
            {needsReauth && (
              <button
                type="button"
                onClick={async () => {
                  await onReconnectWorkspace();
                  setNeedsReauth(false);
                  setDocsError(null);
                }}
                className="px-3.5 py-1.5 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg cursor-pointer"
              >
                Reconnect Google Workspace
              </button>
            )}
          </div>
        )}

        {createdDocUrl && (
          <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center justify-between text-sm text-emerald-800">
            <span>Resume exported to Google Docs successfully.</span>
            <a
              href={createdDocUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 font-semibold underline"
            >
              Open Google Doc <ExternalLink className="w-3.5 h-3.5" />
            </a>
          </div>
        )}

        {docs.length > 0 && (
          <div className="space-y-2 pt-2">
            {docs.map((docItem) => (
              <div
                key={docItem.id}
                className="flex flex-wrap items-center justify-between gap-3 p-3 rounded-xl border border-slate-200 bg-slate-50"
              >
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-slate-900 truncate">{docItem.name}</p>
                  <p className="text-xs text-slate-500">
                    {docItem.modifiedTime
                      ? `Modified ${new Date(docItem.modifiedTime).toLocaleDateString()}`
                      : 'Google Doc'}
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => handleReadDoc(docItem.id)}
                    className="px-3 py-1.5 text-xs font-semibold text-slate-700 bg-white border border-slate-200 hover:bg-slate-100 rounded-lg cursor-pointer"
                  >
                    Preview Text
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmDocAction({ type: 'update', file: docItem })}
                    className="px-3 py-1.5 text-xs font-semibold text-indigo-700 bg-indigo-50 hover:bg-indigo-100 rounded-lg cursor-pointer"
                  >
                    Overwrite with Latest
                  </button>
                  {docItem.webViewLink && (
                    <a
                      href={docItem.webViewLink}
                      target="_blank"
                      rel="noreferrer"
                      className="px-3 py-1.5 text-xs font-semibold text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-lg"
                    >
                      Open
                    </a>
                  )}
                  <button
                    type="button"
                    onClick={() => setConfirmDocAction({ type: 'delete', file: docItem })}
                    className="p-1.5 text-slate-400 hover:text-rose-600 cursor-pointer"
                    aria-label={`Delete ${docItem.name}`}
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        {previewDoc && (
          <div className="mt-4 p-4 rounded-xl border border-slate-200 bg-slate-50 space-y-2">
            <p className="text-xs font-bold text-slate-800">{previewDoc.title}</p>
            <pre className="text-xs text-slate-700 whitespace-pre-wrap font-sans max-h-60 overflow-y-auto">
              {previewDoc.text || 'Document is empty.'}
            </pre>
          </div>
        )}
      </div>

      <ConfirmDialog
        open={Boolean(confirmDocAction)}
        title={
          confirmDocAction?.type === 'delete'
            ? 'Delete Google Doc from Drive?'
            : 'Overwrite Google Doc Content?'
        }
        description={
          confirmDocAction?.type === 'delete'
            ? `Are you sure you want to permanently delete "${confirmDocAction.file.name}" from your Google Drive?`
            : `This will replace the text inside "${confirmDocAction?.file.name}" with your current resume.`
        }
        confirmLabel={confirmDocAction?.type === 'delete' ? 'Delete Document' : 'Confirm Overwrite'}
        danger={confirmDocAction?.type === 'delete'}
        busy={docsBusy}
        onCancel={() => setConfirmDocAction(null)}
        onConfirm={async () => {
          if (!confirmDocAction) return;
          setDocsBusy(true);
          try {
            if (confirmDocAction.type === 'delete') {
              await deleteWorkspaceFile(confirmDocAction.file.id);
              setPreviewDoc(null);
            } else {
              await updateGoogleDocText(confirmDocAction.file.id, buildPlainResumeText());
            }
            await handleListDocs();
          } catch (err) {
            handleWorkspaceErr(err);
          } finally {
            setDocsBusy(false);
            setConfirmDocAction(null);
          }
        }}
      />
    </div>
  );
}

import { useState, type FormEvent } from 'react';
import { Check, Copy, Download, ExternalLink, Plus, QrCode, Save, X } from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { EditableSvgStudio } from '../EditableSvgStudio.tsx';
import type { StudentProfile } from '../../types/student.ts';

interface ProfilePageProps {
  profile: StudentProfile;
  readinessScore: number;
  onSaveProfile: (updates: Partial<StudentProfile>) => Promise<void>;
  onOpenPublicCard: (uid: string) => void;
}

export function ProfilePage({ profile, readinessScore, onSaveProfile, onOpenPublicCard }: ProfilePageProps) {
  const [form, setForm] = useState<StudentProfile>({ ...profile });
  const [newInterest, setNewInterest] = useState('');
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);

  const shareUrl = `${window.location.origin}/?card=${encodeURIComponent(profile.uid)}`;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!form.fullName.trim()) {
      setError('Full name is required.');
      return;
    }
    if (form.semester < 1 || form.semester > 12) {
      setError('Semester must be between 1 and 12.');
      return;
    }
    if (form.cgpa < 0 || form.cgpa > 10) {
      setError('CGPA must be between 0 and 10.');
      return;
    }

    setSaving(true);
    setError(null);
    setSavedNotice(false);
    try {
      await onSaveProfile(form);
      setSavedNotice(true);
      setTimeout(() => setSavedNotice(false), 3000);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save profile.');
    } finally {
      setSaving(false);
    }
  };

  const addInterest = () => {
    const trimmed = newInterest.trim();
    if (!trimmed) return;
    const current = form.interests || [];
    if (current.length >= 15) {
      setError('You can add up to 15 interests.');
      return;
    }
    if (!current.includes(trimmed)) {
      setForm({ ...form, interests: [...current, trimmed] });
    }
    setNewInterest('');
  };

  const removeInterest = (item: string) => {
    setForm({ ...form, interests: (form.interests || []).filter((i) => i !== item) });
  };

  const copyShareUrl = async () => {
    await navigator.clipboard.writeText(shareUrl);
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 2000);
  };

  const downloadQrSvg = () => {
    const svgEl = document.getElementById('student-profile-qr-svg');
    if (!svgEl) return;
    const serializer = new XMLSerializer();
    const source = serializer.serializeToString(svgEl);
    const blob = new Blob([source], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${(profile.fullName || 'student').toLowerCase().replace(/\s+/g, '-')}-qr-profile.svg`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-8">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Profile Form */}
        <form
          onSubmit={handleSubmit}
          className="lg:col-span-8 bg-white border border-slate-200 rounded-2xl p-6 space-y-6"
        >
          <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-slate-100">
            <div>
              <h2 className="text-lg font-bold text-slate-900">Student Identity & Contact Details</h2>
              <p className="text-sm text-slate-500">
                Keep your academic details, bio, and career interests up to date.
              </p>
            </div>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-gradient-to-r from-blue-600 to-violet-600 hover:from-blue-700 hover:to-violet-700 rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
            >
              <Save className="w-4 h-4" />
              {saving ? 'Saving...' : 'Save Profile'}
            </button>
          </div>

          {error && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-sm text-rose-700">{error}</div>
          )}
          {savedNotice && (
            <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-sm text-emerald-700">
              Profile saved and public QR card synchronized.
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1.5">Full Name *</label>
              <input
                type="text"
                required
                value={form.fullName}
                onChange={(e) => setForm({ ...form, fullName: e.target.value })}
                className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1.5">Gmail / Email</label>
              <input
                type="email"
                value={form.email}
                readOnly
                className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-xl bg-slate-50 text-slate-500"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1.5">College / University</label>
              <input
                type="text"
                value={form.college || ''}
                onChange={(e) => setForm({ ...form, college: e.target.value })}
                placeholder="e.g., Pacific Institute of Technology"
                className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1.5">Department / Major</label>
              <input
                type="text"
                value={form.department || ''}
                onChange={(e) => setForm({ ...form, department: e.target.value })}
                placeholder="e.g., Computer Science & Engineering"
                className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1.5">Degree Program</label>
              <input
                type="text"
                value={form.degree || ''}
                onChange={(e) => setForm({ ...form, degree: e.target.value })}
                placeholder="e.g., B.Tech / B.S."
                className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1.5">Semester (1-12)</label>
                <input
                  type="number"
                  min={1}
                  max={12}
                  value={form.semester}
                  onChange={(e) => setForm({ ...form, semester: Number(e.target.value) })}
                  className="w-full px-3.5 py-2.5 text-sm font-mono-num border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1.5">CGPA (0-10)</label>
                <input
                  type="number"
                  step="0.01"
                  min={0}
                  max={10}
                  value={form.cgpa}
                  onChange={(e) => setForm({ ...form, cgpa: Number(e.target.value) })}
                  className="w-full px-3.5 py-2.5 text-sm font-mono-num border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1.5">Target Career Role</label>
              <input
                type="text"
                value={form.targetRole || ''}
                onChange={(e) => setForm({ ...form, targetRole: e.target.value })}
                placeholder="e.g., Full-Stack & AI Engineer"
                className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1.5">Phone Number</label>
              <input
                type="tel"
                value={form.phone || ''}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
                placeholder="+1 (555) 000-0000"
                className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1.5">Location</label>
              <input
                type="text"
                value={form.location || ''}
                onChange={(e) => setForm({ ...form, location: e.target.value })}
                placeholder="City, Country"
                className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1.5">Profile Photo URL</label>
              <input
                type="url"
                value={form.photoUrl || ''}
                onChange={(e) => setForm({ ...form, photoUrl: e.target.value })}
                placeholder="https://..."
                className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1.5">GitHub URL</label>
              <input
                type="url"
                value={form.githubUrl || ''}
                onChange={(e) => setForm({ ...form, githubUrl: e.target.value })}
                placeholder="https://github.com/username"
                className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1.5">LinkedIn URL</label>
              <input
                type="url"
                value={form.linkedinUrl || ''}
                onChange={(e) => setForm({ ...form, linkedinUrl: e.target.value })}
                placeholder="https://linkedin.com/in/username"
                className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1.5">
              Personal Introduction & Career Bio
            </label>
            <textarea
              rows={3}
              maxLength={1000}
              value={form.bio || ''}
              onChange={(e) => setForm({ ...form, bio: e.target.value })}
              placeholder="Write a concise introduction highlighting your engineering interests and goals..."
              className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-2">
              Academic & Career Interests
            </label>
            <div className="flex gap-2 mb-3">
              <input
                type="text"
                value={newInterest}
                onChange={(e) => setNewInterest(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    addInterest();
                  }
                }}
                placeholder="Add an interest (e.g., Robotics, Cloud Security)..."
                className="flex-1 px-3.5 py-2 text-sm border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
              <button
                type="button"
                onClick={addInterest}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                Add
              </button>
            </div>
            {(form.interests || []).length > 0 && (
              <div className="flex flex-wrap gap-2">
                {(form.interests || []).map((interest) => (
                  <span
                    key={interest}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 rounded-lg"
                  >
                    {interest}
                    <button
                      type="button"
                      onClick={() => removeInterest(interest)}
                      className="text-slate-400 hover:text-rose-600 cursor-pointer"
                      aria-label={`Remove ${interest}`}
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </span>
                ))}
              </div>
            )}
          </div>
        </form>

        {/* QR Code Student Digital Identity Card */}
        <div className="lg:col-span-4 bg-white border border-slate-200 rounded-2xl p-6 flex flex-col justify-between space-y-5">
          <div>
            <h3 className="text-lg font-bold text-slate-900 flex items-center gap-2">
              <QrCode className="w-5 h-5 text-indigo-600" />
              QR Code Student Profile
            </h3>
            <p className="text-sm text-slate-500 mt-1">
              Share your public portfolio card with recruiters and professors without exposing private contact info.
            </p>
          </div>

          <div className="flex flex-col items-center justify-center p-6 rounded-2xl bg-gradient-to-br from-blue-50 to-violet-50 border border-indigo-100">
            <div className="p-4 bg-white rounded-2xl border border-slate-200 shadow-xs">
              <QRCodeSVG
                id="student-profile-qr-svg"
                value={shareUrl}
                size={180}
                level="M"
                fgColor="#1e1b4b"
              />
            </div>
            <p className="text-sm font-bold text-slate-900 mt-4">{profile.fullName}</p>
            <p className="text-xs text-slate-500 mt-0.5">
              Readiness <span className="font-mono-num font-semibold text-indigo-600">{readinessScore}%</span> ·
              Sem <span className="font-mono-num">{profile.semester}</span>
            </p>
          </div>

          <div className="space-y-2.5">
            <button
              type="button"
              onClick={copyShareUrl}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl transition-colors cursor-pointer"
            >
              {copiedLink ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4" />}
              {copiedLink ? 'Copied Public Card Link' : 'Copy Shareable Link'}
            </button>

            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={downloadQrSvg}
                className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 text-xs font-semibold text-slate-700 border border-slate-200 hover:bg-slate-50 rounded-xl cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                Save QR SVG
              </button>
              <button
                type="button"
                onClick={() => onOpenPublicCard(profile.uid)}
                className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 text-xs font-semibold text-white bg-gradient-to-r from-blue-600 to-violet-600 hover:from-blue-700 hover:to-violet-700 rounded-xl cursor-pointer"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                Preview Card
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Editable Layered SVG Studio */}
      <EditableSvgStudio profile={profile} />
    </div>
  );
}

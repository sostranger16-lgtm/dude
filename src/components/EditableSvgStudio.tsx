import { useEffect, useMemo, useState } from 'react';
import DOMPurify from 'dompurify';
import { ArrowDown, ArrowUp, Download, Eye, EyeOff, Layers, Palette, RefreshCw, Type } from 'lucide-react';
import { authFetch } from '../lib/firebase.ts';
import type { StudentProfile } from '../types/student.ts';

interface LayerItem {
  id: string;
  label: string;
  visible: boolean;
}

interface TextItem {
  index: number;
  value: string;
}

interface EditableSvgStudioProps {
  profile: StudentProfile;
}

function buildDefaultBannerSvg(profile: StudentProfile, primaryColor: string, secondaryColor: string): string {
  const safeName = (profile.fullName || 'Student Name').replace(/[<>&"]/g, '');
  const safeDept = (profile.department || 'Computer Science & Engineering').replace(/[<>&"]/g, '');
  const safeCollege = (profile.college || 'University Institute of Technology').replace(/[<>&"]/g, '');
  const safeRole = (profile.targetRole || 'Software & AI Engineer').replace(/[<>&"]/g, '');

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 360" width="100%" height="100%">
  <defs>
    <linearGradient id="studio-grad" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="${primaryColor}" />
      <stop offset="100%" stop-color="${secondaryColor}" />
    </linearGradient>
  </defs>
  <g id="layer-backdrop" data-layer-name="Gradient Backdrop">
    <rect x="0" y="0" width="640" height="360" rx="20" fill="url(#studio-grad)" />
  </g>
  <g id="layer-geometry" data-layer-name="Geometric Grid &amp; Accents">
    <circle cx="560" cy="60" r="110" fill="none" stroke="#ffffff" stroke-opacity="0.14" stroke-width="1.5" />
    <circle cx="560" cy="60" r="70" fill="none" stroke="#ffffff" stroke-opacity="0.2" stroke-width="1.5" />
    <path d="M0 290 L640 250 L640 360 L0 360 Z" fill="#0f172a" fill-opacity="0.18" />
  </g>
  <g id="layer-crest" data-layer-name="Academic Crest Emblem">
    <rect x="44" y="54" width="68" height="68" rx="16" fill="#ffffff" fill-opacity="0.16" stroke="#ffffff" stroke-opacity="0.35" stroke-width="1.5" />
    <path d="M78 68 L98 78 L78 88 L58 78 Z" fill="#ffffff" />
    <path d="M64 84 L64 98 C64 103 92 103 92 98 L92 84" fill="none" stroke="#ffffff" stroke-width="2.5" stroke-linecap="round" />
  </g>
  <g id="layer-typography" data-layer-name="Student Identity Text">
    <text x="134" y="82" fill="#e0e7ff" font-family="Plus Jakarta Sans, sans-serif" font-size="13" font-weight="600" letter-spacing="1.2">DIGITAL STUDENT IDENTITY</text>
    <text x="134" y="116" fill="#ffffff" font-family="Plus Jakarta Sans, sans-serif" font-size="28" font-weight="700">${safeName}</text>
    <text x="44" y="184" fill="#f8fafc" font-family="DM Sans, sans-serif" font-size="18" font-weight="600">${safeRole}</text>
    <text x="44" y="214" fill="#dbeafe" font-family="DM Sans, sans-serif" font-size="14">${safeDept} · Semester ${profile.semester || 1}</text>
    <text x="44" y="238" fill="#cbd5e1" font-family="DM Sans, sans-serif" font-size="13">${safeCollege}</text>
  </g>
  <g id="layer-footer" data-layer-name="Verified Seal &amp; Footer">
    <rect x="44" y="294" width="160" height="32" rx="8" fill="#ffffff" fill-opacity="0.16" />
    <text x="60" y="315" fill="#ffffff" font-family="JetBrains Mono, monospace" font-size="12" font-weight="600">CGPA ${Number(profile.cgpa || 0).toFixed(2)} / 10</text>
    <text x="456" y="315" fill="#e0e7ff" font-family="DM Sans, sans-serif" font-size="12" font-weight="500">Verified Student Portfolio</text>
  </g>
</svg>`;
}

export function EditableSvgStudio({ profile }: EditableSvgStudioProps) {
  const [primaryColor, setPrimaryColor] = useState('#2563EB');
  const [secondaryColor, setSecondaryColor] = useState('#7C3AED');
  const [rawSvg, setRawSvg] = useState(() => buildDefaultBannerSvg(profile, '#2563EB', '#7C3AED'));
  const [layers, setLayers] = useState<LayerItem[]>([]);
  const [textNodes, setTextNodes] = useState<TextItem[]>([]);
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [themePrompt, setThemePrompt] = useState('Royal Blue & Violet Gradient');

  // Parse <g> layers and <text> nodes whenever rawSvg changes
  useEffect(() => {
    try {
      const sanitized = DOMPurify.sanitize(rawSvg, { USE_PROFILES: { svg: true } });
      const parser = new DOMParser();
      const doc = parser.parseFromString(sanitized, 'image/svg+xml');
      const svgEl = doc.querySelector('svg');
      if (!svgEl) return;

      const groupEls = Array.from(svgEl.children).filter((el) => el.tagName.toLowerCase() === 'g');
      const parsedLayers: LayerItem[] = groupEls.map((g, idx) => ({
        id: g.getAttribute('id') || `layer-${idx}`,
        label: g.getAttribute('data-layer-name') || g.getAttribute('id') || `Layer ${idx + 1}`,
        visible: g.getAttribute('display') !== 'none',
      }));
      setLayers(parsedLayers);

      const texts = Array.from(svgEl.querySelectorAll('text')).map((t, index) => ({
        index,
        value: t.textContent || '',
      }));
      setTextNodes(texts);
    } catch {
      // Ignore malformed transient parses
    }
  }, [rawSvg]);

  const sanitizedPreview = useMemo(() => {
    return DOMPurify.sanitize(rawSvg, { USE_PROFILES: { svg: true } });
  }, [rawSvg]);

  const mutateSvg = (mutator: (svgEl: SVGSVGElement) => void) => {
    const clean = DOMPurify.sanitize(rawSvg, { USE_PROFILES: { svg: true } });
    const parser = new DOMParser();
    const doc = parser.parseFromString(clean, 'image/svg+xml');
    const svgEl = doc.querySelector('svg');
    if (!svgEl) return;
    mutator(svgEl);
    setRawSvg(new XMLSerializer().serializeToString(svgEl));
  };

  const toggleLayerVisibility = (layerId: string) => {
    mutateSvg((svgEl) => {
      const g = Array.from(svgEl.children).find(
        (el) => el.tagName.toLowerCase() === 'g' && (el.getAttribute('id') || '') === layerId
      );
      if (g) {
        const isHidden = g.getAttribute('display') === 'none';
        if (isHidden) {
          g.removeAttribute('display');
        } else {
          g.setAttribute('display', 'none');
        }
      }
    });
  };

  const moveLayer = (index: number, direction: -1 | 1) => {
    const targetIndex = index + direction;
    if (targetIndex < 0 || targetIndex >= layers.length) return;
    mutateSvg((svgEl) => {
      const groups = Array.from(svgEl.children).filter((el) => el.tagName.toLowerCase() === 'g');
      const current = groups[index];
      const target = groups[targetIndex];
      if (!current || !target) return;
      if (direction === -1) {
        svgEl.insertBefore(current, target);
      } else {
        svgEl.insertBefore(target, current);
      }
    });
  };

  const updateTextCopy = (textIndex: number, nextValue: string) => {
    mutateSvg((svgEl) => {
      const texts = Array.from(svgEl.querySelectorAll('text'));
      if (texts[textIndex]) {
        texts[textIndex].textContent = nextValue;
      }
    });
  };

  const applyColors = (nextPrimary: string, nextSecondary: string) => {
    setPrimaryColor(nextPrimary);
    setSecondaryColor(nextSecondary);
    mutateSvg((svgEl) => {
      const stops = Array.from(svgEl.querySelectorAll('linearGradient stop'));
      if (stops.length >= 2) {
        stops[0].setAttribute('stop-color', nextPrimary);
        stops[stops.length - 1].setAttribute('stop-color', nextSecondary);
      }
    });
  };

  const handleGenerateAiBanner = async () => {
    setGenerating(true);
    setError(null);
    try {
      const res = await authFetch('/api/ai/generate-layered-svg', {
        method: 'POST',
        body: JSON.stringify({
          studentName: profile.fullName,
          department: profile.department,
          college: profile.college,
          targetRole: profile.targetRole,
          themeStyle: themePrompt,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to generate layered banner');
      if (data.svg && typeof data.svg === 'string' && data.svg.includes('<svg')) {
        setRawSvg(data.svg);
      } else {
        throw new Error('Invalid SVG response received.');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to generate SVG banner.');
    } finally {
      setGenerating(false);
    }
  };

  const handleExportSvg = () => {
    const blob = new Blob([sanitizedPreview], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${(profile.fullName || 'student').toLowerCase().replace(/\s+/g, '-')}-identity-banner.svg`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h3 className="text-lg font-bold text-slate-900 flex items-center gap-2">
            <Layers className="w-5 h-5 text-indigo-600" />
            Editable Layered Identity Banner Studio
          </h3>
          <p className="text-sm text-slate-500">
            Toggle and reorder vector layers, edit text live, customize gradient colors, and export as SVG.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            type="text"
            value={themePrompt}
            onChange={(e) => setThemePrompt(e.target.value)}
            placeholder="Style theme..."
            className="px-3 py-2 text-sm border border-slate-200 rounded-xl bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
          />
          <button
            type="button"
            onClick={handleGenerateAiBanner}
            disabled={generating}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-gradient-to-r from-blue-600 to-violet-600 hover:from-blue-700 hover:to-violet-700 rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
          >
            <RefreshCw className={`w-4 h-4 ${generating ? 'animate-spin' : ''}`} />
            {generating ? 'Designing...' : 'AI Redesign'}
          </button>
          <button
            type="button"
            onClick={handleExportSvg}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="w-4 h-4" />
            Export .SVG
          </button>
        </div>
      </div>

      {error && (
        <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-sm text-rose-700">{error}</div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7">
          <div
            className="w-full aspect-[16/9] rounded-xl overflow-hidden border border-slate-200 bg-slate-100"
            dangerouslySetInnerHTML={{ __html: sanitizedPreview }}
          />

          <div className="mt-4 flex flex-wrap items-center gap-4 text-sm">
            <span className="inline-flex items-center gap-1.5 font-medium text-slate-700">
              <Palette className="w-4 h-4 text-indigo-600" />
              Gradient Colors:
            </span>
            <label className="inline-flex items-center gap-2 text-xs text-slate-600 cursor-pointer">
              <span>Primary</span>
              <input
                type="color"
                value={primaryColor}
                onChange={(e) => applyColors(e.target.value, secondaryColor)}
                className="w-8 h-8 rounded cursor-pointer border border-slate-200"
              />
            </label>
            <label className="inline-flex items-center gap-2 text-xs text-slate-600 cursor-pointer">
              <span>Accent</span>
              <input
                type="color"
                value={secondaryColor}
                onChange={(e) => applyColors(primaryColor, e.target.value)}
                className="w-8 h-8 rounded cursor-pointer border border-slate-200"
              />
            </label>
            <button
              type="button"
              onClick={() => setRawSvg(buildDefaultBannerSvg(profile, primaryColor, secondaryColor))}
              className="text-xs font-medium text-indigo-600 hover:text-indigo-800 ml-auto cursor-pointer"
            >
              Reset Default Template
            </button>
          </div>
        </div>

        <div className="lg:col-span-5 space-y-5">
          <div>
            <h4 className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-2.5">
              SVG Layer Stack ({layers.length})
            </h4>
            <div className="space-y-2">
              {layers.map((layer, idx) => (
                <div
                  key={layer.id}
                  className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl border border-slate-200 bg-slate-50"
                >
                  <span className="text-sm font-medium text-slate-800 truncate">{layer.label}</span>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => moveLayer(idx, -1)}
                      disabled={idx === 0}
                      className="p-1 text-slate-500 hover:text-slate-900 disabled:opacity-30 cursor-pointer"
                      aria-label={`Move ${layer.label} down in stack`}
                    >
                      <ArrowUp className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => moveLayer(idx, 1)}
                      disabled={idx === layers.length - 1}
                      className="p-1 text-slate-500 hover:text-slate-900 disabled:opacity-30 cursor-pointer"
                      aria-label={`Move ${layer.label} up in stack`}
                    >
                      <ArrowDown className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => toggleLayerVisibility(layer.id)}
                      className={`p-1 rounded-lg cursor-pointer ${
                        layer.visible ? 'text-indigo-600 hover:bg-indigo-50' : 'text-slate-400 hover:bg-slate-200'
                      }`}
                      aria-label={layer.visible ? `Hide ${layer.label}` : `Show ${layer.label}`}
                    >
                      {layer.visible ? <Eye className="w-4 h-4" /> : <EyeOff className="w-4 h-4" />}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div>
            <h4 className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-2.5 flex items-center gap-1.5">
              <Type className="w-3.5 h-3.5" />
              Live Text Nodes
            </h4>
            <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
              {textNodes.map((node) => (
                <input
                  key={node.index}
                  type="text"
                  value={node.value}
                  onChange={(e) => updateTextCopy(node.index, e.target.value)}
                  className="w-full px-3 py-1.5 text-xs border border-slate-200 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

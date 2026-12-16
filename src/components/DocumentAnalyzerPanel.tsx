import { useState, type ChangeEvent } from 'react';
import { FileSearch, FileUp, Loader2, CheckCircle2 } from 'lucide-react';
import { authFetch } from '../lib/firebase.ts';

interface AnalysisResult {
  summary: string;
  keyPoints: string[];
  extractedSkills: string[];
  structuredHighlights: Array<{ label: string; value: string }>;
  answerToQuestion: string;
}

interface DocumentAnalyzerPanelProps {
  mode: 'transcript' | 'certificate' | 'syllabus' | 'custom';
  title: string;
  subtitle: string;
  onApplyExtractedSkills?: (skills: string[]) => void;
}

const ACCEPTED_MIME =
  '.pdf,.docx,.xlsx,.pptx,.txt,.png,.jpg,.jpeg,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.openxmlformats-officedocument.presentationml.presentation';

function readFileAsBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || '');
      const base64 = result.includes(',') ? result.split(',')[1] : result;
      resolve(base64);
    };
    reader.onerror = () => reject(new Error('Could not read file.'));
    reader.readAsDataURL(file);
  });
}

export function DocumentAnalyzerPanel({
  mode,
  title,
  subtitle,
  onApplyExtractedSkills,
}: DocumentAnalyzerPanelProps) {
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [question, setQuestion] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<AnalysisResult | null>(null);

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0] || null;
    setError(null);
    if (file && file.size > 12 * 1024 * 1024) {
      setError('File size must be under 12 MB.');
      return;
    }
    setSelectedFile(file);
  };

  const handleAnalyze = async () => {
    if (!selectedFile) {
      setError('Please choose a PDF, DOCX, XLSX, PPTX, TXT, or image file first.');
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const base64Data = await readFileAsBase64(selectedFile);
      let mimeType = selectedFile.type;
      if (!mimeType) {
        const lower = selectedFile.name.toLowerCase();
        if (lower.endsWith('.pdf')) mimeType = 'application/pdf';
        else if (lower.endsWith('.docx'))
          mimeType = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
        else if (lower.endsWith('.xlsx'))
          mimeType = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
        else if (lower.endsWith('.pptx'))
          mimeType = 'application/vnd.openxmlformats-officedocument.presentationml.presentation';
        else if (lower.endsWith('.txt')) mimeType = 'text/plain';
      }

      const res = await authFetch('/api/ai/analyze-document', {
        method: 'POST',
        body: JSON.stringify({
          fileName: selectedFile.name,
          mimeType,
          base64Data,
          analysisMode: mode,
          customQuestion: question,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Analysis failed.');
      setResult(data as AnalysisResult);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to analyze document.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-5">
      <div>
        <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
          <FileSearch className="w-5 h-5 text-blue-600" />
          {title}
        </h3>
        <p className="text-sm text-slate-500 mt-1">{subtitle}</p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-end">
        <div className="md:col-span-5">
          <label className="block text-xs font-semibold text-slate-600 mb-1.5">
            Upload File (PDF, DOCX, XLSX, PPTX, Image)
          </label>
          <label className="flex items-center gap-2.5 px-3.5 py-2.5 border border-dashed border-slate-300 rounded-xl bg-slate-50 hover:bg-slate-100 transition-colors cursor-pointer text-sm text-slate-700">
            <FileUp className="w-4 h-4 text-indigo-600 shrink-0" />
            <span className="truncate">{selectedFile ? selectedFile.name : 'Choose a file...'}</span>
            <input type="file" accept={ACCEPTED_MIME} onChange={handleFileChange} className="hidden" />
          </label>
        </div>

        <div className="md:col-span-5">
          <label className="block text-xs font-semibold text-slate-600 mb-1.5">
            Specific Question (Optional)
          </label>
          <input
            type="text"
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder="e.g., What credits or skills are verified here?"
            className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
          />
        </div>

        <div className="md:col-span-2">
          <button
            type="button"
            onClick={handleAnalyze}
            disabled={loading || !selectedFile}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-gradient-to-r from-blue-600 to-violet-600 hover:from-blue-700 hover:to-violet-700 rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
          >
            {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
            {loading ? 'Analyzing' : 'Analyze'}
          </button>
        </div>
      </div>

      {error && (
        <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-sm text-rose-700">{error}</div>
      )}

      {result && (
        <div className="pt-4 border-t border-slate-100 space-y-4">
          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
            <p className="text-xs font-semibold text-indigo-600 uppercase tracking-wider">Document Summary</p>
            <p className="text-sm text-slate-800 leading-relaxed">{result.summary}</p>
            {result.answerToQuestion && (
              <p className="text-sm text-slate-700 pt-2 border-t border-slate-200">
                <strong className="font-semibold text-slate-900">Answer: </strong>
                {result.answerToQuestion}
              </p>
            )}
          </div>

          {result.structuredHighlights && result.structuredHighlights.length > 0 && (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {result.structuredHighlights.map((item, idx) => (
                <div key={idx} className="p-3 rounded-xl border border-slate-200 bg-white">
                  <p className="text-xs text-slate-500">{item.label}</p>
                  <p className="text-sm font-semibold text-slate-900 mt-0.5">{item.value}</p>
                </div>
              ))}
            </div>
          )}

          {result.keyPoints && result.keyPoints.length > 0 && (
            <div>
              <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-2">Key Takeaways</p>
              <ul className="space-y-1.5 text-sm text-slate-700 list-disc pl-5">
                {result.keyPoints.map((pt, idx) => (
                  <li key={idx}>{pt}</li>
                ))}
              </ul>
            </div>
          )}

          {result.extractedSkills && result.extractedSkills.length > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
              <div className="text-xs text-slate-600">
                <span className="font-semibold text-slate-900">Extracted Skills: </span>
                {result.extractedSkills.join(' · ')}
              </div>
              {onApplyExtractedSkills && (
                <button
                  type="button"
                  onClick={() => onApplyExtractedSkills(result.extractedSkills)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-indigo-700 bg-indigo-50 hover:bg-indigo-100 rounded-lg transition-colors cursor-pointer"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  Add Extracted Skills to Profile
                </button>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

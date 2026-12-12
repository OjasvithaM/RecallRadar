import { useState, type FormEvent } from 'react';
import { AlertTriangle, Check, Edit3, FileText, Upload } from 'lucide-react';
import type { ExtractedRecallField, RecallBundleResponse } from '../types/recall';
import { EmptyState } from '../components/shared/EmptyState';
import { SkeletonLoader } from '../components/shared/SkeletonLoader';

interface RecallIntelligencePageProps {
  investigationId: string | null;
  bundle: RecallBundleResponse | null;
  loading: boolean;
  onUploadNotice: (formData: FormData) => Promise<void>;
  onUpdateField: (fieldId: string, value: string) => Promise<void>;
  onLoadDemo: () => void;
}

export function RecallIntelligencePage({
  investigationId,
  bundle,
  loading,
  onUploadNotice,
  onUpdateField,
  onLoadDemo,
}: RecallIntelligencePageProps) {
  const [file, setFile] = useState<File | null>(null);
  const [textContent, setTextContent] = useState('');
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState('');
  const [editingFieldId, setEditingFieldId] = useState<string | null>(null);
  const [editValue, setEditValue] = useState('');

  if (loading) return <SkeletonLoader rows={6} />;

  if (!investigationId) {
    return (
      <EmptyState
        title="No Active Investigation Selected"
        description="Select an existing investigation or load the demonstration case to inspect Gemini recall document extraction."
        primaryAction={{ label: 'Load Demo Investigation', onClick: onLoadDemo }}
      />
    );
  }

  const handleExtract = async (e: FormEvent) => {
    e.preventDefault();
    if (!file && !textContent.trim()) {
      setError('Attach a PDF/TXT/MD recall notice or paste notice text below.');
      return;
    }
    setError('');
    setUploading(true);
    try {
      const formData = new FormData();
      if (file) formData.append('file', file);
      if (textContent.trim()) formData.append('textContent', textContent.trim());
      await onUploadNotice(formData);
      setFile(null);
      setTextContent('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Extraction failed.');
    } finally {
      setUploading(false);
    }
  };

  const startEdit = (field: ExtractedRecallField) => {
    setEditingFieldId(field.id);
    setEditValue(field.fieldValue);
  };

  const saveEdit = async (fieldId: string) => {
    if (!editValue.trim()) return;
    await onUpdateField(fieldId, editValue.trim());
    setEditingFieldId(null);
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-slate-100">AI Recall Intelligence Engine</h1>
        <p className="mt-1 text-sm text-slate-400">
          Upload manufacturer recall notices (PDF, TXT, MD) for structured Gemini extraction. Missing identifiers are explicitly marked unknown and never fabricated.
        </p>
      </div>

      {/* Ingestion Form */}
      <form
        onSubmit={handleExtract}
        className="rounded-lg border border-slate-800/80 bg-[#0F172A] p-5 space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-slate-100">
            Ingest Recall Notice Document
          </h2>
          <span className="text-xs text-slate-400">Supported: PDF, TXT, MD (max 15 MB)</span>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div>
            <label htmlFor="notice-file" className="block text-xs font-medium text-slate-300 mb-1.5">
              Upload Recall Notice File
            </label>
            <input
              id="notice-file"
              type="file"
              accept=".pdf,.txt,.md"
              onChange={(e) => setFile(e.target.files?.[0] ?? null)}
              className="block w-full text-xs text-slate-300 file:mr-3 file:py-2 file:px-3 file:rounded-md file:border file:border-slate-700 file:bg-slate-900 file:text-slate-200 file:font-medium hover:file:bg-slate-800 cursor-pointer"
            />
            {file && (
              <p className="mt-1.5 text-xs text-cyan-300 font-mono">
                Selected: {file.name} ({Math.round(file.size / 1024)} KB)
              </p>
            )}
          </div>

          <div>
            <label htmlFor="notice-text" className="block text-xs font-medium text-slate-300 mb-1.5">
              Or Paste Raw Recall Notice Text
            </label>
            <textarea
              id="notice-text"
              rows={3}
              value={textContent}
              onChange={(e) => setTextContent(e.target.value)}
              placeholder="Paste recall bulletin text, product identifiers, affected lot numbers, and safety instructions..."
              className="w-full rounded-md border border-slate-700 bg-[#080D1A] px-3 py-2 text-xs text-slate-100 placeholder:text-slate-500 focus:border-cyan-500 focus:outline-none"
            />
          </div>
        </div>

        {error && (
          <div className="rounded-md border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-300">
            {error}
          </div>
        )}

        <div className="flex items-center justify-end">
          <button
            type="submit"
            disabled={uploading}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-md bg-cyan-500 text-slate-950 text-xs font-semibold hover:bg-cyan-400 disabled:opacity-50 cursor-pointer"
          >
            <Upload className="w-3.5 h-3.5" />
            {uploading ? 'Extracting with Gemini...' : 'Extract Structured Recall Fields'}
          </button>
        </div>
      </form>

      {!bundle?.notice ? (
        <EmptyState
          title="No Recall Notice Extracted Yet"
          description="Upload a recall notice PDF or paste a recall bulletin above to populate structured product identifiers, dates, regions, and Recall DNA."
          icon={<FileText className="w-6 h-6" />}
        />
      ) : (
        <div className="grid grid-cols-1 xl:grid-cols-3 gap-4">
          {/* Structured Fields Editor */}
          <div className="xl:col-span-2 rounded-lg border border-slate-800/80 bg-[#0F172A] overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-800 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-semibold text-slate-100">
                  Validated Structured Extraction
                </h2>
                <p className="text-xs text-slate-400 mt-0.5">
                  Source: <span className="font-mono text-slate-300">{bundle.notice.filename}</span>
                </p>
              </div>
              <span className="text-xs text-slate-400 font-mono tabular-nums">
                {bundle.fields.filter((f) => f.isUnknown).length} unknown ·{' '}
                {bundle.fields.filter((f) => f.isAmbiguous).length} ambiguous
              </span>
            </div>

            <div className="divide-y divide-slate-800/80">
              {bundle.fields.map((field) => (
                <div
                  key={field.id}
                  className="px-5 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 hover:bg-slate-900/40"
                >
                  <div className="sm:w-1/3">
                    <div className="text-xs font-medium text-slate-300 flex items-center gap-2">
                      <span>{field.fieldLabel}</span>
                      {field.userEdited && (
                        <span className="text-[11px] text-cyan-400">(edited)</span>
                      )}
                    </div>
                    {field.isAmbiguous && (
                      <div className="mt-1 inline-flex items-start gap-1 text-[11px] text-amber-400">
                        <AlertTriangle className="w-3 h-3 shrink-0 mt-0.5" />
                        <span>{field.ambiguityNote}</span>
                      </div>
                    )}
                  </div>

                  <div className="flex-1 flex items-center justify-between gap-2">
                    {editingFieldId === field.id ? (
                      <div className="flex-1 flex items-center gap-2">
                        <input
                          type="text"
                          value={editValue}
                          onChange={(e) => setEditValue(e.target.value)}
                          aria-label={`Edit ${field.fieldLabel}`}
                          className="flex-1 rounded border border-cyan-500 bg-[#080D1A] px-2.5 py-1 text-xs text-slate-100 font-mono focus:outline-none"
                        />
                        <button
                          type="button"
                          onClick={() => saveEdit(field.id)}
                          aria-label={`Save ${field.fieldLabel}`}
                          className="p-1.5 rounded bg-cyan-500 text-slate-950 hover:bg-cyan-400 cursor-pointer"
                        >
                          <Check className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ) : (
                      <>
                        <span
                          className={`text-xs font-mono break-words ${
                            field.isUnknown ? 'text-slate-500 italic' : 'text-slate-100'
                          }`}
                        >
                          {field.fieldValue}
                        </span>
                        <button
                          type="button"
                          onClick={() => startEdit(field)}
                          aria-label={`Edit ${field.fieldLabel}`}
                          className="p-1.5 rounded text-slate-400 hover:text-cyan-300 hover:bg-slate-800 shrink-0 cursor-pointer"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                      </>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Preserved Source Document */}
          <div className="rounded-lg border border-slate-800/80 bg-[#0F172A] p-5 flex flex-col">
            <h2 className="text-sm font-semibold text-slate-100">Original Source Document</h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Preserved verbatim for evidence traceability
            </p>
            <pre className="mt-3 flex-1 max-h-[540px] overflow-y-auto rounded-md border border-slate-800 bg-[#080D1A] p-3.5 text-xs font-mono text-slate-300 whitespace-pre-wrap leading-relaxed">
              {bundle.notice.rawText}
            </pre>
          </div>
        </div>
      )}
    </div>
  );
}

import { useState, type FormEvent } from 'react';
import type { SeverityLevel } from '../../types/recall';

interface NewInvestigationModalProps {
  open: boolean;
  onClose: () => void;
  onCreate: (data: { title: string; description: string; severity: SeverityLevel }) => Promise<void>;
}

export function NewInvestigationModal({ open, onClose, onCreate }: NewInvestigationModalProps) {
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [severity, setSeverity] = useState<SeverityLevel>('high');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  if (!open) return null;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      setError('Please enter an investigation title.');
      return;
    }
    setSubmitting(true);
    setError('');
    try {
      await onCreate({ title: title.trim(), description: description.trim(), severity });
      setTitle('');
      setDescription('');
      setSeverity('high');
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not create investigation.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="new-inv-title"
    >
      <div className="w-full max-w-lg rounded-lg border border-slate-800 bg-[#0F172A] p-6 shadow-xl">
        <h2 id="new-inv-title" className="text-lg font-semibold text-slate-100">
          Start New Recall Investigation
        </h2>
        <p className="mt-1 text-sm text-slate-400">
          Initialize a workspace to upload a manufacturer recall notice and cross-reference your supply chain datasets.
        </p>

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          <div>
            <label htmlFor="inv-title" className="block text-xs font-medium text-slate-300 mb-1.5">
              Investigation Title
            </label>
            <input
              id="inv-title"
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g., Horizon Dairy Batch 204 Undeclared Soy Investigation"
              className="w-full rounded-md border border-slate-700 bg-[#080D1A] px-3 py-2 text-sm text-slate-100 placeholder:text-slate-500 focus:border-cyan-500 focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="inv-severity" className="block text-xs font-medium text-slate-300 mb-1.5">
              Initial Severity Classification
            </label>
            <select
              id="inv-severity"
              value={severity}
              onChange={(e) => setSeverity(e.target.value as SeverityLevel)}
              className="w-full rounded-md border border-slate-700 bg-[#080D1A] px-3 py-2 text-sm text-slate-100 focus:border-cyan-500 focus:outline-none"
            >
              <option value="critical">Critical (Class I / Allergen / Safety Hazard)</option>
              <option value="high">High (Class II / Regulatory Notice)</option>
              <option value="moderate">Moderate (Quality / Labeling Defect)</option>
              <option value="low">Low (Advisory / Voluntary Check)</option>
            </select>
          </div>

          <div>
            <label htmlFor="inv-desc" className="block text-xs font-medium text-slate-300 mb-1.5">
              Scope & Context
            </label>
            <textarea
              id="inv-desc"
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Summarize recall source, affected regions, or warehouses in scope..."
              className="w-full rounded-md border border-slate-700 bg-[#080D1A] px-3 py-2 text-sm text-slate-100 placeholder:text-slate-500 focus:border-cyan-500 focus:outline-none"
            />
          </div>

          {error && <p className="text-xs text-rose-400">{error}</p>}

          <div className="flex items-center justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm font-medium rounded-md border border-slate-700 bg-slate-900 text-slate-300 hover:bg-slate-800 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-4 py-2 text-sm font-medium rounded-md bg-cyan-500 text-slate-950 hover:bg-cyan-400 disabled:opacity-50 cursor-pointer"
            >
              {submitting ? 'Creating...' : 'Create Investigation'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

import { useState, type FormEvent } from 'react';
import { X } from 'lucide-react';
import type { AuditEventItem } from '../../types/recall';

interface CorrectionModalProps {
  targetEvent: AuditEventItem | null;
  onClose: () => void;
  onSubmit: (eventId: string, body: { reason: string; correctedValue: string; actor: string }) => Promise<void>;
}

export function CorrectionModal({ targetEvent, onClose, onSubmit }: CorrectionModalProps) {
  const [reason, setReason] = useState('');
  const [correctedValue, setCorrectedValue] = useState('');
  const [actor, setActor] = useState('Lead Compliance Investigator');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  if (!targetEvent) return null;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!reason.trim() || !correctedValue.trim()) {
      setError('Provide both a correction reason and the corrected value or clarification.');
      return;
    }
    setError('');
    setSubmitting(true);
    try {
      await onSubmit(targetEvent.id, {
        reason: reason.trim(),
        correctedValue: correctedValue.trim(),
        actor: actor.trim() || 'Lead Compliance Investigator',
      });
      setReason('');
      setCorrectedValue('');
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to append correction event.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="correction-modal-title"
    >
      <div className="w-full max-w-lg rounded-lg border border-slate-800 bg-[#0F172A] shadow-2xl">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-800">
          <div>
            <h2 id="correction-modal-title" className="text-base font-semibold text-slate-100">
              Record Append-Only Audit Correction
            </h2>
            <p className="text-xs text-slate-400 font-mono mt-0.5">
              Target Event: {targetEvent.id} ({targetEvent.eventType})
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="p-1.5 rounded text-slate-400 hover:text-slate-100 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4 text-xs">
          <div className="rounded border border-slate-800 bg-[#080D1A] p-3 text-slate-300">
            <div className="text-slate-500 mb-1">Original Historical Entry (Preserved Untouched):</div>
            <div>{targetEvent.summary}</div>
          </div>

          <div>
            <label htmlFor="corr-actor" className="block font-medium text-slate-300 mb-1">
              Reviewer / Authorizing User
            </label>
            <input
              id="corr-actor"
              type="text"
              value={actor}
              onChange={(e) => setActor(e.target.value)}
              className="w-full rounded-md border border-slate-700 bg-[#080D1A] px-3 py-2 text-slate-100 focus:border-cyan-500 focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="corr-value" className="block font-medium text-slate-300 mb-1">
              Corrected Value / Superseding Statement
            </label>
            <input
              id="corr-value"
              type="text"
              value={correctedValue}
              onChange={(e) => setCorrectedValue(e.target.value)}
              placeholder="e.g., Confirmed supplier batch code LOT-2026-104 after QA re-inspection"
              className="w-full rounded-md border border-slate-700 bg-[#080D1A] px-3 py-2 text-slate-100 placeholder:text-slate-500 focus:border-cyan-500 focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="corr-reason" className="block font-medium text-slate-300 mb-1">
              Justification / Correction Reason
            </label>
            <textarea
              id="corr-reason"
              rows={2}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Explain why an amending audit entry is being appended..."
              className="w-full rounded-md border border-slate-700 bg-[#080D1A] px-3 py-2 text-slate-100 placeholder:text-slate-500 focus:border-cyan-500 focus:outline-none"
            />
          </div>

          {error && (
            <div className="rounded border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-rose-300">
              {error}
            </div>
          )}

          <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-slate-800">
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-2 rounded-md border border-slate-700 text-slate-300 hover:bg-slate-800 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-4 py-2 rounded-md bg-cyan-500 text-slate-950 font-semibold hover:bg-cyan-400 disabled:opacity-50 cursor-pointer"
            >
              {submitting ? 'Appending...' : 'Append Correction Event'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

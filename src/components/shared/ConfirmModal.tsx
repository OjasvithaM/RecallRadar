import { useState } from 'react';

interface ConfirmModalProps {
  open: boolean;
  title: string;
  description: string;
  confirmLabel: string;
  requireNotes?: boolean;
  notesLabel?: string;
  onConfirm: (notes: string) => void;
  onCancel: () => void;
}

export function ConfirmModal({
  open,
  title,
  description,
  confirmLabel,
  requireNotes = false,
  notesLabel = 'Reviewer notes',
  onConfirm,
  onCancel,
}: ConfirmModalProps) {
  const [notes, setNotes] = useState('');

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-modal-title"
    >
      <div className="w-full max-w-md rounded-lg border border-slate-800 bg-[#0F172A] p-6 shadow-xl">
        <h3 id="confirm-modal-title" className="text-base font-semibold text-slate-100">
          {title}
        </h3>
        <p className="mt-2 text-sm text-slate-400 leading-relaxed">{description}</p>

        <div className="mt-4">
          <label htmlFor="modal-notes" className="block text-xs font-medium text-slate-300 mb-1.5">
            {notesLabel} {requireNotes ? '(required)' : '(optional)'}
          </label>
          <textarea
            id="modal-notes"
            rows={3}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Record rationale for audit ledger..."
            className="w-full rounded-md border border-slate-700 bg-[#080D1A] px-3 py-2 text-sm text-slate-100 placeholder:text-slate-500 focus:border-cyan-500 focus:outline-none"
          />
        </div>

        <div className="mt-5 flex items-center justify-end gap-3">
          <button
            type="button"
            onClick={() => {
              setNotes('');
              onCancel();
            }}
            className="px-4 py-2 text-sm font-medium rounded-md border border-slate-700 bg-slate-900 text-slate-300 hover:bg-slate-800 cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={requireNotes && !notes.trim()}
            onClick={() => {
              const out = notes.trim();
              setNotes('');
              onConfirm(out);
            }}
            className="px-4 py-2 text-sm font-medium rounded-md bg-cyan-500 text-slate-950 hover:bg-cyan-400 disabled:opacity-40 cursor-pointer"
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}

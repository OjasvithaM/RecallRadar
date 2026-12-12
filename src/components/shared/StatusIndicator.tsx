import { AlertTriangle, CheckCircle2, HelpCircle, XCircle } from 'lucide-react';

interface StatusIndicatorProps {
  status: string;
  label?: string;
}

export function StatusIndicator({ status, label }: StatusIndicatorProps) {
  const s = status.toLowerCase();

  if (s === 'verified' || s === 'approved' || s === 'completed' || s === 'nominal' || s === 'tp' || s === 'tn') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-400 whitespace-nowrap">
        <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
        <span>{label ?? status}</span>
      </span>
    );
  }

  if (s === 'probable' || s === 'pending_approval' || s === 'in_progress' || s === 'moderate' || s === 'high' || s === 'partially_verified') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-400 whitespace-nowrap">
        <AlertTriangle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
        <span>{label ?? status}</span>
      </span>
    );
  }

  if (s === 'critical' || s === 'rejected' || s === 'fp' || s === 'fn') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-rose-400 whitespace-nowrap">
        <XCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
        <span>{label ?? status}</span>
      </span>
    );
  }

  return (
    <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-400 whitespace-nowrap">
      <HelpCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
      <span>{label ?? status}</span>
    </span>
  );
}

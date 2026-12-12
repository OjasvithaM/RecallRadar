import { useState } from 'react';
import { ArrowRight, ClipboardCheck, ShieldAlert } from 'lucide-react';
import type { ActionStatus, ProposedActionItem } from '../types/recall';
import { ConfirmModal } from '../components/shared/ConfirmModal';
import { EmptyState } from '../components/shared/EmptyState';
import { SkeletonLoader } from '../components/shared/SkeletonLoader';
import { StatusIndicator } from '../components/shared/StatusIndicator';

const WORKFLOW_STAGES: Array<{ status: ActionStatus; label: string }> = [
  { status: 'recommended', label: 'Recommended' },
  { status: 'pending_approval', label: 'Pending Approval' },
  { status: 'approved', label: 'Approved' },
  { status: 'in_progress', label: 'In Progress' },
  { status: 'completed', label: 'Completed' },
];

const NEXT_TRANSITION: Record<ActionStatus, { next: ActionStatus; buttonLabel: string } | null> = {
  recommended: { next: 'pending_approval', buttonLabel: 'Submit for Approval' },
  pending_approval: { next: 'approved', buttonLabel: 'Approve Action' },
  approved: { next: 'in_progress', buttonLabel: 'Start Execution' },
  in_progress: { next: 'completed', buttonLabel: 'Mark Completed' },
  completed: null,
};

interface ActionCentrePageProps {
  actions: ProposedActionItem[];
  loading: boolean;
  onTransition: (actionId: string, nextStatus: ActionStatus, notes: string) => Promise<void>;
  onLoadDemo: () => void;
}

export function ActionCentrePage({
  actions,
  loading,
  onTransition,
  onLoadDemo,
}: ActionCentrePageProps) {
  const [pendingConfirm, setPendingConfirm] = useState<{
    action: ProposedActionItem;
    nextStatus: ActionStatus;
    label: string;
  } | null>(null);

  if (loading) return <SkeletonLoader rows={5} />;

  if (actions.length === 0) {
    return (
      <EmptyState
        title="No Proposed Recall Actions Yet"
        description="Proposed quarantine, supplier verification, and notification draft tasks are generated automatically after recall matching completes."
        icon={<ClipboardCheck className="w-6 h-6" />}
        primaryAction={{ label: 'Load Demo Investigation', onClick: onLoadDemo }}
      />
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-slate-100">Intelligent Recall Action Centre</h1>
          <p className="mt-1 text-sm text-slate-400">
            Human-governed action planning workflow. No stock holds, external emails, or customer notices are dispatched automatically.
          </p>
        </div>

        <div className="inline-flex items-center gap-2 rounded-md border border-amber-500/30 bg-amber-500/10 px-3 py-1.5 text-xs text-amber-300">
          <ShieldAlert className="w-4 h-4 shrink-0" />
          <span>Human Approval Required Before Execution</span>
        </div>
      </div>

      {/* Stage Summary Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
        {WORKFLOW_STAGES.map((stage) => (
          <div
            key={stage.status}
            className="rounded-lg border border-slate-800/80 bg-[#0F172A] px-4 py-3"
          >
            <div className="text-xs text-slate-400">{stage.label}</div>
            <div className="mt-1 font-mono text-xl font-semibold text-slate-100 tabular-nums">
              {actions.filter((a) => a.status === stage.status).length}
            </div>
          </div>
        ))}
      </div>

      {/* Action List */}
      <div className="space-y-3">
        {actions.map((action) => {
          const transition = NEXT_TRANSITION[action.status];
          return (
            <div
              key={action.id}
              className="rounded-lg border border-slate-800/80 bg-[#0F172A] p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
            >
              <div className="space-y-1.5 flex-1">
                <div className="flex flex-wrap items-center gap-3 text-xs">
                  <StatusIndicator status={action.status} label={action.status.replace('_', ' ')} />
                  <span aria-hidden="true" className="text-slate-600">·</span>
                  <span className="text-slate-400 capitalize">Priority: {action.priority}</span>
                  <span aria-hidden="true" className="text-slate-600">·</span>
                  <span className="font-mono text-slate-400 tabular-nums">
                    {action.targetRecordCount} linked record(s)
                  </span>
                  <span aria-hidden="true" className="text-slate-600">·</span>
                  <span className="text-slate-400">Owner: {action.assignedTo}</span>
                </div>

                <h2 className="text-base font-semibold text-slate-100">{action.title}</h2>
                <p className="text-xs text-slate-400 leading-relaxed max-w-3xl">
                  {action.description}
                </p>

                {action.reviewerNotes && (
                  <div className="pt-1 text-xs text-cyan-300">
                    Reviewer Note: <span className="text-slate-300">{action.reviewerNotes}</span>
                  </div>
                )}
              </div>

              <div className="flex items-center gap-2.5 shrink-0">
                {transition ? (
                  <button
                    type="button"
                    onClick={() =>
                      setPendingConfirm({
                        action,
                        nextStatus: transition.next,
                        label: transition.buttonLabel,
                      })
                    }
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md bg-cyan-500 text-slate-950 text-xs font-semibold hover:bg-cyan-400 cursor-pointer whitespace-nowrap"
                  >
                    <span>{transition.buttonLabel}</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                ) : (
                  <span className="text-xs font-medium text-emerald-400 px-3 py-1.5 border border-emerald-500/30 rounded-md">
                    Workflow Completed
                  </span>
                )}
              </div>
            </div>
          );
        })}
      </div>

      <ConfirmModal
        open={Boolean(pendingConfirm)}
        title={pendingConfirm ? `${pendingConfirm.label}: ${pendingConfirm.action.title}` : ''}
        description={
          pendingConfirm?.nextStatus === 'approved'
            ? 'Approving this action authorizes internal compliance personnel to proceed. Remember that RecallRadar AI never dispatches external notifications or automated holds.'
            : 'Confirm advancing this action in the human-reviewed investigation workflow. This transition is permanently logged in the Evidence Ledger.'
        }
        confirmLabel={pendingConfirm?.label ?? 'Confirm'}
        requireNotes={pendingConfirm?.nextStatus === 'approved'}
        notesLabel="Approval / execution notes"
        onCancel={() => setPendingConfirm(null)}
        onConfirm={async (notes) => {
          if (!pendingConfirm) return;
          await onTransition(pendingConfirm.action.id, pendingConfirm.nextStatus, notes);
          setPendingConfirm(null);
        }}
      />
    </div>
  );
}

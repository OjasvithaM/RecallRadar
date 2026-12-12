import { AlertCircle, ArrowRight, FilePlus2, SearchCheck } from 'lucide-react';
import type { EvidenceGapItem } from '../../types/recall';
import { StatusIndicator } from '../shared/StatusIndicator';

interface EvidenceGapHunterPanelProps {
  gaps: EvidenceGapItem[];
  onInspectMatch: (matchId: string) => void;
  onOpenSupplement: (matchId: string) => void;
}

export function EvidenceGapHunterPanel({
  gaps,
  onInspectMatch,
  onOpenSupplement,
}: EvidenceGapHunterPanelProps) {
  if (gaps.length === 0) {
    return (
      <div className="rounded-lg border border-slate-800/80 bg-[#0F172A] p-8 text-center">
        <SearchCheck className="w-7 h-7 text-emerald-400 mx-auto" />
        <h2 className="mt-3 text-sm font-semibold text-slate-200">
          No Open Evidence Gaps on Pending Matches
        </h2>
        <p className="mt-1 text-xs text-slate-400 max-w-md mx-auto">
          All probable and unresolved candidate matches have complete identifiers or have already been verified by a human reviewer.
        </p>
      </div>
    );
  }

  const criticalCount = gaps.filter((g) => g.priority === 'critical').length;

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        <div className="rounded-lg border border-slate-800/80 bg-[#0F172A] p-4">
          <div className="text-xs text-slate-400">Matches With Open Gaps</div>
          <div className="mt-1.5 font-mono text-2xl font-semibold text-amber-300 tabular-nums">
            {gaps.length}
          </div>
          <div className="mt-1 text-[11px] text-slate-500">
            Probable, unresolved, or escalated records
          </div>
        </div>
        <div className="rounded-lg border border-slate-800/80 bg-[#0F172A] p-4">
          <div className="text-xs text-slate-400">Critical Resolution Priority</div>
          <div className="mt-1.5 font-mono text-2xl font-semibold text-rose-300 tabular-nums">
            {criticalCount}
          </div>
          <div className="mt-1 text-[11px] text-slate-500">
            Missing SKU, GTIN, and Lot or carrying conflicts
          </div>
        </div>
        <div className="rounded-lg border border-cyan-500/30 bg-cyan-500/10 p-4 text-xs text-cyan-200">
          <div className="font-semibold">Closed-Loop Evidence Resolution</div>
          <p className="mt-1 text-[11px] text-cyan-100/90 leading-relaxed">
            When suppliers or warehouses send new GTINs, SKUs, or lot certificates, submit them directly to re-score the match and log provenance in Evidence &amp; Audit.
          </p>
        </div>
      </div>

      <div className="space-y-4">
        {gaps.map((gap) => {
          const priorityTone =
            gap.priority === 'critical'
              ? 'text-rose-300 border-rose-500/30 bg-rose-500/10'
              : gap.priority === 'high'
              ? 'text-amber-300 border-amber-500/30 bg-amber-500/10'
              : 'text-cyan-300 border-cyan-500/30 bg-cyan-500/10';

          return (
            <div
              key={gap.id}
              className="rounded-lg border border-slate-800/80 bg-[#0F172A] p-5 space-y-4"
            >
              <div className="flex flex-wrap items-start justify-between gap-3 pb-3 border-b border-slate-800">
                <div>
                  <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono text-slate-400">
                    <span>{gap.sourceFile}</span>
                    <span>·</span>
                    <span>{gap.sourceRowRef}</span>
                    <span>·</span>
                    <span>{gap.warehouseName}</span>
                    <span>·</span>
                    <span>Record: {gap.recordId}</span>
                  </div>
                  <h3 className="mt-1 text-base font-semibold text-slate-100">
                    {gap.productName}
                  </h3>
                  <div className="mt-1 flex flex-wrap items-center gap-2 text-xs">
                    <StatusIndicator status={gap.classification} />
                    <span className="font-mono text-slate-400 tabular-nums">
                      Score {Math.round(gap.currentScore * 100)}%
                    </span>
                    <span className="text-slate-600">·</span>
                    <span className="text-slate-300">Supplier: {gap.supplierName}</span>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <span className={`px-2.5 py-1 rounded border text-xs font-medium capitalize ${priorityTone}`}>
                    {gap.priority} Priority
                  </span>
                  <button
                    type="button"
                    onClick={() => onInspectMatch(gap.matchId)}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-md border border-slate-700 bg-[#080D1A] text-xs text-slate-200 hover:border-cyan-500/50 cursor-pointer"
                  >
                    Inspect <ArrowRight className="w-3 h-3" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onOpenSupplement(gap.matchId)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-cyan-500 text-slate-950 text-xs font-semibold hover:bg-cyan-400 cursor-pointer"
                  >
                    <FilePlus2 className="w-3.5 h-3.5" />
                    Update With New Evidence
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                <div className="rounded border border-slate-800 bg-[#080D1A] p-3">
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-amber-300">
                    Missing Identifiers &amp; Provenance
                  </div>
                  <div className="mt-1.5 text-slate-200 font-mono">
                    {gap.missingFields.length > 0 ? gap.missingFields.join(' · ') : 'None'}
                  </div>
                  {gap.conflictingFields.length > 0 && (
                    <div className="mt-2 text-rose-300 flex items-start gap-1.5">
                      <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                      <span>Conflicts: {gap.conflictingFields.join(' · ')}</span>
                    </div>
                  )}
                </div>

                <div className="rounded border border-slate-800 bg-[#080D1A] p-3">
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                    Resolution Summary
                  </div>
                  <p className="mt-1.5 text-slate-300 leading-relaxed">{gap.resolutionGuidance}</p>
                </div>
              </div>

              <div className="space-y-2">
                <div className="text-xs font-semibold text-slate-200">
                  Specific Evidence Recommended to Resolve Match
                </div>
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-2.5">
                  {gap.recommendedEvidence.map((rec, idx) => (
                    <div
                      key={idx}
                      className="rounded border border-slate-800 bg-[#080D1A] p-3 text-xs space-y-1"
                    >
                      <div className="flex items-center justify-between gap-2 text-[11px]">
                        <span className="font-mono text-cyan-300 font-medium">
                          Target: {rec.missingOrConflictingField}
                        </span>
                        <span className="text-slate-400">Owner: {rec.targetOwner}</span>
                      </div>
                      <p className="text-slate-200">{rec.action}</p>
                      <p className="text-[11px] text-slate-400">{rec.expectedImpact}</p>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

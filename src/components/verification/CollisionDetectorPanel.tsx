import { AlertTriangle, ArrowRight, ShieldAlert } from 'lucide-react';
import type { IdentityCollisionItem } from '../../types/recall';

interface CollisionDetectorPanelProps {
  collisions: IdentityCollisionItem[];
  onInspectMatch: (matchId: string) => void;
}

export function CollisionDetectorPanel({
  collisions,
  onInspectMatch,
}: CollisionDetectorPanelProps) {
  if (collisions.length === 0) {
    return (
      <div className="rounded-lg border border-slate-800/80 bg-[#0F172A] p-8 text-center">
        <ShieldAlert className="w-7 h-7 text-slate-500 mx-auto" />
        <h2 className="mt-3 text-sm font-semibold text-slate-200">
          No Identity Collisions Detected
        </h2>
        <p className="mt-1 text-xs text-slate-400 max-w-md mx-auto">
          No near-miss product names, shared-lot variant traps, or conflicting cross-record attributes were detected in the current dataset.
        </p>
      </div>
    );
  }

  const criticalCount = collisions.filter((c) => c.severity === 'critical').length;
  const keepSeparateCount = collisions.filter((c) => c.verdict === 'keep_separate').length;

  return (
    <div className="space-y-4">
      {/* Guardrail Notice & Counts */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        <div className="rounded-lg border border-slate-800/80 bg-[#0F172A] p-4">
          <div className="text-xs text-slate-400">Collision Pairs Flagged</div>
          <div className="mt-1.5 font-mono text-2xl font-semibold text-slate-100 tabular-nums">
            {collisions.length}
          </div>
          <div className="mt-1 text-[11px] text-slate-500">
            Recall near-misses &amp; cross-record conflicts
          </div>
        </div>
        <div className="rounded-lg border border-slate-800/80 bg-[#0F172A] p-4">
          <div className="text-xs text-slate-400">Keep-Separate Verdicts</div>
          <div className="mt-1.5 font-mono text-2xl font-semibold text-rose-300 tabular-nums">
            {keepSeparateCount}
          </div>
          <div className="mt-1 text-[11px] text-slate-500">
            {criticalCount} critical false-positive trap(s) blocked
          </div>
        </div>
        <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 p-4 text-xs text-amber-200">
          <div className="font-semibold flex items-center gap-1.5">
            <AlertTriangle className="w-3.5 h-3.5 text-amber-400 shrink-0" />
            Anti-Fuzzy-Only Policy
          </div>
          <p className="mt-1 text-[11px] text-amber-100/90 leading-relaxed">
            High name similarity never proves identity when GTIN, SKU, Model, Package Size, Core Variant, or Batch diverges.
          </p>
        </div>
      </div>

      {/* Collision Cards */}
      <div className="space-y-4">
        {collisions.map((col) => {
          const verdictLabel =
            col.verdict === 'keep_separate'
              ? 'Keep Separate'
              : col.verdict === 'review_alias_risk'
              ? 'Review Exception'
              : 'Link Confirmed Alias';
          const verdictTone =
            col.verdict === 'keep_separate'
              ? 'text-rose-300 border-rose-500/30 bg-rose-500/10'
              : 'text-amber-300 border-amber-500/30 bg-amber-500/10';

          return (
            <div
              key={col.id}
              className="rounded-lg border border-slate-800/80 bg-[#0F172A] p-5 space-y-4"
            >
              <div className="flex flex-wrap items-start justify-between gap-3 pb-3 border-b border-slate-800">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono">
                    <span className="text-cyan-400 uppercase">
                      {col.scope === 'recall_vs_record'
                        ? 'Recall vs Business Record'
                        : 'Cross-Record Collision'}
                    </span>
                    <span className="text-slate-600">·</span>
                    <span className="text-slate-300 tabular-nums">
                      Name Similarity: {Math.round(col.nameSimilarity * 100)}%
                    </span>
                    <span className="text-slate-600">·</span>
                    <span
                      className={
                        col.severity === 'critical'
                          ? 'text-rose-400 uppercase font-semibold'
                          : col.severity === 'high'
                          ? 'text-amber-400 uppercase font-semibold'
                          : 'text-slate-300 uppercase'
                      }
                    >
                      {col.severity} risk
                    </span>
                  </div>
                  <h3 className="text-sm font-semibold text-slate-100">
                    {col.leftLabel} <span className="text-slate-500 font-normal">vs</span>{' '}
                    {col.rightLabel}
                  </h3>
                  <div className="text-[11px] font-mono text-slate-400">
                    {col.leftRef} ↔ {col.rightRef}
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <span className={`px-2.5 py-1 rounded border text-xs font-medium ${verdictTone}`}>
                    {verdictLabel}
                  </span>
                  <button
                    type="button"
                    onClick={() => onInspectMatch(col.rightMatchId)}
                    className="inline-flex items-center gap-1 px-3 py-1 rounded-md border border-slate-700 bg-[#080D1A] text-xs text-cyan-300 hover:border-cyan-500/50 hover:text-cyan-200 cursor-pointer"
                  >
                    Inspect Record <ArrowRight className="w-3 h-3" />
                  </button>
                </div>
              </div>

              {/* Reasoning: Why Similar vs Why Keep Separate */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 text-xs">
                <div className="rounded border border-slate-800 bg-[#080D1A] p-3 space-y-1">
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-amber-300">
                    Why Records Appear Similar
                  </div>
                  <p className="text-slate-300 leading-relaxed">{col.whySimilar}</p>
                  {col.sharedSignals.length > 0 && (
                    <div className="pt-1 text-[11px] font-mono text-slate-400">
                      Shared signals: {col.sharedSignals.join(' · ')}
                    </div>
                  )}
                </div>

                <div className="rounded border border-slate-800 bg-[#080D1A] p-3 space-y-1">
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-rose-300">
                    Why Keep Separate vs Link
                  </div>
                  <p className="text-slate-200 leading-relaxed">{col.whySeparateOrLink}</p>
                  <div className="pt-1 text-[11px] text-slate-400">{col.fuzzyGuardrailNote}</div>
                </div>
              </div>

              {/* Side-by-Side Attribute Matrix */}
              <div className="overflow-x-auto rounded border border-slate-800">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#080D1A] border-b border-slate-800 text-slate-400">
                    <tr>
                      <th className="px-3 py-2 font-medium">Attribute</th>
                      <th className="px-3 py-2 font-medium">{col.leftRef}</th>
                      <th className="px-3 py-2 font-medium">{col.rightRef}</th>
                      <th className="px-3 py-2 font-medium">Comparison</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/70">
                    {col.attributeComparison.map((row) => (
                      <tr key={row.field} className="hover:bg-slate-900/40">
                        <td className="px-3 py-1.5 font-medium text-slate-300">{row.field}</td>
                        <td className="px-3 py-1.5 font-mono text-slate-200">{row.leftValue}</td>
                        <td className="px-3 py-1.5 font-mono text-slate-200">{row.rightValue}</td>
                        <td className="px-3 py-1.5 font-mono text-[11px]">
                          {row.status === 'conflict' ? (
                            <span className="text-rose-400 font-semibold">CONFLICT</span>
                          ) : row.status === 'match' ? (
                            <span className="text-emerald-400">ALIGNED</span>
                          ) : (
                            <span className="text-slate-500">MISSING</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

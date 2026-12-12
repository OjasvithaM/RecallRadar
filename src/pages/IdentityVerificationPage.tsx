import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  FilePlus2,
  HelpCircle,
  SearchCheck,
  ShieldAlert,
  XCircle,
} from 'lucide-react';
import type {
  CollisionsAndGapsResponse,
  EvidenceSupplementInput,
  MatchClassification,
  ProductMatchCandidate,
  RecallBundleResponse,
  ReviewerDecision,
} from '../types/recall';
import { CollisionDetectorPanel } from '../components/verification/CollisionDetectorPanel';
import { EvidenceGapHunterPanel } from '../components/verification/EvidenceGapHunterPanel';
import { EvidenceSupplementModal } from '../components/verification/EvidenceSupplementModal';
import { EmptyState } from '../components/shared/EmptyState';
import { SkeletonLoader } from '../components/shared/SkeletonLoader';
import { StatusIndicator } from '../components/shared/StatusIndicator';

interface IdentityVerificationPageProps {
  bundle: RecallBundleResponse | null;
  matches: ProductMatchCandidate[];
  collisionsAndGaps: CollisionsAndGapsResponse | null;
  loading: boolean;
  searchQuery: string;
  onDecision: (matchId: string, decision: ReviewerDecision, notes: string, reviewer?: string) => Promise<void>;
  onSupplementEvidence: (matchId: string, body: EvidenceSupplementInput) => Promise<void>;
  onLoadDemo: () => void;
}

export function IdentityVerificationPage({
  bundle,
  matches,
  collisionsAndGaps,
  loading,
  searchQuery,
  onDecision,
  onSupplementEvidence,
  onLoadDemo,
}: IdentityVerificationPageProps) {
  const [workspaceTab, setWorkspaceTab] = useState<'queue' | 'collisions' | 'gaps'>('queue');
  const [filter, setFilter] = useState<'all' | MatchClassification>('all');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [notes, setNotes] = useState('');
  const [reviewer, setReviewer] = useState('Lead Compliance Investigator');
  const [submitting, setSubmitting] = useState(false);
  const [supplementMatchId, setSupplementMatchId] = useState<string | null>(null);

  const collisions = collisionsAndGaps?.collisions ?? [];
  const evidenceGaps = collisionsAndGaps?.evidenceGaps ?? [];

  const filteredMatches = useMemo(() => {
    return matches.filter((m) => {
      if (filter !== 'all' && m.classification !== filter) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const hay = `${m.recordProductName} ${m.recordSku} ${m.recordBatchNumber} ${m.warehouseName} ${m.supplierName}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [matches, filter, searchQuery]);

  const activeMatch =
    filteredMatches.find((m) => m.id === selectedId) ?? filteredMatches[0] ?? null;

  const activeMatchGap = useMemo(() => {
    if (!activeMatch) return null;
    return evidenceGaps.find((g) => g.matchId === activeMatch.id) ?? null;
  }, [activeMatch, evidenceGaps]);

  const activeMatchCollisions = useMemo(() => {
    if (!activeMatch) return [];
    return collisions.filter(
      (c) => c.rightMatchId === activeMatch.id || c.leftMatchId === activeMatch.id
    );
  }, [activeMatch, collisions]);

  const supplementTargetMatch = useMemo(() => {
    if (!supplementMatchId) return null;
    return matches.find((m) => m.id === supplementMatchId) ?? null;
  }, [supplementMatchId, matches]);

  if (loading) return <SkeletonLoader rows={6} />;

  if (matches.length === 0) {
    return (
      <EmptyState
        title="No Candidate Product Matches Yet"
        description="Upload inventory, invoice, or sales transaction CSV/Excel files in Settings (or load the Demo Investigation) to run the multi-stage Product Identity Reconstruction Engine."
        primaryAction={{ label: 'Load Demo Investigation', onClick: onLoadDemo }}
      />
    );
  }

  const recall = bundle?.extracted;

  const handleDecision = async (decision: ReviewerDecision) => {
    if (!activeMatch) return;
    setSubmitting(true);
    try {
      await onDecision(activeMatch.id, decision, notes, reviewer.trim() || 'Lead Compliance Investigator');
      setNotes('');
    } finally {
      setSubmitting(false);
    }
  };

  const inspectMatchFromSubpanel = (matchId: string) => {
    setFilter('all');
    setSelectedId(matchId);
    const target = matches.find((m) => m.id === matchId);
    if (target) setNotes(target.reviewerNotes || '');
    setWorkspaceTab('queue');
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-slate-100">
            Explainable Identity Verification Centre
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            Inspect side-by-side identifier comparisons, identity collision guardrails, and evidence gaps before confirming product identity.
          </p>
        </div>

        {/* Workspace Mode Tabs: Candidate Queue | Collision Detector | Evidence Gap Hunter */}
        <div className="flex flex-wrap items-center gap-1 p-1 rounded-md bg-[#0F172A] border border-slate-800">
          <button
            type="button"
            onClick={() => setWorkspaceTab('queue')}
            className={`px-3 py-1.5 text-xs font-medium rounded cursor-pointer whitespace-nowrap transition-colors ${
              workspaceTab === 'queue'
                ? 'bg-cyan-500 text-slate-950'
                : 'text-slate-400 hover:text-slate-100'
            }`}
          >
            Candidate Queue ({matches.length})
          </button>
          <button
            type="button"
            onClick={() => setWorkspaceTab('collisions')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded cursor-pointer whitespace-nowrap transition-colors ${
              workspaceTab === 'collisions'
                ? 'bg-cyan-500 text-slate-950'
                : 'text-slate-400 hover:text-slate-100'
            }`}
          >
            <ShieldAlert className="w-3.5 h-3.5" />
            Collision Detector ({collisions.length})
          </button>
          <button
            type="button"
            onClick={() => setWorkspaceTab('gaps')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded cursor-pointer whitespace-nowrap transition-colors ${
              workspaceTab === 'gaps'
                ? 'bg-cyan-500 text-slate-950'
                : 'text-slate-400 hover:text-slate-100'
            }`}
          >
            <SearchCheck className="w-3.5 h-3.5" />
            Evidence Gap Hunter ({evidenceGaps.length})
          </button>
        </div>
      </div>

      {workspaceTab === 'collisions' && (
        <CollisionDetectorPanel
          collisions={collisions}
          onInspectMatch={inspectMatchFromSubpanel}
        />
      )}

      {workspaceTab === 'gaps' && (
        <EvidenceGapHunterPanel
          gaps={evidenceGaps}
          onInspectMatch={inspectMatchFromSubpanel}
          onOpenSupplement={(matchId) => setSupplementMatchId(matchId)}
        />
      )}

      {workspaceTab === 'queue' && (
        <>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1 p-1 rounded-md bg-[#0F172A] border border-slate-800">
              {(['all', 'verified', 'probable', 'unresolved', 'rejected'] as const).map((tab) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setFilter(tab)}
                  className={`px-3 py-1.5 text-xs font-medium rounded capitalize cursor-pointer whitespace-nowrap transition-colors ${
                    filter === tab
                      ? 'bg-cyan-500 text-slate-950'
                      : 'text-slate-400 hover:text-slate-100'
                  }`}
                >
                  {tab} ({tab === 'all' ? matches.length : matches.filter((m) => m.classification === tab).length})
                </button>
              ))}
            </div>

            {activeMatch && (
              <button
                type="button"
                onClick={() => setSupplementMatchId(activeMatch.id)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-cyan-500/40 bg-cyan-500/10 text-xs font-medium text-cyan-300 hover:bg-cyan-500/20 cursor-pointer"
              >
                <FilePlus2 className="w-3.5 h-3.5" />
                Update Record With New Evidence
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
            {/* Candidate Queue */}
            <div className="xl:col-span-5 rounded-lg border border-slate-800/80 bg-[#0F172A] overflow-hidden">
              <div className="px-4 py-3 border-b border-slate-800 text-xs font-semibold text-slate-300">
                Candidate Business Records ({filteredMatches.length})
              </div>
              <div className="divide-y divide-slate-800/70 max-h-[680px] overflow-y-auto">
                {filteredMatches.map((m) => {
                  const isSelected = activeMatch?.id === m.id;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => {
                        setSelectedId(m.id);
                        setNotes(m.reviewerNotes || '');
                      }}
                      className={`w-full text-left px-4 py-3 transition-colors cursor-pointer ${
                        isSelected ? 'bg-cyan-500/10' : 'hover:bg-slate-900/50'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-slate-100 truncate">
                            {m.recordProductName}
                          </div>
                          <div className="mt-1 text-[11px] text-slate-400 font-mono">
                            {m.sourceType} · {m.sourceRowRef} · {m.warehouseName}
                          </div>
                        </div>
                        <div className="text-right shrink-0">
                          <StatusIndicator status={m.classification} />
                          <div className="mt-1 font-mono text-[11px] text-slate-300 tabular-nums">
                            {Math.round(m.evidence.finalScore * 100)}%
                          </div>
                        </div>
                      </div>
                      {m.reviewerDecision !== 'pending' && (
                        <div className="mt-1.5 text-[11px] text-cyan-300">
                          Reviewer Decision: {m.reviewerDecision.replace('_', ' ')}
                        </div>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Side-by-Side Comparison Panel */}
            <div className="xl:col-span-7 rounded-lg border border-slate-800/80 bg-[#0F172A] p-5 space-y-5">
              {!activeMatch ? (
                <p className="text-sm text-slate-400 py-8 text-center">
                  Select a candidate record to inspect comparison evidence.
                </p>
              ) : (
                <>
                  <div className="flex flex-wrap items-start justify-between gap-3 pb-4 border-b border-slate-800">
                    <div>
                      <div className="text-xs text-slate-400 font-mono">
                        {activeMatch.sourceFile} · {activeMatch.sourceRowRef} · Reliability:{' '}
                        {activeMatch.evidence.sourceReliability}
                      </div>
                      <h2 className="mt-1 text-lg font-semibold text-slate-100">
                        {activeMatch.recordProductName}
                      </h2>
                    </div>
                    <div className="flex flex-col items-end gap-1">
                      <StatusIndicator
                        status={activeMatch.classification}
                        label={`Engine: ${activeMatch.classification}`}
                      />
                      <span className="font-mono text-xs text-slate-400 tabular-nums">
                        Composite Score {Math.round(activeMatch.evidence.finalScore * 100)}%
                      </span>
                    </div>
                  </div>

                  {/* Collision Alert Banner if record participates in an identity collision */}
                  {activeMatchCollisions.length > 0 && (
                    <div className="rounded border border-rose-500/30 bg-rose-500/10 p-3 text-xs space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-rose-300 flex items-center gap-1.5">
                          <ShieldAlert className="w-3.5 h-3.5" />
                          Identity Collision Warning ({activeMatchCollisions.length})
                        </span>
                        <button
                          type="button"
                          onClick={() => setWorkspaceTab('collisions')}
                          className="text-cyan-300 hover:text-cyan-200 underline cursor-pointer text-[11px]"
                        >
                          Open in Collision Detector
                        </button>
                      </div>
                      <p className="text-rose-200/90">
                        {activeMatchCollisions[0].whySeparateOrLink}
                      </p>
                    </div>
                  )}

                  {/* Side-by-Side Field Table */}
                  <div className="overflow-x-auto rounded-md border border-slate-800">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-[#080D1A] border-b border-slate-800 text-slate-400">
                        <tr>
                          <th className="px-3.5 py-2.5 font-medium">Attribute</th>
                          <th className="px-3.5 py-2.5 font-medium">Recall Notice</th>
                          <th className="px-3.5 py-2.5 font-medium">Business Record</th>
                          <th className="px-3.5 py-2.5 font-medium">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-800/70">
                        {[
                          {
                            label: 'Product Name',
                            recVal: recall?.productName ?? 'unknown',
                            bizVal: activeMatch.recordProductName,
                            status: activeMatch.evidence.fuzzyScore >= 0.72 ? 'verified' : 'probable',
                          },
                          {
                            label: 'SKU',
                            recVal: recall?.sku ?? 'unknown',
                            bizVal: activeMatch.recordSku || 'missing',
                            status:
                              activeMatch.evidence.matchingAttributes.some((a) => a.field === 'SKU')
                                ? 'verified'
                                : activeMatch.evidence.conflictingAttributes.some((c) => c.field === 'SKU')
                                ? 'rejected'
                                : 'unresolved',
                          },
                          {
                            label: 'Barcode / GTIN',
                            recVal: recall?.barcodeOrGtin ?? 'unknown',
                            bizVal: activeMatch.recordBarcode || 'missing',
                            status:
                              activeMatch.evidence.matchingAttributes.some((a) => a.field === 'Barcode / GTIN')
                                ? 'verified'
                                : activeMatch.evidence.conflictingAttributes.some((c) => c.field === 'Barcode / GTIN')
                                ? 'rejected'
                                : 'unresolved',
                          },
                          {
                            label: 'Batch / Lot',
                            recVal: recall?.batchNumbers.join(', ') || 'unknown',
                            bizVal: activeMatch.recordBatchNumber || 'missing',
                            status:
                              activeMatch.evidence.matchingAttributes.some((a) => a.field.startsWith('Batch'))
                                ? 'verified'
                                : activeMatch.evidence.conflictingAttributes.some((c) => c.field.startsWith('Batch'))
                                ? 'rejected'
                                : 'unresolved',
                          },
                          {
                            label: 'Package Size',
                            recVal: recall?.packageSize ?? 'unknown',
                            bizVal: activeMatch.recordPackageSize || 'missing',
                            status:
                              activeMatch.evidence.matchingAttributes.some((a) => a.field === 'Package Size')
                                ? 'verified'
                                : activeMatch.evidence.conflictingAttributes.some((c) => c.field === 'Package Size')
                                ? 'rejected'
                                : 'unresolved',
                          },
                          {
                            label: 'Manufacturer / Brand',
                            recVal: `${recall?.brand ?? ''} (${recall?.manufacturer ?? ''})`,
                            bizVal: `${activeMatch.recordBrand || '—'} (${activeMatch.recordManufacturer || '—'})`,
                            status:
                              activeMatch.evidence.matchingAttributes.some((a) => a.field === 'Brand / Manufacturer')
                                ? 'verified'
                                : activeMatch.evidence.conflictingAttributes.some((c) => c.field === 'Brand / Manufacturer')
                                ? 'rejected'
                                : 'unresolved',
                          },
                        ].map((row) => (
                          <tr key={row.label} className="hover:bg-slate-900/40">
                            <td className="px-3.5 py-2 font-medium text-slate-300">{row.label}</td>
                            <td className="px-3.5 py-2 font-mono text-slate-300">{row.recVal}</td>
                            <td
                              className={`px-3.5 py-2 font-mono ${
                                row.bizVal === 'missing' ? 'text-slate-500 italic' : 'text-slate-100'
                              }`}
                            >
                              {row.bizVal}
                            </td>
                            <td className="px-3.5 py-2">
                              <StatusIndicator
                                status={row.status}
                                label={
                                  row.status === 'verified'
                                    ? 'Match'
                                    : row.status === 'rejected'
                                    ? 'Conflict'
                                    : row.status === 'probable'
                                    ? 'Similar'
                                    : 'Unverified'
                                }
                              />
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  {/* Multi-Stage Score Breakdown */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                    <div className="rounded bg-[#080D1A] border border-slate-800 p-3">
                      <div className="text-slate-400">Identifier Score</div>
                      <div className="mt-1 font-mono text-base font-semibold text-slate-100 tabular-nums">
                        {Math.round(activeMatch.evidence.identifierScore * 100)}%
                      </div>
                    </div>
                    <div className="rounded bg-[#080D1A] border border-slate-800 p-3">
                      <div className="text-slate-400">Fuzzy Name</div>
                      <div className="mt-1 font-mono text-base font-semibold text-slate-100 tabular-nums">
                        {Math.round(activeMatch.evidence.fuzzyScore * 100)}%
                      </div>
                    </div>
                    <div className="rounded bg-[#080D1A] border border-slate-800 p-3">
                      <div className="text-slate-400">Semantic Sim</div>
                      <div className="mt-1 font-mono text-base font-semibold text-slate-100 tabular-nums">
                        {Math.round(activeMatch.evidence.semanticScore * 100)}%
                      </div>
                    </div>
                    <div className="rounded bg-[#080D1A] border border-slate-800 p-3">
                      <div className="text-slate-400">Conflict Penalty</div>
                      <div className="mt-1 font-mono text-base font-semibold text-rose-400 tabular-nums">
                        -{Math.round(activeMatch.evidence.conflictPenaltyApplied * 100)}%
                      </div>
                    </div>
                  </div>

                  {/* Evidence & Conflicts Summary + Evidence Gap Hunter Card */}
                  <div className="space-y-2 text-xs">
                    {activeMatch.evidence.conflictingAttributes.map((c, idx) => (
                      <div
                        key={idx}
                        className="flex items-start gap-2 rounded border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-rose-300"
                      >
                        <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                        <div>
                          <span className="font-semibold">{c.field} Conflict:</span> {c.detail} (Recall:{' '}
                          <span className="font-mono">{c.recallValue}</span> vs Record:{' '}
                          <span className="font-mono">{c.recordValue}</span>)
                        </div>
                      </div>
                    ))}

                    {activeMatchGap ? (
                      <div className="rounded border border-amber-500/30 bg-[#080D1A] p-3.5 space-y-2">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-semibold text-amber-300 flex items-center gap-1.5">
                            <SearchCheck className="w-4 h-4" />
                            Evidence Gap Hunter ({activeMatchGap.priority} priority)
                          </span>
                          <button
                            type="button"
                            onClick={() => setSupplementMatchId(activeMatch.id)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-cyan-500 text-slate-950 text-[11px] font-semibold hover:bg-cyan-400 cursor-pointer"
                          >
                            <FilePlus2 className="w-3 h-3" />
                            Submit New Evidence
                          </button>
                        </div>
                        <p className="text-slate-300">{activeMatchGap.resolutionGuidance}</p>
                        <ul className="space-y-1 text-[11px] text-slate-300">
                          {activeMatchGap.recommendedEvidence.slice(0, 3).map((rec, i) => (
                            <li key={i}>
                              · <span className="font-mono text-cyan-300">{rec.missingOrConflictingField}</span>:{' '}
                              {rec.action}
                            </li>
                          ))}
                        </ul>
                      </div>
                    ) : (
                      activeMatch.evidence.missingInformation.length > 0 && (
                        <div className="flex items-start gap-2 rounded border border-slate-700 bg-[#080D1A] px-3 py-2 text-slate-300">
                          <HelpCircle className="w-4 h-4 shrink-0 mt-0.5 text-slate-400" />
                          <div>
                            <span className="font-semibold">Missing Data Gaps:</span>{' '}
                            {activeMatch.evidence.missingInformation.join(' · ')}
                          </div>
                        </div>
                      )
                    )}
                  </div>

                  {/* Human Reviewer Decision Controls */}
                  <div className="pt-4 border-t border-slate-800 space-y-3">
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div>
                        <label htmlFor="reviewer-name" className="block text-xs font-medium text-slate-300 mb-1">
                          Reviewer Name
                        </label>
                        <input
                          id="reviewer-name"
                          type="text"
                          value={reviewer}
                          onChange={(e) => setReviewer(e.target.value)}
                          className="w-full rounded-md border border-slate-700 bg-[#080D1A] px-2.5 py-1.5 text-xs text-slate-100 focus:border-cyan-500 focus:outline-none"
                        />
                      </div>
                      <div className="sm:col-span-2">
                        <label htmlFor="reviewer-note" className="block text-xs font-medium text-slate-300 mb-1">
                          Human Verification Rationale (Logged in Evidence &amp; Audit)
                        </label>
                        <textarea
                          id="reviewer-note"
                          rows={2}
                          value={notes}
                          onChange={(e) => setNotes(e.target.value)}
                          placeholder="Document why this record is approved, rejected, or escalated for supplier lot confirmation..."
                          className="w-full rounded-md border border-slate-700 bg-[#080D1A] px-3 py-1.5 text-xs text-slate-100 placeholder:text-slate-500 focus:border-cyan-500 focus:outline-none"
                        />
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="text-xs text-slate-400">
                        AI Engine: <span className="text-slate-200 font-medium capitalize">{activeMatch.classification}</span>
                        <span aria-hidden="true" className="mx-1.5">·</span>
                        Human Decision:{' '}
                        <span className="text-slate-200 font-medium capitalize">
                          {activeMatch.reviewerDecision.replace('_', ' ')}
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          disabled={submitting}
                          onClick={() => handleDecision('rejected')}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-rose-500/40 bg-rose-500/10 text-rose-300 text-xs font-medium hover:bg-rose-500/20 cursor-pointer"
                        >
                          <XCircle className="w-3.5 h-3.5" /> Reject Match
                        </button>
                        <button
                          type="button"
                          disabled={submitting}
                          onClick={() => handleDecision('needs_investigation')}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-amber-500/40 bg-amber-500/10 text-amber-300 text-xs font-medium hover:bg-amber-500/20 cursor-pointer"
                        >
                          <HelpCircle className="w-3.5 h-3.5" /> Flag for Investigation
                        </button>
                        <button
                          type="button"
                          disabled={submitting}
                          onClick={() => handleDecision('approved')}
                          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-md bg-emerald-500 text-slate-950 text-xs font-semibold hover:bg-emerald-400 cursor-pointer"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" /> Approve Match
                        </button>
                      </div>
                    </div>
                  </div>
                </>
              )}
            </div>
          </div>
        </>
      )}

      <EvidenceSupplementModal
        match={supplementTargetMatch}
        onClose={() => setSupplementMatchId(null)}
        onSubmit={onSupplementEvidence}
      />
    </div>
  );
}

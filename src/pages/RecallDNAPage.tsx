import { ArrowRight, Dna } from 'lucide-react';
import type { PageId, ProductMatchCandidate, RecallBundleResponse } from '../types/recall';
import { EmptyState } from '../components/shared/EmptyState';
import { SkeletonLoader } from '../components/shared/SkeletonLoader';
import { StatusIndicator } from '../components/shared/StatusIndicator';

interface RecallDNAPageProps {
  bundle: RecallBundleResponse | null;
  matches: ProductMatchCandidate[];
  loading: boolean;
  onNavigate: (page: PageId) => void;
  onLoadDemo: () => void;
}

export function RecallDNAPage({
  bundle,
  matches,
  loading,
  onNavigate,
  onLoadDemo,
}: RecallDNAPageProps) {
  if (loading) return <SkeletonLoader rows={5} />;

  const dna = bundle?.dna;
  if (!dna) {
    return (
      <EmptyState
        title="Recall DNA Not Generated Yet"
        description="Extract a recall notice in Recall Intelligence or load the demonstration investigation to assemble the canonical Recall DNA identity profile."
        icon={<Dna className="w-6 h-6" />}
        primaryAction={{ label: 'Go to Recall Intelligence', onClick: () => onNavigate('recall-intelligence') }}
        secondaryAction={{ label: 'Load Demo Investigation', onClick: onLoadDemo }}
      />
    );
  }

  const associatedRecords = matches.filter((m) => m.classification !== 'rejected');

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-xs text-slate-400">
            <span>Recall DNA Identity Profile</span>
            <span aria-hidden="true">·</span>
            <StatusIndicator status={dna.verificationStatus} label={dna.verificationStatus.replace('_', ' ')} />
          </div>
          <h1 className="mt-1 text-2xl font-semibold text-slate-100">{dna.canonicalName}</h1>
        </div>

        <button
          type="button"
          onClick={() => onNavigate('identity-verification')}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md bg-cyan-500 text-slate-950 text-xs font-semibold hover:bg-cyan-400 cursor-pointer whitespace-nowrap"
        >
          Inspect Candidate Matches <ArrowRight className="w-3.5 h-3.5" />
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* Core Identity Card */}
        <div className="rounded-lg border border-slate-800/80 bg-[#0F172A] p-5 space-y-4">
          <h2 className="text-sm font-semibold text-slate-100">Canonical Identity & Identifiers</h2>
          <dl className="space-y-2.5 text-xs">
            <div className="flex justify-between gap-2">
              <dt className="text-slate-400">Manufacturer</dt>
              <dd className="text-slate-100 font-medium text-right">{dna.manufacturer}</dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt className="text-slate-400">Brand</dt>
              <dd className="text-slate-100 font-medium text-right">{dna.brand}</dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt className="text-slate-400">SKUs</dt>
              <dd className="font-mono text-cyan-300 text-right">{dna.skus.join(', ') || 'unknown'}</dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt className="text-slate-400">Barcodes / GTIN</dt>
              <dd className="font-mono text-cyan-300 text-right">{dna.barcodes.join(', ') || 'unknown'}</dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt className="text-slate-400">Model Identifiers</dt>
              <dd className="font-mono text-slate-200 text-right">{dna.modelIdentifiers.join(', ') || 'unknown'}</dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt className="text-slate-400">Batch / Lot Codes</dt>
              <dd className="font-mono text-amber-300 text-right">{dna.batchNumbers.join(', ') || 'unknown'}</dd>
            </div>
          </dl>
        </div>

        {/* Attributes & Aliases */}
        <div className="rounded-lg border border-slate-800/80 bg-[#0F172A] p-5 space-y-4">
          <h2 className="text-sm font-semibold text-slate-100">Product Attributes & Observed Aliases</h2>
          <div>
            <div className="text-xs text-slate-400 mb-1.5">Alternative Names Across Records</div>
            {dna.alternativeNames.length === 0 ? (
              <p className="text-xs text-slate-500">No cross-document aliases observed yet.</p>
            ) : (
              <ul className="space-y-1 text-xs text-slate-200 font-mono">
                {dna.alternativeNames.map((alias) => (
                  <li key={alias} className="px-2.5 py-1.5 rounded bg-[#080D1A] border border-slate-800">
                    {alias}
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="pt-3 border-t border-slate-800 space-y-2 text-xs">
            {Object.entries(dna.attributes).map(([k, v]) => (
              <div key={k} className="flex justify-between gap-2">
                <span className="text-slate-400 capitalize">{k.replace(/([A-Z])/g, ' $1')}</span>
                <span className="text-slate-200 font-mono text-right">{v}</span>
              </div>
            ))}
          </div>
        </div>

        {/* Known Inconsistencies & Sources */}
        <div className="rounded-lg border border-slate-800/80 bg-[#0F172A] p-5 space-y-4">
          <h2 className="text-sm font-semibold text-slate-100">Known Inconsistencies & Sources</h2>
          <div>
            <div className="text-xs text-slate-400 mb-1.5">Flagged Discrepancies</div>
            {dna.knownInconsistencies.length === 0 ? (
              <p className="text-xs text-slate-500">No identifier inconsistencies logged.</p>
            ) : (
              <ul className="space-y-1.5 text-xs text-amber-300">
                {dna.knownInconsistencies.map((inc, idx) => (
                  <li key={idx} className="rounded bg-amber-500/10 border border-amber-500/20 px-2.5 py-1.5">
                    {inc}
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="pt-3 border-t border-slate-800">
            <div className="text-xs text-slate-400 mb-1.5">Source Documents</div>
            <ul className="space-y-1.5 text-xs">
              {dna.sourceDocuments.map((doc) => (
                <li key={doc.id} className="flex items-center justify-between text-slate-300 font-mono">
                  <span className="truncate">{doc.filename}</span>
                  <span className="text-slate-500">{doc.uploadedAt.slice(0, 10)}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>

      {/* Linked Records Table */}
      <div className="rounded-lg border border-slate-800/80 bg-[#0F172A] overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-800 flex items-center justify-between">
          <h2 className="text-sm font-semibold text-slate-100">
            Associated Business Records ({associatedRecords.length})
          </h2>
          <span className="text-xs text-slate-400">Excludes rejected near-misses</span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-800 bg-[#0B1120] text-slate-400">
              <tr>
                <th className="px-4 py-2.5 font-medium">Product Description</th>
                <th className="px-4 py-2.5 font-medium">Source</th>
                <th className="px-4 py-2.5 font-medium">SKU / GTIN</th>
                <th className="px-4 py-2.5 font-medium">Batch</th>
                <th className="px-4 py-2.5 font-medium">Warehouse</th>
                <th className="px-4 py-2.5 font-medium text-right">Qty</th>
                <th className="px-4 py-2.5 font-medium">Classification</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {associatedRecords.map((m) => (
                <tr key={m.id} className="hover:bg-slate-900/50">
                  <td className="px-4 py-2.5 font-medium text-slate-200">{m.recordProductName}</td>
                  <td className="px-4 py-2.5 font-mono text-slate-400">
                    {m.sourceFile} · {m.sourceRowRef}
                  </td>
                  <td className="px-4 py-2.5 font-mono text-slate-300">
                    {m.recordSku || '—'} / {m.recordBarcode || '—'}
                  </td>
                  <td className="px-4 py-2.5 font-mono text-slate-300">{m.recordBatchNumber || '—'}</td>
                  <td className="px-4 py-2.5 text-slate-300">{m.warehouseName}</td>
                  <td className="px-4 py-2.5 font-mono tabular-nums text-right text-slate-200">
                    {m.quantity}
                  </td>
                  <td className="px-4 py-2.5">
                    <StatusIndicator status={m.reviewerDecision !== 'pending' ? m.reviewerDecision : m.classification} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

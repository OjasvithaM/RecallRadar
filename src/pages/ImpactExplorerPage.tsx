import { ClipboardCheck, Network } from 'lucide-react';
import type { ImpactGraphData } from '../types/recall';
import { ImpactGraph } from '../components/graph/ImpactGraph';
import { EmptyState } from '../components/shared/EmptyState';
import { SkeletonLoader } from '../components/shared/SkeletonLoader';

interface ImpactExplorerPageProps {
  graphData: ImpactGraphData | null;
  loading: boolean;
  onLogSnapshot?: () => Promise<void>;
  onLoadDemo: () => void;
}

export function ImpactExplorerPage({
  graphData,
  loading,
  onLogSnapshot,
  onLoadDemo,
}: ImpactExplorerPageProps) {
  if (loading) return <SkeletonLoader rows={5} />;

  if (!graphData || graphData.nodes.length === 0) {
    return (
      <EmptyState
        title="No Traceability Graph Available"
        description="Extract a recall notice and upload inventory, invoice, or transaction datasets (or load the Demo Investigation) to visualize the real-data supply chain impact graph."
        icon={<Network className="w-6 h-6" />}
        primaryAction={{ label: 'Load Demo Investigation', onClick: onLoadDemo }}
      />
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-slate-100">Impact Chain Explorer</h1>
          <p className="mt-1 text-sm text-slate-400">
            Interactive Cytoscape network built strictly from verified and candidate database records. Dashed and dotted edges highlight unverified or missing provenance links.
          </p>
        </div>

        {onLogSnapshot && (
          <button
            type="button"
            onClick={() => void onLogSnapshot()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md border border-slate-700 bg-slate-900 text-xs font-medium text-slate-200 hover:bg-slate-800 cursor-pointer whitespace-nowrap"
          >
            <ClipboardCheck className="w-3.5 h-3.5 text-cyan-400" />
            Log Impact Audit Snapshot
          </button>
        )}
      </div>

      <ImpactGraph data={graphData} />
    </div>
  );
}

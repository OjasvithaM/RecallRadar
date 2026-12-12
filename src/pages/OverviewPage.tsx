import { ArrowRight, FilePlus2, FlaskConical, Play } from 'lucide-react';
import type { OverviewResponse, PageId } from '../types/recall';
import { InvestigationEcosystemDiagram, OverviewChartsGrid } from '../components/charts/DashboardCharts';
import { EmptyState } from '../components/shared/EmptyState';
import { SkeletonLoader } from '../components/shared/SkeletonLoader';
import { StatusIndicator } from '../components/shared/StatusIndicator';

interface OverviewPageProps {
  overview: OverviewResponse | null;
  loading: boolean;
  hasInvestigations: boolean;
  onLoadDemo: () => void;
  onOpenNewInvestigation: () => void;
  onNavigate: (page: PageId) => void;
  onSelectInvestigation: (id: string) => void;
}

export function OverviewPage({
  overview,
  loading,
  hasInvestigations,
  onLoadDemo,
  onOpenNewInvestigation,
  onNavigate,
  onSelectInvestigation,
}: OverviewPageProps) {
  if (loading) {
    return <SkeletonLoader rows={5} />;
  }

  if (!hasInvestigations || !overview) {
    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-semibold text-slate-100 text-balance">
              Recall Intelligence Command Centre
            </h1>
            <p className="mt-1 text-sm text-slate-400">
              Evidence-driven product identity reconstruction, batch traceability, and downstream impact intelligence.
            </p>
          </div>
        </div>

        <EmptyState
          title="Welcome to RecallRadar AI"
          description="No active recall investigations are stored yet. Load our complete fictional demonstration investigation (Verdant Valley ABC Organic Almond Milk 1L) or start a new investigation with your own recall notice and supply-chain spreadsheets."
          primaryAction={{ label: 'Load Demo Investigation', onClick: onLoadDemo }}
          secondaryAction={{ label: 'Start New Investigation', onClick: onOpenNewInvestigation }}
        />

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 max-w-4xl mx-auto">
          <div className="rounded-lg border border-slate-800/80 bg-[#0F172A] p-5">
            <div className="text-xs font-medium text-cyan-400">01. AI Notice Extraction</div>
            <h3 className="mt-1.5 text-sm font-semibold text-slate-100">
              Structured Recall DNA
            </h3>
            <p className="mt-1.5 text-xs text-slate-400 leading-relaxed">
              Extracts manufacturers, SKUs, GTINs, and lot codes from recall notices while marking missing fields explicitly as unknown.
            </p>
          </div>
          <div className="rounded-lg border border-slate-800/80 bg-[#0F172A] p-5">
            <div className="text-xs font-medium text-cyan-400">02. Identity Reconstruction</div>
            <h3 className="mt-1.5 text-sm font-semibold text-slate-100">
              Multi-Stage Evidence Matching
            </h3>
            <p className="mt-1.5 text-xs text-slate-400 leading-relaxed">
              Connects fragmented inventory, invoice, and sales aliases across 1L / 1000ml unit shifts and flags identifier conflicts.
            </p>
          </div>
          <div className="rounded-lg border border-slate-800/80 bg-[#0F172A] p-5">
            <div className="text-xs font-medium text-cyan-400">03. Traceability & Simulation</div>
            <h3 className="mt-1.5 text-sm font-semibold text-slate-100">
              Human-Reviewed Action Plans
            </h3>
            <p className="mt-1.5 text-xs text-slate-400 leading-relaxed">
              Traces affected batches through warehouses and transactions, runs hypothetical stress tests, and logs every approval.
            </p>
          </div>
        </div>
      </div>
    );
  }

  const m = overview.metrics;

  const kpiCards = [
    { label: 'Total Recall Investigations', value: m.totalInvestigations, sub: 'Database records' },
    { label: 'Potentially Affected Products', value: m.potentiallyAffectedProducts, sub: 'Non-rejected records' },
    { label: 'Matches Requiring Verification', value: m.matchesRequiringVerification, sub: 'Human review queue' },
    { label: 'Affected Inventory Quantity', value: m.affectedInventoryQuantity.toLocaleString(), sub: 'Units across warehouses' },
    { label: 'Potentially Affected Transactions', value: m.potentiallyAffectedTransactions, sub: 'Invoices & sales orders' },
    { label: 'Open Investigation Tasks', value: m.openInvestigationTasks, sub: 'Action Centre items' },
    { label: 'Recall Readiness Score', value: `${m.recallReadinessScore}%`, sub: 'Data completeness index' },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
            <span>Command Centre</span>
            <span aria-hidden="true">·</span>
            <span>{overview.investigation.isDemo ? 'Fictional Demonstration Data' : 'Active Investigation'}</span>
            <span aria-hidden="true">·</span>
            <StatusIndicator status={overview.investigation.severity} label={`Severity: ${overview.investigation.severity}`} />
          </div>
          <h1 className="mt-1 text-2xl font-semibold text-slate-100 text-balance">
            {overview.investigation.title}
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => onNavigate('simulation-lab')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md border border-slate-700 bg-slate-900 text-xs font-medium text-slate-200 hover:bg-slate-800 cursor-pointer whitespace-nowrap"
          >
            <FlaskConical className="w-3.5 h-3.5 text-cyan-400" />
            Run Simulation
          </button>
          <button
            type="button"
            onClick={onOpenNewInvestigation}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md bg-cyan-500 text-slate-950 text-xs font-semibold hover:bg-cyan-400 cursor-pointer whitespace-nowrap"
          >
            <FilePlus2 className="w-3.5 h-3.5" />
            Start New Investigation
          </button>
        </div>
      </div>

      {/* 7 Database-Backed Metrics */}
      <div className="grid grid-cols-2 md:grid-cols-4 xl:grid-cols-7 gap-3">
        {kpiCards.map((k) => (
          <div
            key={k.label}
            className="rounded-lg border border-slate-800/80 bg-[#0F172A] p-4 flex flex-col justify-between"
          >
            <div className="text-xs text-slate-400 leading-snug">{k.label}</div>
            <div className="mt-3 font-display text-2xl font-semibold text-slate-100 tabular-nums">
              {k.value}
            </div>
            <div className="mt-1 text-[11px] text-slate-500">{k.sub}</div>
          </div>
        ))}
      </div>

      {/* Central Ecosystem Visualization */}
      <InvestigationEcosystemDiagram metrics={m} onNavigate={onNavigate} />

      {/* 4 Interactive Charts */}
      <OverviewChartsGrid charts={overview.charts} />

      {/* Bottom Operational Grids: Pending Tasks, Recent History, Recent Activity */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="rounded-lg border border-slate-800/80 bg-[#0F172A] p-5">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-semibold text-slate-100">Pending Verification Tasks</h3>
            <button
              type="button"
              onClick={() => onNavigate('identity-verification')}
              className="text-xs text-cyan-400 hover:text-cyan-300 inline-flex items-center gap-1 cursor-pointer"
            >
              Review all <ArrowRight className="w-3 h-3" />
            </button>
          </div>
          {overview.pendingTasks.length === 0 ? (
            <p className="text-xs text-slate-500 py-6 text-center">
              All candidate matches have been reviewed.
            </p>
          ) : (
            <ul className="divide-y divide-slate-800/70">
              {overview.pendingTasks.map((t) => (
                <li key={t.id} className="py-2.5 flex items-center justify-between gap-2 text-xs">
                  <div className="min-w-0">
                    <div className="font-medium text-slate-200 truncate">{t.productName}</div>
                    <div className="text-slate-500 mt-0.5">
                      {t.sourceType.replace('_', ' ')} · {t.warehouse}
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <StatusIndicator status={t.classification} />
                    <div className="font-mono text-[11px] text-slate-400 tabular-nums mt-0.5">
                      {Math.round(t.score * 100)}% score
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="rounded-lg border border-slate-800/80 bg-[#0F172A] p-5">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-semibold text-slate-100">Recent Investigation History</h3>
            <button
              type="button"
              onClick={onLoadDemo}
              className="text-xs text-cyan-400 hover:text-cyan-300 inline-flex items-center gap-1 cursor-pointer"
            >
              <Play className="w-3 h-3" /> Reset Demo
            </button>
          </div>
          <ul className="divide-y divide-slate-800/70">
            {overview.recentInvestigations.map((inv) => (
              <li key={inv.id} className="py-2.5">
                <button
                  type="button"
                  onClick={() => onSelectInvestigation(inv.id)}
                  className="w-full text-left flex items-center justify-between gap-2 hover:text-cyan-300 transition-colors cursor-pointer"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-medium text-slate-200 truncate">{inv.title}</div>
                    <div className="text-[11px] text-slate-500 mt-0.5 font-mono">
                      {inv.updatedAt.slice(0, 10)}
                    </div>
                  </div>
                  <StatusIndicator status={inv.severity} />
                </button>
              </li>
            ))}
          </ul>
        </div>

        <div className="rounded-lg border border-slate-800/80 bg-[#0F172A] p-5">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-semibold text-slate-100">Recent System Activity</h3>
            <button
              type="button"
              onClick={() => onNavigate('evidence-ledger')}
              className="text-xs text-cyan-400 hover:text-cyan-300 inline-flex items-center gap-1 cursor-pointer"
            >
              Ledger <ArrowRight className="w-3 h-3" />
            </button>
          </div>
          <ul className="divide-y divide-slate-800/70">
            {overview.recentActivity.slice(0, 5).map((evt) => (
              <li key={evt.id} className="py-2.5 text-xs">
                <div className="text-slate-200 leading-snug">{evt.summary}</div>
                <div className="mt-1 text-[11px] text-slate-500 flex items-center gap-2">
                  <span>{evt.actor}</span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono">{evt.createdAt.slice(11, 19)} UTC</span>
                </div>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}

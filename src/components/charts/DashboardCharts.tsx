import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ArrowRight, ClipboardCheck, Dna, FileText, Network, ShieldCheck } from 'lucide-react';
import type { OverviewResponse, PageId } from '../../types/recall';

export function InvestigationEcosystemDiagram({
  metrics,
  onNavigate,
}: {
  metrics: OverviewResponse['metrics'];
  onNavigate: (page: PageId) => void;
}) {
  const stages: Array<{
    page: PageId;
    step: string;
    title: string;
    stat: string;
    icon: typeof FileText;
    accent: string;
  }> = [
    {
      page: 'recall-intelligence',
      step: 'Stage 1',
      title: 'Recall Notice Ingestion',
      stat: `${metrics.totalInvestigations} active case`,
      icon: FileText,
      accent: 'text-cyan-400 border-cyan-500/30',
    },
    {
      page: 'recall-dna',
      step: 'Stage 2',
      title: 'Recall DNA Identity',
      stat: `${metrics.potentiallyAffectedProducts} linked records`,
      icon: Dna,
      accent: 'text-blue-400 border-blue-500/30',
    },
    {
      page: 'identity-verification',
      step: 'Stage 3',
      title: 'Identity Verification',
      stat: `${metrics.matchesRequiringVerification} awaiting review`,
      icon: ShieldCheck,
      accent: 'text-amber-400 border-amber-500/30',
    },
    {
      page: 'impact-explorer',
      step: 'Stage 4',
      title: 'Impact Chain Graph',
      stat: `${metrics.affectedInventoryQuantity} units · ${metrics.potentiallyAffectedTransactions} tx`,
      icon: Network,
      accent: 'text-violet-400 border-violet-500/30',
    },
    {
      page: 'action-centre',
      step: 'Stage 5',
      title: 'Human Action Plan',
      stat: `${metrics.openInvestigationTasks} open tasks`,
      icon: ClipboardCheck,
      accent: 'text-emerald-400 border-emerald-500/30',
    },
  ];

  return (
    <div className="rounded-lg border border-slate-800/80 bg-[#0F172A] p-5">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
        <div>
          <h2 className="text-sm font-semibold text-slate-100">
            Connected Recall Investigation Ecosystem
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            Select any pipeline stage to inspect evidence, reconstruct product identity, or trace downstream stock.
          </p>
        </div>
        <span className="font-mono text-xs text-slate-400 tabular-nums">
          Readiness {metrics.recallReadinessScore}%
        </span>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-5 gap-3 items-stretch">
        {stages.map((st, idx) => {
          const Icon = st.icon;
          return (
            <div key={st.page} className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => onNavigate(st.page)}
                className="flex-1 h-full text-left rounded-md border border-slate-800 bg-[#080D1A] p-3.5 hover:border-cyan-500/40 hover:bg-slate-900/80 transition-colors cursor-pointer group"
              >
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-medium text-slate-500">{st.step}</span>
                  <div className={`p-1.5 rounded border bg-slate-900/70 ${st.accent}`}>
                    <Icon className="w-3.5 h-3.5" />
                  </div>
                </div>
                <div className="mt-2.5 text-sm font-semibold text-slate-100 group-hover:text-cyan-300 transition-colors">
                  {st.title}
                </div>
                <div className="mt-1 font-mono text-xs text-slate-400 tabular-nums">
                  {st.stat}
                </div>
              </button>
              {idx < stages.length - 1 && (
                <ArrowRight className="hidden md:block w-4 h-4 text-slate-600 shrink-0" aria-hidden="true" />
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

const tooltipStyle = {
  backgroundColor: '#0F172A',
  border: '1px solid #334155',
  borderRadius: '6px',
  fontSize: '12px',
  color: '#F1F5F9',
};

export function OverviewChartsGrid({ charts }: { charts: OverviewResponse['charts'] }) {
  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
      <div className="rounded-lg border border-slate-800/80 bg-[#0F172A] p-5">
        <h3 className="text-sm font-semibold text-slate-100">Recall Activity Timeline</h3>
        <p className="text-xs text-slate-400 mt-0.5">
          Transaction and record activity across confirmed, probable, and unresolved tiers
        </p>
        <div className="h-56 mt-4">
          {charts.activityTimeline.length === 0 ? (
            <div className="h-full flex items-center justify-center text-xs text-slate-500">
              No dated transaction records yet
            </div>
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={charts.activityTimeline} margin={{ top: 8, right: 8, left: -20, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1E293B" />
                <XAxis dataKey="date" tick={{ fill: '#94A3B8', fontSize: 11 }} />
                <YAxis allowDecimals={false} tick={{ fill: '#94A3B8', fontSize: 11 }} />
                <Tooltip contentStyle={tooltipStyle} />
                <Area
                  type="monotone"
                  dataKey="confirmedTransactions"
                  name="Confirmed"
                  stackId="1"
                  stroke="#10B981"
                  fill="#10B981"
                  fillOpacity={0.28}
                />
                <Area
                  type="monotone"
                  dataKey="probableTransactions"
                  name="Probable"
                  stackId="1"
                  stroke="#F59E0B"
                  fill="#F59E0B"
                  fillOpacity={0.24}
                />
                <Area
                  type="monotone"
                  dataKey="unresolvedTransactions"
                  name="Unresolved"
                  stackId="1"
                  stroke="#94A3B8"
                  fill="#94A3B8"
                  fillOpacity={0.2}
                />
              </AreaChart>
            </ResponsiveContainer>
          )}
        </div>
      </div>

      <div className="rounded-lg border border-slate-800/80 bg-[#0F172A] p-5">
        <h3 className="text-sm font-semibold text-slate-100">
          Product Matching Confidence Distribution
        </h3>
        <p className="text-xs text-slate-400 mt-0.5">
          Classification outcomes from the multi-stage Product Identity Reconstruction Engine
        </p>
        <div className="h-56 mt-4">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={charts.confidenceDistribution} margin={{ top: 8, right: 8, left: -20, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#1E293B" />
              <XAxis dataKey="name" tick={{ fill: '#94A3B8', fontSize: 11 }} />
              <YAxis allowDecimals={false} tick={{ fill: '#94A3B8', fontSize: 11 }} />
              <Tooltip contentStyle={tooltipStyle} />
              <Bar dataKey="count" name="Records" radius={[4, 4, 0, 0]}>
                {charts.confidenceDistribution.map((entry) => (
                  <Cell key={entry.name} fill={entry.color} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      <div className="rounded-lg border border-slate-800/80 bg-[#0F172A] p-5">
        <h3 className="text-sm font-semibold text-slate-100">Potential Impact by Warehouse</h3>
        <p className="text-xs text-slate-400 mt-0.5">
          Inventory units partitioned by verification certainty across storage locations
        </p>
        <div className="h-56 mt-4">
          {charts.impactByWarehouse.length === 0 ? (
            <div className="h-full flex items-center justify-center text-xs text-slate-500">
              No warehouse inventory records linked yet
            </div>
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={charts.impactByWarehouse} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1E293B" />
                <XAxis dataKey="warehouse" tick={{ fill: '#94A3B8', fontSize: 11 }} />
                <YAxis tick={{ fill: '#94A3B8', fontSize: 11 }} />
                <Tooltip contentStyle={tooltipStyle} />
                <Bar dataKey="confirmed" name="Confirmed Units" stackId="wh" fill="#10B981" />
                <Bar dataKey="probable" name="Probable Units" stackId="wh" fill="#F59E0B" />
                <Bar dataKey="unresolved" name="Unresolved Units" stackId="wh" fill="#64748B" />
              </BarChart>
            </ResponsiveContainer>
          )}
        </div>
      </div>

      <div className="rounded-lg border border-slate-800/80 bg-[#0F172A] p-5">
        <h3 className="text-sm font-semibold text-slate-100">Recall Severity Distribution</h3>
        <p className="text-xs text-slate-400 mt-0.5">
          Database-backed investigation counts grouped by recall severity level
        </p>
        <div className="h-56 mt-4">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={charts.severityDistribution} margin={{ top: 8, right: 8, left: -20, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#1E293B" />
              <XAxis dataKey="severity" tick={{ fill: '#94A3B8', fontSize: 11 }} />
              <YAxis allowDecimals={false} tick={{ fill: '#94A3B8', fontSize: 11 }} />
              <Tooltip contentStyle={tooltipStyle} />
              <Bar dataKey="count" name="Investigations" fill="#06B6D4" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>
    </div>
  );
}

import { Download, Printer } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { ImpactAnalyticsResponse } from '../types/recall';
import { EmptyState } from '../components/shared/EmptyState';
import { SkeletonLoader } from '../components/shared/SkeletonLoader';
import { StatusIndicator } from '../components/shared/StatusIndicator';

interface ImpactAnalyticsPageProps {
  investigationId: string | null;
  analytics: ImpactAnalyticsResponse | null;
  loading: boolean;
  onReportExported?: (reportType: string, format: 'CSV' | 'PDF') => Promise<void> | void;
  onLoadDemo: () => void;
}

export function ImpactAnalyticsPage({
  investigationId,
  analytics,
  loading,
  onReportExported,
  onLoadDemo,
}: ImpactAnalyticsPageProps) {
  if (loading) return <SkeletonLoader rows={6} />;

  if (!investigationId || !analytics || analytics.totalPotentiallyAffectedProducts === 0) {
    return (
      <EmptyState
        title="No Impact Metrics Calculated Yet"
        description="Once recall notice matching runs on your supply-chain datasets, deduplicated confirmed, probable, and unresolved impact metrics will appear here."
        primaryAction={{ label: 'Load Demo Investigation', onClick: onLoadDemo }}
      />
    );
  }

  const formatMoney = (val: number | null) =>
    val === null ? 'Unavailable' : `$${val.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

  const tiers = [
    { key: 'confirmed', title: 'Confirmed Impact', status: 'verified', data: analytics.confirmed },
    { key: 'probable', title: 'Probable Impact', status: 'probable', data: analytics.probable },
    { key: 'unresolved', title: 'Unresolved Potential Impact', status: 'unresolved', data: analytics.unresolved },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-slate-100">Recall Impact Analytics</h1>
          <p className="mt-1 text-sm text-slate-400">
            Deduplicated record-traceable exposure partitioned by verification certainty. Every figure maps directly to underlying rows.
          </p>
        </div>

        <div className="flex items-center gap-2.5 no-print">
          <a
            href={`/api/investigations/${investigationId}/export/csv`}
            download
            onClick={() => {
              setTimeout(() => {
                void onReportExported?.('Impact Ledger CSV Report', 'CSV');
              }, 350);
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md border border-slate-700 bg-slate-900 text-xs font-medium text-slate-200 hover:bg-slate-800 whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5 text-cyan-400" />
            Export CSV
          </a>
          <button
            type="button"
            onClick={async () => {
              await onReportExported?.('Impact Analytics PDF Report', 'PDF');
              window.print();
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md bg-cyan-500 text-slate-950 text-xs font-semibold hover:bg-cyan-400 cursor-pointer whitespace-nowrap"
          >
            <Printer className="w-3.5 h-3.5" />
            Export PDF Report
          </button>
        </div>
      </div>

      {/* Confirmed vs Probable vs Unresolved Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {tiers.map((tier) => (
          <div
            key={tier.key}
            className="rounded-lg border border-slate-800/80 bg-[#0F172A] p-5 space-y-3"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-slate-100">{tier.title}</h2>
              <StatusIndicator status={tier.status} />
            </div>
            <div className="grid grid-cols-2 gap-3 pt-2 border-t border-slate-800 text-xs">
              <div>
                <div className="text-slate-400">Records</div>
                <div className="font-mono text-lg font-semibold text-slate-100 tabular-nums">
                  {tier.data.recordCount}
                </div>
              </div>
              <div>
                <div className="text-slate-400">Inventory Units</div>
                <div className="font-mono text-lg font-semibold text-slate-100 tabular-nums">
                  {tier.data.inventoryUnits.toLocaleString()}
                </div>
              </div>
              <div>
                <div className="text-slate-400">Transactions</div>
                <div className="font-mono text-base font-semibold text-slate-200 tabular-nums">
                  {tier.data.transactionCount}
                </div>
              </div>
              <div>
                <div className="text-slate-400">Financial Exposure</div>
                <div className="font-mono text-base font-semibold text-cyan-300 tabular-nums">
                  {formatMoney(tier.data.financialExposure)}
                </div>
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* Charts: Warehouse & Batch Breakdown */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="rounded-lg border border-slate-800/80 bg-[#0F172A] p-5">
          <h3 className="text-sm font-semibold text-slate-100">Warehouse-Level Exposure</h3>
          <p className="text-xs text-slate-400 mt-0.5">
            Units by warehouse split across confirmed, probable, and unresolved matches
          </p>
          <div className="h-60 mt-4">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={analytics.byWarehouse} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1E293B" />
                <XAxis dataKey="warehouse" tick={{ fill: '#94A3B8', fontSize: 11 }} />
                <YAxis tick={{ fill: '#94A3B8', fontSize: 11 }} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#0F172A',
                    border: '1px solid #334155',
                    borderRadius: '6px',
                    fontSize: '12px',
                  }}
                />
                <Bar dataKey="confirmedUnits" name="Confirmed" stackId="a" fill="#10B981" />
                <Bar dataKey="probableUnits" name="Probable" stackId="a" fill="#F59E0B" />
                <Bar dataKey="unresolvedUnits" name="Unresolved" stackId="a" fill="#64748B" />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="rounded-lg border border-slate-800/80 bg-[#0F172A] p-5">
          <h3 className="text-sm font-semibold text-slate-100">Batch-Level Analysis</h3>
          <p className="text-xs text-slate-400 mt-0.5">
            Affected inventory and downstream transactions per batch identifier
          </p>
          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-800 text-slate-400">
                <tr>
                  <th className="py-2 font-medium">Batch / Lot</th>
                  <th className="py-2 font-medium">Tier</th>
                  <th className="py-2 font-medium text-right">Units</th>
                  <th className="py-2 font-medium text-right">Transactions</th>
                  <th className="py-2 font-medium text-right">Warehouses</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {analytics.byBatch.map((b) => (
                  <tr key={b.batch}>
                    <td className="py-2.5 font-mono text-slate-200">{b.batch}</td>
                    <td className="py-2.5">
                      <StatusIndicator status={b.status === 'confirmed' ? 'verified' : b.status} />
                    </td>
                    <td className="py-2.5 font-mono tabular-nums text-right text-slate-200">{b.units}</td>
                    <td className="py-2.5 font-mono tabular-nums text-right text-slate-200">{b.transactions}</td>
                    <td className="py-2.5 font-mono tabular-nums text-right text-slate-300">{b.warehouses}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Traceable Source Records Table */}
      <div className="rounded-lg border border-slate-800/80 bg-[#0F172A] overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-800 flex items-center justify-between">
          <h3 className="text-sm font-semibold text-slate-100">
            Traceable Impact Ledger ({analytics.traceableRecords.length} deduplicated records)
          </h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-800 bg-[#0B1120] text-slate-400">
              <tr>
                <th className="px-4 py-2.5 font-medium">Source Reference</th>
                <th className="px-4 py-2.5 font-medium">Type</th>
                <th className="px-4 py-2.5 font-medium">Product Name</th>
                <th className="px-4 py-2.5 font-medium">Batch</th>
                <th className="px-4 py-2.5 font-medium">Warehouse</th>
                <th className="px-4 py-2.5 font-medium text-right">Qty</th>
                <th className="px-4 py-2.5 font-medium text-right">Value</th>
                <th className="px-4 py-2.5 font-medium">Certainty Tier</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {analytics.traceableRecords.map((r) => (
                <tr key={r.recordId} className="hover:bg-slate-900/40">
                  <td className="px-4 py-2.5 font-mono text-slate-300">{r.sourceRowRef}</td>
                  <td className="px-4 py-2.5 text-slate-400">{r.sourceType.replace('_', ' ')}</td>
                  <td className="px-4 py-2.5 font-medium text-slate-200">{r.productName}</td>
                  <td className="px-4 py-2.5 font-mono text-slate-300">{r.batch}</td>
                  <td className="px-4 py-2.5 text-slate-300">{r.warehouse}</td>
                  <td className="px-4 py-2.5 font-mono tabular-nums text-right text-slate-200">{r.quantity}</td>
                  <td className="px-4 py-2.5 font-mono tabular-nums text-right text-cyan-300">
                    ${r.financialValue.toFixed(2)}
                  </td>
                  <td className="px-4 py-2.5">
                    <StatusIndicator status={r.tier === 'confirmed' ? 'verified' : r.tier} label={r.tier} />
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

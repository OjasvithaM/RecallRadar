import { Activity, AlertCircle, CheckCircle2, Info } from 'lucide-react';
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { ReadinessResponse } from '../types/recall';
import { ReadinessChallengeSection } from '../components/readiness/ReadinessChallengeSection';
import { EmptyState } from '../components/shared/EmptyState';
import { SkeletonLoader } from '../components/shared/SkeletonLoader';

interface ReadinessIntelligencePageProps {
  activeInvestigationId: string | null;
  readiness: ReadinessResponse | null;
  loading: boolean;
  onChallengeExecuted: () => void;
  onLoadDemo: () => void;
}

export function ReadinessIntelligencePage({
  activeInvestigationId,
  readiness,
  loading,
  onChallengeExecuted,
  onLoadDemo,
}: ReadinessIntelligencePageProps) {
  if (loading) return <SkeletonLoader rows={5} />;

  return (
    <div className="space-y-8">
      {!readiness || readiness.overallScore === 0 ? (
        <EmptyState
          title="Real Investigation Readiness Pending Dataset Ingestion"
          description="Upload supply-chain records or load the Demo Investigation to evaluate identifier completeness, batch availability, and traceability readiness. You can still run the isolated Synthetic Recall Readiness Challenge below."
          icon={<Activity className="w-6 h-6" />}
          primaryAction={{ label: 'Load Demo Investigation', onClick: onLoadDemo }}
        />
      ) : (
        <div className="space-y-6">
          <div>
            <div className="text-xs font-mono text-cyan-400">
              REAL INVESTIGATION TELEMETRY · ACTIVE CASE DATA
            </div>
            <h1 className="mt-1 text-2xl font-semibold text-slate-100">
              Recall Readiness &amp; Risk Intelligence
            </h1>
            <p className="mt-1 text-sm text-slate-400">
              Transparent evaluation of business record completeness, traceability gaps, and historical supplier/product documentation patterns.
            </p>
          </div>

          {/* Mandatory Safety Disclaimer Banner */}
          <div className="rounded-lg border border-cyan-500/30 bg-cyan-500/10 px-4 py-3 flex items-start gap-2.5 text-xs text-cyan-200">
            <Info className="w-4 h-4 shrink-0 mt-0.5 text-cyan-400" />
            <span>{readiness.disclaimer}</span>
          </div>

          {/* Overall Score & Trend */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            <div className="rounded-lg border border-slate-800/80 bg-[#0F172A] p-5 flex flex-col justify-between">
              <div>
                <div className="text-xs text-slate-400">Data Completeness Readiness Score</div>
                <div className="mt-3 font-mono text-4xl font-bold text-cyan-400 tabular-nums">
                  {readiness.overallScore}%
                </div>
                <p className="mt-2 text-xs text-slate-400 leading-relaxed">
                  Weighted aggregate across identifier completeness (25%), batch tracking (20%), supplier links (15%), warehouse mapping (15%), invoice linkage (15%), and verification coverage (10%).
                </p>
              </div>
            </div>

            <div className="lg:col-span-2 rounded-lg border border-slate-800/80 bg-[#0F172A] p-5">
              <h2 className="text-sm font-semibold text-slate-100">Traceability Readiness Trend</h2>
              <p className="text-xs text-slate-400 mt-0.5">
                Progression from raw dataset import through normalization and verification
              </p>
              <div className="h-44 mt-3">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={readiness.historicalTrend} margin={{ top: 8, right: 16, left: -16, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#1E293B" />
                    <XAxis dataKey="label" tick={{ fill: '#94A3B8', fontSize: 11 }} />
                    <YAxis domain={[0, 100]} tick={{ fill: '#94A3B8', fontSize: 11 }} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#0F172A',
                        border: '1px solid #334155',
                        borderRadius: '6px',
                        fontSize: '12px',
                      }}
                    />
                    <Line type="monotone" dataKey="score" name="Readiness %" stroke="#06B6D4" strokeWidth={2.5} dot={{ r: 4 }} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          {/* Dimension Breakdown */}
          <div className="rounded-lg border border-slate-800/80 bg-[#0F172A] p-5 space-y-4">
            <h2 className="text-sm font-semibold text-slate-100">Transparent Dimension Breakdown</h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {readiness.dimensions.map((d) => (
                <div key={d.key} className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-slate-200">
                      {d.label} <span className="text-slate-500">({d.weight}% weight)</span>
                    </span>
                    <span className="font-mono font-semibold text-slate-100 tabular-nums">{d.score}%</span>
                  </div>
                  <div className="h-2 rounded bg-slate-800 overflow-hidden">
                    <div
                      className={`h-full rounded ${
                        d.score >= 75 ? 'bg-emerald-500' : d.score >= 50 ? 'bg-amber-500' : 'bg-rose-500'
                      }`}
                      style={{ width: `${d.score}%` }}
                    />
                  </div>
                  <div className="text-[11px] text-slate-400">{d.detail}</div>
                </div>
              ))}
            </div>
          </div>

          {/* Strong Areas, Gaps & Recommendations */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            <div className="rounded-lg border border-slate-800/80 bg-[#0F172A] p-5">
              <h3 className="text-sm font-semibold text-emerald-400 flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4" /> Strong Areas
              </h3>
              <ul className="mt-3 space-y-2 text-xs text-slate-300">
                {readiness.strongAreas.length === 0 ? (
                  <li className="text-slate-500">No dimensions above 75% threshold yet.</li>
                ) : (
                  readiness.strongAreas.map((s, i) => <li key={i}>· {s}</li>)
                )}
              </ul>
            </div>

            <div className="rounded-lg border border-slate-800/80 bg-[#0F172A] p-5">
              <h3 className="text-sm font-semibold text-amber-400 flex items-center gap-1.5">
                <AlertCircle className="w-4 h-4" /> Documentation Gaps
              </h3>
              <ul className="mt-3 space-y-2 text-xs text-slate-300">
                {readiness.documentationGaps.length === 0 ? (
                  <li className="text-slate-500">No major documentation gaps detected.</li>
                ) : (
                  readiness.documentationGaps.map((g, i) => <li key={i}>· {g}</li>)
                )}
              </ul>
            </div>

            <div className="rounded-lg border border-slate-800/80 bg-[#0F172A] p-5">
              <h3 className="text-sm font-semibold text-cyan-400">Recommended Improvements</h3>
              <ul className="mt-3 space-y-2 text-xs text-slate-300">
                {readiness.recommendations.map((r, i) => (
                  <li key={i}>· {r}</li>
                ))}
              </ul>
            </div>
          </div>

          {/* Module 10: Supplier & Product Risk Insights */}
          <div className="rounded-lg border border-slate-800/80 bg-[#0F172A] p-5 space-y-3">
            <div>
              <h2 className="text-sm font-semibold text-slate-100">
                Supplier &amp; Product Traceability Observations
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                Evidence-backed patterns across imported records. Historical observations are explicitly separated from product safety judgments.
              </p>
            </div>

            {readiness.riskObservations.length === 0 ? (
              <p className="text-xs text-slate-500 py-4">No recurring traceability anomalies detected.</p>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {readiness.riskObservations.map((obs, idx) => (
                  <div key={idx} className="rounded-md border border-slate-800 bg-[#080D1A] p-4 space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-slate-100">{obs.entityName}</span>
                      <span className="font-mono text-amber-400 capitalize">{obs.entityType}</span>
                    </div>
                    <div className="text-xs font-medium text-cyan-300">{obs.observationType}</div>
                    <p className="text-xs text-slate-300">{obs.evidenceDetail}</p>
                    <p className="text-[11px] text-slate-500 pt-1">{obs.distinctionNote}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Synthetic Benchmark Challenge Dashboard (Strictly Isolated from Real Investigations) */}
      <ReadinessChallengeSection
        activeInvestigationId={activeInvestigationId}
        onChallengeExecuted={onChallengeExecuted}
      />
    </div>
  );
}


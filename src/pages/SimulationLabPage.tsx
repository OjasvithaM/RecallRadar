import { useState } from 'react';
import { FlaskConical, Play, ShieldAlert } from 'lucide-react';
import type { SimulationResponse, StressTestResponse } from '../types/recall';
import { EmptyState } from '../components/shared/EmptyState';
import { SkeletonLoader } from '../components/shared/SkeletonLoader';
import { StatusIndicator } from '../components/shared/StatusIndicator';

const SCENARIO_PRESETS = [
  {
    scenarioType: 'new_batch_discovered',
    label: 'New Affected Batch Discovered (LOT-2026-089)',
    defaultParam: 'LOT-2026-089',
    paramLabel: 'Newly Affected Batch / Lot ID',
  },
  {
    scenarioType: 'approve_uncertain_matches',
    label: 'Approve All Unresolved & Probable Matches',
    defaultParam: 'all',
    paramLabel: 'Scope',
  },
  {
    scenarioType: 'missing_supplier_record',
    label: 'Supplier Record Missing (Cascade Natural Supply)',
    defaultParam: 'Cascade',
    paramLabel: 'Supplier Name Fragment',
  },
  {
    scenarioType: 'product_name_drift',
    label: 'Product Name Drift Across Documents',
    defaultParam: 'alias_drift',
    paramLabel: 'Drift Mode',
  },
  {
    scenarioType: 'incomplete_batch_id',
    label: 'Incomplete / Truncated Batch Identifiers',
    defaultParam: 'truncate',
    paramLabel: 'Truncation Rule',
  },
  {
    scenarioType: 'reject_accepted_match',
    label: 'Reject Previously Verified Match',
    defaultParam: 'rec_inv_001',
    paramLabel: 'Record ID or Product Fragment',
  },
];

interface SimulationLabPageProps {
  investigationId: string | null;
  hasMatches: boolean;
  loading: boolean;
  onRunSimulation: (body: {
    scenarioType: string;
    parameterValue: string;
    label: string;
  }) => Promise<SimulationResponse>;
  onRunStressTest: () => Promise<StressTestResponse>;
  onLoadDemo: () => void;
}

export function SimulationLabPage({
  investigationId,
  hasMatches,
  loading,
  onRunSimulation,
  onRunStressTest,
  onLoadDemo,
}: SimulationLabPageProps) {
  const [selectedType, setSelectedType] = useState(SCENARIO_PRESETS[0].scenarioType);
  const [paramValue, setParamValue] = useState(SCENARIO_PRESETS[0].defaultParam);
  const [simResult, setSimResult] = useState<SimulationResponse | null>(null);
  const [stressResult, setStressResult] = useState<StressTestResponse | null>(null);
  const [runningSim, setRunningSim] = useState(false);
  const [runningStress, setRunningStress] = useState(false);

  if (loading) return <SkeletonLoader rows={5} />;

  if (!investigationId || !hasMatches) {
    return (
      <EmptyState
        title="Simulation Lab Requires Investigation Records"
        description="Load the Demo Investigation or upload a recall notice and business datasets to run hypothetical scenarios and traceability stress tests."
        icon={<FlaskConical className="w-6 h-6" />}
        primaryAction={{ label: 'Load Demo Investigation', onClick: onLoadDemo }}
      />
    );
  }

  const activePreset = SCENARIO_PRESETS.find((s) => s.scenarioType === selectedType) ?? SCENARIO_PRESETS[0];

  const handleRunSim = async () => {
    setRunningSim(true);
    try {
      const res = await onRunSimulation({
        scenarioType: selectedType,
        parameterValue: paramValue,
        label: activePreset.label,
      });
      setSimResult(res);
    } finally {
      setRunningSim(false);
    }
  };

  const handleRunStress = async () => {
    setRunningStress(true);
    try {
      const res = await onRunStressTest();
      setStressResult(res);
    } finally {
      setRunningStress(false);
    }
  };

  const sumUnits = (t: SimulationResponse['before']) =>
    t.confirmed.inventoryUnits + t.probable.inventoryUnits + t.unresolved.inventoryUnits;
  const sumExposure = (t: SimulationResponse['before']) =>
    (t.confirmed.financialExposure ?? 0) +
    (t.probable.financialExposure ?? 0) +
    (t.unresolved.financialExposure ?? 0);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-slate-100">Recall Simulation Lab</h1>
        <p className="mt-1 text-sm text-slate-400">
          Test hypothetical recall disruptions and evaluate matching precision without modifying live investigation records.
        </p>
      </div>

      {/* Hypothetical Scenario Runner */}
      <div className="rounded-lg border border-slate-800/80 bg-[#0F172A] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-slate-100">
              Hypothetical Scenario Workspace
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Simulated results are isolated from persisted verification decisions.
            </p>
          </div>
          <span className="text-xs font-mono text-amber-400">Non-Mutating Sandbox</span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-end">
          <div>
            <label htmlFor="sim-type" className="block text-xs font-medium text-slate-300 mb-1.5">
              Scenario Type
            </label>
            <select
              id="sim-type"
              value={selectedType}
              onChange={(e) => {
                const preset = SCENARIO_PRESETS.find((p) => p.scenarioType === e.target.value);
                setSelectedType(e.target.value);
                if (preset) setParamValue(preset.defaultParam);
              }}
              className="w-full h-9 rounded-md border border-slate-700 bg-[#080D1A] px-3 text-xs text-slate-100 focus:border-cyan-500 focus:outline-none"
            >
              {SCENARIO_PRESETS.map((p) => (
                <option key={p.scenarioType} value={p.scenarioType}>
                  {p.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="sim-param" className="block text-xs font-medium text-slate-300 mb-1.5">
              {activePreset.paramLabel}
            </label>
            <input
              id="sim-param"
              type="text"
              value={paramValue}
              onChange={(e) => setParamValue(e.target.value)}
              className="w-full h-9 rounded-md border border-slate-700 bg-[#080D1A] px-3 text-xs font-mono text-slate-100 focus:border-cyan-500 focus:outline-none"
            />
          </div>

          <button
            type="button"
            disabled={runningSim}
            onClick={handleRunSim}
            className="h-9 inline-flex items-center justify-center gap-2 px-4 rounded-md bg-cyan-500 text-slate-950 text-xs font-semibold hover:bg-cyan-400 disabled:opacity-50 cursor-pointer"
          >
            <Play className="w-3.5 h-3.5" />
            {runningSim ? 'Simulating...' : 'Run Hypothetical Simulation'}
          </button>
        </div>

        {simResult && (
          <div className="pt-4 border-t border-slate-800 space-y-4">
            <div className="text-xs font-medium text-cyan-300">
              Simulated Output: {simResult.scenario.label} (Original database unchanged)
            </div>

            <div className="grid grid-cols-1 md:grid-cols-4 gap-3 text-xs">
              <div className="rounded bg-[#080D1A] border border-slate-800 p-3.5">
                <div className="text-slate-400">Affected Records</div>
                <div className="mt-1 font-mono text-lg font-semibold text-slate-100 tabular-nums">
                  {simResult.before.totalPotentiallyAffectedProducts} →{' '}
                  {simResult.after.totalPotentiallyAffectedProducts}
                </div>
                <div className="text-amber-400 font-mono mt-0.5 tabular-nums">
                  Delta: {simResult.delta.affectedRecordsDelta >= 0 ? '+' : ''}
                  {simResult.delta.affectedRecordsDelta}
                </div>
              </div>

              <div className="rounded bg-[#080D1A] border border-slate-800 p-3.5">
                <div className="text-slate-400">Inventory Units</div>
                <div className="mt-1 font-mono text-lg font-semibold text-slate-100 tabular-nums">
                  {sumUnits(simResult.before)} → {sumUnits(simResult.after)}
                </div>
                <div className="text-amber-400 font-mono mt-0.5 tabular-nums">
                  Delta: {simResult.delta.inventoryUnitsDelta >= 0 ? '+' : ''}
                  {simResult.delta.inventoryUnitsDelta}
                </div>
              </div>

              <div className="rounded bg-[#080D1A] border border-slate-800 p-3.5">
                <div className="text-slate-400">Confirmed Exposure</div>
                <div className="mt-1 font-mono text-lg font-semibold text-slate-100 tabular-nums">
                  ${(simResult.before.confirmed.financialExposure ?? 0).toFixed(0)} → $
                  {(simResult.after.confirmed.financialExposure ?? 0).toFixed(0)}
                </div>
                <div className="text-cyan-400 font-mono mt-0.5 tabular-nums">
                  Total Delta: {simResult.delta.financialExposureDelta >= 0 ? '+' : ''}$
                  {simResult.delta.financialExposureDelta.toFixed(2)}
                </div>
              </div>

              <div className="rounded bg-[#080D1A] border border-slate-800 p-3.5">
                <div className="text-slate-400">Total Exposure (All Tiers)</div>
                <div className="mt-1 font-mono text-lg font-semibold text-slate-100 tabular-nums">
                  ${sumExposure(simResult.before).toFixed(0)} → ${sumExposure(simResult.after).toFixed(0)}
                </div>
                <div className="text-slate-400 font-mono mt-0.5 tabular-nums">
                  New Gaps: {simResult.delta.newDataGaps.length}
                </div>
              </div>
            </div>

            {simResult.delta.newDataGaps.length > 0 && (
              <div className="rounded border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-200 space-y-1">
                <div className="font-semibold">Simulated Traceability Gaps Highlighted:</div>
                {simResult.delta.newDataGaps.map((g, i) => (
                  <div key={i}>· {g}</div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Traceability Stress Test */}
      <div className="rounded-lg border border-slate-800/80 bg-[#0F172A] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-slate-100">
              Traceability Stress Test (Controlled Ground-Truth Evaluation)
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Measures precision, recall, and false-match rate across labeled aliases, missing identifiers, and near-miss product traps.
            </p>
          </div>
          <button
            type="button"
            disabled={runningStress}
            onClick={handleRunStress}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md border border-cyan-500/40 bg-cyan-500/10 text-cyan-300 text-xs font-semibold hover:bg-cyan-500/20 cursor-pointer"
          >
            <ShieldAlert className="w-3.5 h-3.5" />
            {runningStress ? 'Evaluating...' : 'Run Traceability Stress Test'}
          </button>
        </div>

        {stressResult && (
          <div className="space-y-4 pt-3 border-t border-slate-800">
            <div className="text-xs text-amber-400 font-medium">
              Simulated Benchmark Output · {stressResult.totalLabeled} ground-truth labeled records evaluated
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
              <div className="rounded bg-[#080D1A] border border-slate-800 p-3.5">
                <div className="text-slate-400">Precision</div>
                <div className="mt-1 font-mono text-xl font-semibold text-emerald-400 tabular-nums">
                  {(stressResult.precision * 100).toFixed(1)}%
                </div>
              </div>
              <div className="rounded bg-[#080D1A] border border-slate-800 p-3.5">
                <div className="text-slate-400">Recall</div>
                <div className="mt-1 font-mono text-xl font-semibold text-cyan-400 tabular-nums">
                  {(stressResult.recall * 100).toFixed(1)}%
                </div>
              </div>
              <div className="rounded bg-[#080D1A] border border-slate-800 p-3.5">
                <div className="text-slate-400">F1 Score</div>
                <div className="mt-1 font-mono text-xl font-semibold text-slate-100 tabular-nums">
                  {(stressResult.f1Score * 100).toFixed(1)}%
                </div>
              </div>
              <div className="rounded bg-[#080D1A] border border-slate-800 p-3.5">
                <div className="text-slate-400">False-Match Rate</div>
                <div className="mt-1 font-mono text-xl font-semibold text-rose-400 tabular-nums">
                  {(stressResult.falseMatchRate * 100).toFixed(1)}%
                </div>
              </div>
            </div>

            <div className="overflow-x-auto rounded border border-slate-800">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#080D1A] border-b border-slate-800 text-slate-400">
                  <tr>
                    <th className="px-3.5 py-2 font-medium">Record</th>
                    <th className="px-3.5 py-2 font-medium">Ground Truth</th>
                    <th className="px-3.5 py-2 font-medium">Predicted Class</th>
                    <th className="px-3.5 py-2 font-medium text-right">Score</th>
                    <th className="px-3.5 py-2 font-medium">Outcome</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/70">
                  {stressResult.cases.map((c) => (
                    <tr key={c.recordId}>
                      <td className="px-3.5 py-2 text-slate-200">{c.productName}</td>
                      <td className="px-3.5 py-2 font-mono text-slate-300">
                        {c.groundTruth ? 'Affected (True)' : 'Non-Match (False)'}
                      </td>
                      <td className="px-3.5 py-2">
                        <StatusIndicator status={c.predictedClassification} />
                      </td>
                      <td className="px-3.5 py-2 font-mono tabular-nums text-right text-slate-300">
                        {Math.round(c.score * 100)}%
                      </td>
                      <td className="px-3.5 py-2">
                        <StatusIndicator status={c.outcome} label={c.outcome} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

import { useEffect, useMemo, useState } from 'react';
import { Beaker, FlaskConical, Play, ShieldCheck } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { api } from '../../services/api';
import type {
  ReadinessChallengeResult,
  SyntheticChallengeCategory,
  SyntheticChallengeSuiteSummary,
} from '../../types/recall';
import { StatusIndicator } from '../shared/StatusIndicator';

interface ReadinessChallengeSectionProps {
  activeInvestigationId: string | null;
  onChallengeExecuted?: () => void;
}

export function ReadinessChallengeSection({
  activeInvestigationId,
  onChallengeExecuted,
}: ReadinessChallengeSectionProps) {
  const [suites, setSuites] = useState<SyntheticChallengeSuiteSummary[]>([]);
  const [selectedSuiteId, setSelectedSuiteId] = useState<string>('synth_grocery_allergen');
  const [mode, setMode] = useState<'current' | 'strict'>('current');
  const [recentRuns, setRecentRuns] = useState<ReadinessChallengeResult[]>([]);
  const [activeResult, setActiveResult] = useState<ReadinessChallengeResult | null>(null);
  const [caseFilter, setCaseFilter] = useState<'all' | 'fn' | 'collisions' | 'duplicates' | SyntheticChallengeCategory>('all');
  const [running, setRunning] = useState(false);
  const [loadingSuites, setLoadingSuites] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        const res = await api.getReadinessChallengeSuites();
        if (!mounted) return;
        setSuites(res.suites);
        setRecentRuns(res.recentRuns);
        if (res.suites.length > 0) {
          setSelectedSuiteId(res.suites[0].id);
        }
        if (res.recentRuns.length > 0) {
          setActiveResult(res.recentRuns[0]);
        }
      } catch (err) {
        if (mounted) {
          setError(err instanceof Error ? err.message : 'Unable to load synthetic benchmark suites.');
        }
      } finally {
        if (mounted) setLoadingSuites(false);
      }
    })();
    return () => {
      mounted = false;
    };
  }, []);

  const selectedSuite = suites.find((s) => s.id === selectedSuiteId) ?? suites[0] ?? null;

  const handleRunChallenge = async () => {
    setRunning(true);
    setError(null);
    try {
      const res = await api.runReadinessChallenge({
        suiteId: selectedSuiteId,
        investigationId: activeInvestigationId,
        mode,
      });
      setActiveResult(res.result);
      setRecentRuns(res.recentRuns);
      setCaseFilter('all');
      onChallengeExecuted?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to execute Recall Readiness Challenge.');
    } finally {
      setRunning(false);
    }
  };

  const chartData = useMemo(() => {
    if (!activeResult) return [];
    return activeResult.categoryBreakdown.map((c) => ({
      name: c.label,
      Precision: Math.round(c.precision * 100),
      Recall: Math.round(c.recall * 100),
      'False-Match Rate': Math.round(c.falseMatchRate * 100),
    }));
  }, [activeResult]);

  const filteredCases = useMemo(() => {
    if (!activeResult) return [];
    return activeResult.cases.filter((c) => {
      if (caseFilter === 'all') return true;
      if (caseFilter === 'fn') return c.outcome === 'FN';
      if (caseFilter === 'collisions') return c.collisionFlagged;
      if (caseFilter === 'duplicates') return c.isDuplicate || Boolean(c.detectedDuplicateOf);
      return c.challengeCategory === caseFilter;
    });
  }, [activeResult, caseFilter]);

  return (
    <section
      aria-labelledby="readiness-challenge-heading"
      className="pt-4 border-t border-slate-800 space-y-5"
    >
      {/* Header + Synthetic Environment Separation Banner */}
      <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
        <div className="max-w-3xl">
          <div className="flex items-center gap-2 text-xs font-mono text-amber-300">
            <FlaskConical className="w-3.5 h-3.5" />
            <span>SYNTHETIC TEST ENVIRONMENT · ISOLATED GROUND-TRUTH BENCHMARK</span>
          </div>
          <h2 id="readiness-challenge-heading" className="mt-1 text-xl font-semibold text-slate-100">
            Recall Readiness Challenge
          </h2>
          <p className="mt-1 text-xs text-slate-400 leading-relaxed">
            Stress-test the live Product Identity Reconstruction &amp; Collision engines against labelled synthetic datasets containing inconsistent names, missing identifiers, cross-file duplicates, and conflicting attributes. Synthetic challenge outputs never mix with real investigation records.
          </p>
        </div>

        <button
          type="button"
          disabled={running || loadingSuites || !selectedSuiteId}
          onClick={() => void handleRunChallenge()}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-md bg-cyan-500 text-slate-950 text-xs font-semibold hover:bg-cyan-400 disabled:opacity-50 cursor-pointer shrink-0"
        >
          <Play className="w-3.5 h-3.5" />
          {running ? 'Running Synthetic Challenge...' : 'Run Readiness Challenge'}
        </button>
      </div>

      {/* Explicit Real-vs-Synthetic Separation Notice */}
      <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-4 py-3 flex items-start gap-2.5 text-xs text-amber-200">
        <Beaker className="w-4 h-4 shrink-0 mt-0.5 text-amber-400" />
        <div>
          <span className="font-semibold">Synthetic Evaluation Notice:</span> All precision, recall, false-match, and missed-match figures in this section come exclusively from executing the active matching engine against labelled synthetic challenge suites (never real customer records or fabricated estimates).
        </div>
      </div>

      {error && (
        <div className="rounded-md border border-rose-500/40 bg-rose-500/10 px-4 py-2.5 text-xs text-rose-200">
          {error}
        </div>
      )}

      {/* Suite Selector & Threshold Profile */}
      <div className="rounded-lg border border-slate-800/80 bg-[#0F172A] p-4 grid grid-cols-1 lg:grid-cols-12 gap-4 items-end">
        <div className="lg:col-span-6">
          <label htmlFor="challenge-suite-select" className="block text-xs font-medium text-slate-300 mb-1.5">
            Labelled Synthetic Benchmark Dataset
          </label>
          <select
            id="challenge-suite-select"
            value={selectedSuiteId}
            onChange={(e) => setSelectedSuiteId(e.target.value)}
            className="w-full h-9 rounded-md border border-slate-700 bg-[#080D1A] px-3 text-xs text-slate-100 focus:border-cyan-500 focus:outline-none"
          >
            {suites.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name} ({s.totalRecords} labelled records)
              </option>
            ))}
          </select>
        </div>

        <div className="lg:col-span-3">
          <label htmlFor="challenge-mode-select" className="block text-xs font-medium text-slate-300 mb-1.5">
            Threshold Profile
          </label>
          <select
            id="challenge-mode-select"
            value={mode}
            onChange={(e) => setMode(e.target.value as 'current' | 'strict')}
            className="w-full h-9 rounded-md border border-slate-700 bg-[#080D1A] px-3 text-xs text-slate-100 focus:border-cyan-500 focus:outline-none"
          >
            <option value="current">Active Engine Config (Settings)</option>
            <option value="strict">Strict Thresholds (+8% Verified / +10% Probable)</option>
          </select>
        </div>

        <div className="lg:col-span-3 text-[11px] text-slate-400">
          {selectedSuite && (
            <div className="rounded border border-slate-800 bg-[#080D1A] px-3 py-2 font-mono">
              Names: {selectedSuite.categoryCounts.inconsistent_names} · Missing IDs:{' '}
              {selectedSuite.categoryCounts.missing_identifiers} · Dupes:{' '}
              {selectedSuite.categoryCounts.duplicate_records} · Conflicts:{' '}
              {selectedSuite.categoryCounts.conflicting_attributes}
            </div>
          )}
        </div>

        {selectedSuite && (
          <div className="lg:col-span-12 text-xs text-slate-400">
            <span className="font-mono text-cyan-300">{selectedSuite.recallNoticeTitle}</span> —{' '}
            {selectedSuite.description}
          </div>
        )}
      </div>

      {/* Results Dashboard */}
      {!activeResult ? (
        <div className="rounded-lg border border-slate-800/80 bg-[#0F172A] p-8 text-center text-xs text-slate-400">
          Select a synthetic benchmark suite above and click <span className="text-cyan-300 font-medium">Run Readiness Challenge</span> to measure precision, recall, false-match rate, and missed matches.
        </div>
      ) : (
        <div className="space-y-4">
          {/* Synthetic Run Banner */}
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-slate-800 bg-[#080D1A] px-4 py-2.5 text-xs">
            <div className="flex flex-wrap items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-amber-400" />
              <span className="font-mono text-amber-300 font-semibold">[SYNTHETIC RESULT]</span>
              <span className="text-slate-200 font-medium">{activeResult.suiteName}</span>
            </div>
            <div className="font-mono text-[11px] text-slate-400">
              Run {activeResult.runId} · {activeResult.executedAt.slice(0, 19).replace('T', ' ')} UTC
            </div>
          </div>

          {/* 5 Core Evaluation Metrics */}
          <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
            <div className="rounded-lg border border-slate-800/80 bg-[#0F172A] p-4">
              <div className="text-xs text-slate-400">Precision (Synthetic)</div>
              <div className="mt-1.5 font-mono text-2xl font-semibold text-emerald-400 tabular-nums">
                {(activeResult.precision * 100).toFixed(1)}%
              </div>
              <div className="mt-1 text-[11px] text-slate-500 font-mono">
                TP {activeResult.truePositives} / (TP+FP {activeResult.truePositives + activeResult.falsePositives})
              </div>
            </div>

            <div className="rounded-lg border border-slate-800/80 bg-[#0F172A] p-4">
              <div className="text-xs text-slate-400">Recall (Synthetic)</div>
              <div className="mt-1.5 font-mono text-2xl font-semibold text-cyan-400 tabular-nums">
                {(activeResult.recall * 100).toFixed(1)}%
              </div>
              <div className="mt-1 text-[11px] text-slate-500 font-mono">
                TP {activeResult.truePositives} / (TP+FN {activeResult.truePositives + activeResult.falseNegatives})
              </div>
            </div>

            <div className="rounded-lg border border-slate-800/80 bg-[#0F172A] p-4">
              <div className="text-xs text-slate-400">False-Match Rate</div>
              <div className="mt-1.5 font-mono text-2xl font-semibold text-rose-400 tabular-nums">
                {(activeResult.falseMatchRate * 100).toFixed(1)}%
              </div>
              <div className="mt-1 text-[11px] text-slate-500 font-mono">
                FP {activeResult.falsePositives} / Negative {activeResult.falsePositives + activeResult.trueNegatives}
              </div>
            </div>

            <div className="rounded-lg border border-slate-800/80 bg-[#0F172A] p-4">
              <div className="text-xs text-slate-400">Missed Matches (FN)</div>
              <div className="mt-1.5 font-mono text-2xl font-semibold text-amber-300 tabular-nums">
                {activeResult.falseNegatives}
              </div>
              <div className="mt-1 text-[11px] text-slate-500 font-mono">
                Miss Rate {(activeResult.missedMatchRate * 100).toFixed(1)}% · F1 {(activeResult.f1Score * 100).toFixed(1)}%
              </div>
            </div>

            <div className="rounded-lg border border-slate-800/80 bg-[#0F172A] p-4">
              <div className="text-xs text-slate-400">Duplicates &amp; Collisions</div>
              <div className="mt-1.5 font-mono text-2xl font-semibold text-slate-100 tabular-nums">
                {activeResult.duplicateRecordsDetected}/{activeResult.duplicateRecordsExpected}
                <span className="text-sm font-normal text-slate-400">
                  {' '}
                  · {activeResult.collisionsDetected} col
                </span>
              </div>
              <div className="mt-1 text-[11px] text-slate-500">
                Duplicate rows detected · Collisions caught
              </div>
            </div>
          </div>

          {/* Scenario Breakdown Chart + Confusion Summary */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            <div className="lg:col-span-8 rounded-lg border border-slate-800/80 bg-[#0F172A] p-5">
              <h3 className="text-sm font-semibold text-slate-100">
                Performance Across Synthetic Challenge Categories
              </h3>
              <p className="text-xs text-slate-400 mt-0.5">
                Measured against ground-truth positive/negative labels per challenge stress vector
              </p>
              <div className="h-60 mt-4">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={chartData} margin={{ top: 8, right: 16, left: -12, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#1E293B" />
                    <XAxis dataKey="name" tick={{ fill: '#94A3B8', fontSize: 11 }} />
                    <YAxis domain={[0, 100]} tick={{ fill: '#94A3B8', fontSize: 11 }} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#0F172A',
                        border: '1px solid #334155',
                        borderRadius: '6px',
                        fontSize: '12px',
                      }}
                    />
                    <Legend wrapperStyle={{ fontSize: '11px' }} />
                    <Bar dataKey="Precision" fill="#10B981" radius={[3, 3, 0, 0]} />
                    <Bar dataKey="Recall" fill="#06B6D4" radius={[3, 3, 0, 0]} />
                    <Bar dataKey="False-Match Rate" fill="#F43F5E" radius={[3, 3, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="lg:col-span-4 rounded-lg border border-slate-800/80 bg-[#0F172A] p-5 space-y-3">
              <h3 className="text-sm font-semibold text-slate-100">
                Category Breakdown &amp; Confusion Counts
              </h3>
              <div className="space-y-2.5 text-xs">
                {activeResult.categoryBreakdown.map((cat) => (
                  <div
                    key={cat.category}
                    className="rounded border border-slate-800 bg-[#080D1A] p-2.5 space-y-1"
                  >
                    <div className="flex items-center justify-between font-medium text-slate-200">
                      <span>{cat.label}</span>
                      <span className="font-mono text-slate-400">{cat.totalRecords} rows</span>
                    </div>
                    <div className="flex items-center justify-between font-mono text-[11px] text-slate-400">
                      <span>
                        TP {cat.truePositives} · TN {cat.trueNegatives} · FP {cat.falsePositives} · FN{' '}
                        <span className={cat.falseNegatives > 0 ? 'text-amber-300 font-semibold' : ''}>
                          {cat.falseNegatives}
                        </span>
                      </span>
                      <span className="text-cyan-300">
                        R {(cat.recall * 100).toFixed(0)}%
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Per-Record Ground-Truth Evaluation Table */}
          <div className="rounded-lg border border-slate-800/80 bg-[#0F172A] overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-800 flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs font-semibold text-slate-200">
                Synthetic Case-by-Case Inspection ({filteredCases.length} of {activeResult.cases.length})
              </div>
              <div className="flex flex-wrap items-center gap-1 p-1 rounded bg-[#080D1A] border border-slate-800">
                {(
                  [
                    ['all', 'All'],
                    ['fn', `Missed (${activeResult.falseNegatives})`],
                    ['collisions', 'Collisions'],
                    ['duplicates', 'Duplicates'],
                    ['inconsistent_names', 'Name Drift'],
                    ['missing_identifiers', 'Missing IDs'],
                    ['conflicting_attributes', 'Conflicts'],
                  ] as const
                ).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setCaseFilter(key)}
                    className={`px-2.5 py-1 rounded text-[11px] font-medium cursor-pointer transition-colors ${
                      caseFilter === key
                        ? 'bg-cyan-500 text-slate-950'
                        : 'text-slate-400 hover:text-slate-100'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#080D1A] border-b border-slate-800 text-slate-400">
                  <tr>
                    <th className="px-4 py-2.5 font-medium">Synthetic Product Record</th>
                    <th className="px-4 py-2.5 font-medium">Challenge Vector</th>
                    <th className="px-4 py-2.5 font-medium">Ground Truth</th>
                    <th className="px-4 py-2.5 font-medium">Engine Class</th>
                    <th className="px-4 py-2.5 font-medium">Score</th>
                    <th className="px-4 py-2.5 font-medium">Outcome</th>
                    <th className="px-4 py-2.5 font-medium">Diagnostics</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/70">
                  {filteredCases.map((c) => (
                    <tr key={c.recordId} className="hover:bg-slate-900/40">
                      <td className="px-4 py-2.5">
                        <div className="font-medium text-slate-100">{c.productName}</div>
                        <div className="text-[11px] font-mono text-slate-400">
                          {c.recordId} · {c.sourceFile} ({c.sourceRowRef})
                        </div>
                      </td>
                      <td className="px-4 py-2.5 text-slate-300 font-mono text-[11px]">
                        {c.challengeCategory.replace('_', ' ')}
                      </td>
                      <td className="px-4 py-2.5 font-mono">
                        {c.groundTruth ? (
                          <span className="text-emerald-400">Affected (True)</span>
                        ) : (
                          <span className="text-slate-400">Unaffected (False)</span>
                        )}
                      </td>
                      <td className="px-4 py-2.5">
                        <StatusIndicator status={c.predictedClassification} />
                      </td>
                      <td className="px-4 py-2.5 font-mono text-slate-200 tabular-nums">
                        {Math.round(c.score * 100)}%
                      </td>
                      <td className="px-4 py-2.5 font-mono font-semibold">
                        <span
                          className={
                            c.outcome === 'TP' || c.outcome === 'TN'
                              ? 'text-emerald-400'
                              : c.outcome === 'FP'
                              ? 'text-rose-400'
                              : 'text-amber-300'
                          }
                        >
                          {c.outcome}
                        </span>
                      </td>
                      <td className="px-4 py-2.5 text-[11px] text-slate-400 max-w-xs">
                        <div>{c.groundTruthNote}</div>
                        {(c.detectedDuplicateOf || c.collisionFlagged) && (
                          <div className="mt-0.5 font-mono text-cyan-300">
                            {c.detectedDuplicateOf
                              ? `Duplicate of ${c.detectedDuplicateOf}`
                              : ''}
                            {c.detectedDuplicateOf && c.collisionFlagged ? ' · ' : ''}
                            {c.collisionFlagged ? 'Collision Guardrail Triggered' : ''}
                          </div>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Recent Synthetic Runs History */}
          {recentRuns.length > 1 && (
            <div className="rounded-lg border border-slate-800/80 bg-[#0F172A] p-4 space-y-2">
              <div className="text-xs font-semibold text-slate-200">
                Recent Synthetic Benchmark Runs ({recentRuns.length})
              </div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
                {recentRuns.slice(0, 6).map((run) => (
                  <button
                    key={run.runId}
                    type="button"
                    onClick={() => setActiveResult(run)}
                    className={`text-left rounded border p-2.5 text-xs cursor-pointer transition-colors ${
                      activeResult.runId === run.runId
                        ? 'border-cyan-500/60 bg-cyan-500/10'
                        : 'border-slate-800 bg-[#080D1A] hover:border-slate-700'
                    }`}
                  >
                    <div className="font-medium text-slate-200 truncate">{run.suiteName}</div>
                    <div className="mt-1 font-mono text-[11px] text-slate-400 tabular-nums">
                      P {(run.precision * 100).toFixed(0)}% · R {(run.recall * 100).toFixed(0)}% · FN{' '}
                      {run.falseNegatives} · FMR {(run.falseMatchRate * 100).toFixed(0)}%
                    </div>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </section>
  );
}

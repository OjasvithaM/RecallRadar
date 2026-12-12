import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  BookOpenCheck,
  Download,
  FileEdit,
  Lock,
  Printer,
  RotateCcw,
  Search,
} from 'lucide-react';
import type {
  AuditCenterResponse,
  AuditEventItem,
  InvestigationSummary,
  PageId,
  VerificationDecisionItem,
} from '../types/recall';
import { api } from '../services/api';
import { CorrectionModal } from '../components/audit/CorrectionModal';
import { EvidenceDetailPanel } from '../components/audit/EvidenceDetailPanel';
import { EmptyState } from '../components/shared/EmptyState';
import { SkeletonLoader } from '../components/shared/SkeletonLoader';
import { StatusIndicator } from '../components/shared/StatusIndicator';

interface EvidenceLedgerPageProps {
  activeInvestigationId: string | null;
  investigations: InvestigationSummary[];
  ledgerVersion: number;
  loading: boolean;
  onNavigate: (page: PageId, investigationId?: string) => void;
  onAuditMutated: () => Promise<void> | void;
  onLoadDemo: () => void;
}

export function EvidenceLedgerPage({
  activeInvestigationId,
  investigations,
  ledgerVersion,
  loading: parentLoading,
  onNavigate,
  onAuditMutated,
  onLoadDemo,
}: EvidenceLedgerPageProps) {
  const [filterInvId, setFilterInvId] = useState<string>(activeInvestigationId ?? 'all');
  const [filterEventType, setFilterEventType] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [fromDate, setFromDate] = useState<string>('');
  const [toDate, setToDate] = useState<string>('');
  const [activeTab, setActiveTab] = useState<'timeline' | 'decisions'>('timeline');

  const [auditData, setAuditData] = useState<AuditCenterResponse | null>(null);
  const [fetching, setFetching] = useState<boolean>(true);
  const [selectedEventId, setSelectedEventId] = useState<string | null>(null);
  const [selectedDecisionId, setSelectedDecisionId] = useState<string | null>(null);
  const [correctionTarget, setCorrectionTarget] = useState<AuditEventItem | null>(null);

  // Sync default filter when user switches active investigation from TopBar
  useEffect(() => {
    if (activeInvestigationId && filterInvId !== 'all') {
      setFilterInvId(activeInvestigationId);
    }
  }, [activeInvestigationId]);

  const fetchAudit = useCallback(async () => {
    setFetching(true);
    try {
      const res = await api.getAuditCenter({
        investigationId: filterInvId,
        eventType: filterEventType,
        search: searchQuery.trim() || undefined,
        fromDate: fromDate || undefined,
        toDate: toDate || undefined,
      });
      setAuditData(res);
    } finally {
      setFetching(false);
    }
  }, [filterInvId, filterEventType, searchQuery, fromDate, toDate]);

  useEffect(() => {
    void fetchAudit();
  }, [fetchAudit, ledgerVersion]);

  const events = auditData?.events ?? [];
  const decisions = auditData?.decisions ?? [];
  const stats = auditData?.stats;

  const selectedEvent: AuditEventItem | null = useMemo(() => {
    if (activeTab !== 'timeline') return null;
    return events.find((e) => e.id === selectedEventId) ?? events[0] ?? null;
  }, [activeTab, events, selectedEventId]);

  const selectedDecision: VerificationDecisionItem | null = useMemo(() => {
    if (activeTab !== 'decisions') return null;
    return decisions.find((d) => d.id === selectedDecisionId) ?? decisions[0] ?? null;
  }, [activeTab, decisions, selectedDecisionId]);

  const exportCsvUrl = useMemo(() => {
    const qs = new URLSearchParams();
    qs.set('investigationId', filterInvId);
    qs.set('eventType', filterEventType);
    if (searchQuery.trim()) qs.set('search', searchQuery.trim());
    if (fromDate) qs.set('fromDate', fromDate);
    if (toDate) qs.set('toDate', toDate);
    return `/api/audit/export/csv?${qs.toString()}`;
  }, [filterInvId, filterEventType, searchQuery, fromDate, toDate]);

  const hasFilters =
    filterEventType !== 'all' ||
    Boolean(searchQuery.trim()) ||
    Boolean(fromDate) ||
    Boolean(toDate) ||
    (Boolean(activeInvestigationId) && filterInvId !== activeInvestigationId);

  if (parentLoading && !auditData) {
    return <SkeletonLoader rows={6} />;
  }

  if (
    investigations.length === 0 &&
    events.length === 0 &&
    !hasFilters &&
    !fetching
  ) {
    return (
      <EmptyState
        title="Evidence & Audit Centre Is Empty"
        description="Every recall notice upload, AI extraction, Recall DNA build, verification decision, simulation, action approval, and report export is logged here."
        icon={<BookOpenCheck className="w-6 h-6" />}
        primaryAction={{ label: 'Load Demo Investigation', onClick: onLoadDemo }}
      />
    );
  }

  const handlePrintAuditReport = async () => {
    const targetInv =
      filterInvId !== 'all'
        ? filterInvId
        : activeInvestigationId ?? events[0]?.investigationId;
    if (targetInv) {
      await api.logReportExport(targetInv, {
        reportType: 'Investigation Audit Trail Report',
        format: 'PDF',
      });
      await fetchAudit();
      await onAuditMutated();
    }
    window.print();
  };

  return (
    <div className="space-y-6">
      {/* Header & Exports */}
      <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
        <div className="max-w-2xl">
          <div className="flex items-center gap-2 text-xs text-slate-400">
            <Lock className="w-3.5 h-3.5 text-cyan-400" />
            <span>Append-Only SQLite Audit Trail · Connected Evidence Ledger</span>
          </div>
          <h1 className="mt-1 text-2xl font-semibold text-slate-100">
            Evidence &amp; Audit Centre
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            Trace every extraction, identity match, human verification decision, impact calculation, simulation, and compliance approval back to its source evidence.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0 no-print">
          <a
            href={exportCsvUrl}
            download
            onClick={() => {
              setTimeout(() => {
                void fetchAudit();
                void onAuditMutated();
              }, 350);
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md border border-slate-700 bg-slate-900 text-xs font-medium text-slate-200 hover:bg-slate-800 whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5 text-cyan-400" />
            Export Audit CSV
          </a>
          <button
            type="button"
            onClick={() => void handlePrintAuditReport()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md bg-cyan-500 text-slate-950 text-xs font-semibold hover:bg-cyan-400 cursor-pointer whitespace-nowrap"
          >
            <Printer className="w-3.5 h-3.5" />
            Export Audit Report (PDF)
          </button>
        </div>
      </div>

      {/* Audit Event Statistics */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-lg border border-slate-800/80 bg-[#0F172A] p-4">
          <div className="text-xs text-slate-400">Total Audit Events</div>
          <div className="mt-2 font-display text-2xl font-semibold text-slate-100 tabular-nums">
            {stats?.totalEvents ?? 0}
          </div>
          <div className="mt-1 text-[11px] text-slate-500">Filtered chronological scope</div>
        </div>

        <div className="rounded-lg border border-slate-800/80 bg-[#0F172A] p-4">
          <div className="text-xs text-slate-400">Human Verification &amp; Actions</div>
          <div className="mt-2 font-display text-2xl font-semibold text-emerald-300 tabular-nums">
            {stats?.humanDecisions ?? 0}
          </div>
          <div className="mt-1 text-[11px] text-slate-500">
            {decisions.length} match decision(s) · {stats?.actionsApproved ?? 0} action approval(s)
          </div>
        </div>

        <div className="rounded-lg border border-slate-800/80 bg-[#0F172A] p-4">
          <div className="text-xs text-slate-400">AI Extractions &amp; Proposals</div>
          <div className="mt-2 font-display text-2xl font-semibold text-cyan-300 tabular-nums">
            {stats?.aiEvents ?? 0}
          </div>
          <div className="mt-1 text-[11px] text-slate-500">
            Distinct from human-approved sign-offs
          </div>
        </div>

        <div className="rounded-lg border border-slate-800/80 bg-[#0F172A] p-4">
          <div className="text-xs text-slate-400">Corrections &amp; Exports</div>
          <div className="mt-2 font-display text-2xl font-semibold text-slate-100 tabular-nums">
            {stats?.correctionsLogged ?? 0}
            <span className="text-sm font-normal text-slate-400">
              {' '}
              / {stats?.reportsGenerated ?? 0} reports
            </span>
          </div>
          <div className="mt-1 text-[11px] text-slate-500">
            Append-only amendments &amp; audit exports
          </div>
        </div>
      </div>

      {/* Filters Toolbar */}
      <div className="rounded-lg border border-slate-800/80 bg-[#0F172A] p-4 space-y-3 no-print">
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-12 gap-3">
          <div className="xl:col-span-3">
            <label htmlFor="audit-search" className="block text-[11px] text-slate-400 mb-1">
              Search Event ID, Record, Actor, Value
            </label>
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="audit-search"
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search evt_, SKU, reviewer, lot..."
                className="w-full h-9 pl-8 pr-3 rounded-md border border-slate-700 bg-[#080D1A] text-xs text-slate-100 placeholder:text-slate-500 focus:border-cyan-500 focus:outline-none"
              />
            </div>
          </div>

          <div className="xl:col-span-3">
            <label htmlFor="audit-inv-filter" className="block text-[11px] text-slate-400 mb-1">
              Investigation Scope
            </label>
            <select
              id="audit-inv-filter"
              value={filterInvId}
              onChange={(e) => setFilterInvId(e.target.value)}
              className="w-full h-9 rounded-md border border-slate-700 bg-[#080D1A] px-2.5 text-xs text-slate-200 focus:border-cyan-500 focus:outline-none"
            >
              <option value="all">All Investigations ({investigations.length})</option>
              {investigations.map((inv) => (
                <option key={inv.id} value={inv.id}>
                  {inv.title}
                </option>
              ))}
            </select>
          </div>

          <div className="xl:col-span-2">
            <label htmlFor="audit-type-filter" className="block text-[11px] text-slate-400 mb-1">
              Event Type
            </label>
            <select
              id="audit-type-filter"
              value={filterEventType}
              onChange={(e) => setFilterEventType(e.target.value)}
              className="w-full h-9 rounded-md border border-slate-700 bg-[#080D1A] px-2.5 text-xs text-slate-200 focus:border-cyan-500 focus:outline-none"
            >
              <option value="all">All Event Types</option>
              {(auditData?.eventTypes ?? []).map((et) => (
                <option key={et} value={et}>
                  {et}
                </option>
              ))}
            </select>
          </div>

          <div className="xl:col-span-2">
            <label htmlFor="audit-from-date" className="block text-[11px] text-slate-400 mb-1">
              From Date (UTC)
            </label>
            <input
              id="audit-from-date"
              type="date"
              value={fromDate}
              onChange={(e) => setFromDate(e.target.value)}
              className="w-full h-9 rounded-md border border-slate-700 bg-[#080D1A] px-2.5 text-xs text-slate-200 [color-scheme:dark] focus:border-cyan-500 focus:outline-none"
            />
          </div>

          <div className="xl:col-span-2">
            <label htmlFor="audit-to-date" className="block text-[11px] text-slate-400 mb-1">
              To Date (UTC)
            </label>
            <input
              id="audit-to-date"
              type="date"
              value={toDate}
              onChange={(e) => setToDate(e.target.value)}
              className="w-full h-9 rounded-md border border-slate-700 bg-[#080D1A] px-2.5 text-xs text-slate-200 [color-scheme:dark] focus:border-cyan-500 focus:outline-none"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <div className="flex flex-wrap items-center gap-1 p-1 rounded-md bg-[#080D1A] border border-slate-800 w-full sm:w-auto">
            <button
              type="button"
              onClick={() => setActiveTab('timeline')}
              className={`flex-1 sm:flex-initial px-3 py-1.5 text-xs font-medium rounded cursor-pointer whitespace-nowrap transition-colors ${
                activeTab === 'timeline'
                  ? 'bg-cyan-500 text-slate-950'
                  : 'text-slate-400 hover:text-slate-100'
              }`}
            >
              Investigation Audit Trail ({events.length})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('decisions')}
              className={`flex-1 sm:flex-initial px-3 py-1.5 text-xs font-medium rounded cursor-pointer whitespace-nowrap transition-colors ${
                activeTab === 'decisions'
                  ? 'bg-cyan-500 text-slate-950'
                  : 'text-slate-400 hover:text-slate-100'
              }`}
            >
              Reviewer Decision History ({decisions.length})
            </button>
          </div>

          {hasFilters && (
            <button
              type="button"
              onClick={() => {
                setFilterInvId(activeInvestigationId ?? 'all');
                setFilterEventType('all');
                setSearchQuery('');
                setFromDate('');
                setToDate('');
              }}
              className="inline-flex items-center gap-1.5 text-xs text-cyan-400 hover:text-cyan-300 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Reset Filters
            </button>
          )}
        </div>
      </div>

      {/* Main Split Workspace: Timeline/Decision History + Connected Evidence Inspector */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
        <div className="xl:col-span-7">
          {activeTab === 'timeline' ? (
            <div className="rounded-lg border border-slate-800/80 bg-[#0F172A] overflow-hidden">
              <div className="px-4 py-3 border-b border-slate-800 flex items-center justify-between text-xs">
                <span className="font-semibold text-slate-200">
                  Chronological Audit Events ({events.length})
                </span>
                <span className="text-slate-400">Click any event to inspect linked evidence</span>
              </div>

              {events.length === 0 ? (
                <div className="p-8 text-center text-xs text-slate-400">
                  No audit events match the active filters.
                </div>
              ) : (
                <div className="divide-y divide-slate-800/70 max-h-[720px] overflow-y-auto">
                  {events.map((evt) => {
                    const isSelected = selectedEvent?.id === evt.id;
                    const originLabel =
                      evt.actorType === 'ai'
                        ? 'AI Recommendation / Extraction'
                        : evt.actorType === 'human'
                        ? 'Human Action / Decision'
                        : 'System Calculation';
                    const originTone =
                      evt.actorType === 'human'
                        ? 'text-emerald-300'
                        : evt.actorType === 'ai'
                        ? 'text-cyan-300'
                        : 'text-slate-400';

                    return (
                      <div
                        key={evt.id}
                        onClick={() => setSelectedEventId(evt.id)}
                        className={`p-4 cursor-pointer transition-colors ${
                          isSelected ? 'bg-cyan-500/10' : 'hover:bg-slate-900/40'
                        }`}
                      >
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div className="space-y-1 min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-2 text-[11px]">
                              <span className="font-mono text-cyan-300 font-medium">
                                {evt.eventType}
                              </span>
                              <span aria-hidden="true" className="text-slate-600">·</span>
                              <span className={originTone}>{originLabel}</span>
                              <span aria-hidden="true" className="text-slate-600">·</span>
                              <span className="text-slate-300">{evt.actor}</span>
                            </div>

                            <div className="text-sm text-slate-100 leading-snug">
                              {evt.summary}
                            </div>

                            {evt.correctionOfEventId && (
                              <div className="text-[11px] font-mono text-amber-300">
                                Correction referencing historical event: {evt.correctionOfEventId}
                              </div>
                            )}

                            {(evt.previousValue || evt.updatedValue) && (
                              <div className="pt-1 flex flex-wrap items-center gap-2 text-[11px] font-mono">
                                {evt.previousValue && (
                                  <span className="text-slate-400">
                                    Prev: <span className="text-slate-300">{evt.previousValue}</span>
                                  </span>
                                )}
                                {evt.previousValue && evt.updatedValue && (
                                  <span className="text-slate-600">→</span>
                                )}
                                {evt.updatedValue && (
                                  <span className="text-slate-400">
                                    Updated: <span className="text-cyan-300">{evt.updatedValue}</span>
                                  </span>
                                )}
                              </div>
                            )}

                            <div className="pt-1 flex flex-wrap items-center gap-3 text-[11px] text-slate-500 font-mono">
                              <span>{evt.id}</span>
                              <span>{evt.createdAt.replace('T', ' ').slice(0, 19)} UTC</span>
                              {evt.relatedRecordId && (
                                <span>Ref: {evt.relatedRecordId}</span>
                              )}
                              {filterInvId === 'all' && evt.investigationTitle && (
                                <span className="font-sans text-slate-400 truncate max-w-[220px]">
                                  {evt.investigationTitle}
                                </span>
                              )}
                            </div>
                          </div>

                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setCorrectionTarget(evt);
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-slate-700 bg-[#080D1A] text-[11px] text-slate-300 hover:text-cyan-300 hover:border-cyan-500/40 shrink-0 cursor-pointer no-print"
                          >
                            <FileEdit className="w-3 h-3" />
                            Append Correction
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          ) : (
            <div className="rounded-lg border border-slate-800/80 bg-[#0F172A] overflow-hidden">
              <div className="px-4 py-3 border-b border-slate-800 flex items-center justify-between text-xs">
                <span className="font-semibold text-slate-200">
                  Human Verification Decision History ({decisions.length})
                </span>
                <span className="text-slate-400">AI Assessment vs Human Sign-Off</span>
              </div>

              {decisions.length === 0 ? (
                <div className="p-8 text-center text-xs text-slate-400">
                  No human verification decisions recorded for this filter scope yet. Approve, reject, or flag a match in Identity Verification to record decision history.
                </div>
              ) : (
                <div className="divide-y divide-slate-800/70 max-h-[720px] overflow-y-auto">
                  {decisions.map((d) => {
                    const isSelected = selectedDecision?.id === d.id;
                    return (
                      <div
                        key={d.id}
                        onClick={() => setSelectedDecisionId(d.id)}
                        className={`p-4 cursor-pointer transition-colors space-y-2 ${
                          isSelected ? 'bg-cyan-500/10' : 'hover:bg-slate-900/40'
                        }`}
                      >
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div>
                            <div className="text-sm font-medium text-slate-100">
                              {d.productName}
                            </div>
                            <div className="text-[11px] font-mono text-slate-400 mt-0.5">
                              {d.sourceFile} · {d.sourceRowRef} · Match ID: {d.matchId}
                            </div>
                          </div>
                          <div className="text-right text-[11px] font-mono text-slate-400">
                            {d.createdAt.replace('T', ' ').slice(0, 19)} UTC
                          </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                          <div className="rounded border border-slate-800 bg-[#080D1A] px-3 py-2">
                            <div className="text-[10px] uppercase tracking-wider text-slate-500">
                              AI Recommendation
                            </div>
                            <div className="mt-1 flex items-center justify-between">
                              <StatusIndicator status={d.aiClassification} />
                              <span className="font-mono text-slate-300 tabular-nums">
                                {Math.round(d.aiScore * 100)}% score
                              </span>
                            </div>
                          </div>

                          <div className="rounded border border-slate-800 bg-[#080D1A] px-3 py-2">
                            <div className="text-[10px] uppercase tracking-wider text-slate-500">
                              Human Decision ({d.reviewer})
                            </div>
                            <div className="mt-1 font-mono text-xs text-emerald-300">
                              {d.previousStatus} → {d.newStatus}
                            </div>
                          </div>
                        </div>

                        {d.reason && (
                          <div className="text-xs text-slate-300">
                            <span className="text-slate-500">Reviewer Reason:</span> {d.reason}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Sticky Connected Evidence & Source Inspector Panel */}
        <div className="xl:col-span-5 xl:sticky xl:top-6">
          <EvidenceDetailPanel
            selectedEvent={selectedEvent}
            selectedDecision={selectedDecision}
            evidenceLookup={auditData?.evidenceLookup ?? null}
            allDecisions={decisions}
            onNavigate={onNavigate}
          />
        </div>
      </div>

      <p className="text-xs text-slate-500">
        Audit Integrity Scope: Audit events and verification decisions are persisted in SQLite with{' '}
        <span className="font-mono text-slate-400">BEFORE UPDATE</span> database triggers blocking silent edits and no single-entry update or delete endpoints. Corrections append a new{' '}
        <span className="font-mono text-slate-400">AUDIT_CORRECTION</span> record referencing the original Event ID. This implementation provides relational append-only enforcement rather than cryptographic immutability or tamper-proof external notarization.
      </p>

      <CorrectionModal
        targetEvent={correctionTarget}
        onClose={() => setCorrectionTarget(null)}
        onSubmit={async (eventId, body) => {
          await api.appendAuditCorrection(eventId, body);
          await fetchAudit();
          await onAuditMutated();
        }}
      />
    </div>
  );
}

import { useState } from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  FileText,
  HelpCircle,
  X,
} from 'lucide-react';
import type {
  AuditEventItem,
  AuditEvidenceLookup,
  PageId,
  ProductMatchCandidate,
  VerificationDecisionItem,
} from '../../types/recall';
import { StatusIndicator } from '../shared/StatusIndicator';

interface EvidenceDetailPanelProps {
  selectedEvent: AuditEventItem | null;
  selectedDecision: VerificationDecisionItem | null;
  evidenceLookup: AuditEvidenceLookup | null;
  allDecisions: VerificationDecisionItem[];
  onNavigate: (page: PageId, investigationId?: string) => void;
}

export function EvidenceDetailPanel({
  selectedEvent,
  selectedDecision,
  evidenceLookup,
  allDecisions,
  onNavigate,
}: EvidenceDetailPanelProps) {
  const [sourceModalOpen, setSourceModalOpen] = useState(false);
  const [rawJsonOpen, setRawJsonOpen] = useState(false);

  if (!selectedEvent && !selectedDecision) {
    return (
      <div className="rounded-lg border border-slate-800/80 bg-[#0F172A] p-5 text-xs text-slate-400">
        Select an audit event or verification decision to inspect connected source documents, dataset row references, matching identifiers, conflicts, and missing data.
      </div>
    );
  }

  const investigationId = selectedDecision?.investigationId ?? selectedEvent!.investigationId;
  const payload = selectedEvent?.payload ?? {};
  const payloadNoticeId = typeof payload.noticeId === 'string' ? payload.noticeId : null;
  const fallbackNoticeId = evidenceLookup?.investigationNotices[investigationId] ?? null;
  const notice =
    (payloadNoticeId && evidenceLookup?.notices[payloadNoticeId]) ||
    (fallbackNoticeId && evidenceLookup?.notices[fallbackNoticeId]) ||
    null;

  // Resolve connected product match record
  const matchIdFromDecision = selectedDecision?.matchId ?? null;
  const matchIdFromPayload = typeof payload.matchId === 'string' ? payload.matchId : null;
  const recordIdFromPayload = typeof payload.recordId === 'string' ? payload.recordId : null;
  const relatedId = selectedEvent?.relatedRecordId ?? null;

  let linkedMatch: ProductMatchCandidate | null = null;
  if (matchIdFromDecision && evidenceLookup?.matches[matchIdFromDecision]) {
    linkedMatch = evidenceLookup.matches[matchIdFromDecision];
  } else if (matchIdFromPayload && evidenceLookup?.matches[matchIdFromPayload]) {
    linkedMatch = evidenceLookup.matches[matchIdFromPayload];
  } else if (relatedId && evidenceLookup?.matches[relatedId]) {
    linkedMatch = evidenceLookup.matches[relatedId];
  } else if (recordIdFromPayload && evidenceLookup?.recordToMatch[recordIdFromPayload]) {
    linkedMatch = evidenceLookup.matches[evidenceLookup.recordToMatch[recordIdFromPayload]] ?? null;
  }

  const linkedAction =
    relatedId && evidenceLookup?.actions[relatedId] ? evidenceLookup.actions[relatedId] : null;

  const relatedDecisions = linkedMatch
    ? allDecisions.filter((d) => d.matchId === linkedMatch!.id)
    : selectedDecision
    ? [selectedDecision]
    : [];

  return (
    <div className="rounded-lg border border-slate-800/80 bg-[#0F172A] p-5 space-y-4">
      <div className="flex items-start justify-between gap-2 pb-3 border-b border-slate-800">
        <div className="min-w-0">
          <div className="text-[11px] font-mono text-cyan-400">
            {selectedDecision ? `Decision ${selectedDecision.id}` : `Event ${selectedEvent!.id}`}
          </div>
          <h3 className="mt-1 text-sm font-semibold text-slate-100">
            Connected Evidence &amp; Provenance
          </h3>
        </div>
        {selectedEvent && (
          <span className="text-[11px] font-mono text-slate-400 uppercase shrink-0">
            {selectedEvent.actorType} origin
          </span>
        )}
      </div>

      {/* Original Source Notice Summary */}
      <div className="rounded-md border border-slate-800 bg-[#080D1A] p-3.5 space-y-2.5 text-xs">
        <div className="flex items-center justify-between gap-2">
          <span className="font-semibold text-slate-200 flex items-center gap-1.5">
            <FileText className="w-3.5 h-3.5 text-cyan-400" />
            Original Source Document
          </span>
          {notice && (
            <button
              type="button"
              onClick={() => setSourceModalOpen(true)}
              className="text-cyan-400 hover:text-cyan-300 font-medium inline-flex items-center gap-1 cursor-pointer"
            >
              Open Source Document <ArrowUpRight className="w-3 h-3" />
            </button>
          )}
        </div>

        {notice ? (
          <div className="space-y-1.5">
            <div className="font-mono text-slate-200">{notice.filename}</div>
            <div className="grid grid-cols-2 gap-x-3 gap-y-1 text-[11px] text-slate-400">
              <div>
                Product:{' '}
                <span className="text-slate-200">{notice.extracted.productName}</span>
              </div>
              <div>
                SKU:{' '}
                <span className="font-mono text-slate-200">{notice.extracted.sku}</span>
              </div>
              <div>
                GTIN:{' '}
                <span className="font-mono text-slate-200">{notice.extracted.barcodeOrGtin}</span>
              </div>
              <div>
                Lots:{' '}
                <span className="font-mono text-amber-300">
                  {notice.extracted.batchNumbers.join(', ') || 'unknown'}
                </span>
              </div>
            </div>
            {(notice.extracted.missingFields.length > 0 ||
              notice.extracted.ambiguousFields.length > 0) && (
              <div className="pt-1 text-[11px] text-amber-300">
                Missing: {notice.extracted.missingFields.join(', ') || 'none'} · Ambiguous:{' '}
                {notice.extracted.ambiguousFields.length}
              </div>
            )}
          </div>
        ) : (
          <p className="text-slate-500">
            No recall notice document uploaded for this investigation yet.
          </p>
        )}
      </div>

      {/* Connected Source Record & Product Matching Evidence */}
      {linkedMatch && (
        <div className="rounded-md border border-slate-800 bg-[#080D1A] p-3.5 space-y-3 text-xs">
          <div className="flex items-start justify-between gap-2">
            <div>
              <div className="text-[11px] font-mono text-slate-400">
                {linkedMatch.sourceFile} · {linkedMatch.sourceRowRef} ({linkedMatch.sourceType})
              </div>
              <div className="mt-0.5 font-semibold text-slate-100">
                {linkedMatch.recordProductName}
              </div>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('identity-verification', investigationId)}
              className="text-cyan-400 hover:text-cyan-300 inline-flex items-center gap-1 cursor-pointer shrink-0"
            >
              Verify Record <ArrowUpRight className="w-3 h-3" />
            </button>
          </div>

          <div className="grid grid-cols-2 gap-2 text-[11px] text-slate-400 pt-1 border-t border-slate-800/80">
            <div>
              SKU / Batch:{' '}
              <span className="font-mono text-slate-200">
                {linkedMatch.recordSku || 'missing'} / {linkedMatch.recordBatchNumber || 'missing'}
              </span>
            </div>
            <div>
              Warehouse: <span className="text-slate-200">{linkedMatch.warehouseName}</span>
            </div>
            <div>
              Supplier: <span className="text-slate-200">{linkedMatch.supplierName}</span>
            </div>
            <div>
              Composite Score:{' '}
              <span className="font-mono text-cyan-300 tabular-nums">
                {Math.round(linkedMatch.evidence.finalScore * 100)}%
              </span>
            </div>
          </div>

          {/* AI Recommendation vs Human Verification Status */}
          <div className="grid grid-cols-2 gap-2 pt-2 border-t border-slate-800/80">
            <div className="rounded border border-slate-800 bg-[#0F172A] px-2.5 py-2">
              <div className="text-[10px] uppercase tracking-wider text-slate-500">
                AI Engine Assessment
              </div>
              <div className="mt-1">
                <StatusIndicator status={linkedMatch.classification} />
              </div>
            </div>
            <div className="rounded border border-slate-800 bg-[#0F172A] px-2.5 py-2">
              <div className="text-[10px] uppercase tracking-wider text-slate-500">
                Human Decision Status
              </div>
              <div className="mt-1">
                <StatusIndicator
                  status={
                    linkedMatch.reviewerDecision === 'approved'
                      ? 'verified'
                      : linkedMatch.reviewerDecision === 'rejected'
                      ? 'rejected'
                      : linkedMatch.reviewerDecision === 'needs_investigation'
                      ? 'probable'
                      : 'unresolved'
                  }
                  label={linkedMatch.reviewerDecision.replace('_', ' ')}
                />
              </div>
            </div>
          </div>

          {/* Matching Identifiers */}
          {linkedMatch.evidence.matchingAttributes.length > 0 && (
            <div className="space-y-1">
              <div className="text-[11px] font-medium text-emerald-300 flex items-center gap-1">
                <CheckCircle2 className="w-3 h-3" /> Matching Identifiers
              </div>
              <ul className="space-y-1 text-[11px] text-slate-300">
                {linkedMatch.evidence.matchingAttributes.map((attr, idx) => (
                  <li key={idx} className="font-mono">
                    {attr.field}: {attr.recordValue} ({attr.detail})
                  </li>
                ))}
              </ul>
            </div>
          )}

          {/* Conflicting Attributes */}
          {linkedMatch.evidence.conflictingAttributes.length > 0 && (
            <div className="space-y-1">
              <div className="text-[11px] font-medium text-rose-300 flex items-center gap-1">
                <AlertTriangle className="w-3 h-3" /> Conflicting Attributes
              </div>
              <ul className="space-y-1 text-[11px] text-rose-200">
                {linkedMatch.evidence.conflictingAttributes.map((conf, idx) => (
                  <li key={idx}>
                    {conf.field}: Recall "{conf.recallValue}" vs Record "{conf.recordValue}"
                  </li>
                ))}
              </ul>
            </div>
          )}

          {/* Missing Information */}
          {linkedMatch.evidence.missingInformation.length > 0 && (
            <div className="space-y-1">
              <div className="text-[11px] font-medium text-amber-300 flex items-center gap-1">
                <HelpCircle className="w-3 h-3" /> Missing Information
              </div>
              <p className="text-[11px] text-slate-400">
                {linkedMatch.evidence.missingInformation.join(' · ')}
              </p>
            </div>
          )}

          {/* Linked Verification Decision Log */}
          {relatedDecisions.length > 0 && (
            <div className="pt-2 border-t border-slate-800/80 space-y-1.5">
              <div className="text-[11px] font-medium text-slate-300">
                Verification Decision History ({relatedDecisions.length})
              </div>
              {relatedDecisions.map((d) => (
                <div key={d.id} className="rounded border border-slate-800 bg-[#0F172A] px-2.5 py-1.5 text-[11px]">
                  <div className="flex items-center justify-between text-slate-300">
                    <span>{d.reviewer}</span>
                    <span className="font-mono text-slate-500">{d.createdAt.slice(0, 19).replace('T', ' ')}</span>
                  </div>
                  <div className="mt-0.5 font-mono text-cyan-300">
                    {d.previousStatus} → {d.newStatus}
                  </div>
                  {d.reason && <div className="mt-0.5 text-slate-400">{d.reason}</div>}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Linked Action Summary if event references a Proposed Action */}
      {linkedAction && (
        <div className="rounded-md border border-slate-800 bg-[#080D1A] p-3.5 space-y-1.5 text-xs">
          <div className="flex items-center justify-between gap-2">
            <span className="font-semibold text-slate-200">Linked Action Plan Item</span>
            <button
              type="button"
              onClick={() => onNavigate('action-centre', investigationId)}
              className="text-cyan-400 hover:text-cyan-300 inline-flex items-center gap-1 cursor-pointer"
            >
              Action Centre <ArrowUpRight className="w-3 h-3" />
            </button>
          </div>
          <div className="text-slate-100">{linkedAction.title}</div>
          <div className="text-[11px] text-slate-400 font-mono">
            Status: {linkedAction.status} · Target records: {linkedAction.targetRecordCount}
          </div>
        </div>
      )}

      {/* Supplemented Evidence Diffs */}
      {selectedEvent?.eventType === 'EVIDENCE_SUPPLEMENTED' && (
        <div className="rounded-md border border-cyan-500/30 bg-[#080D1A] p-3.5 space-y-2 text-xs">
          <div className="font-semibold text-cyan-300">
            New Evidence Provenance ({String(payload.evidenceSource ?? 'Supplemental Record')})
          </div>
          {Array.isArray(payload.suppliedChanges) && payload.suppliedChanges.length > 0 && (
            <ul className="space-y-1 font-mono text-[11px] text-slate-300">
              {(payload.suppliedChanges as Array<{ field: string; previous: string; updated: string }>).map(
                (chg, idx) => (
                  <li key={idx}>
                    {chg.field}: <span className="text-slate-500">{chg.previous}</span> →{' '}
                    <span className="text-emerald-300">{chg.updated}</span>
                  </li>
                )
              )}
            </ul>
          )}
          {typeof payload.notes === 'string' && payload.notes && (
            <div className="text-[11px] text-slate-400">Note: {payload.notes}</div>
          )}
        </div>
      )}

      {/* Synthetic Readiness Challenge Provenance */}
      {selectedEvent?.eventType === 'READINESS_CHALLENGE_RUN' && (
        <div className="rounded-md border border-amber-500/30 bg-amber-500/10 p-3.5 space-y-1.5 text-xs">
          <div className="flex items-center justify-between gap-2">
            <span className="font-semibold text-amber-300">
              Synthetic Benchmark Result (Isolated Data)
            </span>
            <button
              type="button"
              onClick={() => onNavigate('readiness-intelligence', investigationId)}
              className="text-cyan-300 hover:text-cyan-200 inline-flex items-center gap-1 cursor-pointer"
            >
              Readiness Lab <ArrowUpRight className="w-3 h-3" />
            </button>
          </div>
          <div className="text-slate-200">{String(payload.suiteName ?? '')}</div>
          <div className="font-mono text-[11px] text-slate-300 tabular-nums">
            Precision {(Number(payload.precision ?? 0) * 100).toFixed(1)}% · Recall{' '}
            {(Number(payload.recall ?? 0) * 100).toFixed(1)}% · False-Match{' '}
            {(Number(payload.falseMatchRate ?? 0) * 100).toFixed(1)}% · Missed{' '}
            {String(payload.missedMatches ?? 0)}
          </div>
        </div>
      )}

      {/* Raw JSON Evidence Toggle */}
      {selectedEvent && (
        <div>
          <button
            type="button"
            onClick={() => setRawJsonOpen((o) => !o)}
            className="inline-flex items-center gap-1 text-xs text-slate-400 hover:text-cyan-300 cursor-pointer"
          >
            {rawJsonOpen ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
            <span>Raw Event Evidence Payload</span>
          </button>
          {rawJsonOpen && (
            <pre className="mt-2 rounded border border-slate-800 bg-[#080D1A] p-3 text-[11px] font-mono text-slate-300 overflow-x-auto max-h-56">
              {JSON.stringify(selectedEvent.payload, null, 2)}
            </pre>
          )}
        </div>
      )}

      {/* Full Original Source Notice Modal */}
      {sourceModalOpen && notice && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="source-modal-title"
        >
          <div className="w-full max-w-3xl rounded-lg border border-slate-800 bg-[#0F172A] shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-800">
              <div>
                <h2 id="source-modal-title" className="text-sm font-semibold text-slate-100">
                  Original Recall Source Document: {notice.filename}
                </h2>
                <p className="text-xs text-slate-400 font-mono mt-0.5">
                  Document ID: {notice.id} · Preserved {notice.createdAt.slice(0, 19).replace('T', ' ')} UTC
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSourceModalOpen(false)}
                aria-label="Close source document viewer"
                className="p-1.5 rounded text-slate-400 hover:text-slate-100 hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 grid grid-cols-1 md:grid-cols-5 gap-4 max-h-[75vh] overflow-y-auto">
              <div className="md:col-span-3">
                <div className="text-xs font-semibold text-slate-300 mb-2">Verbatim Source Text</div>
                <pre className="rounded border border-slate-800 bg-[#080D1A] p-3.5 text-xs font-mono text-slate-200 whitespace-pre-wrap leading-relaxed">
                  {notice.rawText}
                </pre>
              </div>
              <div className="md:col-span-2 space-y-3 text-xs">
                <div className="text-xs font-semibold text-slate-300">Extracted Attributes</div>
                <dl className="space-y-1.5 rounded border border-slate-800 bg-[#080D1A] p-3">
                  <div>
                    <dt className="text-slate-500">Product</dt>
                    <dd className="text-slate-100 font-medium">{notice.extracted.productName}</dd>
                  </div>
                  <div>
                    <dt className="text-slate-500">Manufacturer / Brand</dt>
                    <dd className="text-slate-200">
                      {notice.extracted.manufacturer} · {notice.extracted.brand}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-slate-500">SKU / GTIN</dt>
                    <dd className="font-mono text-cyan-300">
                      {notice.extracted.sku} / {notice.extracted.barcodeOrGtin}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-slate-500">Batches</dt>
                    <dd className="font-mono text-amber-300">
                      {notice.extracted.batchNumbers.join(', ') || 'unknown'}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-slate-500">Recall Reason</dt>
                    <dd className="text-slate-300">{notice.extracted.recallReason}</dd>
                  </div>
                </dl>
                <button
                  type="button"
                  onClick={() => {
                    setSourceModalOpen(false);
                    onNavigate('recall-intelligence', investigationId);
                  }}
                  className="w-full px-3 py-2 rounded-md bg-cyan-500 text-slate-950 font-semibold text-xs hover:bg-cyan-400 cursor-pointer"
                >
                  Open in Recall Intelligence
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

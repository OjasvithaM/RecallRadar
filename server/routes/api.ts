import express, { type Request, type Response } from 'express';
import multer from 'multer';
import path from 'node:path';
import * as XLSX from 'xlsx';
import {
  appendAuditEvent,
  appendVerificationDecision,
  buildRecallDNAFromExtracted,
  createInvestigationRecord,
  getAuditCenterData,
  getBusinessRecordsForInvestigation,
  getDb,
  getExtractedRecallForInvestigation,
  getMatchesForInvestigation,
  getMatchingConfig,
  getReadinessChallengeRuns,
  saveMatchingConfig,
  saveReadinessChallengeRun,
  syncProposedActionsForInvestigation,
  persistExtractedFields,
} from '../db/database.ts';
import {
  analyzeEvidenceGaps,
  detectIdentityCollisions,
} from '../services/collisionAndGapService.ts';
import {
  DEMO_BUSINESS_RECORDS,
  DEMO_EXTRACTED_RECALL,
  DEMO_INVESTIGATION_ID,
  DEMO_RECALL_NOTICE_TEXT,
} from '../services/demoData.ts';
import {
  computeSemanticSimilarityBatch,
  extractRecallNoticeWithGemini,
} from '../services/geminiService.ts';
import {
  buildImpactGraph,
  computeImpactAnalytics,
  computeReadinessAssessment,
  evaluateTraceabilityStressTest,
  runHypotheticalSimulation,
} from '../services/impactAnalyzer.ts';
import { evaluateProductMatch } from '../services/matchingEngine.ts';
import {
  listSyntheticChallengeSuites,
  runReadinessChallengeSuite,
} from '../services/readinessChallengeService.ts';
import {
  DEFAULT_MATCHING_CONFIG,
  type ActionStatus,
  type BusinessRecordInput,
  type EvidenceSupplementInput,
  type ExtractedRecallData,
  type MatchingConfig,
  type ReviewerDecision,
  type SeverityLevel,
  type SimulationScenarioInput,
} from '../types.ts';

const ALLOWED_NOTICE_EXTS = new Set(['.pdf', '.txt', '.md']);
const ALLOWED_DATASET_EXTS = new Set(['.csv', '.xlsx', '.xls']);

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 15 * 1024 * 1024 },
});

function pickField(row: Record<string, unknown>, keys: string[]): string {
  const lowerMap = new Map<string, unknown>();
  for (const [k, v] of Object.entries(row)) {
    lowerMap.set(k.trim().toLowerCase().replace(/[\s_-]+/g, ''), v);
  }
  for (const key of keys) {
    const val = lowerMap.get(key.toLowerCase().replace(/[\s_-]+/g, ''));
    if (val !== undefined && val !== null && String(val).trim() !== '') {
      return String(val).trim();
    }
  }
  return '';
}

function parseSpreadsheetBuffer(buffer: Buffer): Array<Record<string, unknown>> {
  const workbook = XLSX.read(buffer, { type: 'buffer', raw: false });
  const firstSheetName = workbook.SheetNames[0];
  if (!firstSheetName) return [];
  const sheet = workbook.Sheets[firstSheetName];
  return XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, { defval: '' });
}

async function runMatchingPipeline(investigationId: string, extracted: ExtractedRecallData) {
  const db = getDb();
  const records = getBusinessRecordsForInvestigation(investigationId);
  const config = getMatchingConfig();

  const recallDescriptor = `${extracted.brand} ${extracted.productName} ${extracted.packageSize}`.trim();
  const candidateDescriptors = records.map((r) => `${r.brand ?? ''} ${r.productName} ${r.packageSize ?? ''}`.trim());
  const embeddings = await computeSemanticSimilarityBatch(recallDescriptor, candidateDescriptors);

  const previousMatches = getMatchesForInvestigation(investigationId);
  const previousImpact = computeImpactAnalytics(previousMatches);
  const previousDnaRow = db
    .prepare('SELECT profile_json FROM recall_dna_profiles WHERE investigation_id = ?')
    .get(investigationId) as { profile_json: string } | undefined;
  const previousDna = previousDnaRow ? (JSON.parse(previousDnaRow.profile_json) as { verificationStatus?: string; alternativeNames?: string[]; batchNumbers?: string[] }) : null;

  // Preserve existing reviewer decisions by record_id if re-matching
  const existingDecisions = new Map<
    string,
    { reviewerDecision: ReviewerDecision; reviewerNotes: string; reviewedBy: string; reviewedAt: string | null }
  >();
  const existingRows = db
    .prepare('SELECT record_id, reviewer_decision, reviewer_notes, reviewed_by, reviewed_at FROM product_match_candidates WHERE investigation_id = ?')
    .all(investigationId) as Array<Record<string, unknown>>;
  for (const r of existingRows) {
    existingDecisions.set(String(r.record_id), {
      reviewerDecision: String(r.reviewer_decision) as ReviewerDecision,
      reviewerNotes: String(r.reviewer_notes ?? ''),
      reviewedBy: String(r.reviewed_by ?? ''),
      reviewedAt: r.reviewed_at ? String(r.reviewed_at) : null,
    });
  }

  db.prepare('DELETE FROM product_match_candidates WHERE investigation_id = ?').run(investigationId);

  const insertStmt = db.prepare(
    `INSERT INTO product_match_candidates
      (id, investigation_id, record_id, classification, reviewer_decision, reviewer_notes, reviewed_by, reviewed_at, evidence_json, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );

  const now = new Date().toISOString();
  records.forEach((record, index) => {
    const candidate = evaluateProductMatch({
      investigationId,
      recall: extracted,
      record,
      config,
      embeddingSimilarity: embeddings ? embeddings[index] : null,
    });
    const prev = existingDecisions.get(record.id);
    insertStmt.run(
      candidate.id,
      investigationId,
      record.id,
      candidate.classification,
      prev?.reviewerDecision ?? 'pending',
      prev?.reviewerNotes ?? '',
      prev?.reviewedBy ?? '',
      prev?.reviewedAt ?? null,
      JSON.stringify(candidate.evidence),
      now
    );
  });

  const notices = db
    .prepare('SELECT id, filename, created_at FROM recall_notices WHERE investigation_id = ? ORDER BY created_at DESC')
    .all(investigationId) as Array<{ id: string; filename: string; created_at: string }>;

  const updatedMatches = getMatchesForInvestigation(investigationId);
  const dna = buildRecallDNAFromExtracted(
    investigationId,
    extracted,
    notices.map((n) => ({ id: n.id, filename: n.filename, createdAt: n.created_at })),
    updatedMatches
  );

  db.prepare(
    `INSERT INTO recall_dna_profiles (id, investigation_id, profile_json, updated_at)
     VALUES (?, ?, ?, ?)
     ON CONFLICT(investigation_id) DO UPDATE SET profile_json = excluded.profile_json, updated_at = excluded.updated_at`
  ).run(dna.id, investigationId, JSON.stringify(dna), now);

  appendAuditEvent({
    investigationId,
    eventType: 'RECALL_DNA_UPDATED',
    summary: `Reconstructed Recall DNA for "${dna.canonicalName}" (${dna.alternativeNames.length} alias(es), ${dna.batchNumbers.length} lot(s))`,
    actor: 'Recall DNA Engine',
    actorType: 'ai',
    relatedRecordId: dna.id,
    previousValue: previousDna
      ? `${previousDna.verificationStatus ?? 'none'} · ${previousDna.alternativeNames?.length ?? 0} aliases`
      : null,
    updatedValue: `${dna.verificationStatus} · ${dna.alternativeNames.length} aliases`,
    payload: {
      dnaId: dna.id,
      verificationStatus: dna.verificationStatus,
      alternativeNames: dna.alternativeNames,
      batchNumbers: dna.batchNumbers,
      inconsistenciesCount: dna.knownInconsistencies.length,
    },
  });

  if (updatedMatches.length > 0) {
    const updatedImpact = computeImpactAnalytics(updatedMatches);
    const prevUnits =
      previousImpact.confirmed.inventoryUnits +
      previousImpact.probable.inventoryUnits +
      previousImpact.unresolved.inventoryUnits;
    const nextUnits =
      updatedImpact.confirmed.inventoryUnits +
      updatedImpact.probable.inventoryUnits +
      updatedImpact.unresolved.inventoryUnits;

    appendAuditEvent({
      investigationId,
      eventType: 'IMPACT_RECALCULATED',
      summary: `Recalculated exposure across ${updatedImpact.totalPotentiallyAffectedProducts} non-rejected records (${nextUnits.toLocaleString()} units)`,
      actor: 'Impact Analytics Engine',
      actorType: 'system',
      relatedRecordId: investigationId,
      previousValue: previousMatches.length > 0 ? `${previousImpact.totalPotentiallyAffectedProducts} records · ${prevUnits} units` : null,
      updatedValue: `${updatedImpact.totalPotentiallyAffectedProducts} records · ${nextUnits} units`,
      payload: {
        confirmedRecords: updatedImpact.confirmed.recordCount,
        probableRecords: updatedImpact.probable.recordCount,
        unresolvedRecords: updatedImpact.unresolved.recordCount,
        totalUnits: nextUnits,
      },
    });
  }

  syncProposedActionsForInvestigation(investigationId);
  return updatedMatches;
}

export function createApiRouter() {
  const router = express.Router();

  router.get('/health', (_req: Request, res: Response) => {
    res.json({ status: 'ok', database: 'sqlite', timestamp: new Date().toISOString() });
  });

  // List all investigations
  router.get('/investigations', (_req: Request, res: Response) => {
    const db = getDb();
    const rows = db
      .prepare('SELECT * FROM investigations ORDER BY updated_at DESC')
      .all() as Array<Record<string, unknown>>;

    const investigations = rows.map((row) => {
      const id = String(row.id);
      const matches = getMatchesForInvestigation(id);
      const actions = db
        .prepare('SELECT status FROM proposed_actions WHERE investigation_id = ?')
        .all(id) as Array<{ status: string }>;
      const openTasks = actions.filter((a) => a.status !== 'completed').length;
      const pendingVerifications = matches.filter(
        (m) => (m.classification === 'probable' || m.classification === 'unresolved') && m.reviewerDecision === 'pending'
      ).length;

      return {
        id,
        title: String(row.title),
        description: String(row.description),
        status: String(row.status),
        severity: String(row.severity) as SeverityLevel,
        isDemo: Boolean(row.is_demo),
        createdBy: String(row.created_by),
        createdAt: String(row.created_at),
        updatedAt: String(row.updated_at),
        matchCount: matches.length,
        pendingVerifications,
        openTasks,
      };
    });

    res.json({ investigations });
  });

  // Create a new blank investigation
  router.post('/investigations', (req: Request, res: Response) => {
    const title = String(req.body?.title ?? '').trim();
    const description = String(req.body?.description ?? '').trim();
    const severityRaw = String(req.body?.severity ?? 'high').toLowerCase();
    const severity: SeverityLevel =
      severityRaw === 'critical' || severityRaw === 'high' || severityRaw === 'moderate' || severityRaw === 'low'
        ? severityRaw
        : 'high';

    if (!title) {
      res.status(400).json({ error: 'Investigation title is required.' });
      return;
    }

    const id = `inv_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    createInvestigationRecord({ id, title, description, severity, isDemo: false });
    appendAuditEvent({
      investigationId: id,
      eventType: 'INVESTIGATION_CREATED',
      summary: `Created investigation "${title}"`,
      actor: 'Compliance Investigator',
      actorType: 'human',
      relatedRecordId: id,
      updatedValue: severity,
      payload: { severity, description },
    });

    res.status(201).json({ id, title, description, severity });
  });

  // Delete an investigation
  router.delete('/investigations/:id', (req: Request, res: Response) => {
    const db = getDb();
    const id = String(req.params.id);
    const info = db.prepare('DELETE FROM investigations WHERE id = ?').run(id);
    if (info.changes === 0) {
      res.status(404).json({ error: 'Investigation not found.' });
      return;
    }
    res.json({ deleted: true, id });
  });

  // Load one-click fictional Demo Investigation
  router.post('/investigations/load-demo', async (_req: Request, res: Response) => {
    const db = getDb();
    const now = new Date().toISOString();

    db.prepare('DELETE FROM investigations WHERE id = ?').run(DEMO_INVESTIGATION_ID);

    createInvestigationRecord({
      id: DEMO_INVESTIGATION_ID,
      title: 'Verdant Valley ABC Organic Almond Milk 1L [Fictional Demo]',
      description:
        'Fictional demonstration recall investigation evaluating cross-document product identity reconstruction across fragmented warehouse inventory, wholesale invoices, and POS sales transactions.',
      severity: 'critical',
      isDemo: true,
    });

    const noticeId = 'notice_demo_001';
    db.prepare(
      `INSERT INTO recall_notices (id, investigation_id, filename, mime_type, raw_text, extraction_status, extracted_json, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      noticeId,
      DEMO_INVESTIGATION_ID,
      'VV-RC-2026-1118_Recall_Notice_DEMO.txt',
      'text/plain',
      DEMO_RECALL_NOTICE_TEXT,
      'completed',
      JSON.stringify(DEMO_EXTRACTED_RECALL),
      now
    );

    persistExtractedFields({
      investigationId: DEMO_INVESTIGATION_ID,
      noticeId,
      extracted: DEMO_EXTRACTED_RECALL,
    });

    const insertRec = db.prepare(
      `INSERT INTO business_records
        (id, investigation_id, source_type, source_file, source_row_ref, product_name, brand, manufacturer, sku, barcode, model_number, batch_number, package_size, warehouse_name, supplier_name, quantity, unit_price, transaction_date, ground_truth_match, ground_truth_note, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );

    for (const r of DEMO_BUSINESS_RECORDS) {
      insertRec.run(
        r.id,
        DEMO_INVESTIGATION_ID,
        r.sourceType,
        r.sourceFile,
        r.sourceRowRef,
        r.productName,
        r.brand ?? '',
        r.manufacturer ?? '',
        r.sku ?? '',
        r.barcode ?? '',
        r.modelNumber ?? '',
        r.batchNumber ?? '',
        r.packageSize ?? '',
        r.warehouseName ?? '',
        r.supplierName ?? '',
        r.quantity ?? 0,
        r.unitPrice ?? 0,
        r.transactionDate ?? '',
        r.groundTruthMatch === null || r.groundTruthMatch === undefined ? null : r.groundTruthMatch ? 1 : 0,
        r.groundTruthNote ?? '',
        now
      );
    }

    // Run deterministic matching (without requiring external embedding call for instant reliable demo load)
    const config = getMatchingConfig();
    const insertMatch = db.prepare(
      `INSERT INTO product_match_candidates
        (id, investigation_id, record_id, classification, reviewer_decision, reviewer_notes, reviewed_by, reviewed_at, evidence_json, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );

    for (const r of DEMO_BUSINESS_RECORDS) {
      const candidate = evaluateProductMatch({
        investigationId: DEMO_INVESTIGATION_ID,
        recall: DEMO_EXTRACTED_RECALL,
        record: r,
        config,
      });
      const isSamplePreReviewed = r.id === 'rec_inv_001';
      insertMatch.run(
        candidate.id,
        DEMO_INVESTIGATION_ID,
        r.id,
        candidate.classification,
        isSamplePreReviewed ? 'approved' : 'pending',
        isSamplePreReviewed
          ? '[Demo Sample] Exact SKU-ALM-104, GTIN 08901234560104, and LOT-2026-104 confirmed against recall notice VV-RC-2026-1118.'
          : '',
        isSamplePreReviewed ? 'QA Compliance Lead [Demo Sample]' : '',
        isSamplePreReviewed ? now : null,
        JSON.stringify(candidate.evidence),
        now
      );
      if (isSamplePreReviewed) {
        appendVerificationDecision({
          investigationId: DEMO_INVESTIGATION_ID,
          matchId: candidate.id,
          recordId: r.id,
          productName: r.productName,
          sourceFile: r.sourceFile,
          sourceRowRef: r.sourceRowRef,
          aiClassification: candidate.classification,
          aiScore: candidate.evidence.finalScore,
          previousStatus: 'pending',
          newStatus: 'approved',
          decision: 'approved',
          reviewer: 'QA Compliance Lead [Demo Sample]',
          reason:
            '[Demo Sample] Exact SKU-ALM-104, GTIN 08901234560104, and LOT-2026-104 confirmed against recall notice VV-RC-2026-1118.',
          createdAt: now,
        });
      }
    }

    const matches = getMatchesForInvestigation(DEMO_INVESTIGATION_ID);
    const dna = buildRecallDNAFromExtracted(
      DEMO_INVESTIGATION_ID,
      DEMO_EXTRACTED_RECALL,
      [{ id: noticeId, filename: 'VV-RC-2026-1118_Recall_Notice_DEMO.txt', createdAt: now }],
      matches
    );
    db.prepare(
      'INSERT INTO recall_dna_profiles (id, investigation_id, profile_json, updated_at) VALUES (?, ?, ?, ?)'
    ).run(dna.id, DEMO_INVESTIGATION_ID, JSON.stringify(dna), now);

    const demoAnalytics = computeImpactAnalytics(matches);
    const demoUnits =
      demoAnalytics.confirmed.inventoryUnits +
      demoAnalytics.probable.inventoryUnits +
      demoAnalytics.unresolved.inventoryUnits;

    appendAuditEvent({
      investigationId: DEMO_INVESTIGATION_ID,
      eventType: 'DEMO_LOADED',
      summary: '[Demo] Loaded fictional demonstration recall investigation (Verdant Valley ABC Organic Almond Milk 1L)',
      actor: 'System Seed [Demo]',
      actorType: 'system',
      relatedRecordId: DEMO_INVESTIGATION_ID,
      updatedValue: `${DEMO_BUSINESS_RECORDS.length} records`,
      payload: { recordCount: DEMO_BUSINESS_RECORDS.length, noticeId, isDemoSample: true },
    });
    appendAuditEvent({
      investigationId: DEMO_INVESTIGATION_ID,
      eventType: 'RECALL_NOTICE_UPLOADED',
      summary: '[Demo] Ingested recall notice document "VV-RC-2026-1118_Recall_Notice_DEMO.txt"',
      actor: 'System Seed [Demo]',
      actorType: 'system',
      relatedRecordId: noticeId,
      updatedValue: 'VV-RC-2026-1118_Recall_Notice_DEMO.txt',
      payload: { noticeId, filename: 'VV-RC-2026-1118_Recall_Notice_DEMO.txt', isDemoSample: true },
    });
    appendAuditEvent({
      investigationId: DEMO_INVESTIGATION_ID,
      eventType: 'RECALL_NOTICE_EXTRACTED',
      summary: '[Demo] Extracted 15 structured recall attributes from VV-RC-2026-1118_Recall_Notice_DEMO.txt',
      actor: 'Recall Intelligence Engine',
      actorType: 'ai',
      relatedRecordId: noticeId,
      updatedValue: `${DEMO_EXTRACTED_RECALL.productName} (${DEMO_EXTRACTED_RECALL.batchNumbers.join(', ')})`,
      payload: { noticeId, productName: DEMO_EXTRACTED_RECALL.productName, batches: DEMO_EXTRACTED_RECALL.batchNumbers, isDemoSample: true },
    });
    appendAuditEvent({
      investigationId: DEMO_INVESTIGATION_ID,
      eventType: 'RECALL_DNA_UPDATED',
      summary: `[Demo] Assembled Recall DNA profile for "${dna.canonicalName}" with ${dna.alternativeNames.length} cross-document aliases`,
      actor: 'Recall DNA Engine',
      actorType: 'ai',
      relatedRecordId: dna.id,
      updatedValue: `${dna.verificationStatus} · ${dna.alternativeNames.length} aliases`,
      payload: { dnaId: dna.id, alternativeNames: dna.alternativeNames, batchNumbers: dna.batchNumbers, isDemoSample: true },
    });
    appendAuditEvent({
      investigationId: DEMO_INVESTIGATION_ID,
      eventType: 'IDENTITY_MATCHING_COMPLETED',
      summary: `[Demo] Evaluated ${matches.length} cross-document records across inventory, invoices, and sales`,
      actor: 'Identity Reconstruction Engine',
      actorType: 'ai',
      relatedRecordId: DEMO_INVESTIGATION_ID,
      updatedValue: `${matches.filter((m) => m.classification === 'verified').length} verified / ${matches.filter((m) => m.classification === 'probable').length} probable / ${matches.filter((m) => m.classification === 'unresolved').length} unresolved`,
      payload: {
        verified: matches.filter((m) => m.classification === 'verified').length,
        probable: matches.filter((m) => m.classification === 'probable').length,
        unresolved: matches.filter((m) => m.classification === 'unresolved').length,
        rejected: matches.filter((m) => m.classification === 'rejected').length,
        isDemoSample: true,
      },
    });
    const sampleApprovedMatch = matches.find((m) => m.recordId === 'rec_inv_001');
    if (sampleApprovedMatch) {
      appendAuditEvent({
        investigationId: DEMO_INVESTIGATION_ID,
        eventType: 'MATCH_VERIFICATION_DECISION',
        summary: `[Demo Sample] Reviewer confirmed "${sampleApprovedMatch.recordProductName}" (${sampleApprovedMatch.sourceFile} · ${sampleApprovedMatch.sourceRowRef})`,
        actor: 'QA Compliance Lead [Demo Sample]',
        actorType: 'human',
        relatedRecordId: sampleApprovedMatch.id,
        previousValue: 'pending',
        updatedValue: 'approved',
        payload: {
          matchId: sampleApprovedMatch.id,
          recordId: sampleApprovedMatch.recordId,
          aiClassification: sampleApprovedMatch.classification,
          aiScore: sampleApprovedMatch.evidence.finalScore,
          decision: 'approved',
          isDemoSample: true,
        },
      });
    }
    appendAuditEvent({
      investigationId: DEMO_INVESTIGATION_ID,
      eventType: 'IMPACT_RECALCULATED',
      summary: `[Demo] Calculated initial impact exposure across ${demoAnalytics.totalPotentiallyAffectedProducts} affected records (${demoUnits.toLocaleString()} units)`,
      actor: 'Impact Analytics Engine',
      actorType: 'system',
      relatedRecordId: DEMO_INVESTIGATION_ID,
      updatedValue: `${demoAnalytics.totalPotentiallyAffectedProducts} records · ${demoUnits} units`,
      payload: {
        confirmedRecords: demoAnalytics.confirmed.recordCount,
        probableRecords: demoAnalytics.probable.recordCount,
        unresolvedRecords: demoAnalytics.unresolved.recordCount,
        totalUnits: demoUnits,
        isDemoSample: true,
      },
    });

    syncProposedActionsForInvestigation(DEMO_INVESTIGATION_ID);

    res.json({ investigationId: DEMO_INVESTIGATION_ID, loaded: true });
  });

  // Overview Command Centre aggregate metrics
  router.get('/investigations/:id/overview', (req: Request, res: Response) => {
    const db = getDb();
    const investigationId = String(req.params.id);

    const allInvestigations = db
      .prepare('SELECT id, title, severity, status, is_demo, created_at, updated_at FROM investigations ORDER BY updated_at DESC')
      .all() as Array<Record<string, unknown>>;

    const inv = allInvestigations.find((i) => String(i.id) === investigationId);
    if (!inv) {
      res.status(404).json({ error: 'Investigation not found.' });
      return;
    }

    const matches = getMatchesForInvestigation(investigationId);
    const { extracted } = getExtractedRecallForInvestigation(investigationId);
    const analytics = computeImpactAnalytics(matches);
    const readiness = computeReadinessAssessment(extracted, matches);

    const actions = db
      .prepare('SELECT * FROM proposed_actions WHERE investigation_id = ? ORDER BY created_at DESC')
      .all(investigationId) as Array<Record<string, unknown>>;

    const auditEvents = db
      .prepare('SELECT * FROM audit_events WHERE investigation_id = ? ORDER BY created_at DESC LIMIT 12')
      .all(investigationId) as Array<Record<string, unknown>>;

    const openTasks = actions.filter((a) => String(a.status) !== 'completed');
    const pendingVerifications = matches.filter(
      (m) =>
        (m.classification === 'probable' || m.classification === 'unresolved') &&
        m.reviewerDecision === 'pending'
    );

    const affectedInventoryQty =
      analytics.confirmed.inventoryUnits +
      analytics.probable.inventoryUnits +
      analytics.unresolved.inventoryUnits;

    const potentiallyAffectedTransactions =
      analytics.confirmed.transactionCount +
      analytics.probable.transactionCount +
      analytics.unresolved.transactionCount;

    const severityMap = new Map<string, number>([
      ['critical', 0],
      ['high', 0],
      ['moderate', 0],
      ['low', 0],
    ]);
    for (const row of allInvestigations) {
      const sev = String(row.severity).toLowerCase();
      severityMap.set(sev, (severityMap.get(sev) ?? 0) + 1);
    }

    const confidenceDistribution = [
      { name: 'Verified', count: matches.filter((m) => m.classification === 'verified' || m.reviewerDecision === 'approved').length, color: '#10B981' },
      { name: 'Probable', count: matches.filter((m) => m.classification === 'probable' && m.reviewerDecision === 'pending').length, color: '#F59E0B' },
      { name: 'Unresolved', count: matches.filter((m) => m.classification === 'unresolved' || m.reviewerDecision === 'needs_investigation').length, color: '#94A3B8' },
      { name: 'Rejected', count: matches.filter((m) => m.classification === 'rejected' || m.reviewerDecision === 'rejected').length, color: '#EF4444' },
    ];

    res.json({
      investigation: {
        id: String(inv.id),
        title: String(inv.title),
        severity: String(inv.severity),
        status: String(inv.status),
        isDemo: Boolean(inv.is_demo),
        updatedAt: String(inv.updated_at),
      },
      metrics: {
        totalInvestigations: allInvestigations.length,
        potentiallyAffectedProducts: analytics.totalPotentiallyAffectedProducts,
        matchesRequiringVerification: pendingVerifications.length,
        affectedInventoryQuantity: affectedInventoryQty,
        potentiallyAffectedTransactions,
        openInvestigationTasks: openTasks.length,
        recallReadinessScore: readiness.overallScore,
      },
      charts: {
        activityTimeline: analytics.timeline,
        severityDistribution: Array.from(severityMap.entries()).map(([severity, count]) => ({
          severity: severity.charAt(0).toUpperCase() + severity.slice(1),
          count,
        })),
        confidenceDistribution,
        impactByWarehouse: analytics.byWarehouse.map((w) => ({
          warehouse: w.warehouse,
          confirmed: w.confirmedUnits,
          probable: w.probableUnits,
          unresolved: w.unresolvedUnits,
          total: w.confirmedUnits + w.probableUnits + w.unresolvedUnits,
        })),
      },
      pendingTasks: pendingVerifications.slice(0, 6).map((m) => ({
        id: m.id,
        recordId: m.recordId,
        productName: m.recordProductName,
        sourceType: m.sourceType,
        classification: m.classification,
        score: m.evidence.finalScore,
        warehouse: m.warehouseName,
      })),
      recentInvestigations: allInvestigations.slice(0, 5).map((r) => ({
        id: String(r.id),
        title: String(r.title),
        severity: String(r.severity),
        status: String(r.status),
        isDemo: Boolean(r.is_demo),
        updatedAt: String(r.updated_at),
      })),
      recentActivity: auditEvents.map((e) => ({
        id: String(e.id),
        eventType: String(e.event_type),
        summary: String(e.summary),
        actor: String(e.actor),
        createdAt: String(e.created_at),
      })),
    });
  });

  // Get Recall Intelligence + Recall DNA for investigation
  router.get('/investigations/:id/recall', (req: Request, res: Response) => {
    const db = getDb();
    const investigationId = String(req.params.id);
    const data = getExtractedRecallForInvestigation(investigationId);
    const dnaRow = db
      .prepare('SELECT profile_json FROM recall_dna_profiles WHERE investigation_id = ?')
      .get(investigationId) as { profile_json: string } | undefined;

    res.json({
      ...data,
      dna: dnaRow ? JSON.parse(dnaRow.profile_json) : null,
    });
  });

  // Upload or paste Recall Notice -> Extract via Gemini API
  router.post(
    '/investigations/:id/recall-notice',
    upload.single('file'),
    async (req: Request, res: Response) => {
      try {
        const db = getDb();
        const investigationId = String(req.params.id);
        const inv = db.prepare('SELECT id FROM investigations WHERE id = ?').get(investigationId);
        if (!inv) {
          res.status(404).json({ error: 'Investigation not found.' });
          return;
        }

        let filename = 'pasted_recall_notice.txt';
        let mimeType = 'text/plain';
        let rawText = String(req.body?.textContent ?? '').trim();
        let fileBuffer: Buffer | undefined;

        if (req.file) {
          const ext = path.extname(req.file.originalname).toLowerCase();
          if (!ALLOWED_NOTICE_EXTS.has(ext)) {
            res.status(400).json({
              error: `Unsupported file format "${ext}". Allowed formats: PDF, TXT, MD.`,
            });
            return;
          }
          filename = req.file.originalname;
          mimeType = ext === '.pdf' ? 'application/pdf' : 'text/plain';
          fileBuffer = req.file.buffer;
          if (ext !== '.pdf') {
            rawText = req.file.buffer.toString('utf-8');
          } else {
            rawText = `[Binary PDF Document: ${filename} (${Math.round(req.file.size / 1024)} KB)]`;
          }
        }

        if (!fileBuffer && !rawText) {
          res.status(400).json({ error: 'Provide a recall notice file (PDF/TXT/MD) or paste notice text.' });
          return;
        }

        const extracted = await extractRecallNoticeWithGemini({
          textContent: rawText,
          fileBuffer,
          mimeType,
          filename,
        });

        const noticeId = `notice_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
        const now = new Date().toISOString();

        db.prepare(
          `INSERT INTO recall_notices (id, investigation_id, filename, mime_type, raw_text, extraction_status, extracted_json, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
        ).run(noticeId, investigationId, filename, mimeType, rawText, 'completed', JSON.stringify(extracted), now);

        persistExtractedFields({ investigationId, noticeId, extracted });

        db.prepare('UPDATE investigations SET severity = ?, updated_at = ? WHERE id = ?').run(
          extracted.severity,
          now,
          investigationId
        );

        appendAuditEvent({
          investigationId,
          eventType: 'RECALL_NOTICE_UPLOADED',
          summary: `Uploaded recall notice "${filename}" (${mimeType})`,
          actor: 'Compliance Investigator',
          actorType: 'human',
          relatedRecordId: noticeId,
          updatedValue: filename,
          payload: { noticeId, filename, mimeType },
        });

        appendAuditEvent({
          investigationId,
          eventType: 'RECALL_NOTICE_EXTRACTED',
          summary: `Extracted recall attributes from "${filename}" using Gemini AI`,
          actor: 'Recall Intelligence Engine',
          actorType: 'ai',
          relatedRecordId: noticeId,
          updatedValue: `${extracted.productName} (${extracted.batchNumbers.join(', ') || 'no lot'})`,
          payload: {
            noticeId,
            productName: extracted.productName,
            missingFields: extracted.missingFields,
            ambiguousCount: extracted.ambiguousFields.length,
          },
        });

        const evaluatedMatches = await runMatchingPipeline(investigationId, extracted);
        if (evaluatedMatches.length > 0) {
          appendAuditEvent({
            investigationId,
            eventType: 'IDENTITY_MATCHING_COMPLETED',
            summary: `Evaluated ${evaluatedMatches.length} business records against extracted Recall DNA`,
            actor: 'Identity Reconstruction Engine',
            actorType: 'ai',
            relatedRecordId: investigationId,
            updatedValue: `${evaluatedMatches.filter((m) => m.classification === 'verified').length} verified / ${evaluatedMatches.filter((m) => m.classification === 'probable').length} probable`,
            payload: { noticeId, matchCount: evaluatedMatches.length },
          });
        }

        const updated = getExtractedRecallForInvestigation(investigationId);
        const dnaRow = db
          .prepare('SELECT profile_json FROM recall_dna_profiles WHERE investigation_id = ?')
          .get(investigationId) as { profile_json: string } | undefined;

        res.status(201).json({
          ...updated,
          dna: dnaRow ? JSON.parse(dnaRow.profile_json) : null,
        });
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Failed to extract recall notice.';
        res.status(500).json({ error: message });
      }
    }
  );

  // Edit an extracted recall field & re-sync Recall DNA + matching
  router.patch('/investigations/:id/recall-fields/:fieldId', async (req: Request, res: Response) => {
    try {
      const db = getDb();
      const investigationId = String(req.params.id);
      const fieldId = String(req.params.fieldId);
      const newValue = String(req.body?.value ?? '').trim();

      if (!newValue) {
        res.status(400).json({ error: 'Field value cannot be empty (use "unknown" if absent).' });
        return;
      }

      const fieldRow = db
        .prepare('SELECT * FROM extracted_recall_fields WHERE id = ? AND investigation_id = ?')
        .get(fieldId, investigationId) as Record<string, unknown> | undefined;

      if (!fieldRow) {
        res.status(404).json({ error: 'Extracted field not found.' });
        return;
      }

      const now = new Date().toISOString();
      const isUnknown = newValue.toLowerCase() === 'unknown' ? 1 : 0;

      db.prepare(
        'UPDATE extracted_recall_fields SET field_value = ?, is_unknown = ?, user_edited = 1, updated_at = ? WHERE id = ?'
      ).run(newValue, isUnknown, now, fieldId);

      // Update notice extracted_json
      const noticeId = String(fieldRow.notice_id);
      const noticeRow = db
        .prepare('SELECT extracted_json FROM recall_notices WHERE id = ?')
        .get(noticeId) as { extracted_json: string };
      const extracted = JSON.parse(noticeRow.extracted_json) as ExtractedRecallData;
      const key = String(fieldRow.field_key);

      if (key === 'batchNumbers' || key === 'affectedRegions' || key === 'recommendedActions') {
        const arr = newValue
          .split(/[,;]+/)
          .map((s) => s.trim())
          .filter((s) => s && s.toLowerCase() !== 'unknown');
        (extracted as unknown as Record<string, unknown>)[key] = arr;
      } else {
        (extracted as unknown as Record<string, unknown>)[key] = newValue;
      }

      db.prepare('UPDATE recall_notices SET extracted_json = ? WHERE id = ?').run(
        JSON.stringify(extracted),
        noticeId
      );

      appendAuditEvent({
        investigationId,
        eventType: 'RECALL_FIELD_EDITED',
        summary: `Updated "${String(fieldRow.field_label)}" from "${String(fieldRow.field_value)}" to "${newValue}"`,
        actor: 'Compliance Investigator',
        actorType: 'human',
        relatedRecordId: fieldId,
        previousValue: String(fieldRow.field_value),
        updatedValue: newValue,
        payload: { noticeId, fieldId, fieldKey: key, oldValue: fieldRow.field_value, newValue },
      });

      await runMatchingPipeline(investigationId, extracted);

      const updated = getExtractedRecallForInvestigation(investigationId);
      const dnaRow = db
        .prepare('SELECT profile_json FROM recall_dna_profiles WHERE investigation_id = ?')
        .get(investigationId) as { profile_json: string } | undefined;

      res.json({
        ...updated,
        dna: dnaRow ? JSON.parse(dnaRow.profile_json) : null,
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to update recall field.';
      res.status(500).json({ error: message });
    }
  });

  // Upload CSV/Excel business records
  router.post(
    '/investigations/:id/datasets',
    upload.single('file'),
    async (req: Request, res: Response) => {
      try {
        const db = getDb();
        const investigationId = String(req.params.id);
        const sourceTypeRaw = String(req.body?.sourceType ?? 'inventory');
        const validTypes = new Set(['inventory', 'invoice', 'sales_transaction', 'supplier', 'warehouse']);
        const sourceType = (validTypes.has(sourceTypeRaw) ? sourceTypeRaw : 'inventory') as BusinessRecordInput['sourceType'];

        if (!req.file) {
          res.status(400).json({ error: 'Please attach a CSV or Excel (.xlsx/.xls) dataset file.' });
          return;
        }

        const ext = path.extname(req.file.originalname).toLowerCase();
        if (!ALLOWED_DATASET_EXTS.has(ext)) {
          res.status(400).json({ error: `Unsupported dataset format "${ext}". Use CSV, XLSX, or XLS.` });
          return;
        }

        const rows = parseSpreadsheetBuffer(req.file.buffer);
        if (rows.length === 0) {
          res.status(400).json({ error: 'The uploaded spreadsheet contains no data rows.' });
          return;
        }

        const now = new Date().toISOString();
        const insertRec = db.prepare(
          `INSERT INTO business_records
            (id, investigation_id, source_type, source_file, source_row_ref, product_name, brand, manufacturer, sku, barcode, model_number, batch_number, package_size, warehouse_name, supplier_name, quantity, unit_price, transaction_date, ground_truth_match, ground_truth_note, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        );

        let importedCount = 0;
        rows.forEach((row, idx) => {
          const productName = pickField(row, ['product_name', 'productname', 'product', 'item_name', 'description', 'name']);
          if (!productName) return;

          const recId = `rec_${Date.now()}_${idx}_${Math.random().toString(36).slice(2, 5)}`;
          const qtyRaw = Number.parseFloat(pickField(row, ['quantity', 'qty', 'units', 'stock']) || '0');
          const priceRaw = Number.parseFloat(pickField(row, ['unit_price', 'unitprice', 'price', 'cost']) || '0');
          const gtRaw = pickField(row, ['ground_truth', 'groundtruth', 'is_match']);
          const gtVal =
            gtRaw.toLowerCase() === 'true' || gtRaw === '1'
              ? 1
              : gtRaw.toLowerCase() === 'false' || gtRaw === '0'
              ? 0
              : null;

          insertRec.run(
            recId,
            investigationId,
            sourceType,
            req.file!.originalname,
            `Row ${idx + 2}`,
            productName,
            pickField(row, ['brand']),
            pickField(row, ['manufacturer', 'mfg', 'maker']),
            pickField(row, ['sku', 'item_sku', 'product_code']),
            pickField(row, ['barcode', 'gtin', 'upc', 'ean']),
            pickField(row, ['model_number', 'model', 'model_no']),
            pickField(row, ['batch_number', 'batch', 'lot', 'lot_number']),
            pickField(row, ['package_size', 'size', 'volume', 'weight', 'unit']),
            pickField(row, ['warehouse', 'warehouse_name', 'location', 'dc']) || 'Unspecified Warehouse',
            pickField(row, ['supplier', 'supplier_name', 'vendor']) || 'Unspecified Supplier',
            Number.isFinite(qtyRaw) ? qtyRaw : 0,
            Number.isFinite(priceRaw) ? priceRaw : 0,
            pickField(row, ['transaction_date', 'date', 'invoice_date']),
            gtVal,
            '',
            now
          );
          importedCount += 1;
        });

        if (importedCount === 0) {
          res.status(400).json({ error: 'No rows with a recognizable product name column (e.g. product_name, product, description) were found.' });
          return;
        }

        appendAuditEvent({
          investigationId,
          eventType: 'DATASET_UPLOADED',
          summary: `Imported ${importedCount} ${sourceType} rows from "${req.file.originalname}"`,
          actor: 'Compliance Investigator',
          actorType: 'human',
          relatedRecordId: investigationId,
          updatedValue: `${req.file.originalname} (${importedCount} rows)`,
          payload: { filename: req.file.originalname, sourceType, importedCount },
        });

        const { extracted } = getExtractedRecallForInvestigation(investigationId);
        let matchCount = 0;
        if (extracted) {
          const matches = await runMatchingPipeline(investigationId, extracted);
          matchCount = matches.length;
        }

        res.status(201).json({ importedCount, totalEvaluated: matchCount });
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Failed to process dataset upload.';
        res.status(500).json({ error: message });
      }
    }
  );

  // Get matches for Identity Verification Centre
  router.get('/investigations/:id/matches', (req: Request, res: Response) => {
    const investigationId = String(req.params.id);
    const matches = getMatchesForInvestigation(investigationId);
    res.json({ matches });
  });

  // Record reviewer verification decision
  router.post('/matches/:matchId/decision', (req: Request, res: Response) => {
    const db = getDb();
    const matchId = String(req.params.matchId);
    const decision = String(req.body?.decision ?? '') as ReviewerDecision;
    const notes = String(req.body?.notes ?? '').trim();
    const reviewer = String(req.body?.reviewer ?? 'Lead Compliance Investigator').trim() || 'Lead Compliance Investigator';

    if (!['approved', 'rejected', 'needs_investigation', 'pending'].includes(decision)) {
      res.status(400).json({ error: 'Invalid reviewer decision.' });
      return;
    }

    const row = db
      .prepare('SELECT id, investigation_id, record_id, classification, reviewer_decision, evidence_json FROM product_match_candidates WHERE id = ?')
      .get(matchId) as
      | {
          id: string;
          investigation_id: string;
          record_id: string;
          classification: string;
          reviewer_decision: string;
          evidence_json: string;
        }
      | undefined;

    if (!row) {
      res.status(404).json({ error: 'Match candidate not found.' });
      return;
    }

    const beforeAnalytics = computeImpactAnalytics(getMatchesForInvestigation(row.investigation_id));
    const previousStatus = (row.reviewer_decision || 'pending') as ReviewerDecision;
    const evidence = JSON.parse(row.evidence_json) as { finalScore?: number };
    const aiScore = Number(evidence.finalScore ?? 0);

    const now = new Date().toISOString();
    db.prepare(
      'UPDATE product_match_candidates SET reviewer_decision = ?, reviewer_notes = ?, reviewed_by = ?, reviewed_at = ?, updated_at = ? WHERE id = ?'
    ).run(decision, notes, reviewer, now, now, matchId);

    const rec = db
      .prepare('SELECT product_name, source_file, source_row_ref FROM business_records WHERE id = ?')
      .get(row.record_id) as { product_name: string; source_file: string; source_row_ref: string };

    const decisionRecord = appendVerificationDecision({
      investigationId: row.investigation_id,
      matchId,
      recordId: row.record_id,
      productName: rec.product_name,
      sourceFile: rec.source_file,
      sourceRowRef: rec.source_row_ref,
      aiClassification: row.classification as 'verified' | 'probable' | 'unresolved' | 'rejected',
      aiScore,
      previousStatus,
      newStatus: decision,
      decision,
      reviewer,
      reason: notes,
      createdAt: now,
    });

    appendAuditEvent({
      investigationId: row.investigation_id,
      eventType: 'MATCH_VERIFICATION_DECISION',
      summary: `Reviewer set "${rec.product_name}" (${rec.source_file} · ${rec.source_row_ref}) from "${previousStatus}" to "${decision}"`,
      actor: reviewer,
      actorType: 'human',
      relatedRecordId: matchId,
      previousValue: previousStatus,
      updatedValue: decision,
      payload: {
        decisionId: decisionRecord.id,
        matchId,
        recordId: row.record_id,
        aiClassification: row.classification,
        aiScore,
        previousStatus,
        newStatus: decision,
        decision,
        notes,
        origin: 'human_decision',
      },
      createdAt: now,
    });

    const afterAnalytics = computeImpactAnalytics(getMatchesForInvestigation(row.investigation_id));
    if (
      beforeAnalytics.confirmed.recordCount !== afterAnalytics.confirmed.recordCount ||
      beforeAnalytics.totalPotentiallyAffectedProducts !== afterAnalytics.totalPotentiallyAffectedProducts
    ) {
      appendAuditEvent({
        investigationId: row.investigation_id,
        eventType: 'IMPACT_RECALCULATED',
        summary: `Updated impact exposure after verification decision on "${rec.product_name}"`,
        actor: 'Impact Analytics Engine',
        actorType: 'system',
        relatedRecordId: row.investigation_id,
        previousValue: `${beforeAnalytics.confirmed.recordCount} confirmed / ${beforeAnalytics.totalPotentiallyAffectedProducts} affected`,
        updatedValue: `${afterAnalytics.confirmed.recordCount} confirmed / ${afterAnalytics.totalPotentiallyAffectedProducts} affected`,
        payload: {
          triggeredByMatchId: matchId,
          confirmedUnits: afterAnalytics.confirmed.inventoryUnits,
          probableUnits: afterAnalytics.probable.inventoryUnits,
        },
      });
    }

    syncProposedActionsForInvestigation(row.investigation_id);

    res.json({ updated: true, matchId, decision, notes, reviewedAt: now });
  });

  // Re-run matching engine with current config
  router.post('/investigations/:id/rematch', async (req: Request, res: Response) => {
    const investigationId = String(req.params.id);
    const { extracted } = getExtractedRecallForInvestigation(investigationId);
    if (!extracted) {
      res.status(400).json({ error: 'No extracted recall notice found for this investigation.' });
      return;
    }
    const matches = await runMatchingPipeline(investigationId, extracted);
    appendAuditEvent({
      investigationId,
      eventType: 'MATCHING_RERUN',
      summary: `Re-evaluated ${matches.length} records against updated matching thresholds`,
      actor: 'Identity Reconstruction Engine',
      actorType: 'ai',
      relatedRecordId: investigationId,
      updatedValue: `${matches.filter((m) => m.classification === 'verified').length} verified / ${matches.filter((m) => m.classification === 'probable').length} probable`,
      payload: { totalMatches: matches.length },
    });
    res.json({ matches });
  });

  // Impact Chain Graph
  router.get('/investigations/:id/graph', (req: Request, res: Response) => {
    const investigationId = String(req.params.id);
    const { extracted } = getExtractedRecallForInvestigation(investigationId);
    if (!extracted) {
      res.json({ nodes: [], edges: [] });
      return;
    }
    const matches = getMatchesForInvestigation(investigationId);
    const graph = buildImpactGraph(extracted, matches);
    res.json(graph);
  });

  // Impact Analytics
  router.get('/investigations/:id/analytics', (req: Request, res: Response) => {
    const investigationId = String(req.params.id);
    const matches = getMatchesForInvestigation(investigationId);
    const analytics = computeImpactAnalytics(matches);
    res.json(analytics);
  });

  // Export CSV Impact Report
  router.get('/investigations/:id/export/csv', (req: Request, res: Response) => {
    const investigationId = String(req.params.id);
    const matches = getMatchesForInvestigation(investigationId);
    const analytics = computeImpactAnalytics(matches);

    const header = [
      'Record ID',
      'Source Type',
      'Source Reference',
      'Product Name',
      'Batch / Lot',
      'Warehouse',
      'Quantity',
      'Financial Exposure',
      'Impact Tier',
    ];

    const escapeCsv = (val: unknown) => {
      const s = String(val ?? '');
      return `"${s.replace(/"/g, '""')}"`;
    };

    const lines = [
      header.map(escapeCsv).join(','),
      ...analytics.traceableRecords.map((r) =>
        [
          r.recordId,
          r.sourceType,
          r.sourceRowRef,
          r.productName,
          r.batch,
          r.warehouse,
          r.quantity,
          r.financialValue,
          r.tier,
        ]
          .map(escapeCsv)
          .join(',')
      ),
    ];

    appendAuditEvent({
      investigationId,
      eventType: 'REPORT_EXPORTED',
      summary: `Exported Impact Ledger CSV report (${analytics.traceableRecords.length} traceable records)`,
      actor: 'Compliance Investigator',
      actorType: 'human',
      relatedRecordId: investigationId,
      updatedValue: `recallradar_impact_${investigationId}.csv`,
      payload: { format: 'CSV', reportType: 'Impact Ledger', recordCount: analytics.traceableRecords.length },
    });

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="recallradar_impact_${investigationId}.csv"`);
    res.send(lines.join('\n'));
  });

  // Log PDF / Print Report generation
  router.post('/investigations/:id/reports/log-export', (req: Request, res: Response) => {
    const investigationId = String(req.params.id);
    const reportType = String(req.body?.reportType ?? 'Impact PDF Report').trim();
    const format = String(req.body?.format ?? 'PDF').trim();
    const actor = String(req.body?.actor ?? 'Lead Compliance Investigator').trim() || 'Lead Compliance Investigator';

    const event = appendAuditEvent({
      investigationId,
      eventType: 'REPORT_EXPORTED',
      summary: `Generated ${reportType} (${format})`,
      actor,
      actorType: 'human',
      relatedRecordId: investigationId,
      updatedValue: `${reportType} (${format})`,
      payload: { reportType, format },
    });

    res.status(201).json({ logged: true, event });
  });

  // Explicit Impact Snapshot Calculation log
  router.post('/investigations/:id/impact/recalculate', (req: Request, res: Response) => {
    const investigationId = String(req.params.id);
    const matches = getMatchesForInvestigation(investigationId);
    const analytics = computeImpactAnalytics(matches);
    const totalUnits =
      analytics.confirmed.inventoryUnits +
      analytics.probable.inventoryUnits +
      analytics.unresolved.inventoryUnits;

    const event = appendAuditEvent({
      investigationId,
      eventType: 'IMPACT_RECALCULATED',
      summary: `Verified impact calculation across ${analytics.totalPotentiallyAffectedProducts} records (${totalUnits.toLocaleString()} units)`,
      actor: 'Impact Analytics Engine',
      actorType: 'system',
      relatedRecordId: investigationId,
      updatedValue: `${analytics.totalPotentiallyAffectedProducts} records · ${totalUnits} units`,
      payload: {
        confirmedRecords: analytics.confirmed.recordCount,
        probableRecords: analytics.probable.recordCount,
        unresolvedRecords: analytics.unresolved.recordCount,
        totalUnits,
      },
    });

    res.json({ analytics, event });
  });

  // Hypothetical Simulation (non-mutating)
  router.post('/investigations/:id/simulate', (req: Request, res: Response) => {
    const db = getDb();
    const investigationId = String(req.params.id);
    const scenario: SimulationScenarioInput = {
      scenarioType: req.body?.scenarioType,
      parameterValue: String(req.body?.parameterValue ?? ''),
      label: String(req.body?.label ?? 'Custom Simulation'),
    };

    if (!scenario.scenarioType) {
      res.status(400).json({ error: 'scenarioType is required.' });
      return;
    }

    const matches = getMatchesForInvestigation(investigationId);
    const result = runHypotheticalSimulation(matches, scenario);
    const simId = `sim_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const now = new Date().toISOString();

    db.prepare(
      'INSERT INTO simulation_runs (id, investigation_id, scenario_type, scenario_label, parameter_value, result_json, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)'
    ).run(
      simId,
      investigationId,
      scenario.scenarioType,
      scenario.label,
      scenario.parameterValue,
      JSON.stringify(result.delta),
      now
    );

    const beforeUnits =
      result.before.confirmed.inventoryUnits +
      result.before.probable.inventoryUnits +
      result.before.unresolved.inventoryUnits;
    const afterUnits =
      result.after.confirmed.inventoryUnits +
      result.after.probable.inventoryUnits +
      result.after.unresolved.inventoryUnits;

    appendAuditEvent({
      investigationId,
      eventType: 'SIMULATION_CREATED',
      summary: `Created hypothetical scenario "${scenario.label}" (${scenario.scenarioType})`,
      actor: 'Lead Compliance Investigator',
      actorType: 'human',
      relatedRecordId: simId,
      updatedValue: scenario.parameterValue || scenario.label,
      payload: { simId, scenario },
      createdAt: now,
    });

    appendAuditEvent({
      investigationId,
      eventType: 'SIMULATION_EXECUTED',
      summary: `Executed simulation "${scenario.label}" (Record delta: ${result.delta.affectedRecordsDelta >= 0 ? '+' : ''}${result.delta.affectedRecordsDelta})`,
      actor: 'Simulation Lab',
      actorType: 'system',
      relatedRecordId: simId,
      previousValue: `${beforeUnits} units`,
      updatedValue: `${afterUnits} units`,
      payload: { simId, scenario, delta: result.delta },
    });

    res.json(result);
  });

  // Traceability Stress Test against ground truth labels
  router.post('/investigations/:id/stress-test', (req: Request, res: Response) => {
    const investigationId = String(req.params.id);
    const matches = getMatchesForInvestigation(investigationId);
    const report = evaluateTraceabilityStressTest(matches);

    appendAuditEvent({
      investigationId,
      eventType: 'STRESS_TEST_RUN',
      summary: `Executed Traceability Stress Test on ${report.totalLabeled} ground-truth labeled records (Precision ${(report.precision * 100).toFixed(0)}%, Recall ${(report.recall * 100).toFixed(0)}%)`,
      actor: 'Simulation Lab',
      actorType: 'system',
      relatedRecordId: investigationId,
      updatedValue: `Precision ${(report.precision * 100).toFixed(0)}% / Recall ${(report.recall * 100).toFixed(0)}%`,
      payload: {
        precision: report.precision,
        recall: report.recall,
        f1Score: report.f1Score,
        falseMatchRate: report.falseMatchRate,
      },
    });

    res.json(report);
  });

  // Action Centre
  router.get('/investigations/:id/actions', (req: Request, res: Response) => {
    const db = getDb();
    const investigationId = String(req.params.id);
    const rows = db
      .prepare('SELECT * FROM proposed_actions WHERE investigation_id = ? ORDER BY created_at ASC')
      .all(investigationId) as Array<Record<string, unknown>>;

    res.json({
      actions: rows.map((r) => ({
        id: String(r.id),
        investigationId: String(r.investigation_id),
        title: String(r.title),
        category: String(r.category),
        description: String(r.description),
        priority: String(r.priority),
        status: String(r.status) as ActionStatus,
        assignedTo: String(r.assigned_to),
        targetRecordCount: Number(r.target_record_count),
        reviewerNotes: String(r.reviewer_notes ?? ''),
        createdAt: String(r.created_at),
        updatedAt: String(r.updated_at),
      })),
    });
  });

  router.post('/actions/:actionId/transition', (req: Request, res: Response) => {
    const db = getDb();
    const actionId = String(req.params.actionId);
    const nextStatus = String(req.body?.status ?? '') as ActionStatus;
    const notes = String(req.body?.notes ?? '').trim();
    const actor = String(req.body?.actor ?? 'Compliance Approver').trim() || 'Compliance Approver';

    const validStatuses: ActionStatus[] = [
      'recommended',
      'pending_approval',
      'approved',
      'in_progress',
      'completed',
    ];
    if (!validStatuses.includes(nextStatus)) {
      res.status(400).json({ error: 'Invalid workflow status.' });
      return;
    }

    const row = db
      .prepare('SELECT id, investigation_id, title, status FROM proposed_actions WHERE id = ?')
      .get(actionId) as { id: string; investigation_id: string; title: string; status: string } | undefined;

    if (!row) {
      res.status(404).json({ error: 'Proposed action not found.' });
      return;
    }

    const now = new Date().toISOString();
    db.prepare(
      "UPDATE proposed_actions SET status = ?, reviewer_notes = CASE WHEN ? != '' THEN ? ELSE reviewer_notes END, updated_at = ? WHERE id = ?"
    ).run(nextStatus, notes, notes, now, actionId);

    appendAuditEvent({
      investigationId: row.investigation_id,
      eventType: 'ACTION_WORKFLOW_TRANSITION',
      summary: `Action "${row.title}" transitioned from "${row.status}" to "${nextStatus}"`,
      actor,
      actorType: 'human',
      relatedRecordId: actionId,
      previousValue: row.status,
      updatedValue: nextStatus,
      payload: { actionId, from: row.status, to: nextStatus, notes, origin: 'human_decision' },
    });

    res.json({ updated: true, actionId, status: nextStatus, updatedAt: now });
  });

  // Evidence Ledger (append-only chronological history for an investigation)
  router.get('/investigations/:id/ledger', (req: Request, res: Response) => {
    const investigationId = String(req.params.id);
    const data = getAuditCenterData({ investigationId });
    res.json({
      events: data.events,
      decisions: data.decisions,
      stats: data.stats,
    });
  });

  // Evidence & Audit Centre (filterable cross-investigation or scoped audit, decision history & connected evidence)
  router.get('/audit', (req: Request, res: Response) => {
    const db = getDb();
    const investigationId = req.query.investigationId ? String(req.query.investigationId) : 'all';
    const eventType = req.query.eventType ? String(req.query.eventType) : 'all';
    const search = req.query.search ? String(req.query.search) : '';
    const fromDate = req.query.fromDate ? String(req.query.fromDate) : '';
    const toDate = req.query.toDate ? String(req.query.toDate) : '';

    const data = getAuditCenterData({
      investigationId,
      eventType,
      search,
      fromDate,
      toDate,
    });

    const eventTypeRows = db
      .prepare('SELECT DISTINCT event_type FROM audit_events ORDER BY event_type ASC')
      .all() as Array<{ event_type: string }>;

    // Build connected evidence lookup for any investigation referenced in events/decisions
    const invIds = new Set<string>();
    if (investigationId !== 'all') invIds.add(investigationId);
    for (const e of data.events) invIds.add(e.investigationId);
    for (const d of data.decisions) invIds.add(d.investigationId);

    const notices: Record<
      string,
      {
        id: string;
        investigationId: string;
        filename: string;
        mimeType: string;
        rawText: string;
        extracted: ExtractedRecallData;
        createdAt: string;
      }
    > = {};
    const investigationNotices: Record<string, string> = {};
    const matches: Record<string, ReturnType<typeof getMatchesForInvestigation>[number]> = {};
    const recordToMatch: Record<string, string> = {};
    const actionsMap: Record<string, { id: string; title: string; category: string; status: string; targetRecordCount: number }> = {};

    for (const invId of invIds) {
      const noticeRows = db
        .prepare('SELECT id, investigation_id, filename, mime_type, raw_text, extracted_json, created_at FROM recall_notices WHERE investigation_id = ? ORDER BY created_at DESC')
        .all(invId) as Array<Record<string, unknown>>;

      for (const n of noticeRows) {
        const nid = String(n.id);
        if (!investigationNotices[invId]) {
          investigationNotices[invId] = nid;
        }
        notices[nid] = {
          id: nid,
          investigationId: invId,
          filename: String(n.filename),
          mimeType: String(n.mime_type),
          rawText: String(n.raw_text),
          extracted: JSON.parse(String(n.extracted_json)) as ExtractedRecallData,
          createdAt: String(n.created_at),
        };
      }

      for (const m of getMatchesForInvestigation(invId)) {
        matches[m.id] = m;
        recordToMatch[m.recordId] = m.id;
      }

      const actionRows = db
        .prepare('SELECT id, title, category, status, target_record_count FROM proposed_actions WHERE investigation_id = ?')
        .all(invId) as Array<Record<string, unknown>>;
      for (const a of actionRows) {
        actionsMap[String(a.id)] = {
          id: String(a.id),
          title: String(a.title),
          category: String(a.category),
          status: String(a.status),
          targetRecordCount: Number(a.target_record_count ?? 0),
        };
      }
    }

    res.json({
      events: data.events,
      decisions: data.decisions,
      stats: data.stats,
      eventTypes: eventTypeRows.map((r) => r.event_type),
      evidenceLookup: {
        notices,
        investigationNotices,
        matches,
        recordToMatch,
        actions: actionsMap,
      },
    });
  });

  // Append a correction event without modifying historical audit entries
  router.post('/audit/:eventId/correct', (req: Request, res: Response) => {
    const db = getDb();
    const eventId = String(req.params.eventId);
    const reason = String(req.body?.reason ?? '').trim();
    const correctedValue = String(req.body?.correctedValue ?? '').trim();
    const reviewer = String(req.body?.actor ?? 'Lead Compliance Investigator').trim() || 'Lead Compliance Investigator';

    if (!reason || !correctedValue) {
      res.status(400).json({ error: 'Both correction reason and corrected note/value are required.' });
      return;
    }

    const orig = db
      .prepare('SELECT * FROM audit_events WHERE id = ?')
      .get(eventId) as Record<string, unknown> | undefined;

    if (!orig) {
      res.status(404).json({ error: 'Original audit event not found.' });
      return;
    }

    const correctionEvent = appendAuditEvent({
      investigationId: String(orig.investigation_id),
      eventType: 'AUDIT_CORRECTION',
      summary: `Correction appended for ${eventId}: ${reason}`,
      actor: reviewer,
      actorType: 'human',
      relatedRecordId: orig.related_record_id ? String(orig.related_record_id) : eventId,
      previousValue: orig.updated_value ? String(orig.updated_value) : String(orig.summary),
      updatedValue: correctedValue,
      correctionOfEventId: eventId,
      payload: {
        originalEventId: eventId,
        originalEventType: String(orig.event_type),
        originalSummary: String(orig.summary),
        correctionReason: reason,
        correctedValue,
      },
    });

    res.status(201).json({ created: true, event: correctionEvent });
  });

  // Export filterable Audit Trail CSV Report
  router.get('/audit/export/csv', (req: Request, res: Response) => {
    const investigationId = req.query.investigationId ? String(req.query.investigationId) : 'all';
    const eventType = req.query.eventType ? String(req.query.eventType) : 'all';
    const search = req.query.search ? String(req.query.search) : '';
    const fromDate = req.query.fromDate ? String(req.query.fromDate) : '';
    const toDate = req.query.toDate ? String(req.query.toDate) : '';

    const data = getAuditCenterData({
      investigationId,
      eventType,
      search,
      fromDate,
      toDate,
    });

    const targetInvForLog =
      investigationId !== 'all'
        ? investigationId
        : data.events[0]?.investigationId;

    if (targetInvForLog) {
      appendAuditEvent({
        investigationId: targetInvForLog,
        eventType: 'REPORT_EXPORTED',
        summary: `Exported Investigation Audit Trail CSV report (${data.events.length} events)`,
        actor: 'Compliance Investigator',
        actorType: 'human',
        relatedRecordId: targetInvForLog,
        updatedValue: `recallradar_audit_report_${investigationId}.csv`,
        payload: { format: 'CSV', reportType: 'Investigation Audit Trail', eventCount: data.events.length },
      });
    }

    const header = [
      'Event ID',
      'Timestamp (UTC)',
      'Investigation ID',
      'Investigation Title',
      'Event Type',
      'Origin Type',
      'Actor',
      'Related Record ID',
      'Previous Value',
      'Updated Value',
      'Correction Of Event ID',
      'Summary',
    ];

    const escapeCsv = (val: unknown) => {
      const s = String(val ?? '');
      return `"${s.replace(/"/g, '""')}"`;
    };

    const lines = [
      header.map(escapeCsv).join(','),
      ...data.events.map((e) =>
        [
          e.id,
          e.createdAt,
          e.investigationId,
          e.investigationTitle ?? '',
          e.eventType,
          e.actorType,
          e.actor,
          e.relatedRecordId ?? '',
          e.previousValue ?? '',
          e.updatedValue ?? '',
          e.correctionOfEventId ?? '',
          e.summary,
        ]
          .map(escapeCsv)
          .join(',')
      ),
    ];

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="recallradar_audit_trail_${investigationId}.csv"`);
    res.send(lines.join('\n'));
  });

  // Readiness Intelligence & Supplier/Product Risk Observations
  router.get('/investigations/:id/readiness', (req: Request, res: Response) => {
    const investigationId = String(req.params.id);
    const { extracted } = getExtractedRecallForInvestigation(investigationId);
    const matches = getMatchesForInvestigation(investigationId);
    const readiness = computeReadinessAssessment(extracted, matches);
    res.json(readiness);
  });

  // Matching Engine Settings
  router.get('/settings/matching', (_req: Request, res: Response) => {
    res.json({ config: getMatchingConfig(), defaults: DEFAULT_MATCHING_CONFIG });
  });

  router.put('/settings/matching', (req: Request, res: Response) => {
    const body = req.body as Partial<MatchingConfig>;
    const current = getMatchingConfig();
    const next: MatchingConfig = {
      verifiedThreshold: Number(body.verifiedThreshold ?? current.verifiedThreshold),
      probableThreshold: Number(body.probableThreshold ?? current.probableThreshold),
      identifierWeight: Number(body.identifierWeight ?? current.identifierWeight),
      fuzzyWeight: Number(body.fuzzyWeight ?? current.fuzzyWeight),
      semanticWeight: Number(body.semanticWeight ?? current.semanticWeight),
      attributeWeight: Number(body.attributeWeight ?? current.attributeWeight),
      conflictPenalty: Number(body.conflictPenalty ?? current.conflictPenalty),
    };
    const saved = saveMatchingConfig(next);
    res.json({ config: saved });
  });

  // Identity Collision Detector & Evidence Gap Hunter
  router.get('/investigations/:id/collisions-and-gaps', (req: Request, res: Response) => {
    const investigationId = String(req.params.id);
    const { extracted } = getExtractedRecallForInvestigation(investigationId);
    const matches = getMatchesForInvestigation(investigationId);
    const collisions = detectIdentityCollisions(extracted, matches);
    const evidenceGaps = analyzeEvidenceGaps(matches);

    res.json({
      collisions,
      evidenceGaps,
      summary: {
        totalCollisions: collisions.length,
        criticalCollisions: collisions.filter((c) => c.severity === 'critical').length,
        totalGaps: evidenceGaps.length,
        criticalGaps: evidenceGaps.filter((g) => g.priority === 'critical').length,
      },
    });
  });

  // Supplement record with newly received evidence and re-run investigation matching
  router.post('/matches/:matchId/supplement-evidence', async (req: Request, res: Response) => {
    try {
      const db = getDb();
      const matchId = String(req.params.matchId);
      const body = (req.body ?? {}) as Partial<EvidenceSupplementInput>;
      const evidenceSource = String(body.evidenceSource ?? '').trim();
      const reviewer = String(body.reviewer ?? 'Lead Compliance Investigator').trim() || 'Lead Compliance Investigator';
      const notes = String(body.notes ?? '').trim();

      if (!evidenceSource) {
        res.status(400).json({ error: 'Evidence source reference (e.g., Packing Slip #, Supplier CoA) is required.' });
        return;
      }

      const candidateRow = db
        .prepare('SELECT id, investigation_id, record_id, classification, reviewer_notes, evidence_json FROM product_match_candidates WHERE id = ?')
        .get(matchId) as
        | {
            id: string;
            investigation_id: string;
            record_id: string;
            classification: string;
            reviewer_notes: string;
            evidence_json: string;
          }
        | undefined;

      if (!candidateRow) {
        res.status(404).json({ error: 'Match candidate not found.' });
        return;
      }

      const recordRow = db
        .prepare('SELECT * FROM business_records WHERE id = ?')
        .get(candidateRow.record_id) as Record<string, unknown> | undefined;

      if (!recordRow) {
        res.status(404).json({ error: 'Underlying business record not found.' });
        return;
      }

      const fieldMappings: Array<{ inputKey: keyof EvidenceSupplementInput; col: string; label: string }> = [
        { inputKey: 'sku', col: 'sku', label: 'SKU' },
        { inputKey: 'barcode', col: 'barcode', label: 'Barcode / GTIN' },
        { inputKey: 'modelNumber', col: 'model_number', label: 'Model Number' },
        { inputKey: 'batchNumber', col: 'batch_number', label: 'Batch / Lot' },
        { inputKey: 'packageSize', col: 'package_size', label: 'Package Size' },
        { inputKey: 'manufacturer', col: 'manufacturer', label: 'Manufacturer' },
        { inputKey: 'brand', col: 'brand', label: 'Brand' },
        { inputKey: 'supplierName', col: 'supplier_name', label: 'Supplier' },
      ];

      const suppliedChanges: Array<{ field: string; previous: string; updated: string }> = [];
      const updateCols: string[] = [];
      const updateVals: string[] = [];

      for (const fm of fieldMappings) {
        const raw = body[fm.inputKey];
        if (typeof raw === 'string' && raw.trim() !== '') {
          const nextVal = raw.trim();
          const prevVal = String(recordRow[fm.col] ?? '');
          if (nextVal !== prevVal) {
            updateCols.push(`${fm.col} = ?`);
            updateVals.push(nextVal);
            suppliedChanges.push({
              field: fm.label,
              previous: prevVal || 'missing',
              updated: nextVal,
            });
          }
        }
      }

      if (suppliedChanges.length === 0 && !notes) {
        res.status(400).json({ error: 'Provide at least one updated identifier/attribute or reviewer evidence note.' });
        return;
      }

      if (updateCols.length > 0) {
        db.prepare(`UPDATE business_records SET ${updateCols.join(', ')} WHERE id = ?`).run(
          ...updateVals,
          candidateRow.record_id
        );
      }

      const prevEvidence = JSON.parse(candidateRow.evidence_json) as { finalScore?: number };
      const prevScore = Number(prevEvidence.finalScore ?? 0);
      const prevClassification = candidateRow.classification;

      const { extracted } = getExtractedRecallForInvestigation(candidateRow.investigation_id);
      if (extracted) {
        await runMatchingPipeline(candidateRow.investigation_id, extracted);
      }

      if (notes) {
        const mergedNote = candidateRow.reviewer_notes
          ? `${candidateRow.reviewer_notes} | [${evidenceSource}] ${notes}`
          : `[${evidenceSource}] ${notes}`;
        db.prepare('UPDATE product_match_candidates SET reviewer_notes = ?, updated_at = ? WHERE id = ?').run(
          mergedNote,
          new Date().toISOString(),
          matchId
        );
      }

      const refreshedMatches = getMatchesForInvestigation(candidateRow.investigation_id);
      const updatedMatch = refreshedMatches.find((m) => m.id === matchId) ?? null;
      const afterScore = updatedMatch ? updatedMatch.evidence.finalScore : prevScore;
      const afterClassification = updatedMatch ? updatedMatch.classification : prevClassification;

      const changedFieldsSummary =
        suppliedChanges.length > 0
          ? suppliedChanges.map((c) => `${c.field}: ${c.updated}`).join(', ')
          : 'Reviewer supplemental note';

      appendAuditEvent({
        investigationId: candidateRow.investigation_id,
        eventType: 'EVIDENCE_SUPPLEMENTED',
        summary: `Updated "${String(recordRow.product_name)}" (${String(recordRow.source_file)} · ${String(recordRow.source_row_ref)}) with new evidence from ${evidenceSource} (${changedFieldsSummary})`,
        actor: reviewer,
        actorType: 'human',
        relatedRecordId: matchId,
        previousValue: `${prevClassification} (${Math.round(prevScore * 100)}%)`,
        updatedValue: `${afterClassification} (${Math.round(afterScore * 100)}%)`,
        payload: {
          matchId,
          recordId: candidateRow.record_id,
          evidenceSource,
          notes,
          suppliedChanges,
          previousClassification: prevClassification,
          updatedClassification: afterClassification,
          previousScore: prevScore,
          updatedScore: afterScore,
          origin: 'human_evidence_update',
        },
      });

      const collisions = detectIdentityCollisions(extracted, refreshedMatches);
      const evidenceGaps = analyzeEvidenceGaps(refreshedMatches);

      res.json({
        updated: true,
        match: updatedMatch,
        collisions,
        evidenceGaps,
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to supplement record evidence.';
      res.status(500).json({ error: message });
    }
  });

  // Recall Readiness Challenge (Labelled Synthetic Benchmark Suites)
  router.get('/readiness-challenge/suites', (_req: Request, res: Response) => {
    res.json({
      suites: listSyntheticChallengeSuites(),
      recentRuns: getReadinessChallengeRuns(12),
    });
  });

  router.post('/readiness-challenge/run', (req: Request, res: Response) => {
    try {
      const suiteId = String(req.body?.suiteId ?? 'synth_grocery_allergen').trim();
      const investigationId = req.body?.investigationId ? String(req.body.investigationId).trim() : null;
      const mode = String(req.body?.mode ?? 'current');
      const baseConfig = getMatchingConfig();

      const configToRun: MatchingConfig =
        mode === 'strict'
          ? {
              ...baseConfig,
              verifiedThreshold: Math.min(0.95, baseConfig.verifiedThreshold + 0.08),
              probableThreshold: Math.min(0.75, baseConfig.probableThreshold + 0.1),
            }
          : baseConfig;

      const result = runReadinessChallengeSuite({
        suiteId,
        config: configToRun,
      });

      const db = getDb();
      const invExists = investigationId
        ? Boolean(db.prepare('SELECT id FROM investigations WHERE id = ?').get(investigationId))
        : false;

      saveReadinessChallengeRun({
        result,
        investigationId: invExists ? investigationId : null,
      });

      if (invExists && investigationId) {
        appendAuditEvent({
          investigationId,
          eventType: 'READINESS_CHALLENGE_RUN',
          summary: `[Synthetic Benchmark] Executed "${result.suiteName}" (${mode} profile): Precision ${(result.precision * 100).toFixed(0)}%, Recall ${(result.recall * 100).toFixed(0)}%, False-Match ${(result.falseMatchRate * 100).toFixed(0)}%, Missed Matches ${result.falseNegatives}`,
          actor: 'Readiness Challenge Sandbox',
          actorType: 'system',
          relatedRecordId: result.runId,
          updatedValue: `P ${(result.precision * 100).toFixed(0)}% · R ${(result.recall * 100).toFixed(0)}% · FN ${result.falseNegatives}`,
          payload: {
            isSynthetic: true,
            runId: result.runId,
            suiteId: result.suiteId,
            suiteName: result.suiteName,
            mode,
            precision: result.precision,
            recall: result.recall,
            f1Score: result.f1Score,
            falseMatchRate: result.falseMatchRate,
            missedMatches: result.falseNegatives,
            duplicateRecordsDetected: result.duplicateRecordsDetected,
            collisionsDetected: result.collisionsDetected,
          },
        });
      }

      res.status(201).json({
        result,
        recentRuns: getReadinessChallengeRuns(12),
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to execute readiness challenge.';
      res.status(400).json({ error: message });
    }
  });

  return router;
}

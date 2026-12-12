import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import {
  DEFAULT_MATCHING_CONFIG,
  type ActionStatus,
  type AuditActorType,
  type AuditEventRecord,
  type AuditStats,
  type BusinessRecordInput,
  type ExtractedRecallData,
  type MatchClassification,
  type MatchingConfig,
  type ProductMatchCandidate,
  type ReadinessChallengeResult,
  type RecallDNAProfile,
  type ReviewerDecision,
  type SeverityLevel,
  type VerificationDecisionRecord,
} from '../types.ts';

let dbInstance: DatabaseSync | null = null;

export function closeDb(): void {
  if (dbInstance) {
    dbInstance.close();
    dbInstance = null;
  }
}

export function getDb(customPath?: string): DatabaseSync {
  if (dbInstance && !customPath) return dbInstance;

  let dbPath = customPath;
  if (!dbPath) {
    const dataDir = path.resolve(process.cwd(), 'data');
    if (!fs.existsSync(dataDir)) {
      fs.mkdirSync(dataDir, { recursive: true });
    }
    dbPath = path.join(dataDir, 'recallradar.db');
  }

  const db = new DatabaseSync(dbPath);
  db.exec('PRAGMA foreign_keys = ON;');
  db.exec('PRAGMA journal_mode = WAL;');

  db.exec(`
    CREATE TABLE IF NOT EXISTS investigations (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'active',
      severity TEXT NOT NULL DEFAULT 'high',
      is_demo INTEGER NOT NULL DEFAULT 0,
      created_by TEXT NOT NULL DEFAULT 'Lead Compliance Investigator',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS recall_notices (
      id TEXT PRIMARY KEY,
      investigation_id TEXT NOT NULL REFERENCES investigations(id) ON DELETE CASCADE,
      filename TEXT NOT NULL,
      mime_type TEXT NOT NULL,
      raw_text TEXT NOT NULL,
      extraction_status TEXT NOT NULL DEFAULT 'completed',
      extracted_json TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS extracted_recall_fields (
      id TEXT PRIMARY KEY,
      investigation_id TEXT NOT NULL REFERENCES investigations(id) ON DELETE CASCADE,
      notice_id TEXT NOT NULL REFERENCES recall_notices(id) ON DELETE CASCADE,
      field_key TEXT NOT NULL,
      field_label TEXT NOT NULL,
      field_value TEXT NOT NULL,
      is_unknown INTEGER NOT NULL DEFAULT 0,
      is_ambiguous INTEGER NOT NULL DEFAULT 0,
      ambiguity_note TEXT NOT NULL DEFAULT '',
      user_edited INTEGER NOT NULL DEFAULT 0,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS recall_dna_profiles (
      id TEXT PRIMARY KEY,
      investigation_id TEXT NOT NULL UNIQUE REFERENCES investigations(id) ON DELETE CASCADE,
      profile_json TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS business_records (
      id TEXT PRIMARY KEY,
      investigation_id TEXT NOT NULL REFERENCES investigations(id) ON DELETE CASCADE,
      source_type TEXT NOT NULL,
      source_file TEXT NOT NULL,
      source_row_ref TEXT NOT NULL,
      product_name TEXT NOT NULL,
      brand TEXT NOT NULL DEFAULT '',
      manufacturer TEXT NOT NULL DEFAULT '',
      sku TEXT NOT NULL DEFAULT '',
      barcode TEXT NOT NULL DEFAULT '',
      model_number TEXT NOT NULL DEFAULT '',
      batch_number TEXT NOT NULL DEFAULT '',
      package_size TEXT NOT NULL DEFAULT '',
      warehouse_name TEXT NOT NULL DEFAULT '',
      supplier_name TEXT NOT NULL DEFAULT '',
      quantity REAL NOT NULL DEFAULT 0,
      unit_price REAL NOT NULL DEFAULT 0,
      transaction_date TEXT NOT NULL DEFAULT '',
      ground_truth_match INTEGER,
      ground_truth_note TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS product_match_candidates (
      id TEXT PRIMARY KEY,
      investigation_id TEXT NOT NULL REFERENCES investigations(id) ON DELETE CASCADE,
      record_id TEXT NOT NULL REFERENCES business_records(id) ON DELETE CASCADE,
      classification TEXT NOT NULL,
      reviewer_decision TEXT NOT NULL DEFAULT 'pending',
      reviewer_notes TEXT NOT NULL DEFAULT '',
      reviewed_by TEXT NOT NULL DEFAULT '',
      reviewed_at TEXT,
      evidence_json TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS proposed_actions (
      id TEXT PRIMARY KEY,
      investigation_id TEXT NOT NULL REFERENCES investigations(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      category TEXT NOT NULL,
      description TEXT NOT NULL,
      priority TEXT NOT NULL DEFAULT 'high',
      status TEXT NOT NULL DEFAULT 'recommended',
      assigned_to TEXT NOT NULL DEFAULT 'Supply Chain Compliance Lead',
      target_record_count INTEGER NOT NULL DEFAULT 0,
      reviewer_notes TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS audit_events (
      id TEXT PRIMARY KEY,
      investigation_id TEXT NOT NULL REFERENCES investigations(id) ON DELETE CASCADE,
      event_type TEXT NOT NULL,
      summary TEXT NOT NULL,
      actor TEXT NOT NULL,
      actor_type TEXT NOT NULL DEFAULT 'system',
      related_record_id TEXT,
      previous_value TEXT,
      updated_value TEXT,
      correction_of_event_id TEXT,
      payload_json TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS verification_decisions (
      id TEXT PRIMARY KEY,
      investigation_id TEXT NOT NULL REFERENCES investigations(id) ON DELETE CASCADE,
      match_id TEXT NOT NULL,
      record_id TEXT NOT NULL,
      product_name TEXT NOT NULL,
      source_file TEXT NOT NULL,
      source_row_ref TEXT NOT NULL,
      ai_classification TEXT NOT NULL,
      ai_score REAL NOT NULL,
      previous_status TEXT NOT NULL,
      new_status TEXT NOT NULL,
      decision TEXT NOT NULL,
      reviewer TEXT NOT NULL,
      reason TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS simulation_runs (
      id TEXT PRIMARY KEY,
      investigation_id TEXT NOT NULL REFERENCES investigations(id) ON DELETE CASCADE,
      scenario_type TEXT NOT NULL,
      scenario_label TEXT NOT NULL,
      parameter_value TEXT NOT NULL,
      result_json TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS matching_configs (
      id TEXT PRIMARY KEY,
      config_json TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS readiness_challenge_runs (
      id TEXT PRIMARY KEY,
      investigation_id TEXT,
      suite_id TEXT NOT NULL,
      suite_name TEXT NOT NULL,
      is_synthetic INTEGER NOT NULL DEFAULT 1,
      results_json TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_records_inv ON business_records(investigation_id);
    CREATE INDEX IF NOT EXISTS idx_matches_inv ON product_match_candidates(investigation_id);
    CREATE INDEX IF NOT EXISTS idx_actions_inv ON proposed_actions(investigation_id);
    CREATE INDEX IF NOT EXISTS idx_audit_inv ON audit_events(investigation_id, created_at);
    CREATE INDEX IF NOT EXISTS idx_decisions_inv ON verification_decisions(investigation_id, created_at);
    CREATE INDEX IF NOT EXISTS idx_challenge_created ON readiness_challenge_runs(created_at);
  `);

  // Safe migration for pre-existing databases before structured audit columns existed
  const auditCols = db.prepare('PRAGMA table_info(audit_events)').all() as Array<{ name: string }>;
  const auditColSet = new Set(auditCols.map((c) => c.name));
  if (!auditColSet.has('actor_type')) {
    db.exec("ALTER TABLE audit_events ADD COLUMN actor_type TEXT NOT NULL DEFAULT 'system';");
  }
  if (!auditColSet.has('related_record_id')) {
    db.exec('ALTER TABLE audit_events ADD COLUMN related_record_id TEXT;');
  }
  if (!auditColSet.has('previous_value')) {
    db.exec('ALTER TABLE audit_events ADD COLUMN previous_value TEXT;');
  }
  if (!auditColSet.has('updated_value')) {
    db.exec('ALTER TABLE audit_events ADD COLUMN updated_value TEXT;');
  }
  if (!auditColSet.has('correction_of_event_id')) {
    db.exec('ALTER TABLE audit_events ADD COLUMN correction_of_event_id TEXT;');
  }

  // Enforce append-only semantics on historical audit & decision records
  db.exec(`
    CREATE TRIGGER IF NOT EXISTS prevent_audit_events_update
    BEFORE UPDATE ON audit_events
    BEGIN
      SELECT RAISE(ABORT, 'audit_events is append-only; insert an AUDIT_CORRECTION event instead');
    END;

    CREATE TRIGGER IF NOT EXISTS prevent_verification_decisions_update
    BEFORE UPDATE ON verification_decisions
    BEGIN
      SELECT RAISE(ABORT, 'verification_decisions is append-only and cannot be modified');
    END;
  `);

  const existingCfg = db.prepare('SELECT id FROM matching_configs WHERE id = ?').get('default');
  if (!existingCfg) {
    db.prepare('INSERT INTO matching_configs (id, config_json, updated_at) VALUES (?, ?, ?)').run(
      'default',
      JSON.stringify(DEFAULT_MATCHING_CONFIG),
      new Date().toISOString()
    );
  }

  dbInstance = db;
  return db;
}

export function inferActorType(actor: string, eventType: string): AuditActorType {
  const lower = actor.toLowerCase();
  if (lower.includes('ai') || lower.includes('gemini') || lower.includes('intelligence') || lower.includes('reconstruction') || eventType === 'RECALL_NOTICE_EXTRACTED' || eventType === 'ACTION_RECOMMENDED') {
    return 'ai';
  }
  if (lower.includes('system') || lower.includes('simulation lab') || eventType === 'DEMO_LOADED' || eventType === 'IMPACT_RECALCULATED') {
    return 'system';
  }
  return 'human';
}

export function appendAuditEvent(params: {
  investigationId: string;
  eventType: string;
  summary: string;
  actor?: string;
  actorType?: AuditActorType;
  relatedRecordId?: string | null;
  previousValue?: string | null;
  updatedValue?: string | null;
  correctionOfEventId?: string | null;
  payload?: Record<string, unknown>;
  createdAt?: string;
}): AuditEventRecord {
  const db = getDb();
  const id = `evt_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const actor = params.actor ?? 'Compliance Investigator';
  const actorType = params.actorType ?? inferActorType(actor, params.eventType);
  const createdAt = params.createdAt ?? new Date().toISOString();
  const relatedRecordId = params.relatedRecordId ?? null;
  const previousValue = params.previousValue ?? null;
  const updatedValue = params.updatedValue ?? null;
  const correctionOfEventId = params.correctionOfEventId ?? null;
  const payload = params.payload ?? {};

  db.prepare(
    `INSERT INTO audit_events
      (id, investigation_id, event_type, summary, actor, actor_type, related_record_id, previous_value, updated_value, correction_of_event_id, payload_json, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    id,
    params.investigationId,
    params.eventType,
    params.summary,
    actor,
    actorType,
    relatedRecordId,
    previousValue,
    updatedValue,
    correctionOfEventId,
    JSON.stringify(payload),
    createdAt
  );

  return {
    id,
    investigationId: params.investigationId,
    eventType: params.eventType,
    summary: params.summary,
    actor,
    actorType,
    relatedRecordId,
    previousValue,
    updatedValue,
    correctionOfEventId,
    payload,
    createdAt,
  };
}

export function appendVerificationDecision(params: {
  investigationId: string;
  matchId: string;
  recordId: string;
  productName: string;
  sourceFile: string;
  sourceRowRef: string;
  aiClassification: MatchClassification;
  aiScore: number;
  previousStatus: ReviewerDecision;
  newStatus: ReviewerDecision;
  decision: ReviewerDecision;
  reviewer: string;
  reason: string;
  createdAt?: string;
}): VerificationDecisionRecord {
  const db = getDb();
  const id = `dec_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const createdAt = params.createdAt ?? new Date().toISOString();

  db.prepare(
    `INSERT INTO verification_decisions
      (id, investigation_id, match_id, record_id, product_name, source_file, source_row_ref, ai_classification, ai_score, previous_status, new_status, decision, reviewer, reason, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    id,
    params.investigationId,
    params.matchId,
    params.recordId,
    params.productName,
    params.sourceFile,
    params.sourceRowRef,
    params.aiClassification,
    params.aiScore,
    params.previousStatus,
    params.newStatus,
    params.decision,
    params.reviewer,
    params.reason,
    createdAt
  );

  return {
    id,
    investigationId: params.investigationId,
    matchId: params.matchId,
    recordId: params.recordId,
    productName: params.productName,
    sourceFile: params.sourceFile,
    sourceRowRef: params.sourceRowRef,
    aiClassification: params.aiClassification,
    aiScore: params.aiScore,
    previousStatus: params.previousStatus,
    newStatus: params.newStatus,
    decision: params.decision,
    reviewer: params.reviewer,
    reason: params.reason,
    createdAt,
  };
}

export function getAuditCenterData(filters: {
  investigationId?: string;
  eventType?: string;
  search?: string;
  fromDate?: string;
  toDate?: string;
}): {
  events: AuditEventRecord[];
  decisions: VerificationDecisionRecord[];
  stats: AuditStats;
} {
  const db = getDb();
  const whereClauses: string[] = [];
  const params: Array<string> = [];

  if (filters.investigationId && filters.investigationId !== 'all') {
    whereClauses.push('e.investigation_id = ?');
    params.push(filters.investigationId);
  }
  if (filters.eventType && filters.eventType !== 'all') {
    whereClauses.push('e.event_type = ?');
    params.push(filters.eventType);
  }
  if (filters.fromDate) {
    whereClauses.push('e.created_at >= ?');
    params.push(`${filters.fromDate}T00:00:00.000Z`);
  }
  if (filters.toDate) {
    whereClauses.push('e.created_at <= ?');
    params.push(`${filters.toDate}T23:59:59.999Z`);
  }
  if (filters.search && filters.search.trim()) {
    const q = `%${filters.search.trim().toLowerCase()}%`;
    whereClauses.push(
      "(LOWER(e.id) LIKE ? OR LOWER(e.summary) LIKE ? OR LOWER(e.actor) LIKE ? OR LOWER(e.event_type) LIKE ? OR LOWER(COALESCE(e.related_record_id, '')) LIKE ? OR LOWER(COALESCE(e.previous_value, '')) LIKE ? OR LOWER(COALESCE(e.updated_value, '')) LIKE ? OR LOWER(COALESCE(i.title, '')) LIKE ?)"
    );
    params.push(q, q, q, q, q, q, q, q);
  }

  const whereSql = whereClauses.length > 0 ? `WHERE ${whereClauses.join(' AND ')}` : '';
  const eventRows = db
    .prepare(
      `SELECT e.*, i.title AS investigation_title
       FROM audit_events e
       LEFT JOIN investigations i ON i.id = e.investigation_id
       ${whereSql}
       ORDER BY e.created_at DESC, e.rowid DESC`
    )
    .all(...params) as Array<Record<string, unknown>>;

  const events: AuditEventRecord[] = eventRows.map((r) => ({
    id: String(r.id),
    investigationId: String(r.investigation_id),
    investigationTitle: r.investigation_title ? String(r.investigation_title) : undefined,
    eventType: String(r.event_type),
    summary: String(r.summary),
    actor: String(r.actor),
    actorType: (String(r.actor_type || 'system') as AuditActorType),
    relatedRecordId: r.related_record_id ? String(r.related_record_id) : null,
    previousValue: r.previous_value ? String(r.previous_value) : null,
    updatedValue: r.updated_value ? String(r.updated_value) : null,
    correctionOfEventId: r.correction_of_event_id ? String(r.correction_of_event_id) : null,
    payload: JSON.parse(String(r.payload_json || '{}')),
    createdAt: String(r.created_at),
  }));

  const decClauses: string[] = [];
  const decParams: Array<string> = [];
  if (filters.investigationId && filters.investigationId !== 'all') {
    decClauses.push('d.investigation_id = ?');
    decParams.push(filters.investigationId);
  }
  if (filters.fromDate) {
    decClauses.push('d.created_at >= ?');
    decParams.push(`${filters.fromDate}T00:00:00.000Z`);
  }
  if (filters.toDate) {
    decClauses.push('d.created_at <= ?');
    decParams.push(`${filters.toDate}T23:59:59.999Z`);
  }
  if (filters.search && filters.search.trim()) {
    const q = `%${filters.search.trim().toLowerCase()}%`;
    decClauses.push(
      '(LOWER(d.id) LIKE ? OR LOWER(d.product_name) LIKE ? OR LOWER(d.reviewer) LIKE ? OR LOWER(d.reason) LIKE ? OR LOWER(d.source_row_ref) LIKE ? OR LOWER(d.match_id) LIKE ?)'
    );
    decParams.push(q, q, q, q, q, q);
  }
  const decWhereSql = decClauses.length > 0 ? `WHERE ${decClauses.join(' AND ')}` : '';
  const decisionRows = db
    .prepare(
      `SELECT d.*, i.title AS investigation_title
       FROM verification_decisions d
       LEFT JOIN investigations i ON i.id = d.investigation_id
       ${decWhereSql}
       ORDER BY d.created_at DESC, d.rowid DESC`
    )
    .all(...decParams) as Array<Record<string, unknown>>;

  const decisions: VerificationDecisionRecord[] = decisionRows.map((d) => ({
    id: String(d.id),
    investigationId: String(d.investigation_id),
    investigationTitle: d.investigation_title ? String(d.investigation_title) : undefined,
    matchId: String(d.match_id),
    recordId: String(d.record_id),
    productName: String(d.product_name),
    sourceFile: String(d.source_file),
    sourceRowRef: String(d.source_row_ref),
    aiClassification: String(d.ai_classification) as MatchClassification,
    aiScore: Number(d.ai_score ?? 0),
    previousStatus: String(d.previous_status) as ReviewerDecision,
    newStatus: String(d.new_status) as ReviewerDecision,
    decision: String(d.decision) as ReviewerDecision,
    reviewer: String(d.reviewer),
    reason: String(d.reason ?? ''),
    createdAt: String(d.created_at),
  }));

  const stats: AuditStats = {
    totalEvents: events.length,
    humanDecisions:
      decisions.length +
      events.filter((e) => e.actorType === 'human' && e.eventType !== 'MATCH_VERIFICATION_DECISION').length,
    aiEvents: events.filter((e) => e.actorType === 'ai').length,
    systemEvents: events.filter((e) => e.actorType === 'system').length,
    correctionsLogged: events.filter((e) => e.eventType === 'AUDIT_CORRECTION').length,
    actionsApproved: events.filter(
      (e) => e.eventType === 'ACTION_WORKFLOW_TRANSITION' && e.updatedValue === 'approved'
    ).length,
    reportsGenerated: events.filter((e) => e.eventType === 'REPORT_EXPORTED').length,
  };

  return { events, decisions, stats };
}

export function getMatchingConfig(): MatchingConfig {
  const db = getDb();
  const row = db.prepare('SELECT config_json FROM matching_configs WHERE id = ?').get('default') as
    | { config_json: string }
    | undefined;
  if (!row) return DEFAULT_MATCHING_CONFIG;
  try {
    return { ...DEFAULT_MATCHING_CONFIG, ...JSON.parse(row.config_json) };
  } catch {
    return DEFAULT_MATCHING_CONFIG;
  }
}

export function saveMatchingConfig(config: MatchingConfig): MatchingConfig {
  const db = getDb();
  const merged = { ...DEFAULT_MATCHING_CONFIG, ...config };
  db.prepare('UPDATE matching_configs SET config_json = ?, updated_at = ? WHERE id = ?').run(
    JSON.stringify(merged),
    new Date().toISOString(),
    'default'
  );
  return merged;
}

export function getExtractedRecallForInvestigation(investigationId: string): {
  notice: { id: string; filename: string; mimeType: string; rawText: string; createdAt: string } | null;
  extracted: ExtractedRecallData | null;
  fields: Array<{
    id: string;
    fieldKey: string;
    fieldLabel: string;
    fieldValue: string;
    isUnknown: boolean;
    isAmbiguous: boolean;
    ambiguityNote: string;
    userEdited: boolean;
    updatedAt: string;
  }>;
} {
  const db = getDb();
  const noticeRow = db
    .prepare(
      'SELECT id, filename, mime_type, raw_text, extracted_json, created_at FROM recall_notices WHERE investigation_id = ? ORDER BY created_at DESC LIMIT 1'
    )
    .get(investigationId) as
    | {
        id: string;
        filename: string;
        mime_type: string;
        raw_text: string;
        extracted_json: string;
        created_at: string;
      }
    | undefined;

  if (!noticeRow) {
    return { notice: null, extracted: null, fields: [] };
  }

  const fieldRows = db
    .prepare(
      'SELECT id, field_key, field_label, field_value, is_unknown, is_ambiguous, ambiguity_note, user_edited, updated_at FROM extracted_recall_fields WHERE notice_id = ? ORDER BY rowid ASC'
    )
    .all(noticeRow.id) as Array<{
    id: string;
    field_key: string;
    field_label: string;
    field_value: string;
    is_unknown: number;
    is_ambiguous: number;
    ambiguity_note: string;
    user_edited: number;
    updated_at: string;
  }>;

  const extracted = JSON.parse(noticeRow.extracted_json) as ExtractedRecallData;

  return {
    notice: {
      id: noticeRow.id,
      filename: noticeRow.filename,
      mimeType: noticeRow.mime_type,
      rawText: noticeRow.raw_text,
      createdAt: noticeRow.created_at,
    },
    extracted,
    fields: fieldRows.map((f) => ({
      id: f.id,
      fieldKey: f.field_key,
      fieldLabel: f.field_label,
      fieldValue: f.field_value,
      isUnknown: Boolean(f.is_unknown),
      isAmbiguous: Boolean(f.is_ambiguous),
      ambiguityNote: f.ambiguity_note,
      userEdited: Boolean(f.user_edited),
      updatedAt: f.updated_at,
    })),
  };
}

export function getBusinessRecordsForInvestigation(investigationId: string): BusinessRecordInput[] {
  const db = getDb();
  const rows = db
    .prepare('SELECT * FROM business_records WHERE investigation_id = ? ORDER BY rowid ASC')
    .all(investigationId) as Array<Record<string, unknown>>;

  return rows.map((r) => ({
    id: String(r.id),
    sourceType: String(r.source_type) as BusinessRecordInput['sourceType'],
    sourceFile: String(r.source_file),
    sourceRowRef: String(r.source_row_ref),
    productName: String(r.product_name),
    brand: String(r.brand ?? ''),
    manufacturer: String(r.manufacturer ?? ''),
    sku: String(r.sku ?? ''),
    barcode: String(r.barcode ?? ''),
    modelNumber: String(r.model_number ?? ''),
    batchNumber: String(r.batch_number ?? ''),
    packageSize: String(r.package_size ?? ''),
    warehouseName: String(r.warehouse_name ?? ''),
    supplierName: String(r.supplier_name ?? ''),
    quantity: Number(r.quantity ?? 0),
    unitPrice: Number(r.unit_price ?? 0),
    transactionDate: String(r.transaction_date ?? ''),
    groundTruthMatch: r.ground_truth_match === null || r.ground_truth_match === undefined ? null : Boolean(r.ground_truth_match),
    groundTruthNote: String(r.ground_truth_note ?? ''),
  }));
}

export function getMatchesForInvestigation(investigationId: string): ProductMatchCandidate[] {
  const db = getDb();
  const rows = db
    .prepare(
      `SELECT
        m.id, m.investigation_id, m.record_id, m.classification, m.reviewer_decision,
        m.reviewer_notes, m.reviewed_by, m.reviewed_at, m.evidence_json,
        r.source_type, r.source_file, r.source_row_ref, r.product_name, r.sku,
        r.barcode, r.model_number, r.batch_number, r.manufacturer, r.brand,
        r.package_size, r.warehouse_name, r.supplier_name, r.quantity, r.unit_price,
        r.transaction_date, r.ground_truth_match
      FROM product_match_candidates m
      JOIN business_records r ON r.id = m.record_id
      WHERE m.investigation_id = ?
      ORDER BY m.rowid ASC`
    )
    .all(investigationId) as Array<Record<string, unknown>>;

  return rows.map((row) => ({
    id: String(row.id),
    investigationId: String(row.investigation_id),
    recordId: String(row.record_id),
    sourceType: String(row.source_type) as BusinessRecordInput['sourceType'],
    sourceFile: String(row.source_file),
    sourceRowRef: String(row.source_row_ref),
    recordProductName: String(row.product_name),
    recordSku: String(row.sku ?? ''),
    recordBarcode: String(row.barcode ?? ''),
    recordModelNumber: String(row.model_number ?? ''),
    recordBatchNumber: String(row.batch_number ?? ''),
    recordManufacturer: String(row.manufacturer ?? ''),
    recordBrand: String(row.brand ?? ''),
    recordPackageSize: String(row.package_size ?? ''),
    warehouseName: String(row.warehouse_name ?? 'Unspecified Warehouse'),
    supplierName: String(row.supplier_name ?? 'Unspecified Supplier'),
    quantity: Number(row.quantity ?? 0),
    unitPrice: Number(row.unit_price ?? 0),
    transactionDate: String(row.transaction_date ?? ''),
    classification: String(row.classification) as ProductMatchCandidate['classification'],
    reviewerDecision: String(row.reviewer_decision) as ReviewerDecision,
    reviewerNotes: String(row.reviewer_notes ?? ''),
    reviewedBy: String(row.reviewed_by ?? ''),
    reviewedAt: row.reviewed_at ? String(row.reviewed_at) : null,
    evidence: JSON.parse(String(row.evidence_json)),
    groundTruthMatch:
      row.ground_truth_match === null || row.ground_truth_match === undefined
        ? null
        : Boolean(row.ground_truth_match),
  }));
}

export function buildRecallDNAFromExtracted(
  investigationId: string,
  extracted: ExtractedRecallData,
  notices: Array<{ id: string; filename: string; createdAt: string }>,
  matches: ProductMatchCandidate[]
): RecallDNAProfile {
  const alternativeNames = new Set<string>();
  const skus = new Set<string>();
  const barcodes = new Set<string>();
  const models = new Set<string>();
  const batches = new Set<string>(extracted.batchNumbers);
  const inconsistencies: string[] = [];

  if (extracted.sku && extracted.sku !== 'unknown') skus.add(extracted.sku);
  if (extracted.barcodeOrGtin && extracted.barcodeOrGtin !== 'unknown') barcodes.add(extracted.barcodeOrGtin);
  if (extracted.modelNumber && extracted.modelNumber !== 'unknown') models.add(extracted.modelNumber);

  for (const m of matches) {
    if (m.classification === 'verified' || m.classification === 'probable' || m.reviewerDecision === 'approved') {
      if (m.recordProductName && m.recordProductName !== extracted.productName) {
        alternativeNames.add(m.recordProductName);
      }
      if (m.recordSku) skus.add(m.recordSku);
      if (m.recordBarcode) barcodes.add(m.recordBarcode);
      if (m.recordModelNumber) models.add(m.recordModelNumber);
      if (m.recordBatchNumber) batches.add(m.recordBatchNumber);
      if (m.evidence.conflictingAttributes.length > 0) {
        for (const c of m.evidence.conflictingAttributes) {
          inconsistencies.push(`${m.recordProductName} (${m.sourceRowRef}): ${c.detail}`);
        }
      }
    }
  }

  for (const amb of extracted.ambiguousFields) {
    inconsistencies.push(`Recall notice field "${amb.field}": ${amb.note}`);
  }

  const verifiedCount = matches.filter((m) => m.classification === 'verified' || m.reviewerDecision === 'approved').length;
  const verificationStatus: RecallDNAProfile['verificationStatus'] =
    verifiedCount > 0 && extracted.missingFields.length === 0
      ? 'verified'
      : verifiedCount > 0 || alternativeNames.size > 0
      ? 'partially_verified'
      : 'preliminary';

  return {
    id: `dna_${investigationId}`,
    investigationId,
    canonicalName: extracted.productName,
    alternativeNames: Array.from(alternativeNames),
    manufacturer: extracted.manufacturer,
    brand: extracted.brand,
    modelIdentifiers: Array.from(models),
    skus: Array.from(skus),
    barcodes: Array.from(barcodes),
    attributes: {
      packageSize: extracted.packageSize || 'unknown',
      manufacturingDates: extracted.manufacturingDates || 'unknown',
      expirationDates: extracted.expirationDates || 'unknown',
      recallDate: extracted.recallAnnouncementDate || 'unknown',
      affectedRegions: extracted.affectedRegions.join(', ') || 'unknown',
      severity: extracted.severity,
    },
    batchNumbers: Array.from(batches),
    sourceDocuments: notices.map((n) => ({
      id: n.id,
      filename: n.filename,
      uploadedAt: n.createdAt,
    })),
    knownInconsistencies: Array.from(new Set(inconsistencies)).slice(0, 12),
    verificationStatus,
    updatedAt: new Date().toISOString(),
  };
}

export function syncProposedActionsForInvestigation(investigationId: string): void {
  const db = getDb();
  const matches = getMatchesForInvestigation(investigationId);
  const existing = db
    .prepare('SELECT id, category, status FROM proposed_actions WHERE investigation_id = ?')
    .all(investigationId) as Array<{ id: string; category: string; status: ActionStatus }>;

  const existingCategories = new Set(existing.map((a) => a.category));
  const now = new Date().toISOString();

  const verifiedMatches = matches.filter((m) => m.classification === 'verified' || m.reviewerDecision === 'approved');
  const unresolvedMatches = matches.filter((m) => (m.classification === 'unresolved' || m.classification === 'probable') && m.reviewerDecision === 'pending');
  const missingSupplierCount = matches.filter((m) => m.supplierName === 'Unspecified Supplier' && m.classification !== 'rejected').length;
  const salesCount = matches.filter((m) => m.sourceType === 'sales_transaction' && m.classification !== 'rejected').length;

  const candidates = [
    {
      category: 'quarantine_review',
      title: 'Prepare stock quarantine hold recommendation',
      description: 'Review verified warehouse inventory lots and prepare internal quarantine hold slips for warehouse managers. Requires human sign-off before execution.',
      priority: 'critical',
      count: verifiedMatches.length,
    },
    {
      category: 'identity_verification',
      title: 'Verify unresolved and probable product identity matches',
      description: 'Inspect fragmented inventory, invoice, and transaction aliases lacking full GTIN or batch confirmation.',
      priority: 'high',
      count: unresolvedMatches.length,
    },
    {
      category: 'supplier_inquiry',
      title: 'Draft supplier traceability verification request',
      description: 'Request missing lot certificates and inbound shipping manifests for records lacking supplier provenance.',
      priority: 'high',
      count: Math.max(1, missingSupplierCount),
    },
    {
      category: 'customer_notification_draft',
      title: 'Prepare downstream customer recall notification draft',
      description: 'Assemble wholesale and retail recall advisory drafts referencing affected batch numbers and invoices. Does not send automatically.',
      priority: 'moderate',
      count: salesCount,
    },
  ];

  for (const c of candidates) {
    if (!existingCategories.has(c.category) && c.count > 0) {
      const actionId = `act_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      db.prepare(
        `INSERT INTO proposed_actions
          (id, investigation_id, title, category, description, priority, status, assigned_to, target_record_count, reviewer_notes, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(
        actionId,
        investigationId,
        c.title,
        c.category,
        c.description,
        c.priority,
        'recommended',
        'Supply Chain Compliance Lead',
        c.count,
        '',
        now,
        now
      );
      appendAuditEvent({
        investigationId,
        eventType: 'ACTION_RECOMMENDED',
        summary: `AI Action Planner recommended "${c.title}" (${c.count} target records)`,
        actor: 'Action Planning Engine',
        actorType: 'ai',
        relatedRecordId: actionId,
        previousValue: null,
        updatedValue: 'recommended',
        payload: {
          actionId,
          category: c.category,
          priority: c.priority,
          targetRecordCount: c.count,
          origin: 'ai_recommendation',
        },
      });
    }
  }
}

export function persistExtractedFields(params: {
  investigationId: string;
  noticeId: string;
  extracted: ExtractedRecallData;
}): void {
  const db = getDb();
  const now = new Date().toISOString();
  const entries: Array<{ key: string; label: string; value: string }> = [
    { key: 'manufacturer', label: 'Manufacturer', value: params.extracted.manufacturer },
    { key: 'brand', label: 'Brand', value: params.extracted.brand },
    { key: 'productName', label: 'Product Name', value: params.extracted.productName },
    { key: 'modelNumber', label: 'Model Number', value: params.extracted.modelNumber },
    { key: 'sku', label: 'SKU', value: params.extracted.sku },
    { key: 'barcodeOrGtin', label: 'Barcode / GTIN', value: params.extracted.barcodeOrGtin },
    { key: 'packageSize', label: 'Package Size', value: params.extracted.packageSize },
    { key: 'batchNumbers', label: 'Batch / Lot Numbers', value: params.extracted.batchNumbers.join(', ') || 'unknown' },
    { key: 'manufacturingDates', label: 'Manufacturing Dates', value: params.extracted.manufacturingDates },
    { key: 'expirationDates', label: 'Expiration Dates', value: params.extracted.expirationDates },
    { key: 'recallAnnouncementDate', label: 'Recall Announcement Date', value: params.extracted.recallAnnouncementDate },
    { key: 'affectedRegions', label: 'Affected Regions', value: params.extracted.affectedRegions.join(', ') || 'unknown' },
    { key: 'recallReason', label: 'Recall Reason', value: params.extracted.recallReason },
    { key: 'recallConditions', label: 'Recall Conditions', value: params.extracted.recallConditions },
    { key: 'recommendedActions', label: 'Recommended Manufacturer Actions', value: params.extracted.recommendedActions.join('; ') || 'unknown' },
  ];

  const ambiguousMap = new Map(params.extracted.ambiguousFields.map((a) => [a.field, a.note]));

  const stmt = db.prepare(
    `INSERT INTO extracted_recall_fields
      (id, investigation_id, notice_id, field_key, field_label, field_value, is_unknown, is_ambiguous, ambiguity_note, user_edited, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?)`
  );

  for (const e of entries) {
    const val = e.value && e.value.trim() ? e.value.trim() : 'unknown';
    const isUnknown = val.toLowerCase() === 'unknown' ? 1 : 0;
    const ambNote = ambiguousMap.get(e.key) ?? '';
    stmt.run(
      `fld_${params.noticeId}_${e.key}`,
      params.investigationId,
      params.noticeId,
      e.key,
      e.label,
      val,
      isUnknown,
      ambNote ? 1 : 0,
      ambNote,
      now
    );
  }
}

export function createInvestigationRecord(params: {
  id: string;
  title: string;
  description: string;
  severity: SeverityLevel;
  isDemo?: boolean;
}): void {
  const db = getDb();
  const now = new Date().toISOString();
  db.prepare(
    'INSERT INTO investigations (id, title, description, status, severity, is_demo, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
  ).run(
    params.id,
    params.title,
    params.description,
    'active',
    params.severity,
    params.isDemo ? 1 : 0,
    now,
    now
  );
}

export function saveReadinessChallengeRun(params: {
  result: ReadinessChallengeResult;
  investigationId?: string | null;
}): void {
  const db = getDb();
  db.prepare(
    `INSERT INTO readiness_challenge_runs
      (id, investigation_id, suite_id, suite_name, is_synthetic, results_json, created_at)
     VALUES (?, ?, ?, ?, 1, ?, ?)`
  ).run(
    params.result.runId,
    params.investigationId ?? null,
    params.result.suiteId,
    params.result.suiteName,
    JSON.stringify(params.result),
    params.result.executedAt
  );
}

export function getReadinessChallengeRuns(limit = 12): ReadinessChallengeResult[] {
  const db = getDb();
  const rows = db
    .prepare('SELECT results_json FROM readiness_challenge_runs ORDER BY created_at DESC LIMIT ?')
    .all(limit) as Array<{ results_json: string }>;
  return rows.map((r) => JSON.parse(r.results_json) as ReadinessChallengeResult);
}


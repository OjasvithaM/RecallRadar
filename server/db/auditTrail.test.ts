import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  appendAuditEvent,
  appendVerificationDecision,
  closeDb,
  createInvestigationRecord,
  getAuditCenterData,
  getDb,
} from './database.ts';

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'recallradar-audit-test-'));
const tmpDbPath = path.join(tmpDir, 'test-audit.db');

test.before(() => {
  closeDb();
  getDb(tmpDbPath);
});

test.after(() => {
  closeDb();
  fs.rmSync(tmpDir, { recursive: true, force: true });
});

test('audit_events and verification_decisions enforce append-only BEFORE UPDATE protection', () => {
  createInvestigationRecord({
    id: 'inv_audit_1',
    title: 'Audit Integrity Test Recall',
    description: 'Testing append-only constraints',
    severity: 'high',
    isDemo: false,
  });

  const evt = appendAuditEvent({
    investigationId: 'inv_audit_1',
    eventType: 'RECALL_FIELD_EDITED',
    summary: 'Updated batch lot code from unknown to LOT-999',
    actor: 'QA Investigator',
    actorType: 'human',
    relatedRecordId: 'fld_batch_1',
    previousValue: 'unknown',
    updatedValue: 'LOT-999',
    createdAt: '2026-11-20T10:15:00.000Z',
  });

  const dec = appendVerificationDecision({
    investigationId: 'inv_audit_1',
    matchId: 'match_1',
    recordId: 'rec_1',
    productName: 'Test Organic Almond Drink 1L',
    sourceFile: 'inventory.csv',
    sourceRowRef: 'Row 4',
    aiClassification: 'probable',
    aiScore: 0.74,
    previousStatus: 'pending',
    newStatus: 'approved',
    decision: 'approved',
    reviewer: 'QA Investigator',
    reason: 'Confirmed supplier delivery manifest matches Lot 999.',
    createdAt: '2026-11-20T10:20:00.000Z',
  });

  const db = getDb();
  assert.throws(() => {
    db.prepare('UPDATE audit_events SET summary = ? WHERE id = ?').run('Tampered summary', evt.id);
  }, /append-only/i);

  assert.throws(() => {
    db.prepare('UPDATE verification_decisions SET decision = ? WHERE id = ?').run('rejected', dec.id);
  }, /append-only/i);

  // Correction event appends cleanly without changing original row
  const corr = appendAuditEvent({
    investigationId: 'inv_audit_1',
    eventType: 'AUDIT_CORRECTION',
    summary: `Correction appended for ${evt.id}: Lot code confirmed as LOT-999-A`,
    actor: 'QA Director',
    actorType: 'human',
    relatedRecordId: evt.relatedRecordId,
    previousValue: evt.updatedValue,
    updatedValue: 'LOT-999-A',
    correctionOfEventId: evt.id,
    createdAt: '2026-11-20T11:00:00.000Z',
  });

  const center = getAuditCenterData({ investigationId: 'inv_audit_1' });
  const origFromDb = center.events.find((e) => e.id === evt.id);
  assert.equal(origFromDb?.updatedValue, 'LOT-999');
  assert.equal(center.events.find((e) => e.id === corr.id)?.correctionOfEventId, evt.id);
  assert.equal(center.stats.correctionsLogged, 1);
  assert.equal(center.decisions.length, 1);
  assert.equal(center.decisions[0].aiClassification, 'probable');
  assert.equal(center.decisions[0].newStatus, 'approved');
});

test('audit filtering supports search, eventType, date range, and parent investigation cascade delete', () => {
  createInvestigationRecord({
    id: 'inv_audit_2',
    title: 'Second Recall Investigation',
    description: 'Cross-investigation filtering',
    severity: 'moderate',
    isDemo: false,
  });

  appendAuditEvent({
    investigationId: 'inv_audit_2',
    eventType: 'SIMULATION_EXECUTED',
    summary: 'Executed warehouse hold simulation',
    actor: 'Simulation Lab',
    actorType: 'system',
    relatedRecordId: 'sim_abc',
    previousValue: '100 units',
    updatedValue: '250 units',
    createdAt: '2026-11-25T14:00:00.000Z',
  });

  const filteredByType = getAuditCenterData({
    investigationId: 'all',
    eventType: 'SIMULATION_EXECUTED',
  });
  assert.equal(filteredByType.events.length, 1);
  assert.equal(filteredByType.events[0].investigationId, 'inv_audit_2');

  const filteredByDate = getAuditCenterData({
    investigationId: 'all',
    fromDate: '2026-11-24',
    toDate: '2026-11-26',
  });
  assert.equal(filteredByDate.events.length, 1);

  const filteredBySearch = getAuditCenterData({
    investigationId: 'all',
    search: 'LOT-999-A',
  });
  assert.equal(filteredBySearch.events.length, 1);
  assert.equal(filteredBySearch.events[0].eventType, 'AUDIT_CORRECTION');

  // Ensure parent investigation deletion cascades cleanly without trigger interference
  const db = getDb();
  const res = db.prepare('DELETE FROM investigations WHERE id = ?').run('inv_audit_2');
  assert.equal(res.changes, 1);

  const remaining = getAuditCenterData({ investigationId: 'inv_audit_2' });
  assert.equal(remaining.events.length, 0);
});

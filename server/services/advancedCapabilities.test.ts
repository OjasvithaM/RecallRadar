import test from 'node:test';
import assert from 'node:assert/strict';
import {
  analyzeEvidenceGaps,
  detectIdentityCollisions,
} from './collisionAndGapService.ts';
import { DEMO_BUSINESS_RECORDS, DEMO_EXTRACTED_RECALL } from './demoData.ts';
import { evaluateProductMatch } from './matchingEngine.ts';
import {
  listSyntheticChallengeSuites,
  runReadinessChallengeSuite,
} from './readinessChallengeService.ts';

test('Identity Collision Detector flags near-miss recall collisions and pairwise conflicts', () => {
  const matches = DEMO_BUSINESS_RECORDS.map((r) =>
    evaluateProductMatch({
      investigationId: 'test_inv',
      recall: DEMO_EXTRACTED_RECALL,
      record: r,
    })
  );

  const collisions = detectIdentityCollisions(DEMO_EXTRACTED_RECALL, matches);
  assert.ok(collisions.length >= 3, 'Expected multiple near-miss & cross-record collisions in demo dataset');

  // Oat Milk sharing Lot LOT-2026-104 must be kept separate due to Core Product Variant conflict
  const oatCollision = collisions.find(
    (c) => c.scope === 'recall_vs_record' && c.rightRecordId === 'rec_inv_005'
  );
  assert.ok(oatCollision, 'Expected recall-vs-record collision for Oat Milk sharing lot');
  assert.equal(oatCollision.verdict, 'keep_separate');
  assert.ok(oatCollision.conflictingFields.includes('Core Product Variant'));
  assert.ok(oatCollision.fuzzyGuardrailNote.toLowerCase().includes('fuzzy similarity alone'));

  // 500ml Almond Milk sharing Lot LOT-2026-104 must also be kept separate due to Package Size
  const sizeCollision = collisions.find(
    (c) => c.scope === 'recall_vs_record' && c.rightRecordId === 'rec_inv_006'
  );
  assert.ok(sizeCollision, 'Expected collision for 500ml pack size');
  assert.equal(sizeCollision.verdict, 'keep_separate');
  assert.ok(sizeCollision.conflictingFields.includes('Package Size'));

  // Pairwise collision between rec_inv_001 (LOT-2026-104) and rec_inv_004 (LOT-2026-089)
  const lotPair = collisions.find(
    (c) =>
      c.scope === 'record_vs_record' &&
      ((c.leftRecordId === 'rec_inv_001' && c.rightRecordId === 'rec_inv_004') ||
        (c.leftRecordId === 'rec_inv_004' && c.rightRecordId === 'rec_inv_001'))
  );
  assert.ok(lotPair, 'Expected pairwise collision between identical SKUs across different lots');
  assert.ok(lotPair.conflictingFields.includes('Batch / Lot'));
});

test('Evidence Gap Hunter generates linked recommendations for probable/unresolved records and responds to new evidence', () => {
  const matches = DEMO_BUSINESS_RECORDS.map((r) =>
    evaluateProductMatch({
      investigationId: 'test_inv',
      recall: DEMO_EXTRACTED_RECALL,
      record: r,
    })
  );

  const gaps = analyzeEvidenceGaps(matches);
  assert.ok(gaps.length >= 3, 'Expected actionable evidence gaps for probable/unresolved demo records');

  // rec_fac_002 is missing batch & GTIN
  const invoiceGap = gaps.find((g) => g.recordId === 'rec_fac_002');
  assert.ok(invoiceGap, 'Expected gap item for rec_fac_002');
  assert.equal(invoiceGap.sourceFile, 'demo_invoices.csv');
  assert.equal(invoiceGap.sourceRowRef, 'Row 3');
  assert.ok(invoiceGap.missingFields.includes('Batch / Lot'));
  assert.ok(invoiceGap.recommendedEvidence.some((r) => r.missingOrConflictingField === 'Batch / Lot'));

  // Verify rejected near-miss traps are excluded from active Gap Hunter escalation
  assert.equal(
    gaps.some((g) => g.recordId === 'rec_inv_005'),
    false,
    'Rejected Oat Milk collision must not appear as an unresolved evidence gap'
  );

  // Simulate supplying new evidence on rec_inv_003 (missing SKU, GTIN, Manufacturer)
  const rec003 = DEMO_BUSINESS_RECORDS.find((r) => r.id === 'rec_inv_003')!;
  const beforeMatch = evaluateProductMatch({
    investigationId: 'test_inv',
    recall: DEMO_EXTRACTED_RECALL,
    record: rec003,
  });
  assert.equal(beforeMatch.classification, 'unresolved');

  const afterMatch = evaluateProductMatch({
    investigationId: 'test_inv',
    recall: DEMO_EXTRACTED_RECALL,
    record: {
      ...rec003,
      sku: 'SKU-ALM-104',
      barcode: '08901234560104',
      modelNumber: 'VV-ALM-1000',
      batchNumber: 'LOT-2026-104',
      manufacturer: 'Verdant Valley Foods Inc.',
    },
  });
  assert.equal(afterMatch.classification, 'verified');
  assert.ok(afterMatch.evidence.finalScore > beforeMatch.evidence.finalScore);

  // And rec_fac_002 upgrades from probable to verified once lot + GTIN are supplied
  const recFac002 = DEMO_BUSINESS_RECORDS.find((r) => r.id === 'rec_fac_002')!;
  const facBefore = evaluateProductMatch({
    investigationId: 'test_inv',
    recall: DEMO_EXTRACTED_RECALL,
    record: recFac002,
  });
  assert.equal(facBefore.classification, 'probable');
  const facAfter = evaluateProductMatch({
    investigationId: 'test_inv',
    recall: DEMO_EXTRACTED_RECALL,
    record: {
      ...recFac002,
      barcode: '08901234560104',
      batchNumber: 'LOT-2026-104',
      manufacturer: 'Verdant Valley Foods Inc.',
    },
  });
  assert.equal(facAfter.classification, 'verified');
});

test('Recall Readiness Challenge evaluates labelled synthetic suites with real confusion metrics and category breakdown', () => {
  const suites = listSyntheticChallengeSuites();
  assert.ok(suites.length >= 2);
  for (const s of suites) {
    assert.equal(s.isSynthetic, true);
    assert.ok(s.categoryCounts.inconsistent_names > 0);
    assert.ok(s.categoryCounts.missing_identifiers > 0);
    assert.ok(s.categoryCounts.duplicate_records > 0);
    assert.ok(s.categoryCounts.conflicting_attributes > 0);
  }

  const groceryResult = runReadinessChallengeSuite({ suiteId: 'synth_grocery_allergen' });
  assert.equal(groceryResult.isSynthetic, true);
  assert.ok(groceryResult.dataOriginLabel.toUpperCase().includes('SYNTHETIC'));
  assert.equal(
    groceryResult.truePositives +
      groceryResult.falsePositives +
      groceryResult.trueNegatives +
      groceryResult.falseNegatives,
    groceryResult.totalRecords
  );
  // Expect zero false positives on conflicting attribute collision traps
  assert.equal(groceryResult.falsePositives, 0);
  assert.equal(groceryResult.falseMatchRate, 0);
  // Expect at least 1 authentic missed match on zero-identifier edge stress case syn_g_07
  assert.ok(groceryResult.falseNegatives >= 1, 'Expected unidentifiable synthetic edge record to measure missed matches honestly');
  assert.ok(groceryResult.duplicateRecordsDetected >= 3, 'Expected structural duplicate detector to flag cross-file synthetic duplicates');
  assert.ok(groceryResult.collisionsDetected >= 4, 'Expected collision detector to flag conflicting synthetic variants/lots');
  assert.equal(groceryResult.categoryBreakdown.length, 4);

  const electronicsResult = runReadinessChallengeSuite({ suiteId: 'synth_electronics_battery' });
  assert.equal(electronicsResult.isSynthetic, true);
  assert.equal(electronicsResult.falsePositives, 0);
  assert.ok(electronicsResult.precision === 1);
  assert.ok(electronicsResult.recall > 0 && electronicsResult.recall < 1);
});

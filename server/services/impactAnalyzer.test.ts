import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildImpactGraph,
  computeImpactAnalytics,
  computeReadinessAssessment,
  evaluateTraceabilityStressTest,
  runHypotheticalSimulation,
} from './impactAnalyzer.ts';
import { evaluateProductMatch } from './matchingEngine.ts';
import type { ExtractedRecallData, ProductMatchCandidate } from '../types.ts';

const RECALL: ExtractedRecallData = {
  manufacturer: 'Verdant Valley Foods Inc.',
  brand: 'ABC Organics',
  productName: 'ABC Organic Almond Milk 1L',
  modelNumber: 'VV-ALM-1000',
  sku: 'SKU-ALM-104',
  barcodeOrGtin: '08901234560104',
  batchNumbers: ['LOT-2026-104', '104'],
  manufacturingDates: '2026-09-01',
  expirationDates: '2027-03-01',
  recallAnnouncementDate: '2026-11-18',
  recallReason: 'Allergen cross-contact',
  affectedRegions: ['West'],
  recallConditions: 'Batch 104',
  recommendedActions: ['Hold inventory'],
  packageSize: '1L',
  severity: 'critical',
  ambiguousFields: [],
  missingFields: [],
};

function makeMatches(): ProductMatchCandidate[] {
  const m1 = evaluateProductMatch({
    investigationId: 'inv-1',
    recall: RECALL,
    record: {
      id: 'inv-row-1',
      sourceType: 'inventory',
      sourceFile: 'inventory.csv',
      sourceRowRef: 'Row 2',
      productName: 'ABC Organic Almond Milk 1L',
      brand: 'ABC Organics',
      manufacturer: 'Verdant Valley Foods Inc.',
      sku: 'SKU-ALM-104',
      barcode: '08901234560104',
      modelNumber: 'VV-ALM-1000',
      batchNumber: 'LOT-2026-104',
      packageSize: '1L',
      warehouseName: 'Portland Cold Hub',
      supplierName: 'Cascade Natural Supply',
      quantity: 100,
      unitPrice: 5,
      groundTruthMatch: true,
    },
  });

  const m2 = evaluateProductMatch({
    investigationId: 'inv-1',
    recall: RECALL,
    record: {
      id: 'tx-row-1',
      sourceType: 'sales_transaction',
      sourceFile: 'sales.csv',
      sourceRowRef: 'Row 3',
      productName: 'ABC Almond Drink',
      packageSize: '1000ml',
      warehouseName: 'Seattle Metro DC',
      supplierName: 'Unspecified Supplier',
      quantity: 40,
      unitPrice: 6,
      transactionDate: '2026-11-10',
      groundTruthMatch: true,
    },
  });

  const m3 = evaluateProductMatch({
    investigationId: 'inv-1',
    recall: RECALL,
    record: {
      id: 'inv-oat',
      sourceType: 'inventory',
      sourceFile: 'inventory.csv',
      sourceRowRef: 'Row 4',
      productName: 'ABC Organic Oat Milk 1L',
      brand: 'ABC Organics',
      sku: 'SKU-OAT-999',
      barcode: '08901234560999',
      packageSize: '1L',
      batchNumber: 'LOT-2026-104',
      warehouseName: 'Portland Cold Hub',
      supplierName: 'Cascade Natural Supply',
      quantity: 300,
      unitPrice: 4,
      groundTruthMatch: false,
    },
  });

  return [m1, m2, m3];
}

test('impact analytics deduplicates records and separates confirmed vs unresolved impact', () => {
  const matches = makeMatches();
  // Push duplicate recordId to verify no double counting
  const withDup = [...matches, matches[0]];
  const analytics = computeImpactAnalytics(withDup);

  assert.equal(analytics.confirmed.inventoryUnits, 100);
  assert.equal(analytics.confirmed.financialExposure, 500);
  assert.equal(analytics.byWarehouse.length, 2);
});

test('impact graph creates real nodes and flags missing supplier link without fabricating links', () => {
  const matches = makeMatches();
  const graph = buildImpactGraph(RECALL, matches);
  assert.ok(graph.nodes.some((n) => n.type === 'manufacturer'));
  assert.ok(graph.nodes.some((n) => n.type === 'warehouse' && n.label === 'Portland Cold Hub'));
  assert.ok(graph.edges.some((e) => e.certainty === 'missing_link'));
  // Rejected oat milk should not appear in the active impact chain
  assert.equal(graph.nodes.some((n) => n.id === 'rec:inv-oat'), false);
});

test('hypothetical simulation does not mutate original matches and computes delta', () => {
  const matches = makeMatches();
  const sim = runHypotheticalSimulation(matches, {
    scenarioType: 'approve_uncertain_matches',
    parameterValue: 'all',
    label: 'Approve all unresolved records',
  });
  assert.ok(sim.after.confirmed.recordCount >= sim.before.confirmed.recordCount);
  assert.equal(matches[1].reviewerDecision, 'pending');
});

test('stress test and readiness assessment return bounded metrics', () => {
  const matches = makeMatches();
  const stress = evaluateTraceabilityStressTest(matches);
  assert.equal(stress.totalLabeled, 3);
  assert.equal(stress.falsePositives, 0);

  const readiness = computeReadinessAssessment(RECALL, matches);
  assert.ok(readiness.overallScore >= 0 && readiness.overallScore <= 100);
  assert.ok(readiness.disclaimer.includes('does not measure or certify physical product safety'));
});

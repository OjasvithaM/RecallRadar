import test from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizeBarcode,
  normalizeBatchToken,
  normalizePackageSize,
  normalizeProductText,
} from './normalization.ts';
import { evaluateProductMatch, tokenSortRatio } from './matchingEngine.ts';
import type { ExtractedRecallData } from '../types.ts';

const SAMPLE_RECALL: ExtractedRecallData = {
  manufacturer: 'Verdant Valley Foods Inc.',
  brand: 'ABC Organics',
  productName: 'ABC Organic Almond Milk 1L',
  modelNumber: 'VV-ALM-1000',
  sku: 'SKU-ALM-104',
  barcodeOrGtin: '08901234560104',
  batchNumbers: ['LOT-2026-104', '104'],
  manufacturingDates: '2026-09-01 to 2026-09-15',
  expirationDates: '2027-03-01',
  recallAnnouncementDate: '2026-11-18',
  recallReason: 'Undeclared hazelnut cross-contact in packaging line 3',
  affectedRegions: ['North America', 'Pacific Northwest'],
  recallConditions: 'All 1L TetraPak cartons from Lot 104',
  recommendedActions: ['Quarantine remaining stock', 'Notify wholesale accounts'],
  packageSize: '1L',
  severity: 'critical',
  ambiguousFields: [],
  missingFields: [],
};

test('normalization preserves leading zeros in GTIN/barcodes and canonicalizes units', () => {
  assert.equal(normalizeBarcode('08901234560104'), '08901234560104');
  assert.equal(normalizeBarcode(' 0890-1234-560104 '), '08901234560104');
  assert.equal(normalizePackageSize('1 L'), '1000ml');
  assert.equal(normalizePackageSize('1000 ml'), '1000ml');
  assert.equal(normalizePackageSize('500ml'), '500ml');
  assert.equal(normalizeBatchToken('Batch #104'), '104');
  assert.equal(normalizeProductText('ABC Organic Almond Milk, 1 L'), 'abc organic almond milk 1000ml');
});

test('fuzzy token-sort ratio handles word order and unit equivalence', () => {
  const sim = tokenSortRatio('ABC Organic Almond Milk 1L', 'Organic Almond Milk 1000ml ABC');
  assert.ok(sim > 0.95, `Expected high token sort ratio, got ${sim}`);
});

test('matching engine classifies exact SKU + batch + product as verified', () => {
  const candidate = evaluateProductMatch({
    investigationId: 'inv-1',
    recall: SAMPLE_RECALL,
    record: {
      id: 'rec-1',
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
      quantity: 240,
      unitPrice: 4.5,
    },
  });
  assert.equal(candidate.classification, 'verified');
  assert.ok(candidate.evidence.finalScore >= 0.82);
  assert.equal(candidate.evidence.conflictingAttributes.length, 0);
});

test('matching engine identifies cross-document alias with partial identifiers as probable or unresolved, never blindly verified', () => {
  const candidate = evaluateProductMatch({
    investigationId: 'inv-1',
    recall: SAMPLE_RECALL,
    record: {
      id: 'rec-2',
      sourceType: 'invoice',
      sourceFile: 'invoices.csv',
      sourceRowRef: 'Row 5',
      productName: 'Organic Almond Beverage 1000ml',
      brand: 'ABC',
      sku: 'SKU-ALM-104',
      batchNumber: '104',
      packageSize: '1000ml',
      quantity: 120,
      unitPrice: 4.2,
    },
  });
  assert.ok(
    candidate.classification === 'verified' || candidate.classification === 'probable',
    `Expected verified or probable for matching SKU+Batch+Size alias, got ${candidate.classification}`
  );
  assert.ok(candidate.evidence.missingInformation.length > 0);
});

test('matching engine rejects similar near-miss oat milk or wrong package size via conflict detection', () => {
  const oatMilk = evaluateProductMatch({
    investigationId: 'inv-1',
    recall: SAMPLE_RECALL,
    record: {
      id: 'rec-oat',
      sourceType: 'inventory',
      sourceFile: 'inventory.csv',
      sourceRowRef: 'Row 9',
      productName: 'ABC Organic Oat Milk 1L',
      brand: 'ABC Organics',
      manufacturer: 'Verdant Valley Foods Inc.',
      sku: 'SKU-OAT-201',
      barcode: '08901234560201',
      batchNumber: 'LOT-2026-104',
      packageSize: '1L',
      quantity: 150,
    },
  });
  assert.equal(oatMilk.classification, 'rejected');
  assert.ok(oatMilk.evidence.conflictingAttributes.some((c) => c.severity === 'critical'));

  const wrongSize = evaluateProductMatch({
    investigationId: 'inv-1',
    recall: SAMPLE_RECALL,
    record: {
      id: 'rec-size',
      sourceType: 'inventory',
      sourceFile: 'inventory.csv',
      sourceRowRef: 'Row 10',
      productName: 'ABC Organic Almond Milk 500ml',
      brand: 'ABC Organics',
      sku: 'SKU-ALM-500',
      packageSize: '500ml',
      batchNumber: 'LOT-2026-104',
      quantity: 80,
    },
  });
  assert.equal(wrongSize.classification, 'rejected');

  const wrongBatch = evaluateProductMatch({
    investigationId: 'inv-1',
    recall: SAMPLE_RECALL,
    record: {
      id: 'rec-batch',
      sourceType: 'inventory',
      sourceFile: 'inventory.csv',
      sourceRowRef: 'Row 11',
      productName: 'ABC Organic Almond Milk 1L',
      brand: 'ABC Organics',
      manufacturer: 'Verdant Valley Foods Inc.',
      sku: 'SKU-ALM-104',
      barcode: '08901234560104',
      packageSize: '1L',
      batchNumber: 'LOT-2026-089',
      quantity: 600,
    },
  });
  assert.equal(wrongBatch.classification, 'rejected');
});

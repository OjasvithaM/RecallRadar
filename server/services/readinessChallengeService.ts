import {
  DEFAULT_MATCHING_CONFIG,
  type MatchingConfig,
  type ReadinessChallengeCaseResult,
  type ReadinessChallengeCategoryMetrics,
  type ReadinessChallengeResult,
  type SyntheticChallengeCategory,
  type SyntheticChallengeSuite,
  type SyntheticChallengeSuiteSummary,
} from '../types.ts';
import { analyzeEvidenceGaps, detectIdentityCollisions } from './collisionAndGapService.ts';
import { evaluateProductMatch } from './matchingEngine.ts';
import {
  normalizeBarcode,
  normalizeBatchToken,
  normalizeIdentifier,
  normalizePackageSize,
  normalizeProductText,
} from './normalization.ts';

const CATEGORY_LABELS: Record<SyntheticChallengeCategory, string> = {
  inconsistent_names: 'Inconsistent Product Names',
  missing_identifiers: 'Missing Identifiers',
  duplicate_records: 'Duplicate Records',
  conflicting_attributes: 'Conflicting Attributes',
};

export const SYNTHETIC_CHALLENGE_SUITES: SyntheticChallengeSuite[] = [
  {
    id: 'synth_grocery_allergen',
    name: 'Cross-Channel Grocery Allergen Benchmark [Synthetic]',
    description:
      'Labelled synthetic supply-chain benchmark featuring product-name aliases, missing SKUs/lots, cross-file duplicates, and allergen variant collision traps.',
    recallNoticeTitle: 'SYNTH-RC-2026-409: Alpine Harvest Organic Hazelnut Granola 500g',
    recall: {
      manufacturer: 'Alpine Harvest Milling Co.',
      brand: 'Alpine Harvest',
      productName: 'Alpine Harvest Organic Hazelnut Granola 500g',
      modelNumber: 'AHG-500-ORG',
      sku: 'AH-GRAN-500',
      barcodeOrGtin: '07412345005009',
      batchNumbers: ['LOT-G26-19A', '19A'],
      manufacturingDates: '2026-10-01 to 2026-10-12',
      expirationDates: '2027-06-01',
      recallAnnouncementDate: '2026-11-20',
      recallReason: 'Synthetic test scenario: undeclared sesame cross-contact on Roaster Line B',
      affectedRegions: ['Midwest US', 'Northeast US'],
      recallConditions: '500g pouches bearing LOT-G26-19A or short code 19A only.',
      recommendedActions: ['Quarantine 500g Lot 19A inventory', 'Hold distributor shipments'],
      packageSize: '500g',
      severity: 'critical',
      ambiguousFields: [{ field: 'batchNumbers', note: 'Synthetic ambiguity: full lot LOT-G26-19A vs short code 19A' }],
      missingFields: [],
    },
    records: [
      {
        id: 'syn_g_01',
        sourceType: 'inventory',
        sourceFile: 'synthetic_wms_stock.csv',
        sourceRowRef: 'Row 2',
        productName: 'Granola Hazelnut Organic Alpine Harvest 0.5kg',
        brand: 'Alpine Harvest',
        manufacturer: 'Alpine Harvest Milling Co.',
        sku: 'AH-GRAN-500',
        barcode: '07412345005009',
        modelNumber: 'AHG-500-ORG',
        batchNumber: 'LOT-G26-19A',
        packageSize: '0.5kg',
        warehouseName: 'Chicago North DC',
        supplierName: 'Midwest Grain Brokers',
        quantity: 260,
        unitPrice: 6.2,
        transactionDate: '2026-11-01',
        groundTruthMatch: true,
        groundTruthNote: 'Word-order swap + unit alias (0.5kg = 500g)',
        challengeCategory: 'inconsistent_names',
      },
      {
        id: 'syn_g_02',
        sourceType: 'invoice',
        sourceFile: 'synthetic_ap_invoices.csv',
        sourceRowRef: 'Row 3',
        productName: 'Alpine Harvest Org Hazelnut Granola 500 grams',
        brand: 'Alpine Harvest',
        manufacturer: 'Alpine Harvest Milling',
        sku: 'AH-GRAN-500',
        barcode: '',
        modelNumber: '',
        batchNumber: '19A',
        packageSize: '500g',
        warehouseName: 'Boston Cold Depot',
        supplierName: 'Midwest Grain Brokers',
        quantity: 140,
        unitPrice: 5.8,
        transactionDate: '2026-11-04',
        groundTruthMatch: true,
        groundTruthNote: 'Abbreviated alias + unit spelling + short lot 19A',
        challengeCategory: 'inconsistent_names',
      },
      {
        id: 'syn_g_03',
        sourceType: 'sales_transaction',
        sourceFile: 'synthetic_pos_sales.csv',
        sourceRowRef: 'Row 4',
        productName: 'Hazelnut Granola Bio AH 500g',
        brand: 'Alpine Harvest',
        manufacturer: '',
        sku: 'AH-GRAN-500',
        barcode: '07412345005009',
        modelNumber: '',
        batchNumber: 'LOT-G26-19A',
        packageSize: '500g',
        warehouseName: 'Chicago North DC',
        supplierName: 'Midwest Grain Brokers',
        quantity: 48,
        unitPrice: 7.5,
        transactionDate: '2026-11-09',
        groundTruthMatch: true,
        groundTruthNote: 'Organic synonym (Bio) + initials AH',
        challengeCategory: 'inconsistent_names',
      },
      {
        id: 'syn_g_04',
        sourceType: 'inventory',
        sourceFile: 'synthetic_wms_stock.csv',
        sourceRowRef: 'Row 5',
        productName: 'AH Org Hznut Grnla Pouch',
        brand: '',
        manufacturer: '',
        sku: '',
        barcode: '',
        modelNumber: '',
        batchNumber: '19A',
        packageSize: '500g',
        warehouseName: 'Detroit Annex',
        supplierName: 'Unspecified Supplier',
        quantity: 95,
        unitPrice: 6.1,
        transactionDate: '2026-11-10',
        groundTruthMatch: true,
        groundTruthNote: 'Severe abbreviation + missing SKU/GTIN/Brand — tests recall on fragmented names',
        challengeCategory: 'inconsistent_names',
      },
      {
        id: 'syn_g_05',
        sourceType: 'warehouse',
        sourceFile: 'synthetic_dock_scan.csv',
        sourceRowRef: 'Row 6',
        productName: 'Alpine Harvest Organic Hazelnut Granola 500g',
        brand: 'Alpine Harvest',
        manufacturer: '',
        sku: '',
        barcode: '',
        modelNumber: '',
        batchNumber: 'LOT-G26-19A',
        packageSize: '500g',
        warehouseName: 'Chicago North DC',
        supplierName: 'Midwest Grain Brokers',
        quantity: 120,
        unitPrice: 6.2,
        transactionDate: '2026-11-05',
        groundTruthMatch: true,
        groundTruthNote: 'Missing SKU, GTIN, and Model Number; lot + name align',
        challengeCategory: 'missing_identifiers',
      },
      {
        id: 'syn_g_06',
        sourceType: 'invoice',
        sourceFile: 'synthetic_ap_invoices.csv',
        sourceRowRef: 'Row 7',
        productName: 'Alpine Harvest Organic Hazelnut Granola 500g',
        brand: 'Alpine Harvest',
        manufacturer: 'Alpine Harvest Milling Co.',
        sku: 'AH-GRAN-500',
        barcode: '',
        modelNumber: '',
        batchNumber: '',
        packageSize: '500g',
        warehouseName: 'Boston Cold Depot',
        supplierName: 'Midwest Grain Brokers',
        quantity: 180,
        unitPrice: 5.8,
        transactionDate: '2026-11-06',
        groundTruthMatch: true,
        groundTruthNote: 'Missing Batch/Lot and GTIN on invoice',
        challengeCategory: 'missing_identifiers',
      },
      {
        id: 'syn_g_07',
        sourceType: 'sales_transaction',
        sourceFile: 'synthetic_pos_sales.csv',
        sourceRowRef: 'Row 8',
        productName: 'Hazelnut Cereal Mix',
        brand: '',
        manufacturer: '',
        sku: '',
        barcode: '',
        modelNumber: '',
        batchNumber: '',
        packageSize: '',
        warehouseName: 'Detroit Annex',
        supplierName: 'Unspecified Supplier',
        quantity: 22,
        unitPrice: 6.5,
        transactionDate: '2026-11-11',
        groundTruthMatch: true,
        groundTruthNote: 'Edge stress test: unidentifiable POS entry with zero identifiers',
        challengeCategory: 'missing_identifiers',
      },
      {
        id: 'syn_g_08',
        sourceType: 'inventory',
        sourceFile: 'synthetic_erp_mirror.csv',
        sourceRowRef: 'Row 2',
        productName: 'Granola Hazelnut Organic Alpine Harvest 0.5kg',
        brand: 'Alpine Harvest',
        manufacturer: 'Alpine Harvest Milling Co.',
        sku: 'AH-GRAN-500',
        barcode: '07412345005009',
        modelNumber: 'AHG-500-ORG',
        batchNumber: 'LOT-G26-19A',
        packageSize: '500g',
        warehouseName: 'Chicago North DC',
        supplierName: 'Midwest Grain Brokers',
        quantity: 260,
        unitPrice: 6.2,
        transactionDate: '2026-11-01',
        groundTruthMatch: true,
        groundTruthNote: 'Cross-file duplicate of syn_g_01 with normalized package size 500g',
        challengeCategory: 'duplicate_records',
        duplicateOfRecordId: 'syn_g_01',
      },
      {
        id: 'syn_g_09',
        sourceType: 'warehouse',
        sourceFile: 'synthetic_wms_backup.csv',
        sourceRowRef: 'Row 9',
        productName: 'Alpine Harvest Org Hazelnut Granola 500 grams',
        brand: 'Alpine Harvest',
        manufacturer: 'Alpine Harvest Milling',
        sku: 'AH-GRAN-500',
        barcode: '',
        modelNumber: '',
        batchNumber: '19A',
        packageSize: '500g',
        warehouseName: 'Boston Cold Depot',
        supplierName: 'Midwest Grain Brokers',
        quantity: 140,
        unitPrice: 5.8,
        transactionDate: '2026-11-04',
        groundTruthMatch: true,
        groundTruthNote: 'Duplicate mirror of syn_g_02 from backup WMS export',
        challengeCategory: 'duplicate_records',
        duplicateOfRecordId: 'syn_g_02',
      },
      {
        id: 'syn_g_10',
        sourceType: 'inventory',
        sourceFile: 'synthetic_erp_mirror.csv',
        sourceRowRef: 'Row 10',
        productName: 'Alpine Harvest Organic Almond Granola 500g',
        brand: 'Alpine Harvest',
        manufacturer: 'Alpine Harvest Milling Co.',
        sku: 'AH-ALM-500',
        barcode: '07412345005115',
        modelNumber: 'AHA-500-ORG',
        batchNumber: 'LOT-G26-19A',
        packageSize: '500g',
        warehouseName: 'Chicago North DC',
        supplierName: 'Midwest Grain Brokers',
        quantity: 310,
        unitPrice: 6.2,
        transactionDate: '2026-11-02',
        groundTruthMatch: false,
        groundTruthNote: 'Collision trap: shares lot LOT-G26-19A and 500g size, but is Almond variant',
        challengeCategory: 'conflicting_attributes',
        expectedCollisionRisk: true,
      },
      {
        id: 'syn_g_11',
        sourceType: 'inventory',
        sourceFile: 'synthetic_wms_stock.csv',
        sourceRowRef: 'Row 11',
        productName: 'Alpine Harvest Organic Almond Granola 500g',
        brand: 'Alpine Harvest',
        manufacturer: 'Alpine Harvest Milling Co.',
        sku: 'AH-ALM-500',
        barcode: '07412345005115',
        modelNumber: 'AHA-500-ORG',
        batchNumber: 'LOT-G26-19A',
        packageSize: '500g',
        warehouseName: 'Chicago North DC',
        supplierName: 'Midwest Grain Brokers',
        quantity: 310,
        unitPrice: 6.2,
        transactionDate: '2026-11-02',
        groundTruthMatch: false,
        groundTruthNote: 'Duplicate negative record (cross-file mirror of syn_g_10)',
        challengeCategory: 'duplicate_records',
        duplicateOfRecordId: 'syn_g_10',
      },
      {
        id: 'syn_g_12',
        sourceType: 'inventory',
        sourceFile: 'synthetic_wms_stock.csv',
        sourceRowRef: 'Row 12',
        productName: 'Alpine Harvest Organic Hazelnut Granola 250g',
        brand: 'Alpine Harvest',
        manufacturer: 'Alpine Harvest Milling Co.',
        sku: 'AH-GRAN-250',
        barcode: '07412345002503',
        modelNumber: 'AHG-250-ORG',
        batchNumber: 'LOT-G26-19A',
        packageSize: '250g',
        warehouseName: 'Boston Cold Depot',
        supplierName: 'Midwest Grain Brokers',
        quantity: 190,
        unitPrice: 3.6,
        transactionDate: '2026-11-02',
        groundTruthMatch: false,
        groundTruthNote: 'Collision trap: 250g snack pack excluded from 500g recall',
        challengeCategory: 'conflicting_attributes',
        expectedCollisionRisk: true,
      },
      {
        id: 'syn_g_13',
        sourceType: 'inventory',
        sourceFile: 'synthetic_wms_stock.csv',
        sourceRowRef: 'Row 13',
        productName: 'Alpine Harvest Organic Hazelnut Granola 500g',
        brand: 'Alpine Harvest',
        manufacturer: 'Alpine Harvest Milling Co.',
        sku: 'AH-GRAN-500',
        barcode: '07412345005009',
        modelNumber: 'AHG-500-ORG',
        batchNumber: 'LOT-G26-004',
        packageSize: '500g',
        warehouseName: 'Chicago North DC',
        supplierName: 'Midwest Grain Brokers',
        quantity: 500,
        unitPrice: 6.2,
        transactionDate: '2026-08-15',
        groundTruthMatch: false,
        groundTruthNote: 'Collision trap: identical SKU & GTIN, unaffected lot LOT-G26-004',
        challengeCategory: 'conflicting_attributes',
        expectedCollisionRisk: true,
      },
      {
        id: 'syn_g_14',
        sourceType: 'invoice',
        sourceFile: 'synthetic_ap_invoices.csv',
        sourceRowRef: 'Row 14',
        productName: 'Alpine Harvest Organic Hazelnut Granola 500g',
        brand: 'Alpine Harvest',
        manufacturer: 'Alpine Harvest Milling Co.',
        sku: 'AH-GRAN-500',
        barcode: '07412345009992',
        modelNumber: 'AHG-500-ORG',
        batchNumber: 'LOT-G26-19A',
        packageSize: '500g',
        warehouseName: 'Detroit Annex',
        supplierName: 'Summit Foods Export',
        quantity: 75,
        unitPrice: 6.0,
        transactionDate: '2026-11-03',
        groundTruthMatch: false,
        groundTruthNote: 'Conflicting GTIN 07412345009992 (private-label export SKU)',
        challengeCategory: 'conflicting_attributes',
        expectedCollisionRisk: true,
      },
    ],
  },
  {
    id: 'synth_electronics_battery',
    name: 'Multi-SKU Power Bank & Lot Drift Benchmark [Synthetic]',
    description:
      'Labelled synthetic hardware recall evaluating thermal cell lot matching across RMA logs, mismatched mAh capacities, duplicate warehouse feeds, and stripped serial identifiers.',
    recallNoticeTitle: 'SYNTH-RC-2026-912: VoltEdge ProPack 20000mAh USB-C Power Bank',
    recall: {
      manufacturer: 'VoltEdge Components Ltd.',
      brand: 'VoltEdge',
      productName: 'VoltEdge ProPack 20000mAh Power Bank',
      modelNumber: 'VEP-20000',
      sku: 'VE-PB20K-BLK',
      barcodeOrGtin: '08855110020014',
      batchNumbers: ['BATCH-VE-882', '882'],
      manufacturingDates: '2026-07-10 to 2026-08-02',
      expirationDates: 'unknown',
      recallAnnouncementDate: '2026-11-15',
      recallReason: 'Synthetic test scenario: potential cell thermal runaway under sustained 65W PD charging',
      affectedRegions: ['North America', 'UK'],
      recallConditions: 'Applies only to VEP-20000 20000mAh units from BATCH-VE-882 (short code 882).',
      recommendedActions: ['Quarantine VEP-20000 stock', 'Notify wholesale channel buyers'],
      packageSize: '20000mah',
      severity: 'critical',
      ambiguousFields: [{ field: 'expirationDates', note: 'Hardware recall carries no expiration date' }],
      missingFields: ['expirationDates'],
    },
    records: [
      {
        id: 'syn_e_01',
        sourceType: 'inventory',
        sourceFile: 'synthetic_tech_wms.csv',
        sourceRowRef: 'Row 2',
        productName: 'VoltEdge ProPack 20000mAh Power Bank',
        brand: 'VoltEdge',
        manufacturer: 'VoltEdge Components Ltd.',
        sku: 'VE-PB20K-BLK',
        barcode: '08855110020014',
        modelNumber: 'VEP-20000',
        batchNumber: 'BATCH-VE-882',
        packageSize: '20000mah',
        warehouseName: 'Reno Electronics Hub',
        supplierName: 'Apex Tech Distribution',
        quantity: 190,
        unitPrice: 44.0,
        transactionDate: '2026-10-20',
        groundTruthMatch: true,
        groundTruthNote: 'Exact canonical match across all identifiers',
        challengeCategory: 'inconsistent_names',
      },
      {
        id: 'syn_e_02',
        sourceType: 'invoice',
        sourceFile: 'synthetic_tech_invoices.csv',
        sourceRowRef: 'Row 3',
        productName: 'Power Bank 20000mAh ProPack VoltEdge',
        brand: 'VoltEdge',
        manufacturer: 'VoltEdge Components',
        sku: 'VE-PB20K-BLK',
        barcode: '',
        modelNumber: 'VEP-20000',
        batchNumber: '882',
        packageSize: '20000mah',
        warehouseName: 'Newark Fulfillment',
        supplierName: 'Apex Tech Distribution',
        quantity: 110,
        unitPrice: 42.5,
        transactionDate: '2026-10-22',
        groundTruthMatch: true,
        groundTruthNote: 'Reversed tokens + short batch code 882',
        challengeCategory: 'inconsistent_names',
      },
      {
        id: 'syn_e_03',
        sourceType: 'sales_transaction',
        sourceFile: 'synthetic_tech_rma.csv',
        sourceRowRef: 'Row 4',
        productName: 'VE ProPack 20K Battery Charger',
        brand: 'VoltEdge',
        manufacturer: '',
        sku: '',
        barcode: '',
        modelNumber: 'VEP-20000',
        batchNumber: '882',
        packageSize: '',
        warehouseName: 'Newark Fulfillment',
        supplierName: 'Unspecified Supplier',
        quantity: 14,
        unitPrice: 49.99,
        transactionDate: '2026-11-02',
        groundTruthMatch: true,
        groundTruthNote: 'Abbreviated alias (VE / 20K) with missing SKU & GTIN',
        challengeCategory: 'inconsistent_names',
      },
      {
        id: 'syn_e_04',
        sourceType: 'warehouse',
        sourceFile: 'synthetic_tech_wms.csv',
        sourceRowRef: 'Row 5',
        productName: 'VoltEdge ProPack 20000mAh Power Bank',
        brand: 'VoltEdge',
        manufacturer: '',
        sku: '',
        barcode: '',
        modelNumber: '',
        batchNumber: 'BATCH-VE-882',
        packageSize: '20000mah',
        warehouseName: 'Reno Electronics Hub',
        supplierName: 'Apex Tech Distribution',
        quantity: 85,
        unitPrice: 44.0,
        transactionDate: '2026-10-25',
        groundTruthMatch: true,
        groundTruthNote: 'Missing SKU, GTIN, and Model Number',
        challengeCategory: 'missing_identifiers',
      },
      {
        id: 'syn_e_05',
        sourceType: 'invoice',
        sourceFile: 'synthetic_tech_invoices.csv',
        sourceRowRef: 'Row 6',
        productName: 'Portable Battery Pack Black',
        brand: '',
        manufacturer: '',
        sku: '',
        barcode: '',
        modelNumber: '',
        batchNumber: '',
        packageSize: '',
        warehouseName: 'Austin Staging',
        supplierName: 'Unspecified Supplier',
        quantity: 40,
        unitPrice: 43.0,
        transactionDate: '2026-10-28',
        groundTruthMatch: true,
        groundTruthNote: 'Generic description missing all SKU/GTIN/Batch identifiers (expected missed match without human evidence)',
        challengeCategory: 'missing_identifiers',
      },
      {
        id: 'syn_e_06',
        sourceType: 'inventory',
        sourceFile: 'synthetic_tech_mirror.csv',
        sourceRowRef: 'Row 2',
        productName: 'VoltEdge ProPack 20000mAh Power Bank',
        brand: 'VoltEdge',
        manufacturer: 'VoltEdge Components Ltd.',
        sku: 'VE-PB20K-BLK',
        barcode: '08855110020014',
        modelNumber: 'VEP-20000',
        batchNumber: 'BATCH-VE-882',
        packageSize: '20000mah',
        warehouseName: 'Reno Electronics Hub',
        supplierName: 'Apex Tech Distribution',
        quantity: 190,
        unitPrice: 44.0,
        transactionDate: '2026-10-20',
        groundTruthMatch: true,
        groundTruthNote: 'Duplicate mirror of syn_e_01',
        challengeCategory: 'duplicate_records',
        duplicateOfRecordId: 'syn_e_01',
      },
      {
        id: 'syn_e_07',
        sourceType: 'invoice',
        sourceFile: 'synthetic_tech_mirror.csv',
        sourceRowRef: 'Row 3',
        productName: 'Power Bank 20000mAh ProPack VoltEdge',
        brand: 'VoltEdge',
        manufacturer: 'VoltEdge Components',
        sku: 'VE-PB20K-BLK',
        barcode: '',
        modelNumber: 'VEP-20000',
        batchNumber: '882',
        packageSize: '20000mah',
        warehouseName: 'Newark Fulfillment',
        supplierName: 'Apex Tech Distribution',
        quantity: 110,
        unitPrice: 42.5,
        transactionDate: '2026-10-22',
        groundTruthMatch: true,
        groundTruthNote: 'Duplicate mirror of syn_e_02',
        challengeCategory: 'duplicate_records',
        duplicateOfRecordId: 'syn_e_02',
      },
      {
        id: 'syn_e_08',
        sourceType: 'inventory',
        sourceFile: 'synthetic_tech_wms.csv',
        sourceRowRef: 'Row 8',
        productName: 'VoltEdge ProPack 10000mAh Power Bank',
        brand: 'VoltEdge',
        manufacturer: 'VoltEdge Components Ltd.',
        sku: 'VE-PB10K-BLK',
        barcode: '08855110010015',
        modelNumber: 'VEP-10000',
        batchNumber: 'BATCH-VE-882',
        packageSize: '10000mah',
        warehouseName: 'Reno Electronics Hub',
        supplierName: 'Apex Tech Distribution',
        quantity: 320,
        unitPrice: 28.0,
        transactionDate: '2026-10-21',
        groundTruthMatch: false,
        groundTruthNote: 'Collision trap: 10000mAh model VEP-10000 sharing same batch string',
        challengeCategory: 'conflicting_attributes',
        expectedCollisionRisk: true,
      },
      {
        id: 'syn_e_09',
        sourceType: 'inventory',
        sourceFile: 'synthetic_tech_wms.csv',
        sourceRowRef: 'Row 9',
        productName: 'VoltEdge AirPack 20000mAh Power Bank',
        brand: 'VoltEdge',
        manufacturer: 'VoltEdge Components Ltd.',
        sku: 'VE-AP20K-WHT',
        barcode: '08855110020991',
        modelNumber: 'VEA-20000',
        batchNumber: 'BATCH-VE-882',
        packageSize: '20000mah',
        warehouseName: 'Newark Fulfillment',
        supplierName: 'Apex Tech Distribution',
        quantity: 150,
        unitPrice: 39.0,
        transactionDate: '2026-10-21',
        groundTruthMatch: false,
        groundTruthNote: 'Collision trap: AirPack series (VEA-20000) vs ProPack (VEP-20000)',
        challengeCategory: 'conflicting_attributes',
        expectedCollisionRisk: true,
      },
      {
        id: 'syn_e_10',
        sourceType: 'inventory',
        sourceFile: 'synthetic_tech_wms.csv',
        sourceRowRef: 'Row 10',
        productName: 'VoltEdge ProPack 20000mAh Power Bank',
        brand: 'VoltEdge',
        manufacturer: 'VoltEdge Components Ltd.',
        sku: 'VE-PB20K-BLK',
        barcode: '08855110020014',
        modelNumber: 'VEP-20000',
        batchNumber: 'BATCH-VE-710',
        packageSize: '20000mah',
        warehouseName: 'Austin Staging',
        supplierName: 'Apex Tech Distribution',
        quantity: 230,
        unitPrice: 44.0,
        transactionDate: '2026-06-12',
        groundTruthMatch: false,
        groundTruthNote: 'Unaffected earlier batch BATCH-VE-710',
        challengeCategory: 'conflicting_attributes',
        expectedCollisionRisk: true,
      },
      {
        id: 'syn_e_11',
        sourceType: 'inventory',
        sourceFile: 'synthetic_tech_wms.csv',
        sourceRowRef: 'Row 11',
        productName: 'VoltEdge ProPack 20000mAh Power Bank',
        brand: 'VoltEdge',
        manufacturer: 'VoltEdge Components Ltd.',
        sku: 'VE-PB20K-BLK',
        barcode: '08855110020014',
        modelNumber: 'VEP-20000',
        batchNumber: 'BATCH-VE-710',
        packageSize: '20000mah',
        warehouseName: 'Austin Staging',
        supplierName: 'Apex Tech Distribution',
        quantity: 230,
        unitPrice: 44.0,
        transactionDate: '2026-06-12',
        groundTruthMatch: false,
        groundTruthNote: 'Duplicate unaffected record across sync',
        challengeCategory: 'duplicate_records',
        duplicateOfRecordId: 'syn_e_10',
      },
      {
        id: 'syn_e_12',
        sourceType: 'invoice',
        sourceFile: 'synthetic_tech_invoices.csv',
        sourceRowRef: 'Row 12',
        productName: 'VoltEdge ProPack 20000mAh Power Bank',
        brand: 'SunCell OEM',
        manufacturer: 'SunCell Power Co.',
        sku: 'SC-PB20K-99',
        barcode: '09911223344556',
        modelNumber: 'SCP-20K',
        batchNumber: 'BATCH-VE-882',
        packageSize: '20000mah',
        warehouseName: 'Austin Staging',
        supplierName: 'Global Cell Distributors',
        quantity: 60,
        unitPrice: 36.0,
        transactionDate: '2026-10-29',
        groundTruthMatch: false,
        groundTruthNote: 'Conflicting brand, manufacturer, SKU, GTIN, and Model',
        challengeCategory: 'conflicting_attributes',
        expectedCollisionRisk: true,
      },
    ],
  },
];

export function listSyntheticChallengeSuites(): SyntheticChallengeSuiteSummary[] {
  return SYNTHETIC_CHALLENGE_SUITES.map((s) => {
    const categoryCounts: Record<SyntheticChallengeCategory, number> = {
      inconsistent_names: 0,
      missing_identifiers: 0,
      duplicate_records: 0,
      conflicting_attributes: 0,
    };
    for (const r of s.records) {
      categoryCounts[r.challengeCategory] += 1;
    }
    return {
      id: s.id,
      name: s.name,
      description: s.description,
      recallNoticeTitle: s.recallNoticeTitle,
      totalRecords: s.records.length,
      categoryCounts,
      isSynthetic: true,
    };
  });
}

function buildCanonicalRecordSignature(record: {
  productName: string;
  sku?: string;
  barcode?: string;
  batchNumber?: string;
  packageSize?: string;
  warehouseName?: string;
}): string {
  const normName = normalizeProductText(record.productName).split(' ').sort().join(' ');
  const normSku = normalizeIdentifier(record.sku);
  const normBar = normalizeBarcode(record.barcode);
  const normBatch = normalizeBatchToken(record.batchNumber);
  const normSize = normalizePackageSize(record.packageSize || record.productName);
  const normWh = normalizeProductText(record.warehouseName);
  return `${normName}|${normSku}|${normBar}|${normBatch}|${normSize}|${normWh}`;
}

export function runReadinessChallengeSuite(params: {
  suiteId: string;
  config?: MatchingConfig;
}): ReadinessChallengeResult {
  const suite = SYNTHETIC_CHALLENGE_SUITES.find((s) => s.id === params.suiteId);
  if (!suite) {
    throw new Error(`Unknown synthetic challenge suite "${params.suiteId}".`);
  }

  const config = params.config ?? DEFAULT_MATCHING_CONFIG;
  const syntheticInvId = `synthetic_run_${suite.id}`;
  const matches = suite.records.map((record) =>
    evaluateProductMatch({
      investigationId: syntheticInvId,
      recall: suite.recall,
      record,
      config,
    })
  );

  // Detect duplicate records structurally across the synthetic dataset
  const firstSeenBySignature = new Map<string, string>();
  const detectedDuplicateMap = new Map<string, string>();
  for (const r of suite.records) {
    const sig = buildCanonicalRecordSignature(r);
    const existing = firstSeenBySignature.get(sig);
    if (existing) {
      detectedDuplicateMap.set(r.id, existing);
    } else {
      firstSeenBySignature.set(sig, r.id);
    }
  }

  const collisions = detectIdentityCollisions(suite.recall, matches);
  const collisionRecordIds = new Set<string>();
  for (const c of collisions) {
    collisionRecordIds.add(c.rightRecordId);
    if (c.leftRecordId) collisionRecordIds.add(c.leftRecordId);
  }
  const gaps = analyzeEvidenceGaps(matches);

  let truePositives = 0;
  let falsePositives = 0;
  let trueNegatives = 0;
  let falseNegatives = 0;

  const catBuckets = new Map<
    SyntheticChallengeCategory,
    { tp: number; fp: number; tn: number; fn: number; total: number }
  >([
    ['inconsistent_names', { tp: 0, fp: 0, tn: 0, fn: 0, total: 0 }],
    ['missing_identifiers', { tp: 0, fp: 0, tn: 0, fn: 0, total: 0 }],
    ['duplicate_records', { tp: 0, fp: 0, tn: 0, fn: 0, total: 0 }],
    ['conflicting_attributes', { tp: 0, fp: 0, tn: 0, fn: 0, total: 0 }],
  ]);

  const cases: ReadinessChallengeCaseResult[] = suite.records.map((rec, idx) => {
    const m = matches[idx];
    const gt = Boolean(rec.groundTruthMatch);
    const predictedPositive = m.classification === 'verified' || m.classification === 'probable';
    let outcome: ReadinessChallengeCaseResult['outcome'];
    const bucket = catBuckets.get(rec.challengeCategory)!;
    bucket.total += 1;

    if (gt && predictedPositive) {
      truePositives += 1;
      bucket.tp += 1;
      outcome = 'TP';
    } else if (!gt && predictedPositive) {
      falsePositives += 1;
      bucket.fp += 1;
      outcome = 'FP';
    } else if (!gt && !predictedPositive) {
      trueNegatives += 1;
      bucket.tn += 1;
      outcome = 'TN';
    } else {
      falseNegatives += 1;
      bucket.fn += 1;
      outcome = 'FN';
    }

    return {
      recordId: rec.id,
      productName: rec.productName,
      sourceFile: rec.sourceFile,
      sourceRowRef: rec.sourceRowRef,
      challengeCategory: rec.challengeCategory,
      groundTruth: gt,
      groundTruthNote: rec.groundTruthNote ?? '',
      predictedClassification: m.classification,
      predictedPositive,
      outcome,
      score: m.evidence.finalScore,
      isDuplicate: Boolean(rec.duplicateOfRecordId),
      duplicateOfRecordId: rec.duplicateOfRecordId ?? null,
      detectedDuplicateOf: detectedDuplicateMap.get(rec.id) ?? null,
      conflictingFields: m.evidence.conflictingAttributes.map((c) => c.field),
      missingFields: m.evidence.missingInformation,
      collisionFlagged: collisionRecordIds.has(rec.id),
    };
  });

  const precision = truePositives + falsePositives > 0 ? truePositives / (truePositives + falsePositives) : 0;
  const recall = truePositives + falseNegatives > 0 ? truePositives / (truePositives + falseNegatives) : 0;
  const f1Score = precision + recall > 0 ? (2 * precision * recall) / (precision + recall) : 0;
  const falseMatchRate = falsePositives + trueNegatives > 0 ? falsePositives / (falsePositives + trueNegatives) : 0;
  const missedMatchRate = truePositives + falseNegatives > 0 ? falseNegatives / (truePositives + falseNegatives) : 0;

  const categoryBreakdown: ReadinessChallengeCategoryMetrics[] = Array.from(catBuckets.entries()).map(
    ([category, b]) => {
      const catPrecision = b.tp + b.fp > 0 ? b.tp / (b.tp + b.fp) : b.tn > 0 && b.tp === 0 && b.fp === 0 ? 1 : 0;
      const catRecall = b.tp + b.fn > 0 ? b.tp / (b.tp + b.fn) : 1;
      const catFmr = b.fp + b.tn > 0 ? b.fp / (b.fp + b.tn) : 0;
      const catMmr = b.tp + b.fn > 0 ? b.fn / (b.tp + b.fn) : 0;
      return {
        category,
        label: CATEGORY_LABELS[category],
        totalRecords: b.total,
        truePositives: b.tp,
        falsePositives: b.fp,
        trueNegatives: b.tn,
        falseNegatives: b.fn,
        precision: Number(catPrecision.toFixed(4)),
        recall: Number(catRecall.toFixed(4)),
        falseMatchRate: Number(catFmr.toFixed(4)),
        missedMatchRate: Number(catMmr.toFixed(4)),
      };
    }
  );

  const duplicateRecordsExpected = suite.records.filter((r) => Boolean(r.duplicateOfRecordId)).length;
  const duplicateRecordsDetected = detectedDuplicateMap.size;

  return {
    runId: `chal_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    suiteId: suite.id,
    suiteName: suite.name,
    isSynthetic: true,
    dataOriginLabel: 'SYNTHETIC TEST ENVIRONMENT — Isolated from real investigation records',
    executedAt: new Date().toISOString(),
    matchingConfigUsed: config,
    totalRecords: suite.records.length,
    duplicateRecordsExpected,
    duplicateRecordsDetected,
    truePositives,
    falsePositives,
    trueNegatives,
    falseNegatives,
    precision: Number(precision.toFixed(4)),
    recall: Number(recall.toFixed(4)),
    f1Score: Number(f1Score.toFixed(4)),
    falseMatchRate: Number(falseMatchRate.toFixed(4)),
    missedMatchRate: Number(missedMatchRate.toFixed(4)),
    collisionsDetected: collisions.length,
    evidenceGapsDetected: gaps.length,
    categoryBreakdown,
    cases,
  };
}

import type {
  CollisionVerdict,
  EvidenceGapItem,
  EvidenceGapRecommendation,
  ExtractedRecallData,
  IdentityCollisionAttributeDiff,
  IdentityCollisionItem,
  ProductMatchCandidate,
} from '../types.ts';
import { levenshteinRatio, tokenSortRatio } from './matchingEngine.ts';
import {
  isUnknownValue,
  normalizeBarcode,
  normalizeBatchToken,
  normalizeIdentifier,
  normalizePackageSize,
  normalizeProductText,
} from './normalization.ts';

const CORE_VARIANTS = [
  'almond',
  'oat',
  'soy',
  'coconut',
  'cashew',
  'hazelnut',
  'strawberry',
  'chocolate',
  'vanilla',
  'propack',
  'airpack',
  '10000mah',
  '20000mah',
];

function extractCoreVariants(name: string): string[] {
  const tokens = new Set(normalizeProductText(name).split(' ').filter(Boolean));
  return CORE_VARIANTS.filter((v) => tokens.has(v));
}

function buildAttributeDiff(
  left: {
    manufacturer: string;
    brand: string;
    sku: string;
    barcode: string;
    model: string;
    packageSize: string;
    batch: string;
  },
  right: {
    manufacturer: string;
    brand: string;
    sku: string;
    barcode: string;
    model: string;
    packageSize: string;
    batch: string;
  }
): {
  diffs: IdentityCollisionAttributeDiff[];
  matches: string[];
  conflicts: string[];
  missing: string[];
} {
  const diffs: IdentityCollisionAttributeDiff[] = [];
  const matches: string[] = [];
  const conflicts: string[] = [];
  const missing: string[] = [];

  const pushCheck = (
    field: string,
    rawL: string,
    rawR: string,
    cmp: (a: string, b: string) => 'match' | 'conflict' | 'missing'
  ) => {
    const lDisplay = isUnknownValue(rawL) ? 'missing' : rawL;
    const rDisplay = isUnknownValue(rawR) ? 'missing' : rawR;
    const status = cmp(rawL, rawR);
    diffs.push({ field, leftValue: lDisplay, rightValue: rDisplay, status });
    if (status === 'match') matches.push(field);
    else if (status === 'conflict') conflicts.push(field);
    else missing.push(field);
  };

  pushCheck('Manufacturer', left.manufacturer, right.manufacturer, (a, b) => {
    const na = normalizeProductText(a);
    const nb = normalizeProductText(b);
    if (!na || !nb) return 'missing';
    return na === nb || levenshteinRatio(na, nb) >= 0.8 ? 'match' : 'conflict';
  });

  pushCheck('Brand', left.brand, right.brand, (a, b) => {
    const na = normalizeProductText(a);
    const nb = normalizeProductText(b);
    if (!na || !nb) return 'missing';
    return na === nb || levenshteinRatio(na, nb) >= 0.8 ? 'match' : 'conflict';
  });

  pushCheck('SKU', left.sku, right.sku, (a, b) => {
    const na = normalizeIdentifier(a);
    const nb = normalizeIdentifier(b);
    if (!na || !nb) return 'missing';
    return na === nb ? 'match' : 'conflict';
  });

  pushCheck('Barcode / GTIN', left.barcode, right.barcode, (a, b) => {
    const na = normalizeBarcode(a);
    const nb = normalizeBarcode(b);
    if (!na || !nb) return 'missing';
    return na === nb ? 'match' : 'conflict';
  });

  pushCheck('Model Number', left.model, right.model, (a, b) => {
    const na = normalizeIdentifier(a);
    const nb = normalizeIdentifier(b);
    if (!na || !nb) return 'missing';
    return na === nb ? 'match' : 'conflict';
  });

  pushCheck('Package Size', left.packageSize, right.packageSize, (a, b) => {
    const na = normalizePackageSize(a);
    const nb = normalizePackageSize(b);
    if (!na || !nb) return 'missing';
    return na === nb ? 'match' : 'conflict';
  });

  pushCheck('Batch / Lot', left.batch, right.batch, (a, b) => {
    const na = normalizeBatchToken(a);
    const nb = normalizeBatchToken(b);
    if (!na || !nb) return 'missing';
    if (na === nb || na.endsWith(nb) || nb.endsWith(na)) return 'match';
    return 'conflict';
  });

  return { diffs, matches, conflicts, missing };
}

function batchOverlapWithRecall(recallBatches: string[], recordBatch: string): boolean {
  const rec = normalizeBatchToken(recordBatch);
  if (!rec) return false;
  return recallBatches.some((rb) => {
    const norm = normalizeBatchToken(rb);
    return norm !== '' && (norm === rec || norm.endsWith(rec) || rec.endsWith(norm));
  });
}

export function detectIdentityCollisions(
  recall: ExtractedRecallData | null,
  matches: ProductMatchCandidate[]
): IdentityCollisionItem[] {
  const collisions: IdentityCollisionItem[] = [];
  const seenKeys = new Set<string>();

  // 1. Recall-Notice vs Candidate Near-Miss Collisions
  if (recall) {
    for (const m of matches) {
      const nameSim = Number(tokenSortRatio(recall.productName, m.recordProductName).toFixed(4));
      const sharedBatch = batchOverlapWithRecall(recall.batchNumbers, m.recordBatchNumber);
      const hasConflicts = m.evidence.conflictingAttributes.length > 0;
      const looksSimilar =
        nameSim >= 0.5 ||
        m.evidence.fuzzyScore >= 0.5 ||
        m.evidence.semanticScore >= 0.5 ||
        sharedBatch;

      if (!looksSimilar || !hasConflicts) continue;

      const recallBatchText = recall.batchNumbers.join(', ');
      const { diffs, matches: matchedFields, conflicts, missing } = buildAttributeDiff(
        {
          manufacturer: recall.manufacturer,
          brand: recall.brand,
          sku: recall.sku,
          barcode: recall.barcodeOrGtin,
          model: recall.modelNumber,
          packageSize: recall.packageSize || recall.productName,
          batch: recallBatchText,
        },
        {
          manufacturer: m.recordManufacturer,
          brand: m.recordBrand,
          sku: m.recordSku,
          barcode: m.recordBarcode,
          model: m.recordModelNumber,
          packageSize: m.recordPackageSize || m.recordProductName,
          batch: m.recordBatchNumber,
        }
      );

      // Recompute Batch status precisely against array of recall batches
      const batchDiff = diffs.find((d) => d.field === 'Batch / Lot');
      if (batchDiff) {
        if (isUnknownValue(m.recordBatchNumber) || recall.batchNumbers.length === 0) {
          batchDiff.status = 'missing';
        } else {
          batchDiff.status = sharedBatch ? 'match' : 'conflict';
        }
      }

      const conflictFieldNames = Array.from(
        new Set([...conflicts, ...m.evidence.conflictingAttributes.map((c) => c.field)])
      );
      const sharedSignals = Array.from(
        new Set([
          ...matchedFields,
          ...(nameSim >= 0.55 ? [`Name Similarity (${Math.round(nameSim * 100)}%)`] : []),
          ...(sharedBatch ? [`Shared Lot (${m.recordBatchNumber})`] : []),
        ])
      );

      const hasCriticalSeparation = m.evidence.conflictingAttributes.some(
        (c) =>
          c.field === 'Core Product Variant' ||
          c.field === 'Package Size' ||
          c.field === 'Barcode / GTIN' ||
          c.field === 'Batch / Lot'
      );

      const verdict: CollisionVerdict = hasCriticalSeparation ? 'keep_separate' : 'review_alias_risk';
      const severity: IdentityCollisionItem['severity'] =
        hasCriticalSeparation && (nameSim >= 0.7 || sharedBatch)
          ? 'critical'
          : hasCriticalSeparation
          ? 'high'
          : 'moderate';

      const whySimilarParts: string[] = [];
      if (nameSim >= 0.5) {
        whySimilarParts.push(`${Math.round(nameSim * 100)}% normalized product-name overlap`);
      }
      if (sharedBatch) {
        whySimilarParts.push(`shares recalled lot code "${m.recordBatchNumber}"`);
      }
      if (matchedFields.includes('SKU')) {
        whySimilarParts.push(`shares SKU "${m.recordSku}"`);
      }
      if (matchedFields.includes('Brand') || matchedFields.includes('Manufacturer')) {
        whySimilarParts.push('same brand/manufacturer lineage');
      }

      const whySeparateOrLink =
        verdict === 'keep_separate'
          ? `Keep Separate — despite ${whySimilarParts.join(' and ') || 'surface similarity'}, structural attributes conflict on ${conflictFieldNames.join(', ')}. Treat as a distinct SKU, variant, pack size, or unaffected lot rather than a confirmed recall match.`
          : `Hold for Manual Alias Review — ${conflictFieldNames.join(', ')} diverges while identifiers remain incomplete (${missing.join(', ') || 'none'}). Verify source barcode or manufacturer sheet before linking.`;

      const key = `recall_${m.recordId}`;
      if (!seenKeys.has(key)) {
        seenKeys.add(key);
        collisions.push({
          id: `col_${m.recordId}`,
          investigationId: m.investigationId,
          scope: 'recall_vs_record',
          verdict,
          severity,
          leftLabel: recall.productName,
          leftRef: `Recall Notice (${recall.sku || recall.barcodeOrGtin || 'Target'})`,
          rightLabel: m.recordProductName,
          rightRef: `${m.sourceFile} · ${m.sourceRowRef}`,
          rightMatchId: m.id,
          rightRecordId: m.recordId,
          nameSimilarity: nameSim,
          sharedSignals,
          conflictingFields: conflictFieldNames,
          missingFields: missing,
          attributeComparison: diffs,
          whySimilar: whySimilarParts.join('; ') || 'Partial lexical/semantic overlap',
          whySeparateOrLink,
          fuzzyGuardrailNote: `Fuzzy similarity alone (${Math.round(nameSim * 100)}%) is never treated as proof of identity when ${conflictFieldNames.join(' / ')} conflicts.`,
        });
      }
    }
  }

  // 2. Cross-Record Pairwise Collisions (records in the dataset that look similar yet differ on key attributes)
  for (let i = 0; i < matches.length; i++) {
    for (let j = i + 1; j < matches.length; j++) {
      const a = matches[i];
      const b = matches[j];
      const nameSim = Number(tokenSortRatio(a.recordProductName, b.recordProductName).toFixed(4));

      const batchA = normalizeBatchToken(a.recordBatchNumber);
      const batchB = normalizeBatchToken(b.recordBatchNumber);
      const sharedBatch =
        batchA !== '' && batchB !== '' && (batchA === batchB || batchA.endsWith(batchB) || batchB.endsWith(batchA));

      const coreA = extractCoreVariants(a.recordProductName);
      const coreB = extractCoreVariants(b.recordProductName);
      const coreConflict =
        coreA.length > 0 && coreB.length > 0 && !coreA.some((v) => coreB.includes(v));

      const { diffs, matches: matchedFields, conflicts, missing } = buildAttributeDiff(
        {
          manufacturer: a.recordManufacturer,
          brand: a.recordBrand,
          sku: a.recordSku,
          barcode: a.recordBarcode,
          model: a.recordModelNumber,
          packageSize: a.recordPackageSize || a.recordProductName,
          batch: a.recordBatchNumber,
        },
        {
          manufacturer: b.recordManufacturer,
          brand: b.recordBrand,
          sku: b.recordSku,
          barcode: b.recordBarcode,
          model: b.recordModelNumber,
          packageSize: b.recordPackageSize || b.recordProductName,
          batch: b.recordBatchNumber,
        }
      );

      const allConflicts = coreConflict
        ? Array.from(new Set([...conflicts, 'Core Product Variant']))
        : conflicts;

      // Only flag genuine collision risks where records look deceptive (high similarity or shared lot+brand) yet conflict
      const appearsSimilar =
        nameSim >= 0.65 || (sharedBatch && (matchedFields.includes('Brand') || matchedFields.includes('Manufacturer')));
      if (!appearsSimilar || allConflicts.length === 0) continue;

      // Limit noise if both are already exact rejected unaffected duplicates; prioritize collisions involving at least one active or recall-adjacent record
      const hardSeparate =
        coreConflict ||
        allConflicts.includes('Barcode / GTIN') ||
        allConflicts.includes('SKU') ||
        allConflicts.includes('Package Size') ||
        allConflicts.includes('Batch / Lot');

      const verdict: CollisionVerdict = hardSeparate ? 'keep_separate' : 'review_alias_risk';
      const severity: IdentityCollisionItem['severity'] =
        coreConflict || allConflicts.includes('Barcode / GTIN') || allConflicts.includes('Package Size')
          ? 'critical'
          : allConflicts.includes('Batch / Lot') || allConflicts.includes('SKU')
          ? 'high'
          : 'moderate';

      const whySimilarParts: string[] = [];
      if (nameSim >= 0.65) whySimilarParts.push(`${Math.round(nameSim * 100)}% name similarity`);
      if (sharedBatch) whySimilarParts.push(`identical lot "${a.recordBatchNumber}"`);
      if (matchedFields.includes('SKU')) whySimilarParts.push(`same SKU "${a.recordSku}"`);
      if (matchedFields.includes('Brand')) whySimilarParts.push(`same brand "${a.recordBrand}"`);

      const whySeparateOrLink = coreConflict
        ? `Keep Separate — "${a.recordProductName}" and "${b.recordProductName}" look similar (${Math.round(nameSim * 100)}% overlap${sharedBatch ? ', shared lot' : ''}), but represent different product variants (${coreA.join('/')} vs ${coreB.join('/')}) with distinct SKUs/GTINs.`
        : allConflicts.includes('Package Size')
        ? `Keep Separate — package size differs (${a.recordPackageSize || 'unknown'} vs ${b.recordPackageSize || 'unknown'}), indicating separate pack configurations despite shared naming or lot codes.`
        : allConflicts.includes('Batch / Lot') && matchedFields.includes('SKU')
        ? `Keep Lot Scopes Separate — both rows share SKU "${a.recordSku}", but belong to distinct manufacturing lots ("${a.recordBatchNumber}" vs "${b.recordBatchNumber}"). Do not assume batch-wide recall status without lot verification.`
        : `Review Before Linking — shared surface attributes (${whySimilarParts.join(', ')}) conflict on ${allConflicts.join(', ')}; inspect source documents before merging identities.`;

      const pairKey = `pair_${a.recordId}_${b.recordId}`;
      if (!seenKeys.has(pairKey)) {
        seenKeys.add(pairKey);
        collisions.push({
          id: `col_pair_${a.recordId}_${b.recordId}`,
          investigationId: a.investigationId,
          scope: 'record_vs_record',
          verdict,
          severity,
          leftLabel: a.recordProductName,
          leftRef: `${a.sourceFile} · ${a.sourceRowRef}`,
          leftMatchId: a.id,
          leftRecordId: a.recordId,
          rightLabel: b.recordProductName,
          rightRef: `${b.sourceFile} · ${b.sourceRowRef}`,
          rightMatchId: b.id,
          rightRecordId: b.recordId,
          nameSimilarity: nameSim,
          sharedSignals: Array.from(
            new Set([
              ...matchedFields,
              ...(nameSim >= 0.65 ? [`Name Overlap (${Math.round(nameSim * 100)}%)`] : []),
            ])
          ),
          conflictingFields: allConflicts,
          missingFields: missing,
          attributeComparison: diffs,
          whySimilar: whySimilarParts.join('; ') || 'Lexical similarity',
          whySeparateOrLink,
          fuzzyGuardrailNote:
            'RecallRadar enforces structural identifier & lot separation; fuzzy name similarity is advisory only.',
        });
      }
    }
  }

  const rank: Record<IdentityCollisionItem['severity'], number> = {
    critical: 0,
    high: 1,
    moderate: 2,
  };
  return collisions.sort((x, y) => {
    const r = rank[x.severity] - rank[y.severity];
    if (r !== 0) return r;
    if (x.scope !== y.scope) return x.scope === 'recall_vs_record' ? -1 : 1;
    return y.nameSimilarity - x.nameSimilarity;
  });
}

export function analyzeEvidenceGaps(matches: ProductMatchCandidate[]): EvidenceGapItem[] {
  const gaps: EvidenceGapItem[] = [];

  for (const m of matches) {
    // Focus on Probable, Unresolved, or Human-Escalated candidates (and skip rejected items)
    const isTarget =
      m.classification === 'probable' ||
      m.classification === 'unresolved' ||
      m.reviewerDecision === 'needs_investigation';
    if (!isTarget || m.reviewerDecision === 'rejected' || m.reviewerDecision === 'approved') {
      continue;
    }

    const missingFields: string[] = [];
    const recommendations: EvidenceGapRecommendation[] = [];

    if (isUnknownValue(m.recordBarcode)) {
      missingFields.push('Barcode / GTIN');
      recommendations.push({
        action: `Scan carton UPC/GTIN-14 or pull GS1 master catalog entry for ${m.sourceFile} (${m.sourceRowRef}) at ${m.warehouseName}.`,
        targetOwner: 'Warehouse Operations',
        missingOrConflictingField: 'Barcode / GTIN',
        expectedImpact: 'Provides +1.2 weighted canonical identifier proof for deterministic match resolution.',
      });
    }

    if (isUnknownValue(m.recordSku)) {
      missingFields.push('SKU');
      recommendations.push({
        action: `Cross-check internal ERP item code / merchant SKU from ${m.sourceFile} (${m.sourceRowRef}) against distributor master list.`,
        targetOwner: 'Procurement / ERP Admin',
        missingOrConflictingField: 'SKU',
        expectedImpact: 'Links alias product descriptions directly to the manufacturer SKU.',
      });
    }

    if (isUnknownValue(m.recordBatchNumber)) {
      missingFields.push('Batch / Lot');
      recommendations.push({
        action: `Request inbound lot certificate, ASN, or receiving pallet label from ${m.supplierName} covering transaction date ${m.transactionDate || 'on file'}.`,
        targetOwner: m.supplierName !== 'Unspecified Supplier' ? m.supplierName : 'Receiving & Supplier QA',
        missingOrConflictingField: 'Batch / Lot',
        expectedImpact: 'Critical for proving whether stock belongs to the recalled lot window or an unaffected batch.',
      });
    } else if (m.evidence.matchingAttributes.some((a) => a.field === 'Batch / Lot (Partial)')) {
      missingFields.push('Full Lot Prefix (Short Code Only)');
      recommendations.push({
        action: `Confirm full lot prefix for short lot code "${m.recordBatchNumber}" against manufacturer pallet manifest.`,
        targetOwner: 'Supplier QA',
        missingOrConflictingField: 'Batch / Lot',
        expectedImpact: 'Elevates partial short-lot match to full batch confirmation.',
      });
    }

    if (isUnknownValue(m.recordModelNumber)) {
      missingFields.push('Model Number');
    }

    if (isUnknownValue(m.recordPackageSize)) {
      missingFields.push('Package Size');
      recommendations.push({
        action: `Verify physical unit volume/weight on shelf or packing list for ${m.recordProductName}.`,
        targetOwner: 'Warehouse Operations',
        missingOrConflictingField: 'Package Size',
        expectedImpact: 'Prevents pack-size collisions (e.g., 500ml vs 1L cartons).',
      });
    }

    if (isUnknownValue(m.recordManufacturer) || isUnknownValue(m.recordBrand)) {
      missingFields.push('Manufacturer / Brand');
      recommendations.push({
        action: `Attach vendor invoice header or Certificate of Origin confirming manufacturer & brand for ${m.recordProductName}.`,
        targetOwner: 'Procurement Compliance',
        missingOrConflictingField: 'Manufacturer / Brand',
        expectedImpact: 'Eliminates supplier/brand ambiguity and improves attribute score.',
      });
    }

    if (m.supplierName === 'Unspecified Supplier' || isUnknownValue(m.supplierName)) {
      missingFields.push('Supplier Provenance');
      recommendations.push({
        action: `Trace PO/GRN receiving log at ${m.warehouseName} to identify upstream distributor/supplier.`,
        targetOwner: 'Supply Chain Operations',
        missingOrConflictingField: 'Supplier Provenance',
        expectedImpact: 'Enables upstream supplier recall inquiry and lot traceback.',
      });
    }

    const conflictingFields = m.evidence.conflictingAttributes.map(
      (c) => `${c.field} (${c.recordValue} vs ${c.recallValue})`
    );
    for (const c of m.evidence.conflictingAttributes) {
      recommendations.push({
        action: `Resolve ${c.field} discrepancy (Record "${c.recordValue}" vs Recall "${c.recallValue}") by inspecting original source bill of lading or carton photo.`,
        targetOwner: 'QA Compliance Lead',
        missingOrConflictingField: c.field,
        expectedImpact: 'Confirms whether record is a labeling typo or a true non-recalled SKU.',
      });
    }

    if (missingFields.length === 0 && conflictingFields.length === 0) continue;

    const missingPrimaryIds =
      isUnknownValue(m.recordSku) && isUnknownValue(m.recordBarcode) && isUnknownValue(m.recordBatchNumber);
    const priority: EvidenceGapItem['priority'] =
      missingPrimaryIds || conflictingFields.length > 0 || (m.classification === 'unresolved' && isUnknownValue(m.recordBatchNumber))
        ? 'critical'
        : isUnknownValue(m.recordBatchNumber) || (isUnknownValue(m.recordSku) && isUnknownValue(m.recordBarcode))
        ? 'high'
        : 'medium';

    const resolutionGuidance =
      priority === 'critical'
        ? `Insufficient primary identifiers (${missingFields.slice(0, 3).join(', ')}). Obtain physical barcode/lot documentation before confirming quarantine or releasing stock.`
        : `Partial match (${Math.round(m.evidence.finalScore * 100)}%). Supplying ${missingFields.slice(0, 2).join(' and ')} will enable definitive classification.`;

    gaps.push({
      id: `gap_${m.recordId}`,
      investigationId: m.investigationId,
      matchId: m.id,
      recordId: m.recordId,
      productName: m.recordProductName,
      classification: m.classification,
      reviewerDecision: m.reviewerDecision,
      currentScore: m.evidence.finalScore,
      priority,
      sourceType: m.sourceType,
      sourceFile: m.sourceFile,
      sourceRowRef: m.sourceRowRef,
      warehouseName: m.warehouseName,
      supplierName: m.supplierName,
      missingFields,
      conflictingFields,
      recommendedEvidence: recommendations,
      resolutionGuidance,
    });
  }

  const pOrder: Record<EvidenceGapItem['priority'], number> = { critical: 0, high: 1, medium: 2 };
  return gaps.sort((a, b) => {
    const p = pOrder[a.priority] - pOrder[b.priority];
    if (p !== 0) return p;
    return a.currentScore - b.currentScore;
  });
}

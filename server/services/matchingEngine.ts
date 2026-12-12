import {
  DEFAULT_MATCHING_CONFIG,
  type BusinessRecordInput,
  type ExtractedRecallData,
  type MatchClassification,
  type MatchEvidenceDetail,
  type MatchingConfig,
  type ProductMatchCandidate,
} from '../types.ts';
import {
  isUnknownValue,
  normalizeBarcode,
  normalizeBatchToken,
  normalizeIdentifier,
  normalizePackageSize,
  normalizeProductText,
} from './normalization.ts';

const SEMANTIC_SYNONYMS: Record<string, string[]> = {
  milk: ['beverage', 'drink', 'dairy', 'alternative'],
  beverage: ['milk', 'drink'],
  drink: ['milk', 'beverage'],
  organic: ['bio', 'natural'],
  unsweetened: ['zero', 'sugarfree', 'plain'],
  almond: ['alm'],
  oat: ['oatmeal'],
};

function levenshteinDistance(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  if (m === 0) return n;
  if (n === 0) return m;
  const dp: number[] = Array.from({ length: n + 1 }, (_, i) => i);
  for (let i = 1; i <= m; i++) {
    let prev = dp[0];
    dp[0] = i;
    for (let j = 1; j <= n; j++) {
      const temp = dp[j];
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[j] = Math.min(dp[j] + 1, dp[j - 1] + 1, prev + cost);
      prev = temp;
    }
  }
  return dp[n];
}

export function levenshteinRatio(a: string, b: string): number {
  if (!a && !b) return 1;
  if (!a || !b) return 0;
  const maxLen = Math.max(a.length, b.length);
  const dist = levenshteinDistance(a, b);
  return Math.max(0, (maxLen - dist) / maxLen);
}

/**
 * RapidFuzz-equivalent Token Sort Ratio: sorts normalized word tokens alphabetically
 * before computing edit similarity so word-order swaps score cleanly.
 */
export function tokenSortRatio(a: string, b: string): number {
  const tokensA = normalizeProductText(a).split(' ').filter(Boolean).sort().join(' ');
  const tokensB = normalizeProductText(b).split(' ').filter(Boolean).sort().join(' ');
  if (!tokensA || !tokensB) return 0;
  return levenshteinRatio(tokensA, tokensB);
}

/**
 * Token Set Overlap + Synonym Expansion for Stage 4 semantic similarity fallback
 * and hybrid scoring alongside optional vector embeddings.
 */
export function lexicalSemanticSimilarity(a: string, b: string): number {
  const tokensA = normalizeProductText(a).split(' ').filter(Boolean);
  const tokensB = normalizeProductText(b).split(' ').filter(Boolean);
  if (tokensA.length === 0 || tokensB.length === 0) return 0;

  const expand = (tokens: string[]): Set<string> => {
    const out = new Set<string>(tokens);
    for (const token of tokens) {
      const syns = SEMANTIC_SYNONYMS[token];
      if (syns) {
        for (const s of syns) out.add(s);
      }
    }
    return out;
  };

  const setA = expand(tokensA);
  const setB = expand(tokensB);
  let overlap = 0;
  for (const t of tokensA) {
    if (setB.has(t)) overlap += 1;
  }
  let reverseOverlap = 0;
  for (const t of tokensB) {
    if (setA.has(t)) reverseOverlap += 1;
  }
  const precision = overlap / tokensA.length;
  const recall = reverseOverlap / tokensB.length;
  if (precision + recall === 0) return 0;
  return Number(((2 * precision * recall) / (precision + recall)).toFixed(4));
}

export function cosineSimilarity(vecA: number[], vecB: number[]): number {
  if (vecA.length === 0 || vecA.length !== vecB.length) return 0;
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < vecA.length; i++) {
    dot += vecA[i] * vecB[i];
    normA += vecA[i] * vecA[i];
    normB += vecB[i] * vecB[i];
  }
  if (normA === 0 || normB === 0) return 0;
  return Math.max(0, Math.min(1, dot / (Math.sqrt(normA) * Math.sqrt(normB))));
}

function batchMatches(recallBatches: string[], recordBatch: string): { matched: boolean; partial: boolean; matchedRecallBatch?: string } {
  const normRec = normalizeBatchToken(recordBatch);
  if (!normRec || recallBatches.length === 0) return { matched: false, partial: false };
  for (const rb of recallBatches) {
    const normRecall = normalizeBatchToken(rb);
    if (!normRecall) continue;
    if (normRecall === normRec) {
      return { matched: true, partial: false, matchedRecallBatch: rb };
    }
    if (normRecall.endsWith(normRec) || normRec.endsWith(normRecall)) {
      return { matched: false, partial: true, matchedRecallBatch: rb };
    }
  }
  return { matched: false, partial: false };
}

export interface EvaluateMatchOptions {
  investigationId: string;
  recall: ExtractedRecallData;
  record: BusinessRecordInput;
  config?: MatchingConfig;
  embeddingSimilarity?: number | null;
}

export function evaluateProductMatch(options: EvaluateMatchOptions): ProductMatchCandidate {
  const config = options.config ?? DEFAULT_MATCHING_CONFIG;
  const { recall, record } = options;

  const matchingAttributes: MatchEvidenceDetail['matchingAttributes'] = [];
  const conflictingAttributes: MatchEvidenceDetail['conflictingAttributes'] = [];
  const missingInformation: string[] = [];

  // Stage 2: Identifier Matching & Conflict Detection
  let identifierPoints = 0;
  let identifierChecks = 0;
  let conflictCount = 0;
  let criticalConflict = false;

  const recallSku = normalizeIdentifier(recall.sku);
  const recordSku = normalizeIdentifier(record.sku);
  if (recallSku && recordSku) {
    identifierChecks += 1;
    if (recallSku === recordSku) {
      identifierPoints += 1;
      matchingAttributes.push({
        field: 'SKU',
        recallValue: recall.sku,
        recordValue: record.sku ?? '',
        detail: 'Exact canonical SKU match',
      });
    } else {
      conflictCount += 1;
      conflictingAttributes.push({
        field: 'SKU',
        recallValue: recall.sku,
        recordValue: record.sku ?? '',
        severity: 'warning',
        detail: 'SKU differs from recall notice identifier',
      });
    }
  } else {
    missingInformation.push(!recordSku ? 'Record SKU missing' : 'Recall SKU unknown');
  }

  const recallBarcode = normalizeBarcode(recall.barcodeOrGtin);
  const recordBarcode = normalizeBarcode(record.barcode);
  if (recallBarcode && recordBarcode) {
    identifierChecks += 1.2;
    if (recallBarcode === recordBarcode) {
      identifierPoints += 1.2;
      matchingAttributes.push({
        field: 'Barcode / GTIN',
        recallValue: recall.barcodeOrGtin,
        recordValue: record.barcode ?? '',
        detail: 'Exact GTIN/barcode match with leading zeros preserved',
      });
    } else {
      conflictCount += 1.5;
      criticalConflict = true;
      conflictingAttributes.push({
        field: 'Barcode / GTIN',
        recallValue: recall.barcodeOrGtin,
        recordValue: record.barcode ?? '',
        severity: 'critical',
        detail: 'Strong GTIN/barcode conflict — indicates a different product variant or SKU',
      });
    }
  } else {
    missingInformation.push(!recordBarcode ? 'Record barcode/GTIN missing' : 'Recall barcode/GTIN unknown');
  }

  const recallModel = normalizeIdentifier(recall.modelNumber);
  const recordModel = normalizeIdentifier(record.modelNumber);
  if (recallModel && recordModel) {
    identifierChecks += 0.8;
    if (recallModel === recordModel) {
      identifierPoints += 0.8;
      matchingAttributes.push({
        field: 'Model Number',
        recallValue: recall.modelNumber,
        recordValue: record.modelNumber ?? '',
        detail: 'Exact model identifier match',
      });
    } else {
      conflictCount += 0.8;
      conflictingAttributes.push({
        field: 'Model Number',
        recallValue: recall.modelNumber,
        recordValue: record.modelNumber ?? '',
        severity: 'warning',
        detail: 'Model identifier differs',
      });
    }
  } else if (!recordModel) {
    missingInformation.push('Record model number missing');
  }

  // Batch / Lot comparison
  if (recall.batchNumbers.length > 0 && !isUnknownValue(record.batchNumber)) {
    identifierChecks += 1.0;
    const bRes = batchMatches(recall.batchNumbers, record.batchNumber ?? '');
    if (bRes.matched) {
      identifierPoints += 1.0;
      matchingAttributes.push({
        field: 'Batch / Lot',
        recallValue: bRes.matchedRecallBatch ?? recall.batchNumbers.join(', '),
        recordValue: record.batchNumber ?? '',
        detail: 'Exact recalled batch/lot match',
      });
    } else if (bRes.partial) {
      identifierPoints += 0.65;
      matchingAttributes.push({
        field: 'Batch / Lot (Partial)',
        recallValue: bRes.matchedRecallBatch ?? recall.batchNumbers.join(', '),
        recordValue: record.batchNumber ?? '',
        detail: 'Short batch code matches suffix of recalled lot identifier',
      });
    } else {
      conflictCount += 1.5;
      criticalConflict = true;
      conflictingAttributes.push({
        field: 'Batch / Lot',
        recallValue: recall.batchNumbers.join(', '),
        recordValue: record.batchNumber ?? '',
        severity: 'critical',
        detail: 'Record batch is explicitly outside recalled lot list',
      });
    }
  } else {
    missingInformation.push(
      isUnknownValue(record.batchNumber)
        ? 'Record batch/lot number missing'
        : 'Recall batch numbers unknown'
    );
  }

  const identifierScore = identifierChecks > 0 ? Math.min(1, identifierPoints / identifierChecks) : 0;

  // Stage 3: Fuzzy Matching (Token-sort ratio on normalized product names)
  const fuzzyScore = Number(tokenSortRatio(recall.productName, record.productName).toFixed(4));
  if (fuzzyScore >= 0.72) {
    matchingAttributes.push({
      field: 'Product Name',
      recallValue: recall.productName,
      recordValue: record.productName,
      detail: `Normalized token-sort similarity ${(fuzzyScore * 100).toFixed(0)}%`,
    });
  }

  // Stage 4: Semantic Similarity
  const lexicalSem = lexicalSemanticSimilarity(
    `${recall.brand} ${recall.productName} ${recall.packageSize}`,
    `${record.brand ?? ''} ${record.productName} ${record.packageSize ?? ''}`
  );
  const semanticScore =
    typeof options.embeddingSimilarity === 'number' && Number.isFinite(options.embeddingSimilarity)
      ? Number(((options.embeddingSimilarity * 0.65) + (lexicalSem * 0.35)).toFixed(4))
      : lexicalSem;

  // Stage 5: Attribute Validation (Package size + Brand/Manufacturer + Base Ingredient)
  let attrPoints = 0;
  let attrChecks = 0;

  const recallSize = normalizePackageSize(recall.packageSize || recall.productName);
  const recordSize = normalizePackageSize(record.packageSize || record.productName);
  if (recallSize && recordSize) {
    attrChecks += 1;
    if (recallSize === recordSize) {
      attrPoints += 1;
      matchingAttributes.push({
        field: 'Package Size',
        recallValue: recall.packageSize || recallSize,
        recordValue: record.packageSize || recordSize,
        detail: `Standardized volume/weight match (${recallSize})`,
      });
    } else {
      conflictCount += 1.2;
      criticalConflict = true;
      conflictingAttributes.push({
        field: 'Package Size',
        recallValue: recallSize,
        recordValue: recordSize,
        severity: 'critical',
        detail: `Package size differs (${recallSize} vs ${recordSize})`,
      });
    }
  } else {
    missingInformation.push('Package size not specified on one or both records');
  }

  const recallMfg = normalizeProductText(recall.manufacturer);
  const recallBrand = normalizeProductText(recall.brand);
  const recMfg = normalizeProductText(record.manufacturer);
  const recBrand = normalizeProductText(record.brand);

  if ((recallMfg || recallBrand) && (recMfg || recBrand)) {
    attrChecks += 1;
    const sameMfg = recallMfg && recMfg && (recallMfg === recMfg || levenshteinRatio(recallMfg, recMfg) > 0.8);
    const sameBrand = recallBrand && recBrand && (recallBrand === recBrand || levenshteinRatio(recallBrand, recBrand) > 0.8);
    if (sameMfg || sameBrand) {
      attrPoints += 1;
      matchingAttributes.push({
        field: 'Brand / Manufacturer',
        recallValue: `${recall.brand} (${recall.manufacturer})`,
        recordValue: `${record.brand || '—'} (${record.manufacturer || '—'})`,
        detail: 'Brand or manufacturer aligns with recall notice',
      });
    } else {
      conflictCount += 0.7;
      conflictingAttributes.push({
        field: 'Brand / Manufacturer',
        recallValue: `${recall.brand} (${recall.manufacturer})`,
        recordValue: `${record.brand || '—'} (${record.manufacturer || '—'})`,
        severity: 'warning',
        detail: 'Brand/manufacturer mismatch',
      });
    }
  } else {
    missingInformation.push('Manufacturer or brand missing on business record');
  }

  // Distinct core product-type collision check (e.g. Almond Milk vs Oat Milk)
  const coreDescriptors = ['almond', 'oat', 'soy', 'coconut', 'cashew', 'strawberry', 'chocolate', 'vanilla'];
  const recallTokens = new Set(normalizeProductText(recall.productName).split(' '));
  const recordTokens = new Set(normalizeProductText(record.productName).split(' '));
  const recallCore = coreDescriptors.filter((d) => recallTokens.has(d));
  const recordCore = coreDescriptors.filter((d) => recordTokens.has(d));
  if (recallCore.length > 0 && recordCore.length > 0) {
    attrChecks += 1;
    const sharesCore = recallCore.some((d) => recordCore.includes(d));
    if (sharesCore) {
      attrPoints += 1;
    } else {
      conflictCount += 1.6;
      criticalConflict = true;
      conflictingAttributes.push({
        field: 'Core Product Variant',
        recallValue: recallCore.join(', '),
        recordValue: recordCore.join(', '),
        severity: 'critical',
        detail: `Core formulation differs (${recallCore.join(', ')} vs ${recordCore.join(', ')})`,
      });
    }
  }

  const attributeScore = attrChecks > 0 ? attrPoints / attrChecks : 0.4;

  // Stage 6: Evidence Aggregation
  const rawScore =
    identifierScore * config.identifierWeight +
    fuzzyScore * config.fuzzyWeight +
    semanticScore * config.semanticWeight +
    attributeScore * config.attributeWeight;

  const penalty = Math.min(0.65, conflictCount * (config.conflictPenalty / 1.5));
  const finalScore = Number(Math.max(0, Math.min(1, rawScore - penalty)).toFixed(4));

  const missingCount = missingInformation.length;
  const sourceReliability: 'high' | 'medium' | 'low' =
    missingCount <= 1 ? 'high' : missingCount <= 3 ? 'medium' : 'low';

  let classification: MatchClassification;
  if (criticalConflict) {
    const hasHardExclusion = conflictingAttributes.some(
      (c) =>
        c.field === 'Core Product Variant' ||
        c.field === 'Package Size' ||
        c.field === 'Batch / Lot' ||
        c.field === 'Barcode / GTIN'
    );
    classification = !hasHardExclusion && finalScore >= config.probableThreshold ? 'unresolved' : 'rejected';
  } else if (finalScore >= config.verifiedThreshold && matchingAttributes.length >= 2 && identifierScore >= 0.65) {
    classification = 'verified';
  } else if (finalScore >= config.probableThreshold) {
    classification = 'probable';
  } else if (fuzzyScore >= 0.45 || semanticScore >= 0.45 || identifierScore > 0) {
    classification = 'unresolved';
  } else {
    classification = 'rejected';
  }

  // Never classify as verified if critical identifiers are completely absent
  if (classification === 'verified' && identifierChecks === 0) {
    classification = 'probable';
  }

  const explanationParts: string[] = [];
  if (matchingAttributes.length > 0) {
    explanationParts.push(`Matched on ${matchingAttributes.map((m) => m.field).join(', ')}`);
  }
  if (conflictingAttributes.length > 0) {
    explanationParts.push(`Conflicts on ${conflictingAttributes.map((c) => c.field).join(', ')}`);
  }
  if (missingInformation.length > 0) {
    explanationParts.push(`${missingInformation.length} identifier/attribute gaps`);
  }

  return {
    id: `match_${record.id}`,
    investigationId: options.investigationId,
    recordId: record.id,
    sourceType: record.sourceType,
    sourceFile: record.sourceFile,
    sourceRowRef: record.sourceRowRef,
    recordProductName: record.productName,
    recordSku: record.sku ?? '',
    recordBarcode: record.barcode ?? '',
    recordModelNumber: record.modelNumber ?? '',
    recordBatchNumber: record.batchNumber ?? '',
    recordManufacturer: record.manufacturer ?? '',
    recordBrand: record.brand ?? '',
    recordPackageSize: record.packageSize ?? '',
    warehouseName: record.warehouseName ?? 'Unspecified Warehouse',
    supplierName: record.supplierName ?? 'Unspecified Supplier',
    quantity: Number.isFinite(record.quantity) ? Number(record.quantity) : 0,
    unitPrice: Number.isFinite(record.unitPrice) ? Number(record.unitPrice) : 0,
    transactionDate: record.transactionDate ?? '',
    classification,
    reviewerDecision: 'pending',
    reviewerNotes: '',
    reviewedBy: '',
    reviewedAt: null,
    evidence: {
      matchingAttributes,
      conflictingAttributes,
      missingInformation,
      identifierScore: Number(identifierScore.toFixed(4)),
      fuzzyScore,
      semanticScore,
      attributeScore: Number(attributeScore.toFixed(4)),
      conflictPenaltyApplied: Number(penalty.toFixed(4)),
      finalScore,
      sourceReliability,
      explanation: explanationParts.join('. ') || 'Insufficient attributes to establish identity.',
    },
    groundTruthMatch: record.groundTruthMatch ?? null,
  };
}

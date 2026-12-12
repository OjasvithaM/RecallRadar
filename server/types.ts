export type MatchClassification = 'verified' | 'probable' | 'unresolved' | 'rejected';

export type ReviewerDecision = 'pending' | 'approved' | 'rejected' | 'needs_investigation';

export type ActionStatus =
  | 'recommended'
  | 'pending_approval'
  | 'approved'
  | 'in_progress'
  | 'completed';

export type SeverityLevel = 'critical' | 'high' | 'moderate' | 'low';

export interface MatchingConfig {
  verifiedThreshold: number;
  probableThreshold: number;
  identifierWeight: number;
  fuzzyWeight: number;
  semanticWeight: number;
  attributeWeight: number;
  conflictPenalty: number;
}

export const DEFAULT_MATCHING_CONFIG: MatchingConfig = {
  verifiedThreshold: 0.82,
  probableThreshold: 0.52,
  identifierWeight: 0.42,
  fuzzyWeight: 0.24,
  semanticWeight: 0.14,
  attributeWeight: 0.2,
  conflictPenalty: 0.35,
};

export interface ExtractedRecallData {
  manufacturer: string;
  brand: string;
  productName: string;
  modelNumber: string;
  sku: string;
  barcodeOrGtin: string;
  batchNumbers: string[];
  manufacturingDates: string;
  expirationDates: string;
  recallAnnouncementDate: string;
  recallReason: string;
  affectedRegions: string[];
  recallConditions: string;
  recommendedActions: string[];
  packageSize: string;
  severity: SeverityLevel;
  ambiguousFields: Array<{ field: string; note: string }>;
  missingFields: string[];
}

export interface RecallDNAProfile {
  id: string;
  investigationId: string;
  canonicalName: string;
  alternativeNames: string[];
  manufacturer: string;
  brand: string;
  modelIdentifiers: string[];
  skus: string[];
  barcodes: string[];
  attributes: Record<string, string>;
  batchNumbers: string[];
  sourceDocuments: Array<{ id: string; filename: string; uploadedAt: string }>;
  knownInconsistencies: string[];
  verificationStatus: 'preliminary' | 'partially_verified' | 'verified';
  updatedAt: string;
}

export interface BusinessRecordInput {
  id: string;
  sourceType: 'inventory' | 'invoice' | 'sales_transaction' | 'supplier' | 'warehouse';
  sourceFile: string;
  sourceRowRef: string;
  productName: string;
  brand?: string;
  manufacturer?: string;
  sku?: string;
  barcode?: string;
  modelNumber?: string;
  batchNumber?: string;
  packageSize?: string;
  warehouseName?: string;
  supplierName?: string;
  quantity?: number;
  unitPrice?: number;
  transactionDate?: string;
  groundTruthMatch?: boolean | null;
  groundTruthNote?: string;
}

export interface MatchEvidenceDetail {
  matchingAttributes: Array<{ field: string; recallValue: string; recordValue: string; detail: string }>;
  conflictingAttributes: Array<{ field: string; recallValue: string; recordValue: string; severity: 'critical' | 'warning'; detail: string }>;
  missingInformation: string[];
  identifierScore: number;
  fuzzyScore: number;
  semanticScore: number;
  attributeScore: number;
  conflictPenaltyApplied: number;
  finalScore: number;
  sourceReliability: 'high' | 'medium' | 'low';
  explanation: string;
}

export interface ProductMatchCandidate {
  id: string;
  investigationId: string;
  recordId: string;
  sourceType: BusinessRecordInput['sourceType'];
  sourceFile: string;
  sourceRowRef: string;
  recordProductName: string;
  recordSku: string;
  recordBarcode: string;
  recordModelNumber: string;
  recordBatchNumber: string;
  recordManufacturer: string;
  recordBrand: string;
  recordPackageSize: string;
  warehouseName: string;
  supplierName: string;
  quantity: number;
  unitPrice: number;
  transactionDate: string;
  classification: MatchClassification;
  reviewerDecision: ReviewerDecision;
  reviewerNotes: string;
  reviewedBy: string;
  reviewedAt: string | null;
  evidence: MatchEvidenceDetail;
  groundTruthMatch: boolean | null;
}

export interface ImpactGraphNode {
  id: string;
  label: string;
  type:
    | 'manufacturer'
    | 'supplier'
    | 'product'
    | 'batch'
    | 'warehouse'
    | 'inventory'
    | 'invoice'
    | 'sales_transaction';
  status: 'verified' | 'probable' | 'unresolved' | 'rejected' | 'nominal';
  metadata: Record<string, string | number | boolean>;
  sourceRef?: string;
}

export interface ImpactGraphEdge {
  id: string;
  source: string;
  target: string;
  relationship: string;
  certainty: 'confirmed' | 'probable' | 'uncertain' | 'missing_link';
  sourceRef?: string;
}

export interface ImpactTierMetrics {
  recordCount: number;
  batchCount: number;
  inventoryUnits: number;
  transactionCount: number;
  financialExposure: number | null;
}

export interface ImpactAnalyticsResult {
  confirmed: ImpactTierMetrics;
  probable: ImpactTierMetrics;
  unresolved: ImpactTierMetrics;
  totalPotentiallyAffectedProducts: number;
  totalRelevantBatches: number;
  byWarehouse: Array<{
    warehouse: string;
    confirmedUnits: number;
    probableUnits: number;
    unresolvedUnits: number;
    financialExposure: number;
  }>;
  byBatch: Array<{
    batch: string;
    status: string;
    units: number;
    transactions: number;
    warehouses: number;
  }>;
  bySupplier: Array<{
    supplier: string;
    records: number;
    missingDocs: number;
    units: number;
  }>;
  timeline: Array<{
    date: string;
    confirmedTransactions: number;
    probableTransactions: number;
    unresolvedTransactions: number;
  }>;
  traceableRecords: Array<{
    recordId: string;
    sourceType: string;
    sourceRowRef: string;
    productName: string;
    batch: string;
    warehouse: string;
    quantity: number;
    financialValue: number;
    tier: 'confirmed' | 'probable' | 'unresolved';
  }>;
}

export interface SimulationScenarioInput {
  scenarioType:
    | 'new_batch_discovered'
    | 'missing_supplier_record'
    | 'product_name_drift'
    | 'incomplete_batch_id'
    | 'approve_uncertain_matches'
    | 'reject_accepted_match';
  parameterValue: string;
  label: string;
}

export interface SimulationResult {
  scenario: SimulationScenarioInput;
  before: ImpactAnalyticsResult;
  after: ImpactAnalyticsResult;
  delta: {
    affectedRecordsDelta: number;
    inventoryUnitsDelta: number;
    transactionsDelta: number;
    financialExposureDelta: number;
    newlyAffectedRecordIds: string[];
    newDataGaps: string[];
  };
}

export interface ReadinessAssessment {
  overallScore: number;
  disclaimer: string;
  dimensions: Array<{
    key: string;
    label: string;
    score: number;
    weight: number;
    detail: string;
  }>;
  strongAreas: string[];
  documentationGaps: string[];
  recommendations: string[];
  historicalTrend: Array<{ label: string; score: number }>;
  riskObservations: Array<{
    entityType: 'supplier' | 'product';
    entityName: string;
    observationType: string;
    evidenceCount: number;
    evidenceDetail: string;
    distinctionNote: string;
  }>;
}

export type AuditActorType = 'human' | 'ai' | 'system';

export interface AuditEventRecord {
  id: string;
  investigationId: string;
  investigationTitle?: string;
  eventType: string;
  summary: string;
  actor: string;
  actorType: AuditActorType;
  relatedRecordId: string | null;
  previousValue: string | null;
  updatedValue: string | null;
  correctionOfEventId: string | null;
  payload: Record<string, unknown>;
  createdAt: string;
}

export interface VerificationDecisionRecord {
  id: string;
  investigationId: string;
  investigationTitle?: string;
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
  createdAt: string;
}

export interface AuditStats {
  totalEvents: number;
  humanDecisions: number;
  aiEvents: number;
  systemEvents: number;
  correctionsLogged: number;
  actionsApproved: number;
  reportsGenerated: number;
}

export type CollisionScope = 'recall_vs_record' | 'record_vs_record';

export type CollisionVerdict = 'keep_separate' | 'review_alias_risk' | 'link_confirmed_alias';

export interface IdentityCollisionAttributeDiff {
  field: string;
  leftValue: string;
  rightValue: string;
  status: 'match' | 'conflict' | 'missing';
}

export interface IdentityCollisionItem {
  id: string;
  investigationId: string;
  scope: CollisionScope;
  verdict: CollisionVerdict;
  severity: 'critical' | 'high' | 'moderate';
  leftLabel: string;
  leftRef: string;
  leftMatchId?: string;
  leftRecordId?: string;
  rightLabel: string;
  rightRef: string;
  rightMatchId: string;
  rightRecordId: string;
  nameSimilarity: number;
  sharedSignals: string[];
  conflictingFields: string[];
  missingFields: string[];
  attributeComparison: IdentityCollisionAttributeDiff[];
  whySimilar: string;
  whySeparateOrLink: string;
  fuzzyGuardrailNote: string;
}

export interface EvidenceGapRecommendation {
  action: string;
  targetOwner: string;
  missingOrConflictingField: string;
  expectedImpact: string;
}

export interface EvidenceGapItem {
  id: string;
  investigationId: string;
  matchId: string;
  recordId: string;
  productName: string;
  classification: MatchClassification;
  reviewerDecision: ReviewerDecision;
  currentScore: number;
  priority: 'critical' | 'high' | 'medium';
  sourceType: BusinessRecordInput['sourceType'];
  sourceFile: string;
  sourceRowRef: string;
  warehouseName: string;
  supplierName: string;
  missingFields: string[];
  conflictingFields: string[];
  recommendedEvidence: EvidenceGapRecommendation[];
  resolutionGuidance: string;
}

export interface EvidenceSupplementInput {
  sku?: string;
  barcode?: string;
  modelNumber?: string;
  batchNumber?: string;
  packageSize?: string;
  manufacturer?: string;
  brand?: string;
  supplierName?: string;
  evidenceSource: string;
  notes?: string;
  reviewer?: string;
}

export type SyntheticChallengeCategory =
  | 'inconsistent_names'
  | 'missing_identifiers'
  | 'duplicate_records'
  | 'conflicting_attributes';

export interface SyntheticChallengeRecord extends BusinessRecordInput {
  challengeCategory: SyntheticChallengeCategory;
  duplicateOfRecordId?: string;
  expectedCollisionRisk?: boolean;
}

export interface SyntheticChallengeSuite {
  id: string;
  name: string;
  description: string;
  recallNoticeTitle: string;
  recall: ExtractedRecallData;
  records: SyntheticChallengeRecord[];
}

export interface SyntheticChallengeSuiteSummary {
  id: string;
  name: string;
  description: string;
  recallNoticeTitle: string;
  totalRecords: number;
  categoryCounts: Record<SyntheticChallengeCategory, number>;
  isSynthetic: true;
}

export interface ReadinessChallengeCaseResult {
  recordId: string;
  productName: string;
  sourceFile: string;
  sourceRowRef: string;
  challengeCategory: SyntheticChallengeCategory;
  groundTruth: boolean;
  groundTruthNote: string;
  predictedClassification: MatchClassification;
  predictedPositive: boolean;
  outcome: 'TP' | 'FP' | 'TN' | 'FN';
  score: number;
  isDuplicate: boolean;
  duplicateOfRecordId: string | null;
  detectedDuplicateOf: string | null;
  conflictingFields: string[];
  missingFields: string[];
  collisionFlagged: boolean;
}

export interface ReadinessChallengeCategoryMetrics {
  category: SyntheticChallengeCategory;
  label: string;
  totalRecords: number;
  truePositives: number;
  falsePositives: number;
  trueNegatives: number;
  falseNegatives: number;
  precision: number;
  recall: number;
  falseMatchRate: number;
  missedMatchRate: number;
}

export interface ReadinessChallengeResult {
  runId: string;
  suiteId: string;
  suiteName: string;
  isSynthetic: true;
  dataOriginLabel: string;
  executedAt: string;
  matchingConfigUsed: MatchingConfig;
  totalRecords: number;
  duplicateRecordsExpected: number;
  duplicateRecordsDetected: number;
  truePositives: number;
  falsePositives: number;
  trueNegatives: number;
  falseNegatives: number;
  precision: number;
  recall: number;
  f1Score: number;
  falseMatchRate: number;
  missedMatchRate: number;
  collisionsDetected: number;
  evidenceGapsDetected: number;
  categoryBreakdown: ReadinessChallengeCategoryMetrics[];
  cases: ReadinessChallengeCaseResult[];
}



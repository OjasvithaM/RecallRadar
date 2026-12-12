import type {
  ActionStatus,
  AuditCenterResponse,
  AuditEventItem,
  CollisionsAndGapsResponse,
  EvidenceGapItem,
  EvidenceSupplementInput,
  IdentityCollisionItem,
  ImpactAnalyticsResponse,
  ImpactGraphData,
  InvestigationSummary,
  MatchingConfig,
  OverviewResponse,
  ProductMatchCandidate,
  ProposedActionItem,
  ReadinessChallengeResult,
  ReadinessResponse,
  RecallBundleResponse,
  ReviewerDecision,
  SeverityLevel,
  SimulationResponse,
  StressTestResponse,
  SyntheticChallengeSuiteSummary,
} from '../types/recall';

async function request<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, init);
  const contentType = res.headers.get('content-type') || '';
  const data = contentType.includes('application/json') ? await res.json() : await res.text();
  if (!res.ok) {
    const message =
      typeof data === 'object' && data && 'error' in data
        ? String((data as { error: unknown }).error)
        : `Request failed with status ${res.status}`;
    throw new Error(message);
  }
  return data as T;
}

export const api = {
  listInvestigations: () => request<{ investigations: InvestigationSummary[] }>('/api/investigations'),

  createInvestigation: (body: { title: string; description: string; severity: SeverityLevel }) =>
    request<{ id: string; title: string; description: string; severity: SeverityLevel }>(
      '/api/investigations',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      }
    ),

  deleteInvestigation: (id: string) =>
    request<{ deleted: boolean }>(`/api/investigations/${id}`, { method: 'DELETE' }),

  loadDemoInvestigation: () =>
    request<{ investigationId: string; loaded: boolean }>('/api/investigations/load-demo', {
      method: 'POST',
    }),

  getOverview: (id: string) => request<OverviewResponse>(`/api/investigations/${id}/overview`),

  getRecallBundle: (id: string) => request<RecallBundleResponse>(`/api/investigations/${id}/recall`),

  uploadRecallNotice: (id: string, formData: FormData) =>
    request<RecallBundleResponse>(`/api/investigations/${id}/recall-notice`, {
      method: 'POST',
      body: formData,
    }),

  updateRecallField: (id: string, fieldId: string, value: string) =>
    request<RecallBundleResponse>(`/api/investigations/${id}/recall-fields/${fieldId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ value }),
    }),

  uploadDataset: (id: string, formData: FormData) =>
    request<{ importedCount: number; totalEvaluated: number }>(
      `/api/investigations/${id}/datasets`,
      {
        method: 'POST',
        body: formData,
      }
    ),

  getMatches: (id: string) =>
    request<{ matches: ProductMatchCandidate[] }>(`/api/investigations/${id}/matches`),

  submitMatchDecision: (
    matchId: string,
    body: { decision: ReviewerDecision; notes: string; reviewer?: string }
  ) =>
    request<{ updated: boolean }>(`/api/matches/${matchId}/decision`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    }),

  rematchInvestigation: (id: string) =>
    request<{ matches: ProductMatchCandidate[] }>(`/api/investigations/${id}/rematch`, {
      method: 'POST',
    }),

  getImpactGraph: (id: string) => request<ImpactGraphData>(`/api/investigations/${id}/graph`),

  getImpactAnalytics: (id: string) =>
    request<ImpactAnalyticsResponse>(`/api/investigations/${id}/analytics`),

  runSimulation: (
    id: string,
    body: { scenarioType: string; parameterValue: string; label: string }
  ) =>
    request<SimulationResponse>(`/api/investigations/${id}/simulate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    }),

  runStressTest: (id: string) =>
    request<StressTestResponse>(`/api/investigations/${id}/stress-test`, { method: 'POST' }),

  getActions: (id: string) =>
    request<{ actions: ProposedActionItem[] }>(`/api/investigations/${id}/actions`),

  transitionAction: (
    actionId: string,
    body: { status: ActionStatus; notes?: string; actor?: string }
  ) =>
    request<{ updated: boolean }>(`/api/actions/${actionId}/transition`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    }),

  getLedger: (id: string) =>
    request<{ events: AuditEventItem[] }>(`/api/investigations/${id}/ledger`),

  getAuditCenter: (params: {
    investigationId?: string;
    eventType?: string;
    search?: string;
    fromDate?: string;
    toDate?: string;
  }) => {
    const qs = new URLSearchParams();
    if (params.investigationId) qs.set('investigationId', params.investigationId);
    if (params.eventType) qs.set('eventType', params.eventType);
    if (params.search) qs.set('search', params.search);
    if (params.fromDate) qs.set('fromDate', params.fromDate);
    if (params.toDate) qs.set('toDate', params.toDate);
    return request<AuditCenterResponse>(`/api/audit?${qs.toString()}`);
  },

  appendAuditCorrection: (
    eventId: string,
    body: { reason: string; correctedValue: string; actor?: string }
  ) =>
    request<{ created: boolean; event: AuditEventItem }>(`/api/audit/${eventId}/correct`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    }),

  logReportExport: (
    investigationId: string,
    body: { reportType: string; format: string; actor?: string }
  ) =>
    request<{ logged: boolean; event: AuditEventItem }>(
      `/api/investigations/${investigationId}/reports/log-export`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      }
    ),

  recalculateImpactSnapshot: (investigationId: string) =>
    request<{ analytics: ImpactAnalyticsResponse; event: AuditEventItem }>(
      `/api/investigations/${investigationId}/impact/recalculate`,
      { method: 'POST' }
    ),

  getReadiness: (id: string) =>
    request<ReadinessResponse>(`/api/investigations/${id}/readiness`),

  getMatchingConfig: () =>
    request<{ config: MatchingConfig; defaults: MatchingConfig }>('/api/settings/matching'),

  saveMatchingConfig: (config: MatchingConfig) =>
    request<{ config: MatchingConfig }>('/api/settings/matching', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(config),
    }),

  getCollisionsAndGaps: (investigationId: string) =>
    request<CollisionsAndGapsResponse>(`/api/investigations/${investigationId}/collisions-and-gaps`),

  supplementMatchEvidence: (matchId: string, body: EvidenceSupplementInput) =>
    request<{
      updated: boolean;
      match: ProductMatchCandidate | null;
      collisions: IdentityCollisionItem[];
      evidenceGaps: EvidenceGapItem[];
    }>(`/api/matches/${matchId}/supplement-evidence`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    }),

  getReadinessChallengeSuites: () =>
    request<{
      suites: SyntheticChallengeSuiteSummary[];
      recentRuns: ReadinessChallengeResult[];
    }>('/api/readiness-challenge/suites'),

  runReadinessChallenge: (body: {
    suiteId: string;
    investigationId?: string | null;
    mode?: 'current' | 'strict';
  }) =>
    request<{
      result: ReadinessChallengeResult;
      recentRuns: ReadinessChallengeResult[];
    }>('/api/readiness-challenge/run', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    }),
};

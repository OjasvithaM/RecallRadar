import { useCallback, useEffect, useMemo, useState } from 'react';
import { NewInvestigationModal } from './components/layout/NewInvestigationModal';
import { Sidebar } from './components/layout/Sidebar';
import { ToastContainer, type ToastMessage } from './components/layout/ToastContainer';
import { TopBar } from './components/layout/TopBar';
import { ActionCentrePage } from './pages/ActionCentrePage';
import { EvidenceLedgerPage } from './pages/EvidenceLedgerPage';
import { IdentityVerificationPage } from './pages/IdentityVerificationPage';
import { ImpactAnalyticsPage } from './pages/ImpactAnalyticsPage';
import { ImpactExplorerPage } from './pages/ImpactExplorerPage';
import { OverviewPage } from './pages/OverviewPage';
import { ReadinessIntelligencePage } from './pages/ReadinessIntelligencePage';
import { RecallDNAPage } from './pages/RecallDNAPage';
import { RecallIntelligencePage } from './pages/RecallIntelligencePage';
import { SettingsPage } from './pages/SettingsPage';
import { SimulationLabPage } from './pages/SimulationLabPage';
import { api } from './services/api';
import type {
  ActionStatus,
  CollisionsAndGapsResponse,
  EvidenceSupplementInput,
  ImpactAnalyticsResponse,
  ImpactGraphData,
  InvestigationSummary,
  MatchingConfig,
  OverviewResponse,
  PageId,
  ProductMatchCandidate,
  ProposedActionItem,
  ReadinessResponse,
  RecallBundleResponse,
  ReviewerDecision,
  SeverityLevel,
} from './types/recall';

export default function App() {
  const [activePage, setActivePage] = useState<PageId>('overview');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [newModalOpen, setNewModalOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [backendHealthy, setBackendHealthy] = useState(false);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const [investigations, setInvestigations] = useState<InvestigationSummary[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const [overview, setOverview] = useState<OverviewResponse | null>(null);
  const [recallBundle, setRecallBundle] = useState<RecallBundleResponse | null>(null);
  const [matches, setMatches] = useState<ProductMatchCandidate[]>([]);
  const [graphData, setGraphData] = useState<ImpactGraphData | null>(null);
  const [analytics, setAnalytics] = useState<ImpactAnalyticsResponse | null>(null);
  const [actions, setActions] = useState<ProposedActionItem[]>([]);
  const [ledgerVersion, setLedgerVersion] = useState(0);
  const [readiness, setReadiness] = useState<ReadinessResponse | null>(null);
  const [collisionsAndGaps, setCollisionsAndGaps] = useState<CollisionsAndGapsResponse | null>(null);
  const [matchingConfig, setMatchingConfig] = useState<MatchingConfig | null>(null);

  const pushToast = useCallback((type: ToastMessage['type'], text: string) => {
    const id = `toast_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`;
    setToasts((prev) => [...prev, { id, type, text }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4500);
  }, []);

  const loadInvestigationData = useCallback(async (id: string) => {
    setLoading(true);
    try {
      const [ov, rec, mRes, gr, an, act, rd, cg] = await Promise.all([
        api.getOverview(id),
        api.getRecallBundle(id),
        api.getMatches(id),
        api.getImpactGraph(id),
        api.getImpactAnalytics(id),
        api.getActions(id),
        api.getReadiness(id),
        api.getCollisionsAndGaps(id),
      ]);
      setOverview(ov);
      setRecallBundle(rec);
      setMatches(mRes.matches);
      setGraphData(gr);
      setAnalytics(an);
      setActions(act.actions);
      setLedgerVersion((v) => v + 1);
      setReadiness(rd);
      setCollisionsAndGaps(cg);
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Failed to load investigation data.');
    } finally {
      setLoading(false);
    }
  }, [pushToast]);

  const refreshAll = useCallback(
    async (preferredId?: string) => {
      try {
        const [invRes, cfgRes] = await Promise.all([
          api.listInvestigations(),
          api.getMatchingConfig(),
        ]);
        setBackendHealthy(true);
        setMatchingConfig(cfgRes.config);
        setInvestigations(invRes.investigations);

        const targetId =
          preferredId && invRes.investigations.some((i) => i.id === preferredId)
            ? preferredId
            : activeId && invRes.investigations.some((i) => i.id === activeId)
            ? activeId
            : invRes.investigations[0]?.id ?? null;

        setActiveId(targetId);
        if (targetId) {
          await loadInvestigationData(targetId);
        } else {
          setOverview(null);
          setRecallBundle(null);
          setMatches([]);
          setGraphData(null);
          setAnalytics(null);
          setActions([]);
          setLedgerVersion((v) => v + 1);
          setReadiness(null);
          setCollisionsAndGaps(null);
          setLoading(false);
        }
      } catch (err) {
        setBackendHealthy(false);
        setLoading(false);
        pushToast('error', err instanceof Error ? err.message : 'Unable to reach RecallRadar API.');
      }
    },
    [activeId, loadInvestigationData, pushToast]
  );

  useEffect(() => {
    refreshAll();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleLoadDemo = async () => {
    setLoading(true);
    try {
      const res = await api.loadDemoInvestigation();
      await refreshAll(res.investigationId);
      pushToast('success', 'Loaded fictional demonstration investigation (Verdant Valley ABC Organic Almond Milk 1L).');
    } catch (err) {
      setLoading(false);
      pushToast('error', err instanceof Error ? err.message : 'Failed to load demo investigation.');
    }
  };

  const handleCreateInvestigation = async (data: {
    title: string;
    description: string;
    severity: SeverityLevel;
  }) => {
    const created = await api.createInvestigation(data);
    await refreshAll(created.id);
    setActivePage('recall-intelligence');
    pushToast('success', `Created investigation "${created.title}". Upload a recall notice to begin.`);
  };

  const handleDeleteInvestigation = async (id: string) => {
    await api.deleteInvestigation(id);
    pushToast('info', 'Investigation deleted from database.');
    await refreshAll();
  };

  const handleUploadNotice = async (formData: FormData) => {
    if (!activeId) return;
    await api.uploadRecallNotice(activeId, formData);
    await loadInvestigationData(activeId);
    pushToast('success', 'Extracted recall notice fields and updated Recall DNA.');
  };

  const handleUpdateField = async (fieldId: string, value: string) => {
    if (!activeId) return;
    await api.updateRecallField(activeId, fieldId, value);
    await loadInvestigationData(activeId);
    pushToast('success', 'Updated recall field and re-evaluated matching evidence.');
  };

  const handleDecision = async (
    matchId: string,
    decision: ReviewerDecision,
    notes: string,
    reviewer?: string
  ) => {
    if (!activeId) return;
    await api.submitMatchDecision(matchId, { decision, notes, reviewer });
    await loadInvestigationData(activeId);
    pushToast('success', `Recorded reviewer decision "${decision.replace('_', ' ')}".`);
  };

  const handleSupplementEvidence = async (
    matchId: string,
    body: EvidenceSupplementInput
  ) => {
    if (!activeId) return;
    await api.supplementMatchEvidence(matchId, body);
    await loadInvestigationData(activeId);
    pushToast('success', 'Updated record with new evidence and re-evaluated investigation.');
  };

  const handleTransitionAction = async (
    actionId: string,
    status: ActionStatus,
    notes: string
  ) => {
    if (!activeId) return;
    await api.transitionAction(actionId, { status, notes });
    await loadInvestigationData(activeId);
    pushToast('success', `Action transitioned to "${status.replace('_', ' ')}".`);
  };

  const handleUploadDataset = async (formData: FormData) => {
    if (!activeId) return;
    const res = await api.uploadDataset(activeId, formData);
    await loadInvestigationData(activeId);
    pushToast('success', `Imported ${res.importedCount} records and evaluated ${res.totalEvaluated} candidates.`);
  };

  const handleSaveConfig = async (cfg: MatchingConfig) => {
    const res = await api.saveMatchingConfig(cfg);
    setMatchingConfig(res.config);
    pushToast('success', 'Saved matching engine configuration.');
  };

  const handleRematch = async () => {
    if (!activeId) return;
    await api.rematchInvestigation(activeId);
    await loadInvestigationData(activeId);
    pushToast('success', 'Re-ran multi-stage matching across all records.');
  };

  const notifications = useMemo(() => {
    const items: Array<{ id: string; text: string; targetPage: PageId }> = [];
    const pendingMatches = matches.filter(
      (m) => (m.classification === 'probable' || m.classification === 'unresolved') && m.reviewerDecision === 'pending'
    );
    if (pendingMatches.length > 0) {
      items.push({
        id: 'notif-matches',
        text: `${pendingMatches.length} probable/unresolved product match(es) require human verification`,
        targetPage: 'identity-verification',
      });
    }
    const pendingApprovals = actions.filter((a) => a.status === 'recommended' || a.status === 'pending_approval');
    if (pendingApprovals.length > 0) {
      items.push({
        id: 'notif-actions',
        text: `${pendingApprovals.length} proposed recall action(s) awaiting approval`,
        targetPage: 'action-centre',
      });
    }
    return items;
  }, [matches, actions]);

  const pendingVerificationCount = matches.filter(
    (m) => (m.classification === 'probable' || m.classification === 'unresolved') && m.reviewerDecision === 'pending'
  ).length;

  return (
    <div className="min-h-screen bg-[#080D1A] text-slate-100 flex">
      <Sidebar
        activePage={activePage}
        onNavigate={setActivePage}
        mobileOpen={mobileNavOpen}
        onCloseMobile={() => setMobileNavOpen(false)}
        pendingCount={pendingVerificationCount}
      />

      <div className="flex-1 min-w-0 flex flex-col">
        <TopBar
          investigations={investigations}
          activeInvestigationId={activeId}
          onSelectInvestigation={(id) => {
            setActiveId(id);
            loadInvestigationData(id);
          }}
          searchQuery={searchQuery}
          onSearchChange={(q) => {
            setSearchQuery(q);
            if (q.trim() && activePage === 'overview') {
              setActivePage('identity-verification');
            }
          }}
          onOpenMobileNav={() => setMobileNavOpen(true)}
          onOpenNewInvestigation={() => setNewModalOpen(true)}
          onNavigate={setActivePage}
          backendHealthy={backendHealthy}
          notifications={notifications}
        />

        <main className="flex-1 p-4 lg:p-6 max-w-[1440px] w-full mx-auto">
          {activePage === 'overview' && (
            <OverviewPage
              overview={overview}
              loading={loading}
              hasInvestigations={investigations.length > 0}
              onLoadDemo={handleLoadDemo}
              onOpenNewInvestigation={() => setNewModalOpen(true)}
              onNavigate={setActivePage}
              onSelectInvestigation={(id) => {
                setActiveId(id);
                loadInvestigationData(id);
              }}
            />
          )}

          {activePage === 'recall-intelligence' && (
            <RecallIntelligencePage
              investigationId={activeId}
              bundle={recallBundle}
              loading={loading}
              onUploadNotice={handleUploadNotice}
              onUpdateField={handleUpdateField}
              onLoadDemo={handleLoadDemo}
            />
          )}

          {activePage === 'recall-dna' && (
            <RecallDNAPage
              bundle={recallBundle}
              matches={matches}
              loading={loading}
              onNavigate={setActivePage}
              onLoadDemo={handleLoadDemo}
            />
          )}

          {activePage === 'identity-verification' && (
            <IdentityVerificationPage
              bundle={recallBundle}
              matches={matches}
              collisionsAndGaps={collisionsAndGaps}
              loading={loading}
              searchQuery={searchQuery}
              onDecision={handleDecision}
              onSupplementEvidence={handleSupplementEvidence}
              onLoadDemo={handleLoadDemo}
            />
          )}

          {activePage === 'impact-explorer' && (
            <ImpactExplorerPage
              graphData={graphData}
              loading={loading}
              onLogSnapshot={
                activeId
                  ? async () => {
                      await api.recalculateImpactSnapshot(activeId);
                      await loadInvestigationData(activeId);
                      pushToast('success', 'Logged impact traceability snapshot to Evidence & Audit.');
                    }
                  : undefined
              }
              onLoadDemo={handleLoadDemo}
            />
          )}

          {activePage === 'impact-analytics' && (
            <ImpactAnalyticsPage
              investigationId={activeId}
              analytics={analytics}
              loading={loading}
              onReportExported={async (reportType, format) => {
                if (!activeId) return;
                if (format === 'PDF') {
                  await api.logReportExport(activeId, { reportType, format });
                }
                await loadInvestigationData(activeId);
              }}
              onLoadDemo={handleLoadDemo}
            />
          )}

          {activePage === 'simulation-lab' && (
            <SimulationLabPage
              investigationId={activeId}
              hasMatches={matches.length > 0}
              loading={loading}
              onRunSimulation={async (body) => {
                const res = await api.runSimulation(activeId!, body);
                setLedgerVersion((v) => v + 1);
                return res;
              }}
              onRunStressTest={async () => {
                const res = await api.runStressTest(activeId!);
                setLedgerVersion((v) => v + 1);
                return res;
              }}
              onLoadDemo={handleLoadDemo}
            />
          )}

          {activePage === 'action-centre' && (
            <ActionCentrePage
              actions={actions}
              loading={loading}
              onTransition={handleTransitionAction}
              onLoadDemo={handleLoadDemo}
            />
          )}

          {activePage === 'evidence-ledger' && (
            <EvidenceLedgerPage
              activeInvestigationId={activeId}
              investigations={investigations}
              ledgerVersion={ledgerVersion}
              loading={loading}
              onNavigate={(page, invId) => {
                if (invId && invId !== activeId) {
                  setActiveId(invId);
                  void loadInvestigationData(invId);
                }
                setActivePage(page);
              }}
              onAuditMutated={async () => {
                if (activeId) {
                  await loadInvestigationData(activeId);
                }
              }}
              onLoadDemo={handleLoadDemo}
            />
          )}

          {activePage === 'readiness-intelligence' && (
            <ReadinessIntelligencePage
              activeInvestigationId={activeId}
              readiness={readiness}
              loading={loading}
              onChallengeExecuted={() => setLedgerVersion((v) => v + 1)}
              onLoadDemo={handleLoadDemo}
            />
          )}

          {activePage === 'settings' && (
            <SettingsPage
              investigationId={activeId}
              investigations={investigations}
              config={matchingConfig}
              onSaveConfig={handleSaveConfig}
              onRematch={handleRematch}
              onUploadDataset={handleUploadDataset}
              onDeleteInvestigation={handleDeleteInvestigation}
            />
          )}
        </main>
      </div>

      <NewInvestigationModal
        open={newModalOpen}
        onClose={() => setNewModalOpen(false)}
        onCreate={handleCreateInvestigation}
      />

      <ToastContainer
        toasts={toasts}
        onDismiss={(id) => setToasts((prev) => prev.filter((t) => t.id !== id))}
      />
    </div>
  );
}

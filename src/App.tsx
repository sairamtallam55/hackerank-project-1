import { useMemo, useState } from 'react';
import {
  BarChart3,
  Database,
  Download,
  FileSpreadsheet,
  Menu,
  ShieldCheck,
  X,
} from 'lucide-react';
import { BatchOutputView } from './components/BatchOutputView';
import { CampaignsDataView } from './components/CampaignsDataView';
import { DecisionWorkbench } from './components/DecisionWorkbench';
import { EvaluationAuditView } from './components/EvaluationAuditView';
import { buildAgencyDataset } from './engine/dataset';
import { generateOutputCsv, runIndependentEvaluation } from './engine/evaluator';
import { solveAllRequests, solveRequestDeterministically } from './engine/tools';
import type {
  AgencyDataset,
  AgentDecision,
  EvaluationReport,
  MarketingRequest,
} from './engine/types';

type NavView = 'workbench' | 'campaigns' | 'batch' | 'evaluation';

const NAV_ITEMS: { id: NavView; label: string; breadcrumb: string; icon: typeof BarChart3 }[] = [
  {
    id: 'workbench',
    label: 'Decision Workbench',
    breadcrumb: 'Decision Workbench',
    icon: BarChart3,
  },
  {
    id: 'campaigns',
    label: 'Campaigns & Data',
    breadcrumb: 'Campaigns & Data',
    icon: Database,
  },
  {
    id: 'batch',
    label: 'Batch 500 & Output',
    breadcrumb: 'Batch 500 & Output',
    icon: FileSpreadsheet,
  },
  {
    id: 'evaluation',
    label: 'Evaluation & Audit',
    breadcrumb: 'Evaluation & Audit',
    icon: ShieldCheck,
  },
];

export default function App() {
  const defaultDataset = useMemo(() => buildAgencyDataset(), []);
  const [dataset, setDataset] = useState<AgencyDataset>(defaultDataset);
  const [isCustomRequestsLoaded, setIsCustomRequestsLoaded] = useState(false);

  const initialDecisions = useMemo(() => solveAllRequests(defaultDataset), [defaultDataset]);
  const [decisionsByCase, setDecisionsByCase] = useState<Record<string, AgentDecision>>(() => {
    const map: Record<string, AgentDecision> = {};
    for (const d of initialDecisions) map[d.case_id] = d;
    return map;
  });

  const [evaluationReport, setEvaluationReport] = useState<EvaluationReport | null>(() =>
    runIndependentEvaluation(defaultDataset, initialDecisions)
  );

  const [activeView, setActiveView] = useState<NavView>('workbench');
  const [selectedCaseId, setSelectedCaseId] = useState<string>(defaultDataset.requests[0].case_id);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const orderedDecisions = useMemo(
    () =>
      dataset.requests
        .map((r) => decisionsByCase[r.case_id])
        .filter((d): d is AgentDecision => Boolean(d)),
    [dataset.requests, decisionsByCase]
  );

  function handleRunBatchAll() {
    const all = solveAllRequests(dataset);
    const map: Record<string, AgentDecision> = {};
    for (const d of all) map[d.case_id] = d;
    setDecisionsByCase(map);
    setEvaluationReport(runIndependentEvaluation(dataset, all));
  }

  function handleRunEvaluation() {
    const current =
      orderedDecisions.length === dataset.requests.length
        ? orderedDecisions
        : solveAllRequests(dataset);
    if (orderedDecisions.length !== dataset.requests.length) {
      const map: Record<string, AgentDecision> = {};
      for (const d of current) map[d.case_id] = d;
      setDecisionsByCase(map);
    }
    setEvaluationReport(runIndependentEvaluation(dataset, current));
  }

  function handleDecisionUpdated(updated: AgentDecision) {
    setDecisionsByCase((prev) => ({
      ...prev,
      [updated.case_id]: updated,
    }));
  }

  function handleImportCustomRequests(customRequests: MarketingRequest[]) {
    const nextDataset: AgencyDataset = {
      ...defaultDataset,
      requests: customRequests,
    };
    const nextDecisions = solveAllRequests(nextDataset);
    const map: Record<string, AgentDecision> = {};
    for (const d of nextDecisions) map[d.case_id] = d;
    setDataset(nextDataset);
    setIsCustomRequestsLoaded(true);
    setDecisionsByCase(map);
    setEvaluationReport(runIndependentEvaluation(nextDataset, nextDecisions));
    if (customRequests.length > 0) {
      setSelectedCaseId(customRequests[0].case_id);
    }
  }

  function handleResetDefaultDataset() {
    const all = solveAllRequests(defaultDataset);
    const map: Record<string, AgentDecision> = {};
    for (const d of all) map[d.case_id] = d;
    setDataset(defaultDataset);
    setIsCustomRequestsLoaded(false);
    setDecisionsByCase(map);
    setEvaluationReport(runIndependentEvaluation(defaultDataset, all));
    setSelectedCaseId(defaultDataset.requests[0].case_id);
  }

  function handleQuickExportCsv() {
    const csv = generateOutputCsv(orderedDecisions);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'output.csv';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }

  const activeNavMeta = NAV_ITEMS.find((n) => n.id === activeView)!;

  return (
    <div className="min-h-screen bg-white text-slate-900 flex">
      {/* Desktop Left Sidebar */}
      <aside className="hidden md:flex md:w-60 md:flex-col md:fixed md:inset-y-0 border-r border-slate-200 bg-slate-50">
        <div className="h-14 px-5 flex items-center border-b border-slate-200">
          <span className="font-display text-base font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0">
            Meridian
          </span>
        </div>

        <nav aria-label="Primary Navigation" className="flex-1 px-3 py-4 space-y-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeView === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveView(item.id)}
                className={`w-full flex items-center gap-2.5 px-3 py-2 text-sm font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-white text-blue-700 border border-slate-200 shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100/80 border border-transparent'
                }`}
              >
                <Icon aria-hidden="true" className="w-4 h-4 shrink-0" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-slate-200 text-xs text-slate-500 space-y-1">
          <div className="font-medium text-slate-700">Campaign Repository</div>
          <div className="font-mono tabular-nums">
            {dataset.campaigns.length} campaigns · {dataset.requests.length} requests
          </div>
          <div>12 specialized tools · Hybrid RAG</div>
        </div>
      </aside>

      {/* Mobile Navigation Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 md:hidden flex">
          <div
            className="fixed inset-0 bg-slate-900/40"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative w-64 max-w-[80vw] bg-slate-50 border-r border-slate-200 flex flex-col z-10">
            <div className="h-14 px-5 flex items-center justify-between border-b border-slate-200">
              <span className="font-display text-base font-bold text-slate-900">Meridian</span>
              <button
                type="button"
                aria-label="Close navigation menu"
                onClick={() => setMobileMenuOpen(false)}
                className="p-2 text-slate-600 hover:text-slate-900"
              >
                <X aria-hidden="true" className="w-4 h-4" />
              </button>
            </div>
            <nav aria-label="Mobile Navigation" className="p-3 space-y-1">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const active = activeView === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setActiveView(item.id);
                      setMobileMenuOpen(false);
                    }}
                    className={`w-full flex items-center gap-2.5 px-3 py-2.5 text-sm font-medium rounded-md ${
                      active
                        ? 'bg-white text-blue-700 border border-slate-200'
                        : 'text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    <Icon aria-hidden="true" className="w-4 h-4 shrink-0" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>
          </aside>
        </div>
      )}

      {/* Main Content Shell */}
      <div className="flex-1 md:pl-60 flex flex-col min-w-0">
        {/* Top Contextual Header */}
        <header className="h-14 sticky top-0 z-20 bg-white border-b border-slate-200 px-4 sm:px-6 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              aria-label="Open navigation menu"
              onClick={() => setMobileMenuOpen(true)}
              className="md:hidden p-2 -ml-2 text-slate-600 hover:text-slate-900"
            >
              <Menu aria-hidden="true" className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="text-slate-400 hidden sm:inline whitespace-nowrap">Meridian</span>
              <span aria-hidden="true" className="text-slate-300 hidden sm:inline">
                /
              </span>
              <span className="font-semibold text-slate-900 truncate">
                {activeNavMeta.breadcrumb}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={handleQuickExportCsv}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
            >
              <Download aria-hidden="true" className="w-3.5 h-3.5" />
              Export output.csv
            </button>
            {activeView !== 'batch' && (
              <button
                type="button"
                onClick={() => {
                  handleRunBatchAll();
                  setActiveView('batch');
                }}
                className="hidden sm:inline-flex items-center px-4 py-2 text-xs font-medium text-white bg-blue-700 rounded-md hover:bg-blue-800 transition-colors whitespace-nowrap shrink-0"
              >
                Run All {dataset.requests.length}
              </button>
            )}
          </div>
        </header>

        {/* Active View Viewport */}
        <main className="flex-1 p-4 sm:p-6 max-w-[1360px] w-full mx-auto">
          {activeView === 'workbench' && (
            <DecisionWorkbench
              dataset={dataset}
              selectedCaseId={selectedCaseId}
              onSelectCaseId={setSelectedCaseId}
              decisionsByCase={decisionsByCase}
              onDecisionUpdated={handleDecisionUpdated}
              onRunDeterministicCase={(req) => solveRequestDeterministically(req, dataset)}
            />
          )}

          {activeView === 'campaigns' && (
            <CampaignsDataView
              dataset={dataset}
              isCustomRequestsLoaded={isCustomRequestsLoaded}
              onImportCustomRequests={handleImportCustomRequests}
              onResetDefaultDataset={handleResetDefaultDataset}
            />
          )}

          {activeView === 'batch' && (
            <BatchOutputView
              decisions={orderedDecisions}
              totalRequestCount={dataset.requests.length}
              expectedCaseIds={dataset.requests.map((r) => r.case_id)}
              onRunBatchAll={handleRunBatchAll}
              onInspectCase={(caseId) => {
                setSelectedCaseId(caseId);
                setActiveView('workbench');
              }}
            />
          )}

          {activeView === 'evaluation' && (
            <EvaluationAuditView
              report={evaluationReport}
              onRunEvaluation={handleRunEvaluation}
            />
          )}
        </main>
      </div>
    </div>
  );
}

import { useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Eye,
  Play,
  Search,
  Sparkles,
  Terminal,
  XCircle,
} from 'lucide-react';
import { calculateCostPerOutcome, calculateNetValue } from '../engine/mathOptimizer';
import type {
  AgencyDataset,
  AgentDecision,
  CreativeAsset,
  MarketingRequest,
  RequestObjective,
} from '../engine/types';

interface DecisionWorkbenchProps {
  dataset: AgencyDataset;
  selectedCaseId: string;
  onSelectCaseId: (caseId: string) => void;
  decisionsByCase: Record<string, AgentDecision>;
  onDecisionUpdated: (decision: AgentDecision) => void;
  onRunDeterministicCase: (request: MarketingRequest) => AgentDecision;
}

const OBJECTIVE_LABELS: Record<RequestObjective, string> = {
  max_net_value: 'Net Value',
  min_cost_per_outcome: 'Min CPO',
  max_confirmed_outcomes: 'Max Outcomes',
  causal_creative_edit: 'Causal Edit',
  historical_benchmark: 'Benchmark',
};

function formatCurrency(val: number | null | undefined): string {
  if (val === null || val === undefined) return '—';
  return `$${val.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function CreativePreviewCard({ creative }: { creative: CreativeAsset }) {
  const [imgFailed, setImgFailed] = useState(false);

  return (
    <div className="border border-slate-200 rounded-lg bg-white overflow-hidden flex flex-col">
      <div className="aspect-[4/3] bg-slate-100 relative overflow-hidden border-b border-slate-200">
        {creative.asset_url && !imgFailed ? (
          <img
            src={creative.asset_url}
            alt={`${creative.creative_id} — ${creative.headline}`}
            referrerPolicy="no-referrer"
            onError={() => setImgFailed(true)}
            className="w-full h-full object-cover"
          />
        ) : (
          <div className="w-full h-full flex flex-col items-center justify-center p-6 text-center bg-gradient-to-br from-slate-50 to-slate-100">
            <span className="font-mono text-xs text-slate-500">{creative.creative_id}</span>
            <p className="mt-2 text-sm font-semibold text-slate-800 max-w-[220px]">
              {creative.headline}
            </p>
            <span className="mt-1 text-xs text-slate-500">
              {creative.format.replace(/_/g, ' ')} · {creative.aspect_ratio}
            </span>
          </div>
        )}
      </div>

      <div className="p-4 flex-1 flex flex-col gap-3">
        <div className="flex items-baseline justify-between gap-2">
          <h4 className="text-sm font-semibold text-slate-900">
            {creative.creative_id} ({creative.version_label.toUpperCase()})
          </h4>
          <span className="font-mono text-xs text-slate-500 tabular-nums">
            {creative.launch_date}
          </span>
        </div>

        <p className="text-sm text-slate-700 leading-relaxed">{creative.visual_messaging}</p>

        <dl className="grid grid-cols-2 gap-x-4 gap-y-2 pt-2 border-t border-slate-100 text-xs">
          <div>
            <dt className="text-slate-500">CTA Copy</dt>
            <dd className="font-medium text-slate-900 mt-0.5">{creative.cta_text}</dd>
          </div>
          <div>
            <dt className="text-slate-500">Format</dt>
            <dd className="font-medium text-slate-900 mt-0.5">
              {creative.format.replace(/_/g, ' ')}
            </dd>
          </div>
          <div>
            <dt className="text-slate-500">Product Visibility</dt>
            <dd className="font-medium text-slate-900 mt-0.5 capitalize">
              {creative.product_visibility}
            </dd>
          </div>
          <div>
            <dt className="text-slate-500">CTA Clarity</dt>
            <dd className="font-medium text-slate-900 mt-0.5 capitalize">{creative.cta_clarity}</dd>
          </div>
        </dl>

        <p className="text-xs text-slate-500 pt-2 border-t border-slate-100">
          Edit log: {creative.edit_summary}
        </p>
      </div>
    </div>
  );
}

export function DecisionWorkbench({
  dataset,
  selectedCaseId,
  onSelectCaseId,
  decisionsByCase,
  onDecisionUpdated,
  onRunDeterministicCase,
}: DecisionWorkbenchProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [objectiveFilter, setObjectiveFilter] = useState<'all' | RequestObjective>('all');
  const [activeTab, setActiveTab] = useState<'decision' | 'trace' | 'constraints' | 'creatives'>(
    'decision'
  );
  const [geminiLoading, setGeminiLoading] = useState(false);
  const [geminiError, setGeminiError] = useState<string | null>(null);
  const [visionLoading, setVisionLoading] = useState(false);
  const [visionResult, setVisionResult] = useState<{
    creative_ids: string[];
    analysis: string;
    inspected_images: number;
  } | null>(null);
  const [visionError, setVisionError] = useState<string | null>(null);

  const filteredRequests = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return dataset.requests.filter((r) => {
      if (objectiveFilter !== 'all' && r.objective !== objectiveFilter) return false;
      if (!q) return true;
      return (
        r.case_id.toLowerCase().includes(q) ||
        r.campaign_id.toLowerCase().includes(q) ||
        r.question.toLowerCase().includes(q) ||
        r.success_event.toLowerCase().includes(q)
      );
    });
  }, [dataset.requests, searchQuery, objectiveFilter]);

  const selectedRequest = useMemo(
    () => dataset.requests.find((r) => r.case_id === selectedCaseId) ?? dataset.requests[0],
    [dataset.requests, selectedCaseId]
  );

  const campaign = useMemo(
    () => dataset.campaigns.find((c) => c.campaign_id === selectedRequest.campaign_id)!,
    [dataset.campaigns, selectedRequest.campaign_id]
  );

  const campaignPerf = useMemo(
    () => dataset.performance.filter((p) => p.campaign_id === campaign.campaign_id),
    [dataset.performance, campaign.campaign_id]
  );

  const campaignCreatives = useMemo(
    () => dataset.creatives.filter((c) => c.campaign_id === campaign.campaign_id),
    [dataset.creatives, campaign.campaign_id]
  );

  const decision = decisionsByCase[selectedRequest.case_id];

  async function handleRunGeminiAgent() {
    setGeminiLoading(true);
    setGeminiError(null);
    try {
      const res = await fetch('/api/agent/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ request: selectedRequest }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || `Server error (${res.status})`);
      }
      if (data.decision) {
        onDecisionUpdated(data.decision);
      }
    } catch (err) {
      setGeminiError(err instanceof Error ? err.message : 'Unable to reach Gemini agent endpoint.');
    } finally {
      setGeminiLoading(false);
    }
  }

  function handleRunVerifiedSolver() {
    setGeminiError(null);
    const computed = onRunDeterministicCase(selectedRequest);
    onDecisionUpdated(computed);
  }

  async function handleInspectCreativesVision() {
    setVisionLoading(true);
    setVisionError(null);
    setVisionResult(null);
    try {
      const pair = campaignCreatives.slice(0, 2).map((c) => c.creative_id);
      const res = await fetch('/api/agent/inspect-creative', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ creative_ids: pair }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || `Creative inspection failed (${res.status})`);
      }
      setVisionResult(data);
    } catch (err) {
      setVisionError(err instanceof Error ? err.message : 'Creative vision inspection failed.');
    } finally {
      setVisionLoading(false);
    }
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Left Queue Panel */}
      <section
        aria-label="Marketing Requests Queue"
        className="lg:col-span-4 border border-slate-200 rounded-lg bg-white flex flex-col lg:max-h-[calc(100vh-120px)]"
      >
        <div className="p-4 border-b border-slate-200 space-y-3">
          <div className="flex items-baseline justify-between">
            <h2 className="text-sm font-semibold text-slate-900">Marketing Requests</h2>
            <span className="font-mono text-xs text-slate-500 tabular-nums">
              {filteredRequests.length} / {dataset.requests.length}
            </span>
          </div>

          <div className="relative">
            <Search
              aria-hidden="true"
              className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
            />
            <input
              type="search"
              aria-label="Search marketing requests"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Filter case ID, campaign, event..."
              className="w-full pl-9 pr-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-md text-slate-900 placeholder:text-slate-400 focus:outline-none focus:bg-white focus:border-blue-600 focus:ring-1 focus:ring-blue-600"
            />
          </div>

          <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-md">
            {(
              [
                { id: 'all', label: 'All' },
                { id: 'max_net_value', label: 'Net Value' },
                { id: 'min_cost_per_outcome', label: 'Min CPO' },
                { id: 'max_confirmed_outcomes', label: 'Outcomes' },
                { id: 'causal_creative_edit', label: 'Causal' },
                { id: 'historical_benchmark', label: 'Benchmark' },
              ] as const
            ).map((obj) => (
              <button
                key={obj.id}
                type="button"
                onClick={() => setObjectiveFilter(obj.id)}
                className={`px-2 py-1 text-xs font-medium rounded whitespace-nowrap shrink-0 transition-colors ${
                  objectiveFilter === obj.id
                    ? 'bg-white text-slate-900 shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {obj.label}
              </button>
            ))}
          </div>
        </div>

        <div className="overflow-y-auto divide-y divide-slate-100 max-h-[380px] lg:max-h-none flex-1">
          {filteredRequests.slice(0, 80).map((req) => {
            const isSelected = req.case_id === selectedRequest.case_id;
            const dec = decisionsByCase[req.case_id];
            return (
              <button
                key={req.case_id}
                type="button"
                onClick={() => {
                  onSelectCaseId(req.case_id);
                  setGeminiError(null);
                  setVisionResult(null);
                  setVisionError(null);
                }}
                className={`w-full text-left px-4 py-3 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-blue-600 ${
                  isSelected ? 'bg-blue-50/70' : 'hover:bg-slate-50'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span
                    className={`font-mono text-xs font-semibold tabular-nums ${
                      isSelected ? 'text-blue-700' : 'text-slate-900'
                    }`}
                  >
                    {req.case_id}
                  </span>
                  <span className="font-mono text-xs text-slate-600 tabular-nums">
                    ${req.budget_usd.toLocaleString()}
                  </span>
                </div>
                <p className="mt-1 text-xs text-slate-700 line-clamp-2 leading-relaxed">
                  {req.question}
                </p>
                <div className="mt-1.5 flex items-center gap-1.5 text-xs text-slate-500">
                  <span>{req.campaign_id}</span>
                  <span aria-hidden="true">·</span>
                  <span>{OBJECTIVE_LABELS[req.objective]}</span>
                  {dec && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span
                        className={
                          dec.recommended_action === 'FUND'
                            ? 'text-emerald-700 font-medium'
                            : dec.recommended_action === 'HOLD_DEADLINE_EXPIRED'
                              ? 'text-red-700 font-medium'
                              : 'text-amber-700 font-medium'
                        }
                      >
                        {dec.recommended_action.replace(/_/g, ' ')}
                      </span>
                    </>
                  )}
                </div>
              </button>
            );
          })}

          {filteredRequests.length === 0 && (
            <div className="p-8 text-center">
              <p className="text-sm text-slate-600">No requests match your search filter.</p>
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setObjectiveFilter('all');
                }}
                className="mt-3 px-3 py-1.5 text-xs font-medium text-blue-700 hover:text-blue-800"
              >
                Reset filters
              </button>
            </div>
          )}
        </div>
      </section>

      {/* Right Decision Workbench */}
      <section aria-label="Case Analysis Workbench" className="lg:col-span-8 space-y-6">
        {/* Request Context Header */}
        <div className="border border-slate-200 rounded-lg bg-white p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4">
            <div className="space-y-1.5 min-w-0">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500">
                <span className="font-mono font-semibold text-slate-900">
                  {selectedRequest.case_id}
                </span>
                <span aria-hidden="true">·</span>
                <span>{campaign.campaign_id}</span>
                <span aria-hidden="true">·</span>
                <span>{campaign.client_name}</span>
                <span aria-hidden="true">·</span>
                <span>{OBJECTIVE_LABELS[selectedRequest.objective]}</span>
              </div>
              <h1 className="text-lg font-semibold text-slate-900 leading-snug">
                {campaign.campaign_name}
              </h1>
              <p className="text-sm text-slate-700 leading-relaxed">{selectedRequest.question}</p>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={handleRunVerifiedSolver}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
              >
                <Play aria-hidden="true" className="w-3.5 h-3.5" />
                Run Verified Solver
              </button>
              <button
                type="button"
                onClick={handleRunGeminiAgent}
                disabled={geminiLoading}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-blue-700 rounded-md hover:bg-blue-800 disabled:opacity-60 transition-colors whitespace-nowrap shrink-0"
              >
                <Sparkles aria-hidden="true" className="w-3.5 h-3.5" />
                {geminiLoading ? 'Running Agent...' : 'Run Gemini Agent'}
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 pt-4 border-t border-slate-100 text-xs">
            <div>
              <div className="text-slate-500">Available Budget</div>
              <div className="mt-1 font-mono text-sm font-semibold text-slate-900 tabular-nums">
                ${selectedRequest.budget_usd.toLocaleString()}
              </div>
            </div>
            <div>
              <div className="text-slate-500">Success Event</div>
              <div
                title={selectedRequest.success_event}
                className="mt-1 font-mono text-xs font-medium text-slate-900 truncate"
              >
                {selectedRequest.success_event}
              </div>
            </div>
            <div>
              <div className="text-slate-500">Hard Guardrail</div>
              <div className="mt-1 font-mono text-xs font-medium text-slate-900 tabular-nums whitespace-nowrap">
                {selectedRequest.secondary_metric.replace(/_pct$/, '').replace(/_rate$/, '').replace(/_/g, ' ')}{' '}
                {selectedRequest.secondary_operator} {selectedRequest.secondary_limit_pct}%
              </div>
            </div>
            <div>
              <div className="text-slate-500">Timeline (As Of / Deadline)</div>
              <div
                className={`mt-1 font-mono text-xs font-medium tabular-nums ${
                  selectedRequest.as_of_date > selectedRequest.decision_deadline
                    ? 'text-red-700'
                    : 'text-slate-900'
                }`}
              >
                {selectedRequest.as_of_date} / {selectedRequest.decision_deadline}
              </div>
            </div>
          </div>

          {geminiError && (
            <div
              role="alert"
              className="p-3.5 rounded-md border border-red-200 bg-red-50 flex items-start gap-2.5 text-xs text-red-800"
            >
              <AlertCircle aria-hidden="true" className="w-4 h-4 shrink-0 mt-0.5 text-red-700" />
              <div className="space-y-1">
                <p className="font-medium">Live Gemini Agent Error</p>
                <p>{geminiError}</p>
              </div>
            </div>
          )}
        </div>

        {/* Sub-Navigation Tabs */}
        <div className="border-b border-slate-200 flex items-center gap-6 overflow-x-auto">
          {(
            [
              { id: 'decision', label: 'Decision & Budget' },
              {
                id: 'trace',
                label: `Tool Trace (${decision ? decision.tool_traces.length : 0})`,
              },
              { id: 'constraints', label: `Constraints & Math (${campaignPerf.length})` },
              { id: 'creatives', label: `Creative Inspector (${campaignCreatives.length})` },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`pb-3 text-sm font-medium border-b-2 transition-colors whitespace-nowrap shrink-0 ${
                activeTab === tab.id
                  ? 'border-blue-700 text-blue-700'
                  : 'border-transparent text-slate-600 hover:text-slate-900'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Tab 1: Decision & Budget */}
        {activeTab === 'decision' && (
          <div className="space-y-6">
            {!decision ? (
              <div className="border border-slate-200 rounded-lg p-10 text-center bg-slate-50/50">
                <p className="text-sm font-medium text-slate-900">
                  No decision computed for {selectedRequest.case_id} yet.
                </p>
                <p className="mt-1 text-xs text-slate-600">
                  Run the live Gemini tool-calling agent or the verified mathematical solver above.
                </p>
              </div>
            ) : (
              <>
                {/* Executive Recommendation */}
                <div className="border border-slate-200 rounded-lg bg-white p-6 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5">
                      {decision.validation.passed ? (
                        <CheckCircle2 aria-hidden="true" className="w-5 h-5 text-emerald-700" />
                      ) : (
                        <XCircle aria-hidden="true" className="w-5 h-5 text-red-700" />
                      )}
                      <h2 className="text-base font-semibold text-slate-900">
                        Action: {decision.recommended_action.replace(/_/g, ' ')}
                      </h2>
                    </div>
                    <div className="text-xs text-slate-500 flex items-center gap-2">
                      <span>
                        {decision.engine_mode === 'gemini_live_agent'
                          ? 'Gemini 4 Hydrogen Agent'
                          : 'Verified Deterministic Solver'}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums text-slate-900 font-medium">
                        Allocated ${decision.total_allocated_usd.toLocaleString()} / $
                        {selectedRequest.budget_usd.toLocaleString()}
                      </span>
                    </div>
                  </div>

                  <p className="text-sm text-slate-800 leading-relaxed whitespace-pre-line">
                    {decision.recommendation_narrative}
                  </p>

                  {/* Validation Audit Strip */}
                  <div className="pt-4 border-t border-slate-100 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                    {decision.validation.checks.map((chk) => (
                      <div key={chk.name} className="text-xs space-y-0.5">
                        <div className="flex items-baseline gap-1.5 font-medium">
                          <span
                            className={`font-mono text-[11px] shrink-0 ${
                              chk.passed ? 'text-emerald-700' : 'text-red-700'
                            }`}
                          >
                            {chk.passed ? 'PASS' : 'FAIL'}
                          </span>
                          <span className="text-slate-900">{chk.name}</span>
                        </div>
                        <p className="text-slate-500">{chk.detail}</p>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Causal Assessment (when present) */}
                {decision.causal_assessment && (
                  <div className="border border-slate-200 rounded-lg bg-white p-6 space-y-4">
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <h3 className="text-sm font-semibold text-slate-900">
                        Causal Creative Edit Assessment ({decision.causal_assessment.ad_id})
                      </h3>
                      <span
                        className={`font-mono text-xs font-semibold ${
                          decision.causal_assessment.verdict === 'supported'
                            ? 'text-emerald-700'
                            : 'text-amber-700'
                        }`}
                      >
                        Verdict: {decision.causal_assessment.verdict.replace(/_/g, ' ').toUpperCase()}
                      </span>
                    </div>

                    <p className="text-sm text-slate-700 leading-relaxed">
                      {decision.causal_assessment.summary}
                    </p>

                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 pt-3 border-t border-slate-100 text-xs">
                      <div>
                        <span className="text-slate-500">Baseline ({decision.causal_assessment.baseline_creative_id})</span>
                        <div className="font-mono font-semibold text-slate-900 mt-0.5 tabular-nums">
                          {formatCurrency(decision.causal_assessment.baseline_cpo_usd)} CPO
                        </div>
                      </div>
                      <div>
                        <span className="text-slate-500">Edited ({decision.causal_assessment.edited_creative_id})</span>
                        <div className="font-mono font-semibold text-slate-900 mt-0.5 tabular-nums">
                          {formatCurrency(decision.causal_assessment.edited_cpo_usd)} CPO (
                          {decision.causal_assessment.delta_pct !== null
                            ? `${decision.causal_assessment.delta_pct > 0 ? '+' : ''}${decision.causal_assessment.delta_pct}%`
                            : 'N/A'}
                          )
                        </div>
                      </div>
                      <div>
                        <span className="text-slate-500">Confounders Detected</span>
                        <div className="font-mono font-semibold text-slate-900 mt-0.5 tabular-nums">
                          {decision.causal_assessment.confounders.length}
                        </div>
                      </div>
                    </div>

                    {decision.causal_assessment.confounders.length > 0 && (
                      <ul className="space-y-1 text-xs text-amber-800 pt-2 border-t border-slate-100">
                        {decision.causal_assessment.confounders.map((c) => (
                          <li key={c}>Confounder: {c}</li>
                        ))}
                      </ul>
                    )}
                  </div>
                )}

                {/* Historical Benchmark Assessment (when present) */}
                {decision.benchmark_assessment && (
                  <div className="border border-slate-200 rounded-lg bg-white p-6 space-y-4">
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <h3 className="text-sm font-semibold text-slate-900">
                        Historical Benchmark Audit ({decision.benchmark_assessment.benchmark_id})
                      </h3>
                      <span
                        className={`font-mono text-xs font-semibold ${
                          decision.benchmark_assessment.verdict === 'valid_benchmark'
                            ? 'text-emerald-700'
                            : 'text-red-700'
                        }`}
                      >
                        {decision.benchmark_assessment.verdict.replace(/_/g, ' ').toUpperCase()}
                      </span>
                    </div>

                    <p className="text-xs text-slate-600">
                      Reference: {decision.benchmark_assessment.reference_campaign_name} · Benchmark
                      Value:{' '}
                      <span className="font-mono font-semibold text-slate-900 tabular-nums">
                        {formatCurrency(decision.benchmark_assessment.benchmark_value)}
                      </span>{' '}
                      · Active Campaign Weighted CPO:{' '}
                      <span className="font-mono font-semibold text-slate-900 tabular-nums">
                        {formatCurrency(decision.benchmark_assessment.current_campaign_value)}
                      </span>
                    </p>

                    <ul className="space-y-1 text-xs text-slate-700 pt-2 border-t border-slate-100">
                      {decision.benchmark_assessment.reasons.map((r) => (
                        <li key={r}>{r}</li>
                      ))}
                    </ul>
                  </div>
                )}

                {/* Constrained Budget Allocation Table */}
                <div className="border border-slate-200 rounded-lg bg-white overflow-hidden">
                  <div className="px-6 py-4 border-b border-slate-200 flex items-baseline justify-between">
                    <h3 className="text-sm font-semibold text-slate-900">
                      Optimized Budget Allocation
                    </h3>
                    <span className="font-mono text-xs text-slate-500 tabular-nums">
                      Unallocated Reserve: ${decision.unallocated_budget_usd.toLocaleString()}
                    </span>
                  </div>

                  {decision.allocations.length === 0 ? (
                    <div className="p-6 text-sm text-slate-600">
                      No budget allocated. Either the booking deadline has passed or no candidate
                      satisfied all hard client constraints.
                    </div>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full text-left border-collapse text-xs">
                        <thead>
                          <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
                            <th className="py-2.5 px-4 font-medium">Ad / Creative</th>
                            <th className="py-2.5 px-4 font-medium">Market / Placement</th>
                            <th className="py-2.5 px-4 font-medium text-right">Allocated</th>
                            <th className="py-2.5 px-4 font-medium text-right">Share</th>
                            <th className="py-2.5 px-4 font-medium text-right">Est. Outcomes</th>
                            <th className="py-2.5 px-4 font-medium text-right">CPO</th>
                            <th className="py-2.5 px-4 font-medium text-right">Est. Net Value</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {decision.allocations.map((line) => (
                            <tr key={`${line.ad_id}-${line.creative_id}-${line.market}`} className="hover:bg-slate-50">
                              <td className="py-3 px-4">
                                <div className="font-mono font-medium text-slate-900">
                                  {line.ad_id}
                                </div>
                                <div className="text-slate-500 font-mono text-[11px]">
                                  {line.creative_id}
                                </div>
                              </td>
                              <td className="py-3 px-4">
                                <div className="text-slate-900">{line.market}</div>
                                <div className="text-slate-500">{line.placement}</div>
                              </td>
                              <td className="py-3 px-4 text-right font-mono font-semibold text-slate-900 tabular-nums">
                                ${line.allocated_budget_usd.toLocaleString()}
                              </td>
                              <td className="py-3 px-4 text-right font-mono text-slate-600 tabular-nums">
                                {line.share_pct}%
                              </td>
                              <td className="py-3 px-4 text-right font-mono text-slate-900 tabular-nums">
                                {line.projected_outcomes.toLocaleString()}
                              </td>
                              <td className="py-3 px-4 text-right font-mono text-slate-900 tabular-nums">
                                {formatCurrency(line.projected_cpo_usd)}
                              </td>
                              <td className="py-3 px-4 text-right font-mono font-medium text-emerald-700 tabular-nums">
                                {formatCurrency(line.projected_net_value_usd)}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>

                {/* Uncertainties & Citations */}
                <div className="border border-slate-200 rounded-lg bg-white p-6 grid grid-cols-1 md:grid-cols-2 gap-6">
                  <div className="space-y-2">
                    <h3 className="text-xs font-semibold text-slate-900">Remaining Uncertainties</h3>
                    {decision.uncertainties.length === 0 ? (
                      <p className="text-xs text-slate-500">
                        All evaluated metrics met statistical and operational guardrails.
                      </p>
                    ) : (
                      <ul className="space-y-1.5 text-xs text-slate-600 leading-relaxed">
                        {decision.uncertainties.map((u) => (
                          <li key={u}>• {u}</li>
                        ))}
                      </ul>
                    )}
                  </div>
                  <div className="space-y-2">
                    <h3 className="text-xs font-semibold text-slate-900">
                      Campaign-Scoped Evidence Citations ({decision.evidence_refs.length})
                    </h3>
                    <div className="font-mono text-[11px] text-slate-600 leading-relaxed break-all">
                      {decision.evidence_refs.slice(0, 10).join(' · ')}
                    </div>
                  </div>
                </div>
              </>
            )}
          </div>
        )}

        {/* Tab 2: Tool Execution Trace */}
        {activeTab === 'trace' && (
          <div className="border border-slate-200 rounded-lg bg-white overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Terminal aria-hidden="true" className="w-4 h-4 text-slate-500" />
                <h3 className="text-sm font-semibold text-slate-900">
                  Agent Tool Execution Trace
                </h3>
              </div>
              <span className="text-xs text-slate-500">
                Scoped strictly to {selectedRequest.campaign_id}
              </span>
            </div>

            {!decision ? (
              <div className="p-6 text-sm text-slate-500">Run the agent to inspect tool traces.</div>
            ) : (
              <div className="divide-y divide-slate-100">
                {decision.tool_traces.map((t) => (
                  <div key={`${t.step}-${t.tool_name}`} className="px-6 py-4 space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-xs text-slate-400 tabular-nums">
                          {String(t.step).padStart(2, '0')}
                        </span>
                        <span className="font-mono text-xs font-semibold text-blue-700">
                          {t.tool_name}()
                        </span>
                      </div>
                      <span className="font-mono text-[11px] text-slate-500 tabular-nums">
                        {t.duration_ms} ms
                      </span>
                    </div>
                    <p className="text-xs text-slate-700">{t.result_summary}</p>
                    <div className="font-mono text-[11px] text-slate-500">
                      args: {JSON.stringify(t.arguments)}
                    </div>
                    {t.source_refs.length > 0 && (
                      <div className="font-mono text-[11px] text-slate-400">
                        refs: {t.source_refs.join(', ')}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Tab 3: Constraints & Exact Mathematical Audit */}
        {activeTab === 'constraints' && (
          <div className="border border-slate-200 rounded-lg bg-white overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 flex flex-wrap items-baseline justify-between gap-2">
              <h3 className="text-sm font-semibold text-slate-900">
                Performance Records & Constraint Evaluation
              </h3>
              <span className="text-xs text-slate-500">
                Unit margin ${campaign.unit_contribution_usd} · Incentive $
                {campaign.incentive_cost_per_unit_usd} · Missing (null) is never coerced to 0
              </span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
                    <th className="py-2.5 px-4 font-medium">Ad / Creative</th>
                    <th className="py-2.5 px-4 font-medium">Market</th>
                    <th className="py-2.5 px-4 font-medium text-right">Spend</th>
                    <th className="py-2.5 px-4 font-medium text-right">Outcomes</th>
                    <th className="py-2.5 px-4 font-medium text-right">CPO</th>
                    <th className="py-2.5 px-4 font-medium text-right">Net Value</th>
                    <th className="py-2.5 px-4 font-medium text-right">Quality Rate</th>
                    <th className="py-2.5 px-4 font-medium">Eligibility</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {campaignPerf.map((rec) => {
                    const cpo = calculateCostPerOutcome(rec.eligible_spend_usd, rec.qualifying_outcomes);
                    const nv = calculateNetValue(
                      rec.qualifying_outcomes,
                      campaign.unit_contribution_usd,
                      rec.eligible_spend_usd,
                      rec.incentive_cost_total_usd
                    );
                    const ev = decision?.constraint_evaluations.find(
                      (c) => c.record_id === rec.record_id
                    );
                    const secVal = rec[selectedRequest.secondary_metric];
                    return (
                      <tr key={rec.record_id} className="hover:bg-slate-50">
                        <td className="py-2.5 px-4">
                          <div className="font-mono font-medium text-slate-900">{rec.ad_id}</div>
                          <div className="font-mono text-[11px] text-slate-500">
                            {rec.creative_id} · n={rec.sample_size_n}
                          </div>
                        </td>
                        <td className="py-2.5 px-4">
                          <div className="text-slate-900">{rec.market}</div>
                          <div className="text-slate-500">{rec.placement}</div>
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-900">
                          ${rec.eligible_spend_usd.toLocaleString()}
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono tabular-nums">
                          {rec.qualifying_outcomes === null ? (
                            <span className="text-amber-700 font-medium">NULL (missing)</span>
                          ) : rec.qualifying_outcomes === 0 ? (
                            <span className="text-red-700 font-medium">0 (zero)</span>
                          ) : (
                            <span className="text-slate-900">{rec.qualifying_outcomes}</span>
                          )}
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-900">
                          {cpo.status === 'valid'
                            ? formatCurrency(cpo.value_usd)
                            : cpo.status === 'missing_data'
                              ? 'Missing'
                              : '∞ (0)'}
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-900">
                          {nv.status === 'valid' ? formatCurrency(nv.net_value_usd) : 'Missing'}
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-900">
                          {secVal === null ? 'NULL' : `${secVal}%`}
                        </td>
                        <td className="py-2.5 px-4">
                          {ev?.eligible ? (
                            <span className="text-emerald-700 font-medium">Eligible</span>
                          ) : (
                            <span className="text-red-700">
                              Excluded: {ev?.violations[0]?.rule.replace(/_/g, ' ') ?? 'Check pending'}
                            </span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Tab 4: Multimodal Creative Inspector */}
        {activeTab === 'creatives' && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-semibold text-slate-900">
                  Creative Asset Versions — {campaign.campaign_name}
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Observed creative attributes are evaluated separately from measured conversion lift.
                </p>
              </div>
              <button
                type="button"
                onClick={handleInspectCreativesVision}
                disabled={visionLoading}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-slate-900 rounded-md hover:bg-slate-800 disabled:opacity-60 transition-colors whitespace-nowrap shrink-0"
              >
                <Eye aria-hidden="true" className="w-3.5 h-3.5" />
                {visionLoading ? 'Inspecting Visuals...' : 'Inspect Visuals with Gemini'}
              </button>
            </div>

            {visionError && (
              <div
                role="alert"
                className="p-3.5 rounded-md border border-red-200 bg-red-50 text-xs text-red-800"
              >
                {visionError}
              </div>
            )}

            {visionResult && (
              <div className="border border-slate-200 rounded-lg bg-slate-50 p-5 space-y-2">
                <div className="flex items-center justify-between text-xs text-slate-500">
                  <span className="font-semibold text-slate-900">
                    Gemini Multimodal Visual Audit ({visionResult.creative_ids.join(' vs ')})
                  </span>
                  <span>{visionResult.inspected_images} local image asset(s) inspected</span>
                </div>
                <p className="text-xs text-slate-800 leading-relaxed whitespace-pre-line">
                  {visionResult.analysis}
                </p>
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              {campaignCreatives.slice(0, 4).map((creative) => (
                <CreativePreviewCard key={creative.creative_id} creative={creative} />
              ))}
            </div>
          </div>
        )}
      </section>
    </div>
  );
}

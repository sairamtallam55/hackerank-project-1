import { useMemo, useState } from 'react';
import { CheckCircle2, ChevronLeft, ChevronRight, Download, FileCode2, Play } from 'lucide-react';
import {
  generateChatTranscript,
  generateOutputCsv,
  generateTraceJsonl,
  OUTPUT_CSV_COLUMNS,
  validateOutputCsvSchema,
} from '../engine/evaluator';
import type { AgentDecision, DecisionAction } from '../engine/types';

interface BatchOutputViewProps {
  decisions: AgentDecision[];
  totalRequestCount: number;
  expectedCaseIds: string[];
  onRunBatchAll: () => void;
  onInspectCase: (caseId: string) => void;
}

function triggerTextDownload(filename: string, content: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function BatchOutputView({
  decisions,
  totalRequestCount,
  expectedCaseIds,
  onRunBatchAll,
  onInspectCase,
}: BatchOutputViewProps) {
  const [actionFilter, setActionFilter] = useState<'ALL' | DecisionAction>('ALL');
  const [page, setPage] = useState(1);
  const [showRawCsv, setShowRawCsv] = useState(false);
  const pageSize = 50;

  const outputCsv = useMemo(
    () => (decisions.length > 0 ? generateOutputCsv(decisions) : ''),
    [decisions]
  );

  const schemaCheck = useMemo(
    () =>
      decisions.length > 0
        ? validateOutputCsvSchema(outputCsv, expectedCaseIds)
        : null,
    [decisions.length, outputCsv, expectedCaseIds]
  );

  const filteredDecisions = useMemo(() => {
    if (actionFilter === 'ALL') return decisions;
    return decisions.filter((d) => d.recommended_action === actionFilter);
  }, [decisions, actionFilter]);

  const totalPages = Math.max(1, Math.ceil(filteredDecisions.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const visibleRows = filteredDecisions.slice((safePage - 1) * pageSize, safePage * pageSize);

  const totalAllocated = useMemo(
    () => decisions.reduce((s, d) => s + d.total_allocated_usd, 0),
    [decisions]
  );
  const fundedCount = useMemo(
    () => decisions.filter((d) => d.recommended_action === 'FUND').length,
    [decisions]
  );
  const testOrHoldCount = decisions.length - fundedCount;

  return (
    <div className="space-y-6">
      {/* Top Control & Summary Strip */}
      <section className="border border-slate-200 rounded-lg bg-white p-6 space-y-5">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1">
            <h1 className="text-lg font-semibold text-slate-900">
              Batch Solver & Exact Submission Output
            </h1>
            <p className="text-xs text-slate-600">
              Processes all {totalRequestCount} marketing requests independently across 30 campaigns
              and validates exact 14-column <span className="font-mono">output.csv</span> compliance.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onRunBatchAll}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-blue-700 rounded-md hover:bg-blue-800 transition-colors whitespace-nowrap shrink-0"
            >
              <Play aria-hidden="true" className="w-3.5 h-3.5" />
              Run All {totalRequestCount} Requests
            </button>
            <button
              type="button"
              disabled={decisions.length === 0}
              onClick={() => triggerTextDownload('output.csv', outputCsv, 'text/csv;charset=utf-8')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              <Download aria-hidden="true" className="w-3.5 h-3.5" />
              Download output.csv
            </button>
            <button
              type="button"
              disabled={decisions.length === 0}
              onClick={() =>
                triggerTextDownload(
                  'agent_traces.jsonl',
                  generateTraceJsonl(decisions),
                  'application/x-ndjson'
                )
              }
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              <Download aria-hidden="true" className="w-3.5 h-3.5" />
              Traces JSONL
            </button>
            <button
              type="button"
              disabled={decisions.length === 0}
              onClick={() =>
                triggerTextDownload(
                  'log.txt',
                  generateChatTranscript(decisions, 100),
                  'text/plain;charset=utf-8'
                )
              }
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              <Download aria-hidden="true" className="w-3.5 h-3.5" />
              Transcript log.txt
            </button>
          </div>
        </div>

        {/* 4-Column Metric Summary */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 pt-5 border-t border-slate-100">
          <div>
            <div className="text-xs text-slate-500">Processed Predictions</div>
            <div className="mt-1 font-mono text-xl font-semibold text-slate-900 tabular-nums">
              {decisions.length} / {totalRequestCount}
            </div>
          </div>
          <div>
            <div className="text-xs text-slate-500">Total Validated Spend</div>
            <div className="mt-1 font-mono text-xl font-semibold text-slate-900 tabular-nums">
              ${totalAllocated.toLocaleString()}
            </div>
          </div>
          <div>
            <div className="text-xs text-slate-500">Action Split (Fund / Test & Hold)</div>
            <div className="mt-1 font-mono text-xl font-semibold text-slate-900 tabular-nums">
              {fundedCount} / {testOrHoldCount}
            </div>
          </div>
          <div>
            <div className="text-xs text-slate-500">Output CSV Schema</div>
            <div className="mt-1 flex items-center gap-1.5 font-mono text-sm font-semibold">
              {schemaCheck?.valid ? (
                <>
                  <CheckCircle2 aria-hidden="true" className="w-4 h-4 text-emerald-700" />
                  <span className="text-emerald-700">VALID ({OUTPUT_CSV_COLUMNS.length} cols)</span>
                </>
              ) : (
                <span className="text-slate-500">Not generated</span>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* Filter & Preview Toggle Bar */}
      {decisions.length > 0 && (
        <section className="border border-slate-200 rounded-lg bg-white overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-md overflow-x-auto">
              {(
                [
                  { id: 'ALL', label: `All (${decisions.length})` },
                  { id: 'FUND', label: 'Fund' },
                  { id: 'TEST_FURTHER', label: 'Test Further' },
                  { id: 'HOLD_DEADLINE_EXPIRED', label: 'Deadline Hold' },
                  { id: 'AVOID', label: 'Avoid' },
                ] as const
              ).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setActionFilter(item.id);
                    setPage(1);
                  }}
                  className={`px-2.5 py-1.5 text-xs font-medium rounded whitespace-nowrap shrink-0 transition-colors ${
                    actionFilter === item.id
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => setShowRawCsv((v) => !v)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 border border-slate-200 rounded-md hover:bg-slate-50 whitespace-nowrap shrink-0"
            >
              <FileCode2 aria-hidden="true" className="w-3.5 h-3.5" />
              {showRawCsv ? 'Show Structured Table' : 'Preview Raw output.csv'}
            </button>
          </div>

          {showRawCsv ? (
            <div className="p-5 bg-slate-950 text-slate-200 overflow-x-auto max-h-[520px]">
              <pre className="font-mono text-xs leading-relaxed">
                {outputCsv.split('\n').slice(0, 45).join('\n')}
                {decisions.length > 44
                  ? `\n... (${decisions.length - 44} additional rows included in downloadable output.csv)`
                  : ''}
              </pre>
            </div>
          ) : (
            <>
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
                      <th className="py-2.5 px-4 font-medium">Case ID</th>
                      <th className="py-2.5 px-4 font-medium">Campaign</th>
                      <th className="py-2.5 px-4 font-medium">Action</th>
                      <th className="py-2.5 px-4 font-medium">Primary Ad / Creative</th>
                      <th className="py-2.5 px-4 font-medium">Market</th>
                      <th className="py-2.5 px-4 font-medium text-right">Allocated</th>
                      <th className="py-2.5 px-4 font-medium text-right">Objective Value</th>
                      <th className="py-2.5 px-4 font-medium">Constraint</th>
                      <th className="py-2.5 px-4 font-medium">Causal / Benchmark</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {visibleRows.map((d) => {
                      const row = d.output_row;
                      return (
                        <tr key={row.case_id} className="hover:bg-slate-50">
                          <td className="py-2.5 px-4">
                            <button
                              type="button"
                              onClick={() => onInspectCase(row.case_id)}
                              className="font-mono font-semibold text-blue-700 hover:underline"
                            >
                              {row.case_id}
                            </button>
                          </td>
                          <td className="py-2.5 px-4 font-mono text-slate-700">{row.campaign_id}</td>
                          <td className="py-2.5 px-4 font-mono text-[11px]">
                            <span
                              className={
                                row.recommended_action === 'FUND'
                                  ? 'text-emerald-700 font-semibold'
                                  : row.recommended_action === 'HOLD_DEADLINE_EXPIRED'
                                    ? 'text-red-700 font-semibold'
                                    : 'text-amber-700 font-semibold'
                              }
                            >
                              {row.recommended_action}
                            </span>
                          </td>
                          <td className="py-2.5 px-4 font-mono text-slate-800">
                            {row.primary_ad_id} · {row.primary_creative_id}
                          </td>
                          <td className="py-2.5 px-4 text-slate-700">{row.target_market}</td>
                          <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-900">
                            ${row.allocated_budget_usd.toLocaleString()}
                          </td>
                          <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-700">
                            {row.objective_metric_value}
                          </td>
                          <td className="py-2.5 px-4 font-mono text-[11px] text-slate-700">
                            {row.secondary_constraint_status}
                          </td>
                          <td className="py-2.5 px-4 font-mono text-[11px] text-slate-600">
                            {row.benchmark_or_causal_verdict}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Pagination */}
              <div className="px-5 py-3 border-t border-slate-200 flex items-center justify-between text-xs text-slate-600">
                <span className="font-mono tabular-nums">
                  Showing {(safePage - 1) * pageSize + 1}–
                  {Math.min(safePage * pageSize, filteredDecisions.length)} of{' '}
                  {filteredDecisions.length} rows
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={safePage <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 border border-slate-200 rounded hover:bg-slate-50 disabled:opacity-40"
                  >
                    <ChevronLeft aria-hidden="true" className="w-3.5 h-3.5" />
                    Prev
                  </button>
                  <span className="font-mono tabular-nums">
                    Page {safePage} / {totalPages}
                  </span>
                  <button
                    type="button"
                    disabled={safePage >= totalPages}
                    onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 border border-slate-200 rounded hover:bg-slate-50 disabled:opacity-40"
                  >
                    Next
                    <ChevronRight aria-hidden="true" className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </>
          )}
        </section>
      )}
    </div>
  );
}

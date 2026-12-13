import { CheckCircle2, Play, ShieldCheck, XCircle } from 'lucide-react';
import type { EvaluationReport } from '../engine/types';

interface EvaluationAuditViewProps {
  report: EvaluationReport | null;
  onRunEvaluation: () => void;
}

export function EvaluationAuditView({ report, onRunEvaluation }: EvaluationAuditViewProps) {
  return (
    <div className="space-y-6">
      {/* Header & Summary Strip */}
      <section className="border border-slate-200 rounded-lg bg-white p-6 space-y-5">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <ShieldCheck aria-hidden="true" className="w-4 h-4 text-slate-700" />
              <h1 className="text-lg font-semibold text-slate-900">
                Independent Agent Evaluation & Edge-Case Audit
              </h1>
            </div>
            <p className="text-xs text-slate-600">
              Audits retrieval isolation, exact math, objective compliance, secondary constraints,
              causal rigor, historical benchmarks, and output schema independently with zero label
              leakage.
            </p>
          </div>

          <button
            type="button"
            onClick={onRunEvaluation}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-blue-700 rounded-md hover:bg-blue-800 transition-colors whitespace-nowrap shrink-0 self-start md:self-auto"
          >
            <Play aria-hidden="true" className="w-3.5 h-3.5" />
            Run Evaluation Suite
          </button>
        </div>

        {report && (
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 pt-5 border-t border-slate-100">
            <div>
              <div className="text-xs text-slate-500">Overall Compliance Score</div>
              <div className="mt-1 font-mono text-2xl font-semibold text-emerald-700 tabular-nums">
                {report.overall_score_pct.toFixed(1)}%
              </div>
            </div>
            <div>
              <div className="text-xs text-slate-500">Requests Audited</div>
              <div className="mt-1 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
                {report.total_requests_evaluated}
              </div>
            </div>
            <div>
              <div className="text-xs text-slate-500">Campaigns Verified</div>
              <div className="mt-1 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
                {report.campaigns_covered} / 30
              </div>
            </div>
            <div>
              <div className="text-xs text-slate-500">Adversarial Edge Tests</div>
              <div className="mt-1 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
                {report.edge_case_tests.filter((t) => t.passed).length} /{' '}
                {report.edge_case_tests.length}
              </div>
            </div>
          </div>
        )}
      </section>

      {report && (
        <>
          {/* 10 Evaluation Dimensions Table */}
          <section className="border border-slate-200 rounded-lg bg-white overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 flex items-baseline justify-between">
              <h2 className="text-sm font-semibold text-slate-900">
                10-Dimension Agent Evaluation Matrix
              </h2>
              <span className="font-mono text-xs text-slate-500 tabular-nums">
                Audited {report.total_requests_evaluated} cases
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
                    <th className="py-2.5 px-5 font-medium">Dimension</th>
                    <th className="py-2.5 px-4 font-medium">Verification Scope</th>
                    <th className="py-2.5 px-4 font-medium text-right">Passed / Total</th>
                    <th className="py-2.5 px-4 font-medium text-right">Score</th>
                    <th className="py-2.5 px-5 font-medium text-right">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {report.dimensions.map((dim) => (
                    <tr key={dim.id} className="hover:bg-slate-50">
                      <td className="py-3 px-5 font-medium text-slate-900 whitespace-nowrap">
                        {dim.name}
                      </td>
                      <td className="py-3 px-4 text-slate-600">{dim.detail}</td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-700 whitespace-nowrap">
                        {dim.passed_cases} / {dim.total_cases}
                      </td>
                      <td className="py-3 px-4 text-right font-mono font-semibold tabular-nums text-slate-900 whitespace-nowrap">
                        {dim.score_pct.toFixed(1)}%
                      </td>
                      <td className="py-3 px-5 text-right whitespace-nowrap">
                        <span
                          className={`inline-flex items-center gap-1 font-mono font-semibold ${
                            dim.status === 'pass'
                              ? 'text-emerald-700'
                              : dim.status === 'warn'
                                ? 'text-amber-700'
                                : 'text-red-700'
                          }`}
                        >
                          {dim.status === 'pass' ? (
                            <CheckCircle2 aria-hidden="true" className="w-3.5 h-3.5" />
                          ) : (
                            <XCircle aria-hidden="true" className="w-3.5 h-3.5" />
                          )}
                          {dim.status.toUpperCase()}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          {/* 10 Automated Edge-Case Adversarial Tests */}
          <section className="border border-slate-200 rounded-lg bg-white overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 flex items-baseline justify-between">
              <h2 className="text-sm font-semibold text-slate-900">
                Automated Adversarial & Edge-Case Guardrail Suite
              </h2>
              <span className="text-xs text-slate-500">
                Missing vs zero, budget overflow, campaign isolation, causal & deadline traps
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
                    <th className="py-2.5 px-5 font-medium">Test ID</th>
                    <th className="py-2.5 px-4 font-medium">Guardrail Scenario</th>
                    <th className="py-2.5 px-4 font-medium">Expected Behavior</th>
                    <th className="py-2.5 px-4 font-medium">Observed Result</th>
                    <th className="py-2.5 px-5 font-medium text-right">Verdict</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {report.edge_case_tests.map((test) => (
                    <tr key={test.test_id} className="hover:bg-slate-50">
                      <td className="py-3 px-5 font-mono text-slate-500 whitespace-nowrap">
                        {test.test_id}
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-medium text-slate-900">{test.name}</div>
                        <div className="text-slate-500 text-[11px]">{test.category}</div>
                      </td>
                      <td className="py-3 px-4 font-mono text-[11px] text-slate-600">
                        {test.expected}
                      </td>
                      <td className="py-3 px-4 font-mono text-[11px] text-slate-800">
                        {test.observed}
                      </td>
                      <td className="py-3 px-5 text-right whitespace-nowrap">
                        <span
                          className={`font-mono font-semibold ${
                            test.passed ? 'text-emerald-700' : 'text-red-700'
                          }`}
                        >
                          {test.passed ? 'PASS' : 'FAIL'}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          {/* Failure Analysis */}
          <section className="border border-slate-200 rounded-lg bg-white p-6 space-y-3">
            <h2 className="text-sm font-semibold text-slate-900">Failure Analysis</h2>
            {report.failure_analysis.length === 0 ? (
              <p className="text-xs text-emerald-800">
                Zero defects or constraint violations detected across all{' '}
                {report.total_requests_evaluated} audited marketing requests. Output CSV matches
                exact 14-column schema with zero duplicate or missing case IDs.
              </p>
            ) : (
              <ul className="divide-y divide-slate-100 text-xs">
                {report.failure_analysis.map((f, idx) => (
                  <li key={`${f.case_id}-${idx}`} className="py-2 flex items-baseline gap-3">
                    <span className="font-mono font-semibold text-red-700">{f.case_id}</span>
                    <span className="text-slate-700">{f.issue}</span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </>
      )}
    </div>
  );
}

import test from 'node:test';
import assert from 'node:assert/strict';
import { buildAgencyDataset, parseMarketingRequestsCsv } from './dataset';
import {
  calculateCostPerOutcome,
  calculateNetValue,
  evaluateCausalCreativeEdit,
  evaluateHistoricalBenchmark,
  evaluateRecordConstraints,
} from './mathOptimizer';
import { solveAllRequests, solveRequestDeterministically } from './tools';
import {
  generateOutputCsv,
  OUTPUT_CSV_COLUMNS,
  runIndependentEvaluation,
  validateOutputCsvSchema,
} from './evaluator';

const dataset = buildAgencyDataset();

test('dataset builds exactly 30 campaigns and 500 marketing requests', () => {
  assert.equal(dataset.campaigns.length, 30);
  assert.equal(dataset.requests.length, 500);
  assert.ok(dataset.creatives.length >= 180);
  assert.ok(dataset.performance.length >= 360);
});

test('calculateCostPerOutcome strictly distinguishes missing (null) from zero outcomes', () => {
  const missingRes = calculateCostPerOutcome(8500, null);
  assert.equal(missingRes.status, 'missing_data');
  assert.equal(missingRes.value_usd, null);

  const zeroRes = calculateCostPerOutcome(8500, 0);
  assert.equal(zeroRes.status, 'zero_outcomes');
  assert.equal(zeroRes.value_usd, null);

  const validRes = calculateCostPerOutcome(10000, 50);
  assert.equal(validRes.status, 'valid');
  assert.equal(validRes.value_usd, 200);
});

test('calculateNetValue computes exact signed contribution formula and rejects null units', () => {
  const missing = calculateNetValue(null, 640, 10000, 0);
  assert.equal(missing.status, 'missing_data');
  assert.equal(missing.net_value_usd, null);

  const valid = calculateNetValue(80, 640, 14000, 6800);
  assert.equal(valid.status, 'valid');
  assert.equal(valid.gross_contribution_usd, 51200);
  assert.equal(valid.net_value_usd, 30400);
});

test('hard constraint violator is excluded even when raw CPO looks lowest', () => {
  const camp = dataset.campaigns[0];
  const req = dataset.requests[0];
  const violator = dataset.performance.find(
    (p) => p.campaign_id === camp.campaign_id && p.ad_id.endsWith('-03')
  )!;
  const check = evaluateRecordConstraints(violator, req, camp);
  assert.equal(check.eligible, false);
  assert.ok(check.violations.some((v) => v.rule === req.secondary_metric));
});

test('causal analysis distinguishes clean A/B creative edit from confounded edit', () => {
  const camp = dataset.campaigns[0];
  const campPerf = dataset.performance.filter((p) => p.campaign_id === camp.campaign_id);
  const campCreatives = dataset.creatives.filter((c) => c.campaign_id === camp.campaign_id);

  const cleanReq = {
    ...dataset.requests[0],
    objective: 'causal_creative_edit' as const,
    question: 'Did creative edit v1 to v2 on AD-001-01 causally improve outcomes?',
  };
  const cleanResult = evaluateCausalCreativeEdit(campPerf, campCreatives, cleanReq);
  assert.equal(cleanResult?.verdict, 'supported');
  assert.equal(cleanResult?.confounders.length, 0);

  const confoundedReq = {
    ...dataset.requests[0],
    objective: 'causal_creative_edit' as const,
    question: 'Did creative edit v1 to v2 on AD-001-02 causally improve outcomes?',
  };
  const confoundedResult = evaluateCausalCreativeEdit(campPerf, campCreatives, confoundedReq);
  assert.equal(confoundedResult?.verdict, 'confounded');
  assert.ok((confoundedResult?.confounders.length ?? 0) >= 2);
});

test('historical benchmark validator accepts comparable 2026 benchmark and rejects mismatched legacy proxy', () => {
  const camp = dataset.campaigns[0];
  const campPerf = dataset.performance.filter((p) => p.campaign_id === camp.campaign_id);
  const req = dataset.requests[0];

  const validBm = evaluateHistoricalBenchmark(camp.historical_benchmarks[0], campPerf, req, camp);
  assert.equal(validBm.verdict, 'valid_benchmark');

  const badBm = evaluateHistoricalBenchmark(camp.historical_benchmarks[1], campPerf, req, camp);
  assert.equal(badBm.verdict, 'rejected_misleading');
  assert.equal(badBm.comparability_checks.event_definition_match, false);
});

test('expired booking deadline halts allocation completely', () => {
  const expiredReq = {
    ...dataset.requests[0],
    as_of_date: '2026-12-31',
    decision_deadline: '2026-12-10',
  };
  const decision = solveRequestDeterministically(expiredReq, dataset);
  assert.equal(decision.recommended_action, 'HOLD_DEADLINE_EXPIRED');
  assert.equal(decision.total_allocated_usd, 0);
  assert.equal(decision.allocations.length, 0);
  assert.equal(decision.validation.passed, true);
});

test('all 500 requests solve cleanly, pass independent 10-dimension evaluation, and match exact output.csv schema', () => {
  const decisions = solveAllRequests(dataset);
  assert.equal(decisions.length, 500);

  const csv = generateOutputCsv(decisions);
  const schema = validateOutputCsvSchema(
    csv,
    dataset.requests.map((r) => r.case_id)
  );
  assert.equal(schema.valid, true, `Schema errors: ${schema.errors.join('; ')}`);
  assert.equal(schema.row_count, 500);
  assert.deepEqual(schema.expected_columns, OUTPUT_CSV_COLUMNS);

  const report = runIndependentEvaluation(dataset, decisions);
  assert.equal(report.campaigns_covered, 30);
  assert.equal(report.overall_score_pct, 100);
  assert.ok(report.edge_case_tests.every((t) => t.passed));
});

test('CSV parser ingests custom marketing_requests.csv rows cleanly', () => {
  const sampleCsv = [
    'case_id,campaign_id,question,as_of_date,decision_deadline,budget_usd,objective,success_event,secondary_metric,secondary_operator,secondary_limit_pct',
    'CUSTOM-01,CMP-001,"Maximize net value for EV launch",2026-12-10,2026-12-20,25000,max_net_value,verified_test_drive_booking,cancellation_rate_pct,<=,14',
  ].join('\n');
  const parsed = parseMarketingRequestsCsv(sampleCsv);
  assert.equal(parsed.errors.length, 0);
  assert.equal(parsed.requests.length, 1);
  assert.equal(parsed.requests[0].case_id, 'CUSTOM-01');
  assert.equal(parsed.requests[0].budget_usd, 25000);
});

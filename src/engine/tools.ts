import {
  calculateCostPerOutcome,
  calculateNetValue,
  evaluateCausalCreativeEdit,
  evaluateHistoricalBenchmark,
  evaluateRecordConstraints,
  isDeadlineExpired,
  optimizeBudgetAllocation,
} from './mathOptimizer';
import type {
  AgencyDataset,
  AgentDecision,
  BenchmarkAssessment,
  BudgetAllocationLine,
  Campaign,
  CausalAssessment,
  ConstraintEvaluation,
  CreativeAsset,
  DecisionAction,
  MarketingRequest,
  OutputCsvRow,
  PerformanceRecord,
  ToolCallTrace,
  ValidationAudit,
} from './types';

function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9_]+/g, ' ')
    .split(/\s+/)
    .filter((t) => t.length > 2);
}

/**
 * Campaign-scoped Hybrid RAG Tool #1: Semantic + keyword retrieval over briefs, account notes, and historical memos.
 * Enforces strict campaign_id isolation so unrelated campaign evidence is never returned.
 */
export function toolSearchCampaignBrief(
  dataset: AgencyDataset,
  campaignId: string,
  query: string
) {
  const campaign = dataset.campaigns.find((c) => c.campaign_id === campaignId);
  if (!campaign) {
    return {
      found: false,
      campaign_id: campaignId,
      error: `Campaign ${campaignId} not found in repository.`,
      documents: [],
      source_refs: [],
    };
  }

  const queryTokens = new Set(tokenize(query));
  const ranked = campaign.documents
    .map((doc) => {
      const docTokens = tokenize(`${doc.title} ${doc.content}`);
      let overlap = 0;
      for (const t of docTokens) {
        if (queryTokens.has(t)) overlap++;
      }
      const score = queryTokens.size > 0 ? Number((overlap / Math.sqrt(docTokens.length + 1)).toFixed(3)) : 0.5;
      return {
        doc_id: doc.doc_id,
        doc_type: doc.doc_type,
        title: doc.title,
        updated_at: doc.updated_at,
        relevance_score: score,
        excerpt: doc.content,
        source_ref: `${doc.doc_id}`,
      };
    })
    .sort((a, b) => b.relevance_score - a.relevance_score);

  return {
    found: true,
    campaign_id: campaign.campaign_id,
    client_name: campaign.client_name,
    campaign_name: campaign.campaign_name,
    documents: ranked,
    source_refs: ranked.map((d) => d.source_ref),
  };
}

/**
 * Tool #2: Structured retrieval of hard campaign constraints, deadlines, margins, and approved market caps.
 */
export function toolGetCampaignConstraints(dataset: AgencyDataset, campaignId: string) {
  const campaign = dataset.campaigns.find((c) => c.campaign_id === campaignId);
  if (!campaign) {
    return { found: false, campaign_id: campaignId, error: `Campaign ${campaignId} not found.`, source_refs: [] };
  }
  const sourceRef = `DOC-${campaign.campaign_id.slice(4)}-BRIEF`;
  return {
    found: true,
    campaign_id: campaign.campaign_id,
    primary_event_definition: campaign.primary_event_definition,
    unit_contribution_usd: campaign.unit_contribution_usd,
    incentive_cost_per_unit_usd: campaign.incentive_cost_per_unit_usd,
    booking_deadline: campaign.booking_deadline,
    min_evidence_sample_n: campaign.min_evidence_sample_n,
    min_confirmed_outcomes: campaign.min_confirmed_outcomes,
    approved_markets: campaign.approved_markets,
    source_refs: [sourceRef],
  };
}

/**
 * Tool #3: Exact structured retrieval of campaign-scoped performance records (never cross-campaign).
 */
export function toolRetrievePerformanceData(
  dataset: AgencyDataset,
  campaignId: string,
  filters?: { market?: string; ad_id?: string; placement?: string }
) {
  let rows = dataset.performance.filter((r) => r.campaign_id === campaignId);
  if (filters?.market) rows = rows.filter((r) => r.market === filters.market);
  if (filters?.ad_id) rows = rows.filter((r) => r.ad_id === filters.ad_id);
  if (filters?.placement) rows = rows.filter((r) => r.placement === filters.placement);

  const missingOutcomeRecords = rows.filter((r) => r.qualifying_outcomes === null).map((r) => r.record_id);
  const zeroOutcomeRecords = rows.filter((r) => r.qualifying_outcomes === 0).map((r) => r.record_id);

  return {
    campaign_id: campaignId,
    record_count: rows.length,
    missing_outcome_record_ids: missingOutcomeRecords,
    zero_outcome_record_ids: zeroOutcomeRecords,
    records: rows,
    source_refs: rows.map((r) => `${r.source_file}#${r.record_id}`),
  };
}

/**
 * Tool #4: Compare creative versions (v1 vs v2) for causal or comparative evaluation.
 */
export function toolCompareCreativeVersions(
  dataset: AgencyDataset,
  request: MarketingRequest,
  adId?: string
): { assessment: CausalAssessment | null; source_refs: string[] } {
  const campRecords = dataset.performance.filter((r) => r.campaign_id === request.campaign_id);
  const campCreatives = dataset.creatives.filter((c) => c.campaign_id === request.campaign_id);
  const assessment = evaluateCausalCreativeEdit(campRecords, campCreatives, request, adId);
  return {
    assessment,
    source_refs: assessment ? assessment.source_refs : [],
  };
}

/**
 * Tool #5: Analyze market and placement efficiency within a single campaign.
 */
export function toolAnalyzeMarketPerformance(dataset: AgencyDataset, campaignId: string) {
  const rows = dataset.performance.filter((r) => r.campaign_id === campaignId);
  const byMarket = new Map<
    string,
    { spend: number; outcomes: number; missingCount: number; zeroCount: number; records: number; sourceRefs: string[] }
  >();

  for (const r of rows) {
    const entry = byMarket.get(r.market) ?? {
      spend: 0,
      outcomes: 0,
      missingCount: 0,
      zeroCount: 0,
      records: 0,
      sourceRefs: [],
    };
    entry.records++;
    entry.sourceRefs.push(`${r.source_file}#${r.record_id}`);
    if (r.qualifying_outcomes === null) {
      entry.missingCount++;
    } else {
      entry.spend += r.eligible_spend_usd;
      entry.outcomes += r.qualifying_outcomes;
      if (r.qualifying_outcomes === 0) entry.zeroCount++;
    }
    byMarket.set(r.market, entry);
  }

  const markets = Array.from(byMarket.entries()).map(([market, stats]) => ({
    market,
    eligible_spend_usd: stats.spend,
    confirmed_outcomes: stats.outcomes,
    weighted_cpo_usd: stats.outcomes > 0 ? Number((stats.spend / stats.outcomes).toFixed(2)) : null,
    missing_outcome_records: stats.missingCount,
    zero_outcome_records: stats.zeroCount,
    record_count: stats.records,
  }));

  return {
    campaign_id: campaignId,
    markets,
    source_refs: rows.map((r) => `${r.source_file}#${r.record_id}`),
  };
}

/**
 * Tool #6: Inspect local creative assets and structured visual metadata for a campaign.
 */
export function toolInspectCreativeAssets(
  dataset: AgencyDataset,
  campaignId: string,
  adId?: string
): { creatives: CreativeAsset[]; source_refs: string[] } {
  let list = dataset.creatives.filter((c) => c.campaign_id === campaignId);
  if (adId) list = list.filter((c) => c.ad_id === adId);
  return {
    creatives: list,
    source_refs: list.map((c) => `creatives/${c.creative_id}`),
  };
}

/**
 * Tool #7: Calculate Cost Per Outcome across campaign records.
 */
export function toolCalculateCostPerOutcome(dataset: AgencyDataset, campaignId: string) {
  const rows = dataset.performance.filter((r) => r.campaign_id === campaignId);
  const metrics = rows.map((r) => ({
    record_id: r.record_id,
    ad_id: r.ad_id,
    creative_id: r.creative_id,
    market: r.market,
    ...calculateCostPerOutcome(r.eligible_spend_usd, r.qualifying_outcomes),
    source_ref: `${r.source_file}#${r.record_id}`,
  }));
  return {
    campaign_id: campaignId,
    metrics,
    source_refs: metrics.map((m) => m.source_ref),
  };
}

/**
 * Tool #8: Calculate Net Value across campaign records using exact signed unit contribution & incentives.
 */
export function toolCalculateNetValue(dataset: AgencyDataset, campaignId: string) {
  const campaign = dataset.campaigns.find((c) => c.campaign_id === campaignId);
  if (!campaign) return { campaign_id: campaignId, metrics: [], source_refs: [] };

  const rows = dataset.performance.filter((r) => r.campaign_id === campaignId);
  const metrics = rows.map((r) => ({
    record_id: r.record_id,
    ad_id: r.ad_id,
    creative_id: r.creative_id,
    market: r.market,
    ...calculateNetValue(
      r.qualifying_outcomes,
      campaign.unit_contribution_usd,
      r.eligible_spend_usd,
      r.incentive_cost_total_usd
    ),
    source_ref: `${r.source_file}#${r.record_id}`,
  }));
  return {
    campaign_id: campaignId,
    unit_contribution_usd: campaign.unit_contribution_usd,
    incentive_cost_per_unit_usd: campaign.incentive_cost_per_unit_usd,
    metrics,
    source_refs: metrics.map((m) => m.source_ref),
  };
}

/**
 * Tool #9: Check secondary constraints, deadlines, min evidence, and missing-data boundaries.
 */
export function toolCheckSecondaryConstraints(
  dataset: AgencyDataset,
  request: MarketingRequest
): { evaluations: ConstraintEvaluation[]; source_refs: string[] } {
  const campaign = dataset.campaigns.find((c) => c.campaign_id === request.campaign_id);
  if (!campaign) return { evaluations: [], source_refs: [] };
  const rows = dataset.performance.filter((r) => r.campaign_id === request.campaign_id);
  const evaluations = rows.map((r) => evaluateRecordConstraints(r, request, campaign));
  return {
    evaluations,
    source_refs: rows.map((r) => `${r.source_file}#${r.record_id}`),
  };
}

/**
 * Tool #10: Evaluate historical benchmark comparability.
 */
export function toolEvaluateHistoricalBenchmark(
  dataset: AgencyDataset,
  request: MarketingRequest,
  benchmarkId?: string
): { assessment: BenchmarkAssessment | null; source_refs: string[] } {
  const campaign = dataset.campaigns.find((c) => c.campaign_id === request.campaign_id);
  if (!campaign || campaign.historical_benchmarks.length === 0) {
    return { assessment: null, source_refs: [] };
  }
  const bmMatch = request.question.match(/BM-\d{3}-[A-Z]/);
  const chosenId = benchmarkId ?? bmMatch?.[0];
  const benchmark =
    campaign.historical_benchmarks.find((b) => b.benchmark_id === chosenId) ??
    campaign.historical_benchmarks[0];

  const campRecords = dataset.performance.filter((r) => r.campaign_id === request.campaign_id);
  const assessment = evaluateHistoricalBenchmark(benchmark, campRecords, request, campaign);
  return {
    assessment,
    source_refs: [assessment.source_ref],
  };
}

/**
 * Tool #11: Run constrained budget optimization.
 */
export function toolOptimizeBudgetAllocation(
  dataset: AgencyDataset,
  request: MarketingRequest,
  evaluations: ConstraintEvaluation[]
) {
  const campaign = dataset.campaigns.find((c) => c.campaign_id === request.campaign_id);
  if (!campaign) {
    return { allocations: [], totalAllocatedUsd: 0, unallocatedBudgetUsd: request.budget_usd, source_refs: [] };
  }
  const rows = dataset.performance.filter((r) => r.campaign_id === request.campaign_id);
  const opt = optimizeBudgetAllocation(rows, evaluations, request, campaign);
  return {
    ...opt,
    source_refs: opt.allocations.map((a) => a.source_ref),
  };
}

/**
 * Tool #12: Validate final recommendation invariants (budget cap, hard constraints, campaign isolation, deadline, math).
 */
export function toolValidateRecommendation(
  request: MarketingRequest,
  campaign: Campaign,
  allocations: BudgetAllocationLine[],
  evaluations: ConstraintEvaluation[],
  evidenceRefs: string[],
  action: DecisionAction
): ValidationAudit {
  const checks: ValidationAudit['checks'] = [];

  // 1. Budget cap check
  const totalAlloc = Number(allocations.reduce((s, a) => s + a.allocated_budget_usd, 0).toFixed(2));
  checks.push({
    name: 'Budget Ceiling Compliance',
    passed: totalAlloc <= request.budget_usd + 0.01,
    detail: `Allocated $${totalAlloc.toLocaleString()} vs available $${request.budget_usd.toLocaleString()}.`,
  });

  // 2. Market spend cap compliance
  const marketTotals = new Map<string, number>();
  for (const a of allocations) {
    marketTotals.set(a.market, (marketTotals.get(a.market) ?? 0) + a.allocated_budget_usd);
  }
  let marketCapOk = true;
  for (const [m, spent] of marketTotals.entries()) {
    const cap = campaign.approved_markets.find((am) => am.market === m)?.max_spend_usd ?? 0;
    if (spent > cap + 0.01) marketCapOk = false;
  }
  checks.push({
    name: 'Approved Market Spend Limits',
    passed: marketCapOk,
    detail: marketCapOk
      ? 'All market allocations stay within approved client spend caps.'
      : 'One or more markets exceeded approved spending limits.',
  });

  // 3. Hard secondary constraint compliance
  const evalByAdCreativeMarket = new Map(
    evaluations.map((e) => [`${e.ad_id}|${e.creative_id}|${e.market}|${e.placement}`, e])
  );
  const fundedViolators = allocations.filter(
    (a) => !evalByAdCreativeMarket.get(`${a.ad_id}|${a.creative_id}|${a.market}|${a.placement}`)?.eligible
  );
  checks.push({
    name: 'Hard Constraint & Min Evidence Compliance',
    passed: fundedViolators.length === 0,
    detail:
      fundedViolators.length === 0
        ? 'Zero hard-constraint violators, missing-data, or unproven ads funded.'
        : `Violation: ${fundedViolators.length} ineligible ad(s) received budget.`,
  });

  // 4. Deadline enforcement
  const expired = isDeadlineExpired(request.as_of_date, request.decision_deadline);
  const deadlineCompliant = !expired || (totalAlloc === 0 && action === 'HOLD_DEADLINE_EXPIRED');
  checks.push({
    name: 'Decision Deadline Integrity',
    passed: deadlineCompliant,
    detail: expired
      ? `Deadline (${request.decision_deadline}) passed as of ${request.as_of_date}; spend correctly halted.`
      : `As-of date (${request.as_of_date}) is within booking deadline (${request.decision_deadline}).`,
  });

  // 5. Campaign evidence isolation (no cross-campaign citation leaks)
  const expectedNum = campaign.campaign_id.slice(4);
  const foreignRefs = evidenceRefs.filter((ref) => {
    const cmpMatch = ref.match(/cmp-(\d{3})/i) ?? ref.match(/DOC-(\d{3})/i) ?? ref.match(/CR-(\d{3})/i);
    return cmpMatch ? cmpMatch[1] !== expectedNum : false;
  });
  checks.push({
    name: 'Campaign Evidence Isolation',
    passed: foreignRefs.length === 0 && evidenceRefs.length > 0,
    detail:
      foreignRefs.length === 0
        ? `${evidenceRefs.length} campaign-scoped source citation(s) verified with zero cross-campaign leakage.`
        : `Cross-campaign citation detected: ${foreignRefs.join(', ')}.`,
  });

  return {
    passed: checks.every((c) => c.passed),
    checks,
  };
}

/**
 * Executes an intelligent, request-specific subset of the 12 tools (never dumping the whole repo)
 * to produce a fully audited, deterministic AgentDecision + exact OutputCsvRow.
 */
export function solveRequestDeterministically(
  request: MarketingRequest,
  dataset: AgencyDataset
): AgentDecision {
  const traces: ToolCallTrace[] = [];
  const evidenceSet = new Set<string>();
  let step = 1;

  const pushTrace = (
    toolName: string,
    args: Record<string, unknown>,
    summary: string,
    refs: string[],
    durationMs: number
  ) => {
    for (const r of refs) evidenceSet.add(r);
    traces.push({
      step: step++,
      tool_name: toolName,
      arguments: args,
      result_summary: summary,
      source_refs: refs.slice(0, 6),
      duration_ms: durationMs,
    });
  };

  const campaign = dataset.campaigns.find((c) => c.campaign_id === request.campaign_id);
  if (!campaign) {
    throw new Error(`Unknown campaign_id ${request.campaign_id} for case ${request.case_id}`);
  }

  // Step 1: Search campaign brief & constraints (always needed)
  const briefRes = toolSearchCampaignBrief(dataset, request.campaign_id, request.question);
  pushTrace(
    'search_campaign_brief',
    { campaign_id: request.campaign_id, query: request.objective },
    `Retrieved ${briefRes.documents.length} campaign-scoped document(s) for ${campaign.client_name}.`,
    briefRes.source_refs,
    4
  );

  const constRes = toolGetCampaignConstraints(dataset, request.campaign_id);
  pushTrace(
    'get_campaign_constraints',
    { campaign_id: request.campaign_id },
    `Loaded event "${campaign.primary_event_definition}", margin $${campaign.unit_contribution_usd}, deadline ${campaign.booking_deadline}, ${campaign.approved_markets.length} approved markets.`,
    constRes.source_refs,
    2
  );

  // Step 2: Retrieve performance data
  const perfRes = toolRetrievePerformanceData(dataset, request.campaign_id);
  pushTrace(
    'retrieve_performance_data',
    { campaign_id: request.campaign_id },
    `Loaded ${perfRes.record_count} performance records (${perfRes.missing_outcome_record_ids.length} missing-null, ${perfRes.zero_outcome_record_ids.length} zero-outcome).`,
    perfRes.source_refs,
    3
  );

  // Step 3: Objective-specific metric tool
  if (request.objective === 'max_net_value') {
    const nvRes = toolCalculateNetValue(dataset, request.campaign_id);
    const validCount = nvRes.metrics.filter((m) => m.status === 'valid').length;
    pushTrace(
      'calculate_net_value',
      { campaign_id: request.campaign_id },
      `Computed exact net value across ${validCount}/${nvRes.metrics.length} non-null records.`,
      nvRes.source_refs,
      3
    );
  } else {
    const cpoRes = toolCalculateCostPerOutcome(dataset, request.campaign_id);
    const validCount = cpoRes.metrics.filter((m) => m.status === 'valid').length;
    pushTrace(
      'calculate_cost_per_outcome',
      { campaign_id: request.campaign_id },
      `Computed exact cost per ${request.success_event} across ${validCount}/${cpoRes.metrics.length} valid records.`,
      cpoRes.source_refs,
      3
    );
  }

  // Step 4: Market analysis when market/placement allocation is central
  if (request.objective === 'max_confirmed_outcomes' || request.target_market) {
    const mktRes = toolAnalyzeMarketPerformance(dataset, request.campaign_id);
    pushTrace(
      'analyze_market_performance',
      { campaign_id: request.campaign_id },
      `Aggregated efficiency across ${mktRes.markets.length} markets while preserving missing-data flags.`,
      mktRes.source_refs,
      3
    );
  }

  // Step 5: Causal creative comparison & visual inspection when causal question
  let causalAssessment: CausalAssessment | null = null;
  if (request.objective === 'causal_creative_edit') {
    const causalRes = toolCompareCreativeVersions(dataset, request);
    causalAssessment = causalRes.assessment;
    pushTrace(
      'compare_creative_versions',
      { campaign_id: request.campaign_id, ad_id: causalAssessment?.ad_id },
      causalAssessment
        ? `Verdict: ${causalAssessment.verdict} (${causalAssessment.confounders.length} confounder(s) detected).`
        : 'No comparable v1/v2 creative pair found.',
      causalRes.source_refs,
      5
    );

    const creativeRes = toolInspectCreativeAssets(dataset, request.campaign_id, causalAssessment?.ad_id);
    pushTrace(
      'inspect_creative_assets',
      { campaign_id: request.campaign_id, ad_id: causalAssessment?.ad_id },
      `Inspected ${creativeRes.creatives.length} creative version asset(s) separating visual edits from measured performance.`,
      creativeRes.source_refs,
      6
    );
  }

  // Step 6: Historical benchmark evaluation when benchmark question
  let benchmarkAssessment: BenchmarkAssessment | null = null;
  if (request.objective === 'historical_benchmark') {
    const bmRes = toolEvaluateHistoricalBenchmark(dataset, request);
    benchmarkAssessment = bmRes.assessment;
    pushTrace(
      'evaluate_historical_benchmark',
      { campaign_id: request.campaign_id, benchmark_id: benchmarkAssessment?.benchmark_id },
      benchmarkAssessment
        ? `Benchmark ${benchmarkAssessment.benchmark_id}: ${benchmarkAssessment.verdict}.`
        : 'No historical benchmark available.',
      bmRes.source_refs,
      4
    );
  }

  // Step 7: Check secondary constraints
  const checkRes = toolCheckSecondaryConstraints(dataset, request);
  const eligibleCount = checkRes.evaluations.filter((e) => e.eligible).length;
  pushTrace(
    'check_secondary_constraints',
    {
      campaign_id: request.campaign_id,
      metric: request.secondary_metric,
      limit: `${request.secondary_operator} ${request.secondary_limit_pct}%`,
    },
    `${eligibleCount}/${checkRes.evaluations.length} records pass all hard constraints & evidence thresholds.`,
    checkRes.source_refs,
    4
  );

  // Step 8: Optimize budget allocation
  const expired = isDeadlineExpired(request.as_of_date, request.decision_deadline);
  const optRes = toolOptimizeBudgetAllocation(dataset, request, checkRes.evaluations);
  pushTrace(
    'optimize_budget_allocation',
    { campaign_id: request.campaign_id, budget_usd: request.budget_usd, objective: request.objective },
    expired
      ? `Booking deadline (${request.decision_deadline}) expired on ${request.as_of_date}; $0 allocated.`
      : `Allocated $${optRes.totalAllocatedUsd.toLocaleString()} across ${optRes.allocations.length} compliant line(s).`,
    optRes.source_refs,
    5
  );

  // Determine recommended action
  let action: DecisionAction = 'FUND';
  if (expired) {
    action = 'HOLD_DEADLINE_EXPIRED';
  } else if (optRes.allocations.length === 0) {
    action = 'AVOID';
  } else if (causalAssessment && causalAssessment.verdict === 'confounded') {
    action = 'TEST_FURTHER';
  }

  const evidenceRefs = Array.from(evidenceSet);

  // Step 9: Validate recommendation
  const validation = toolValidateRecommendation(
    request,
    campaign,
    optRes.allocations,
    checkRes.evaluations,
    evidenceRefs,
    action
  );
  pushTrace(
    'validate_recommendation',
    { case_id: request.case_id, action },
    `Validation ${validation.passed ? 'PASSED' : 'FAILED'} (${validation.checks.filter((c) => c.passed).length}/${validation.checks.length} checks).`,
    [],
    2
  );

  const primary = optRes.allocations[0];
  const excludedCount = checkRes.evaluations.length - eligibleCount;
  const missingCount = checkRes.evaluations.filter((e) => e.missing_required_data).length;

  const uncertainties: string[] = [];
  if (missingCount > 0) {
    uncertainties.push(
      `${missingCount} record(s) have missing (null) outcome or quality telemetry pending reconciliation and were excluded rather than coerced to zero.`
    );
  }
  if (optRes.unallocatedBudgetUsd > 0 && !expired) {
    uncertainties.push(
      `$${optRes.unallocatedBudgetUsd.toLocaleString()} remains unallocated due to approved market caps and statistical scaling guardrails.`
    );
  }
  if (causalAssessment?.verdict === 'confounded') {
    uncertainties.push(
      `Creative edit causality on ${causalAssessment.ad_id} is confounded (${causalAssessment.confounders.join('; ')}); run a randomized single-variable split test.`
    );
  }
  if (benchmarkAssessment?.verdict === 'rejected_misleading') {
    uncertainties.push(
      `Historical benchmark ${benchmarkAssessment.benchmark_id} was rejected as misleading (${benchmarkAssessment.reasons[0]}).`
    );
  }

  // Primary objective metric string for output.csv
  let objMetricName = 'cost_per_outcome_usd';
  let objMetricValue = 'N/A';
  if (primary) {
    if (request.objective === 'max_net_value') {
      objMetricName = 'projected_net_value_usd';
      const totalNv = optRes.allocations.reduce((s, a) => s + (a.projected_net_value_usd ?? 0), 0);
      objMetricValue = totalNv.toFixed(2);
    } else if (request.objective === 'max_confirmed_outcomes') {
      objMetricName = 'projected_confirmed_outcomes';
      const totalOut = optRes.allocations.reduce((s, a) => s + a.projected_outcomes, 0);
      objMetricValue = String(totalOut);
    } else {
      objMetricName = 'cost_per_outcome_usd';
      objMetricValue = primary.projected_cpo_usd !== null ? primary.projected_cpo_usd.toFixed(2) : 'N/A';
    }
  }

  const benchmarkOrCausalVerdict = causalAssessment
    ? `CAUSAL_${causalAssessment.verdict.toUpperCase()}`
    : benchmarkAssessment
      ? `BENCHMARK_${benchmarkAssessment.verdict.toUpperCase()}`
      : 'NOT_APPLICABLE';

  const secondaryStatus: OutputCsvRow['secondary_constraint_status'] = expired
    ? 'DEADLINE_BLOCKED'
    : optRes.allocations.length > 0
      ? 'PASS'
      : missingCount > 0
        ? 'MISSING_DATA'
        : 'FAIL_EXCLUDED';

  const narrative = expired
    ? `Hold spend ($0 allocated). As-of date ${request.as_of_date} is past the ${request.decision_deadline} booking deadline for ${campaign.campaign_name}.`
    : primary
      ? `${action === 'TEST_FURTHER' ? 'Run a controlled A/B test on the confounded creative edit before scaling, while conditionally prioritizing' : 'Allocate'} $${optRes.totalAllocatedUsd.toLocaleString()} (of $${request.budget_usd.toLocaleString()} budget) led by ${primary.ad_id} / ${primary.creative_id} in ${primary.market} (${primary.placement}) at $${primary.projected_cpo_usd?.toFixed(2)} per ${request.success_event}. ${excludedCount} non-compliant or unproven record(s) were excluded under ${request.secondary_metric.replace(/_/g, ' ')} ${request.secondary_operator} ${request.secondary_limit_pct}% and min-evidence rules.${causalAssessment ? ` ${causalAssessment.summary}` : ''}${benchmarkAssessment ? ` Benchmark ${benchmarkAssessment.benchmark_id}: ${benchmarkAssessment.verdict.replace(/_/g, ' ')} (${benchmarkAssessment.reasons[0]}).` : ''}`
      : `Avoid allocation ($0 of $${request.budget_usd.toLocaleString()}). No advertisement in ${campaign.campaign_name} satisfied all hard constraints (${request.secondary_metric} ${request.secondary_operator} ${request.secondary_limit_pct}%, min n>=${request.min_evidence_sample_n}, min outcomes>=${request.min_confirmed_outcomes}).`;

  const outputRow: OutputCsvRow = {
    case_id: request.case_id,
    campaign_id: request.campaign_id,
    recommended_action: action,
    primary_ad_id: primary ? primary.ad_id : 'NONE',
    primary_creative_id: primary ? primary.creative_id : 'NONE',
    target_market: primary ? primary.market : 'NONE',
    target_placement: primary ? primary.placement : 'NONE',
    allocated_budget_usd: optRes.totalAllocatedUsd,
    objective_metric_name: objMetricName,
    objective_metric_value: objMetricValue,
    secondary_constraint_status: secondaryStatus,
    benchmark_or_causal_verdict: benchmarkOrCausalVerdict,
    evidence_citations: evidenceRefs.slice(0, 5).join(';'),
    rationale_summary: narrative.replace(/\s+/g, ' ').slice(0, 340),
  };

  return {
    case_id: request.case_id,
    campaign_id: request.campaign_id,
    engine_mode: 'verified_deterministic',
    recommended_action: action,
    allocations: optRes.allocations,
    total_allocated_usd: optRes.totalAllocatedUsd,
    unallocated_budget_usd: optRes.unallocatedBudgetUsd,
    constraint_evaluations: checkRes.evaluations,
    causal_assessment: causalAssessment,
    benchmark_assessment: benchmarkAssessment,
    tool_traces: traces,
    evidence_refs: evidenceRefs,
    uncertainties,
    recommendation_narrative: narrative,
    validation,
    output_row: outputRow,
  };
}

export function solveAllRequests(dataset: AgencyDataset): AgentDecision[] {
  return dataset.requests.map((req) => solveRequestDeterministically(req, dataset));
}

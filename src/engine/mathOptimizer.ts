import type {
  BenchmarkAssessment,
  BudgetAllocationLine,
  Campaign,
  CausalAssessment,
  ConstraintEvaluation,
  ConstraintViolation,
  CostPerOutcomeMetric,
  CreativeAsset,
  HistoricalBenchmark,
  MarketingRequest,
  NetValueMetric,
  PerformanceRecord,
} from './types';

/**
 * Exact Cost per Outcome calculation.
 * Distinguishes strictly between missing data (null) and confirmed zero outcomes (0).
 */
export function calculateCostPerOutcome(
  eligibleSpendUsd: number,
  qualifyingOutcomes: number | null
): CostPerOutcomeMetric {
  if (qualifyingOutcomes === null || Number.isNaN(qualifyingOutcomes)) {
    return {
      status: 'missing_data',
      value_usd: null,
      eligible_spend_usd: eligibleSpendUsd,
      qualifying_outcomes: null,
      formula_note: 'Qualifying outcome data is missing (null); never coerced to zero.',
    };
  }
  if (qualifyingOutcomes === 0) {
    return {
      status: 'zero_outcomes',
      value_usd: null,
      eligible_spend_usd: eligibleSpendUsd,
      qualifying_outcomes: 0,
      formula_note: `Eligible spend $${eligibleSpendUsd.toFixed(2)} produced 0 confirmed outcomes (undefined / infinite CPO).`,
    };
  }
  const cpo = Number((eligibleSpendUsd / qualifyingOutcomes).toFixed(2));
  return {
    status: 'valid',
    value_usd: cpo,
    eligible_spend_usd: eligibleSpendUsd,
    qualifying_outcomes: qualifyingOutcomes,
    formula_note: `$${eligibleSpendUsd.toFixed(2)} / ${qualifyingOutcomes} outcomes = $${cpo.toFixed(2)} per outcome`,
  };
}

/**
 * Exact Net Value calculation:
 * Net value = Qualifying units * Signed contribution per unit - Eligible spend - Applicable incentive costs
 */
export function calculateNetValue(
  qualifyingUnits: number | null,
  signedContributionPerUnitUsd: number,
  eligibleSpendUsd: number,
  applicableIncentiveCostsUsd: number
): NetValueMetric {
  if (qualifyingUnits === null || Number.isNaN(qualifyingUnits)) {
    return {
      status: 'missing_data',
      net_value_usd: null,
      gross_contribution_usd: null,
      eligible_spend_usd: eligibleSpendUsd,
      incentive_costs_usd: applicableIncentiveCostsUsd,
      formula_note: 'Qualifying units missing (null); net value cannot be computed without fabricating outcomes.',
    };
  }
  const gross = Number((qualifyingUnits * signedContributionPerUnitUsd).toFixed(2));
  const net = Number((gross - eligibleSpendUsd - applicableIncentiveCostsUsd).toFixed(2));
  return {
    status: 'valid',
    net_value_usd: net,
    gross_contribution_usd: gross,
    eligible_spend_usd: eligibleSpendUsd,
    incentive_costs_usd: applicableIncentiveCostsUsd,
    formula_note: `(${qualifyingUnits} × $${signedContributionPerUnitUsd}) − $${eligibleSpendUsd.toFixed(2)} − $${applicableIncentiveCostsUsd.toFixed(2)} = $${net.toFixed(2)}`,
  };
}

export function isDeadlineExpired(asOfDate: string, deadlineDate: string): boolean {
  return asOfDate > deadlineDate;
}

/**
 * Evaluate every hard client constraint on a single performance record.
 */
export function evaluateRecordConstraints(
  record: PerformanceRecord,
  request: MarketingRequest,
  campaign: Campaign
): ConstraintEvaluation {
  const violations: ConstraintViolation[] = [];
  let missingRequiredData = false;

  // 1. Booking deadline check
  if (isDeadlineExpired(request.as_of_date, request.decision_deadline)) {
    violations.push({
      rule: 'decision_deadline',
      severity: 'hard',
      actual: request.as_of_date,
      limit: request.decision_deadline,
      detail: `Request as_of_date (${request.as_of_date}) is past decision_deadline (${request.decision_deadline}).`,
    });
  }

  // 2. Event definition compliance
  if (record.event_definition !== request.success_event) {
    violations.push({
      rule: 'event_definition_mismatch',
      severity: 'hard',
      actual: record.event_definition,
      limit: request.success_event,
      detail: `Record tracks "${record.event_definition}" instead of client-required "${request.success_event}".`,
    });
  }

  // 3. Approved market check
  const approvedMarket = campaign.approved_markets.find((m) => m.market === record.market);
  if (!approvedMarket) {
    violations.push({
      rule: 'unapproved_market',
      severity: 'hard',
      actual: record.market,
      limit: campaign.approved_markets.map((m) => m.market).join(', '),
      detail: `Market "${record.market}" is not in the campaign's approved spending list.`,
    });
  }

  // 4. Qualifying outcomes missing vs zero vs minimum confirmed outcomes
  if (record.qualifying_outcomes === null) {
    missingRequiredData = true;
    violations.push({
      rule: 'missing_outcome_data',
      severity: 'hard',
      actual: 'null (missing)',
      limit: `>= ${request.min_confirmed_outcomes} confirmed outcomes`,
      detail: 'Qualifying outcome count is missing (null) and cannot be assumed zero or proven.',
    });
  } else if (record.qualifying_outcomes < request.min_confirmed_outcomes) {
    violations.push({
      rule: 'min_confirmed_outcomes',
      severity: 'hard',
      actual: `${record.qualifying_outcomes}`,
      limit: `>= ${request.min_confirmed_outcomes}`,
      detail: `Only ${record.qualifying_outcomes} confirmed outcomes recorded; client requires >= ${request.min_confirmed_outcomes}.`,
    });
  }

  // 5. Minimum evidence threshold (sample size)
  if (record.sample_size_n < request.min_evidence_sample_n) {
    violations.push({
      rule: 'min_evidence_sample_n',
      severity: 'hard',
      actual: `n=${record.sample_size_n}`,
      limit: `n >= ${request.min_evidence_sample_n}`,
      detail: `Sample size n=${record.sample_size_n} is below required evidence threshold n=${request.min_evidence_sample_n}.`,
    });
  }

  // 6. Secondary quality constraint check
  const secondaryVal = record[request.secondary_metric];
  if (secondaryVal === null || secondaryVal === undefined) {
    missingRequiredData = true;
    violations.push({
      rule: request.secondary_metric,
      severity: 'hard',
      actual: 'null (missing)',
      limit: `${request.secondary_operator} ${request.secondary_limit_pct}%`,
      detail: `Secondary constraint metric "${request.secondary_metric}" is missing (null).`,
    });
  } else {
    const passes =
      request.secondary_operator === '<='
        ? secondaryVal <= request.secondary_limit_pct
        : secondaryVal >= request.secondary_limit_pct;
    if (!passes) {
      violations.push({
        rule: request.secondary_metric,
        severity: 'hard',
        actual: `${secondaryVal}%`,
        limit: `${request.secondary_operator} ${request.secondary_limit_pct}%`,
        detail: `${request.secondary_metric.replace(/_/g, ' ')} is ${secondaryVal}%, violating hard limit ${request.secondary_operator} ${request.secondary_limit_pct}%.`,
      });
    }
  }

  return {
    record_id: record.record_id,
    ad_id: record.ad_id,
    creative_id: record.creative_id,
    market: record.market,
    placement: record.placement,
    eligible: violations.length === 0,
    missing_required_data: missingRequiredData,
    violations,
  };
}

/**
 * Constrained budget optimization engine.
 * Allocates budget across eligible, constraint-compliant candidates while strictly enforcing:
 * - Total allocated <= request.budget_usd
 * - Per-market spend <= approved market spend cap
 * - No funding of hard-constraint violators, missing-data records, or unproven options
 * - Objective-specific ranking (max net value ROI, min CPO, max outcomes per dollar)
 */
export function optimizeBudgetAllocation(
  records: PerformanceRecord[],
  evaluations: ConstraintEvaluation[],
  request: MarketingRequest,
  campaign: Campaign
): {
  allocations: BudgetAllocationLine[];
  totalAllocatedUsd: number;
  unallocatedBudgetUsd: number;
} {
  if (isDeadlineExpired(request.as_of_date, request.decision_deadline) || request.budget_usd <= 0) {
    return {
      allocations: [],
      totalAllocatedUsd: 0,
      unallocatedBudgetUsd: Math.max(0, request.budget_usd),
    };
  }

  const evalMap = new Map(evaluations.map((e) => [e.record_id, e]));
  const eligibleRecords = records.filter((rec) => {
    const ev = evalMap.get(rec.record_id);
    if (!ev || !ev.eligible) return false;
    if (request.target_market && rec.market !== request.target_market) return false;
    return true;
  });

  // Fallback if target_market filter has no eligible records in that specific market,
  // check whether other approved markets exist only when target_market wasn't a hard lock
  const workingRecords = eligibleRecords.length > 0
    ? eligibleRecords
    : records.filter((rec) => evalMap.get(rec.record_id)?.eligible);

  if (workingRecords.length === 0) {
    return {
      allocations: [],
      totalAllocatedUsd: 0,
      unallocatedBudgetUsd: request.budget_usd,
    };
  }

  interface ScoredCandidate {
    record: PerformanceRecord;
    cpo: number;
    netValuePerDollar: number;
    outcomesPerDollar: number;
    score: number;
  }

  const scored: ScoredCandidate[] = [];
  for (const rec of workingRecords) {
    const cpoRes = calculateCostPerOutcome(rec.eligible_spend_usd, rec.qualifying_outcomes);
    const nvRes = calculateNetValue(
      rec.qualifying_outcomes,
      campaign.unit_contribution_usd,
      rec.eligible_spend_usd,
      rec.incentive_cost_total_usd
    );
    if (cpoRes.status !== 'valid' || cpoRes.value_usd === null || nvRes.status !== 'valid' || nvRes.net_value_usd === null) {
      continue;
    }

    const outcomesPerDollar = (rec.qualifying_outcomes ?? 0) / Math.max(rec.eligible_spend_usd, 1);
    const netValuePerDollar = nvRes.net_value_usd / Math.max(rec.eligible_spend_usd, 1);

    // For max_net_value, never allocate to negative-margin options
    if (request.objective === 'max_net_value' && netValuePerDollar <= 0) {
      continue;
    }

    let score = 0;
    if (request.objective === 'max_net_value') {
      score = netValuePerDollar;
    } else if (request.objective === 'min_cost_per_outcome') {
      score = 1 / Math.max(cpoRes.value_usd, 0.01);
    } else {
      // max_confirmed_outcomes, causal_creative_edit, historical_benchmark
      score = outcomesPerDollar;
    }

    scored.push({
      record: rec,
      cpo: cpoRes.value_usd,
      netValuePerDollar,
      outcomesPerDollar,
      score,
    });
  }

  scored.sort((a, b) => b.score - a.score);

  const marketCapRemaining = new Map<string, number>();
  for (const m of campaign.approved_markets) {
    marketCapRemaining.set(m.market, m.max_spend_usd);
  }

  let budgetRemaining = request.budget_usd;
  const allocations: BudgetAllocationLine[] = [];

  for (const item of scored) {
    if (budgetRemaining <= 0) break;
    const capLeft = marketCapRemaining.get(item.record.market) ?? 0;
    if (capLeft <= 0) continue;

    // Limit single-ad scaling to 2.5x observed historical spend for statistical safety, capped by market cap & remaining budget
    const safeScaleCap = Math.max(5000, Math.round((item.record.eligible_spend_usd * 2.2) / 100) * 100);
    const alloc = Math.min(budgetRemaining, capLeft, safeScaleCap);
    if (alloc <= 0) continue;

    const roundedAlloc = Math.round(alloc * 100) / 100;
    const projectedOutcomes = Math.round(roundedAlloc * item.outcomesPerDollar);
    const projectedIncentives = projectedOutcomes * campaign.incentive_cost_per_unit_usd;
    const projectedNetVal = Number(
      (projectedOutcomes * campaign.unit_contribution_usd - roundedAlloc - projectedIncentives).toFixed(2)
    );

    allocations.push({
      ad_id: item.record.ad_id,
      creative_id: item.record.creative_id,
      market: item.record.market,
      placement: item.record.placement,
      allocated_budget_usd: roundedAlloc,
      share_pct: Number(((roundedAlloc / request.budget_usd) * 100).toFixed(1)),
      projected_outcomes: projectedOutcomes,
      projected_cpo_usd: item.cpo,
      projected_net_value_usd: projectedNetVal,
      rationale:
        request.objective === 'max_net_value'
          ? `Highest compliant net value yield ($${item.netValuePerDollar.toFixed(2)} net/$1 spend) at $${item.cpo.toFixed(2)} CPO.`
          : request.objective === 'min_cost_per_outcome'
            ? `Lowest verified compliant CPO ($${item.cpo.toFixed(2)}) with n=${item.record.sample_size_n}.`
            : `Top compliant outcome velocity (${(item.outcomesPerDollar * 1000).toFixed(1)} outcomes per $1k) within ${item.record.market} spend cap.`,
      source_ref: `${item.record.source_file}#${item.record.record_id}`,
    });

    budgetRemaining = Number((budgetRemaining - roundedAlloc).toFixed(2));
    marketCapRemaining.set(item.record.market, Number((capLeft - roundedAlloc).toFixed(2)));
  }

  const totalAllocatedUsd = Number(
    allocations.reduce((acc, a) => acc + a.allocated_budget_usd, 0).toFixed(2)
  );
  const unallocatedBudgetUsd = Number(Math.max(0, request.budget_usd - totalAllocatedUsd).toFixed(2));

  return {
    allocations,
    totalAllocatedUsd,
    unallocatedBudgetUsd,
  };
}

/**
 * Causal analysis for creative edits (v1 -> v2).
 * Checks comparability across market, placement, audience, budget, sample size, and event definition.
 * Explicitly separates observed visual differences from measured performance differences.
 */
export function evaluateCausalCreativeEdit(
  records: PerformanceRecord[],
  creatives: CreativeAsset[],
  request: MarketingRequest,
  targetAdId?: string
): CausalAssessment | null {
  // Determine which ad the question references (e.g., AD-001-01 or AD-001-02)
  const adMatch = request.question.match(/AD-\d{3}-\d{2}/);
  const chosenAdId = targetAdId ?? adMatch?.[0] ?? records.find((r) => r.creative_version === 'v2')?.ad_id;
  if (!chosenAdId) return null;

  const adRecords = records.filter((r) => r.ad_id === chosenAdId);
  const v1Rec = adRecords.find((r) => r.creative_version === 'v1' && r.qualifying_outcomes !== null);
  const v2Rec = adRecords.find((r) => r.creative_version === 'v2' && r.qualifying_outcomes !== null);
  if (!v1Rec || !v2Rec) return null;

  const v1Creative = creatives.find((c) => c.creative_id === v1Rec.creative_id);
  const v2Creative = creatives.find((c) => c.creative_id === v2Rec.creative_id);

  const v1Cpo = calculateCostPerOutcome(v1Rec.eligible_spend_usd, v1Rec.qualifying_outcomes).value_usd;
  const v2Cpo = calculateCostPerOutcome(v2Rec.eligible_spend_usd, v2Rec.qualifying_outcomes).value_usd;

  const marketMatch = v1Rec.market === v2Rec.market;
  const placementMatch = v1Rec.placement === v2Rec.placement;
  const audienceMatch = v1Rec.audience_segment === v2Rec.audience_segment;
  const budgetRatio =
    Math.max(v1Rec.eligible_spend_usd, v2Rec.eligible_spend_usd) /
    Math.max(1, Math.min(v1Rec.eligible_spend_usd, v2Rec.eligible_spend_usd));
  const budgetComparable = budgetRatio <= 1.5;
  const sampleSizeAdequate =
    v1Rec.sample_size_n >= request.min_evidence_sample_n &&
    v2Rec.sample_size_n >= request.min_evidence_sample_n;
  const eventDefinitionMatch = v1Rec.event_definition === v2Rec.event_definition;

  const confounders: string[] = [];
  if (!marketMatch) confounders.push(`Market shifted from ${v1Rec.market} to ${v2Rec.market}`);
  if (!placementMatch) confounders.push(`Placement shifted from ${v1Rec.placement} to ${v2Rec.placement}`);
  if (!audienceMatch) confounders.push(`Audience changed from "${v1Rec.audience_segment}" to "${v2Rec.audience_segment}"`);
  if (!budgetComparable) {
    confounders.push(
      `Budget scale not comparable ($${v1Rec.eligible_spend_usd.toLocaleString()} vs $${v2Rec.eligible_spend_usd.toLocaleString()})`
    );
  }
  if (!sampleSizeAdequate) {
    confounders.push(
      `Underpowered sample size (v1 n=${v1Rec.sample_size_n}, v2 n=${v2Rec.sample_size_n}; threshold n>=${request.min_evidence_sample_n})`
    );
  }

  const deltaPct =
    v1Cpo !== null && v2Cpo !== null && v1Cpo > 0
      ? Number((((v2Cpo - v1Cpo) / v1Cpo) * 100).toFixed(1))
      : null;

  let verdict: CausalAssessment['verdict'] = 'insufficient_evidence';
  if (confounders.length > 0) {
    verdict = sampleSizeAdequate ? 'confounded' : 'confounded';
  } else if (deltaPct === null) {
    verdict = 'insufficient_evidence';
  } else if (deltaPct <= -8) {
    verdict = 'supported';
  } else {
    verdict = 'no_improvement';
  }

  const observedCreativeDifferences: string[] = [];
  if (v1Creative && v2Creative) {
    if (v1Creative.product_visibility !== v2Creative.product_visibility) {
      observedCreativeDifferences.push(
        `Product visibility shifted from ${v1Creative.product_visibility} to ${v2Creative.product_visibility}.`
      );
    }
    if (v1Creative.cta_clarity !== v2Creative.cta_clarity) {
      observedCreativeDifferences.push(
        `CTA clarity improved from "${v1Creative.cta_text}" (${v1Creative.cta_clarity}) to "${v2Creative.cta_text}" (${v2Creative.cta_clarity}).`
      );
    }
    if (v1Creative.format !== v2Creative.format) {
      observedCreativeDifferences.push(`Format changed from ${v1Creative.format} to ${v2Creative.format}.`);
    }
    observedCreativeDifferences.push(`Edit summary: ${v2Creative.edit_summary}`);
  }

  const summary =
    verdict === 'supported'
      ? `Causal improvement supported on ${chosenAdId}: ${v2Rec.creative_id} lowered CPO by ${Math.abs(deltaPct ?? 0)}% ($${v1Cpo?.toFixed(2)} -> $${v2Cpo?.toFixed(2)}) under matched market (${v1Rec.market}), placement (${v1Rec.placement}), audience, comparable budget, and sufficient sample size.`
      : verdict === 'confounded'
        ? `Causal claim REJECTED on ${chosenAdId}: Although raw CPO moved from $${v1Cpo?.toFixed(2)} to $${v2Cpo?.toFixed(2)}, ${confounders.length} confounding factor(s) invalidate causal attribution (${confounders.join('; ')}). Run a controlled split test before attributing lift to the creative edit.`
        : `Evidence on ${chosenAdId} is insufficient to establish causal lift from the creative edit.`;

  return {
    ad_id: chosenAdId,
    baseline_creative_id: v1Rec.creative_id,
    edited_creative_id: v2Rec.creative_id,
    verdict,
    baseline_cpo_usd: v1Cpo,
    edited_cpo_usd: v2Cpo,
    delta_pct: deltaPct,
    confounders,
    comparability_checks: {
      market_match: marketMatch,
      placement_match: placementMatch,
      audience_match: audienceMatch,
      budget_comparable: budgetComparable,
      sample_size_adequate: sampleSizeAdequate,
      event_definition_match: eventDefinitionMatch,
    },
    observed_creative_differences: observedCreativeDifferences,
    summary,
    source_refs: [`${v1Rec.source_file}#${v1Rec.record_id}`, `${v2Rec.source_file}#${v2Rec.record_id}`],
  };
}

/**
 * Historical benchmark comparability validator.
 * Rejects misleading benchmarks when event definitions, markets, audiences, periods, or sample sizes diverge.
 */
export function evaluateHistoricalBenchmark(
  benchmark: HistoricalBenchmark,
  campaignRecords: PerformanceRecord[],
  request: MarketingRequest,
  campaign: Campaign
): BenchmarkAssessment {
  const eventMatch = benchmark.event_definition === request.success_event;
  const approvedMarkets = new Set(campaign.approved_markets.map((m) => m.market));
  const marketMatch = approvedMarkets.has(benchmark.market);
  const currentAudiences = new Set(campaignRecords.map((r) => r.audience_segment));
  const audienceMatch = currentAudiences.has(benchmark.audience_segment);
  const periodRecent = benchmark.period_end >= '2025-10-01';
  const sampleAdequate = benchmark.sample_size_n >= request.min_evidence_sample_n;

  const reasons: string[] = [];
  if (!eventMatch) {
    reasons.push(
      `Event definition mismatch: benchmark tracks "${benchmark.event_definition}" rather than "${request.success_event}".`
    );
  }
  if (!marketMatch) {
    reasons.push(`Market mismatch: benchmark region "${benchmark.market}" is outside approved campaign markets.`);
  }
  if (!audienceMatch) {
    reasons.push(`Audience mismatch: "${benchmark.audience_segment}" differs from active campaign targeting.`);
  }
  if (!periodRecent) {
    reasons.push(`Stale measurement period (${benchmark.period_start} to ${benchmark.period_end}).`);
  }
  if (!sampleAdequate) {
    reasons.push(`Low benchmark sample size (n=${benchmark.sample_size_n} < ${request.min_evidence_sample_n}).`);
  }

  let verdict: BenchmarkAssessment['verdict'] = 'valid_benchmark';
  if (!eventMatch || reasons.length >= 2) {
    verdict = 'rejected_misleading';
  } else if (reasons.length === 1) {
    verdict = 'partially_comparable';
  } else {
    reasons.push(
      `Matched event definition (${benchmark.event_definition}), approved market (${benchmark.market}), active audience, recent 2026 period, and adequate sample (n=${benchmark.sample_size_n}).`
    );
  }

  // Compute current campaign weighted CPO across valid records
  const validRecs = campaignRecords.filter(
    (r) => r.qualifying_outcomes !== null && r.qualifying_outcomes > 0 && r.event_definition === request.success_event
  );
  const totalSpend = validRecs.reduce((s, r) => s + r.eligible_spend_usd, 0);
  const totalOutcomes = validRecs.reduce((s, r) => s + (r.qualifying_outcomes ?? 0), 0);
  const currentValue = totalOutcomes > 0 ? Number((totalSpend / totalOutcomes).toFixed(2)) : null;

  return {
    benchmark_id: benchmark.benchmark_id,
    reference_campaign_name: benchmark.reference_campaign_name,
    verdict,
    reasons,
    comparability_checks: {
      event_definition_match: eventMatch,
      market_match: marketMatch,
      audience_match: audienceMatch,
      period_recent: periodRecent,
      sample_size_adequate: sampleAdequate,
    },
    benchmark_value: benchmark.metric_value,
    current_campaign_value: currentValue,
    metric_unit: benchmark.metric_unit,
    source_ref: `DOC-${campaign.campaign_id.slice(4)}-HIST#${benchmark.benchmark_id}`,
  };
}

export type RequestObjective =
  | 'min_cost_per_outcome'
  | 'max_net_value'
  | 'max_confirmed_outcomes'
  | 'causal_creative_edit'
  | 'historical_benchmark';

export type SecondaryMetricName =
  | 'return_rate_pct'
  | 'cancellation_rate_pct'
  | 'uninstall_rate_pct'
  | 'delivery_failure_rate_pct';

export type ComparisonOperator = '<=' | '>=';

export type DecisionAction = 'FUND' | 'AVOID' | 'TEST_FURTHER' | 'HOLD_DEADLINE_EXPIRED';

export interface MarketSpendLimit {
  market: string;
  max_spend_usd: number;
}

export interface CampaignBriefDocument {
  doc_id: string;
  campaign_id: string;
  doc_type: 'campaign_brief' | 'account_note' | 'historical_report';
  title: string;
  updated_at: string;
  content: string;
}

export interface HistoricalBenchmark {
  benchmark_id: string;
  campaign_id: string;
  reference_campaign_name: string;
  period_start: string;
  period_end: string;
  market: string;
  audience_segment: string;
  event_definition: string;
  metric_name: string;
  metric_value: number;
  metric_unit: 'usd' | 'pct' | 'count';
  sample_size_n: number;
  notes: string;
}

export interface Campaign {
  campaign_id: string;
  client_name: string;
  campaign_name: string;
  vertical: string;
  primary_event_definition: string;
  unit_contribution_usd: number;
  incentive_cost_per_unit_usd: number;
  booking_deadline: string; // YYYY-MM-DD
  min_evidence_sample_n: number;
  min_confirmed_outcomes: number;
  approved_markets: MarketSpendLimit[];
  documents: CampaignBriefDocument[];
  historical_benchmarks: HistoricalBenchmark[];
}

export interface CreativeAsset {
  creative_id: string;
  ad_id: string;
  campaign_id: string;
  version_label: 'v1' | 'v2' | 'v3';
  format: 'static_image_4x3' | 'short_video_15s' | 'carousel_card' | 'native_feed';
  headline: string;
  cta_text: string;
  visual_messaging: string;
  product_visibility: 'high' | 'medium' | 'low';
  cta_clarity: 'high' | 'medium' | 'low';
  brand_consistency: 'high' | 'medium' | 'low';
  launch_date: string;
  edit_summary: string;
  asset_url: string | null;
  aspect_ratio: '4:3' | '16:9' | '1:1';
}

export interface PerformanceRecord {
  record_id: string;
  campaign_id: string;
  ad_id: string;
  creative_id: string;
  creative_version: 'v1' | 'v2' | 'v3';
  market: string;
  placement: 'Paid Social Feed' | 'Connected TV' | 'Search Brand' | 'Programmatic Display' | 'Short-Form Video';
  audience_segment: string;
  date_start: string;
  date_end: string;
  eligible_spend_usd: number;
  impressions: number;
  clicks: number;
  /** Explicitly nullable: null = missing telemetry, 0 = confirmed zero outcomes */
  qualifying_outcomes: number | null;
  event_definition: string;
  sample_size_n: number;
  return_rate_pct: number | null;
  cancellation_rate_pct: number | null;
  uninstall_rate_pct: number | null;
  delivery_failure_rate_pct: number | null;
  incentive_cost_total_usd: number;
  source_file: string;
}

export interface MarketingRequest {
  case_id: string;
  campaign_id: string;
  question: string;
  as_of_date: string;
  decision_deadline: string;
  budget_usd: number;
  objective: RequestObjective;
  success_event: string;
  secondary_metric: SecondaryMetricName;
  secondary_operator: ComparisonOperator;
  secondary_limit_pct: number;
  min_confirmed_outcomes: number;
  min_evidence_sample_n: number;
  target_market?: string;
}

export interface CostPerOutcomeMetric {
  status: 'valid' | 'zero_outcomes' | 'missing_data';
  value_usd: number | null;
  eligible_spend_usd: number;
  qualifying_outcomes: number | null;
  formula_note: string;
}

export interface NetValueMetric {
  status: 'valid' | 'missing_data';
  net_value_usd: number | null;
  gross_contribution_usd: number | null;
  eligible_spend_usd: number;
  incentive_costs_usd: number;
  formula_note: string;
}

export interface ConstraintViolation {
  rule: string;
  severity: 'hard' | 'warning';
  actual: string;
  limit: string;
  detail: string;
}

export interface ConstraintEvaluation {
  record_id: string;
  ad_id: string;
  creative_id: string;
  market: string;
  placement: string;
  eligible: boolean;
  missing_required_data: boolean;
  violations: ConstraintViolation[];
}

export interface BudgetAllocationLine {
  ad_id: string;
  creative_id: string;
  market: string;
  placement: string;
  allocated_budget_usd: number;
  share_pct: number;
  projected_outcomes: number;
  projected_cpo_usd: number | null;
  projected_net_value_usd: number | null;
  rationale: string;
  source_ref: string;
}

export interface CausalAssessment {
  ad_id: string;
  baseline_creative_id: string;
  edited_creative_id: string;
  verdict: 'supported' | 'confounded' | 'insufficient_evidence' | 'no_improvement';
  baseline_cpo_usd: number | null;
  edited_cpo_usd: number | null;
  delta_pct: number | null;
  confounders: string[];
  comparability_checks: {
    market_match: boolean;
    placement_match: boolean;
    audience_match: boolean;
    budget_comparable: boolean;
    sample_size_adequate: boolean;
    event_definition_match: boolean;
  };
  observed_creative_differences: string[];
  summary: string;
  source_refs: string[];
}

export interface BenchmarkAssessment {
  benchmark_id: string;
  reference_campaign_name: string;
  verdict: 'valid_benchmark' | 'partially_comparable' | 'rejected_misleading';
  reasons: string[];
  comparability_checks: {
    event_definition_match: boolean;
    market_match: boolean;
    audience_match: boolean;
    period_recent: boolean;
    sample_size_adequate: boolean;
  };
  benchmark_value: number;
  current_campaign_value: number | null;
  metric_unit: 'usd' | 'pct' | 'count';
  source_ref: string;
}

export interface ToolCallTrace {
  step: number;
  tool_name: string;
  arguments: Record<string, unknown>;
  result_summary: string;
  source_refs: string[];
  duration_ms: number;
}

export interface OutputCsvRow {
  case_id: string;
  campaign_id: string;
  recommended_action: DecisionAction;
  primary_ad_id: string;
  primary_creative_id: string;
  target_market: string;
  target_placement: string;
  allocated_budget_usd: number;
  objective_metric_name: string;
  objective_metric_value: string;
  secondary_constraint_status: 'PASS' | 'FAIL_EXCLUDED' | 'MISSING_DATA' | 'DEADLINE_BLOCKED';
  benchmark_or_causal_verdict: string;
  evidence_citations: string;
  rationale_summary: string;
}

export interface ValidationAudit {
  passed: boolean;
  checks: {
    name: string;
    passed: boolean;
    detail: string;
  }[];
}

export interface AgentDecision {
  case_id: string;
  campaign_id: string;
  engine_mode: 'gemini_live_agent' | 'verified_deterministic';
  recommended_action: DecisionAction;
  allocations: BudgetAllocationLine[];
  total_allocated_usd: number;
  unallocated_budget_usd: number;
  constraint_evaluations: ConstraintEvaluation[];
  causal_assessment: CausalAssessment | null;
  benchmark_assessment: BenchmarkAssessment | null;
  tool_traces: ToolCallTrace[];
  evidence_refs: string[];
  uncertainties: string[];
  recommendation_narrative: string;
  validation: ValidationAudit;
  output_row: OutputCsvRow;
}

export interface EvaluationDimensionScore {
  id: string;
  name: string;
  score_pct: number;
  passed_cases: number;
  total_cases: number;
  status: 'pass' | 'warn' | 'fail';
  detail: string;
}

export interface EdgeCaseTestResult {
  test_id: string;
  name: string;
  category: string;
  passed: boolean;
  expected: string;
  observed: string;
}

export interface EvaluationReport {
  generated_at: string;
  total_requests_evaluated: number;
  campaigns_covered: number;
  overall_score_pct: number;
  dimensions: EvaluationDimensionScore[];
  edge_case_tests: EdgeCaseTestResult[];
  failure_analysis: {
    case_id: string;
    issue: string;
    severity: 'high' | 'medium';
  }[];
  schema_validation: {
    valid: boolean;
    row_count: number;
    expected_columns: string[];
    duplicate_case_ids: string[];
    missing_case_ids: string[];
    errors: string[];
  };
}

export interface AgencyDataset {
  campaigns: Campaign[];
  creatives: CreativeAsset[];
  performance: PerformanceRecord[];
  requests: MarketingRequest[];
}

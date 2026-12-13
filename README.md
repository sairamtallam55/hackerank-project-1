# Meridian — Marketing Campaign Decision & Budget Optimization Agent

An evidence-driven Hybrid RAG, mathematical optimization, multimodal creative analysis, and automated evaluation platform for multi-campaign marketing budget decisions.

## Core Architecture

- **Data Ingestion & Repository (`src/engine/dataset.ts`)**: Indexes 30 client campaigns, campaign briefs, account notes, historical benchmark memos, creative asset versions, structured performance records (preserving explicit `null` missing telemetry vs confirmed `0` outcomes), and 500 marketing requests. Includes a built-in CSV importer (`parseMarketingRequestsCsv`) to load custom `marketing_requests.csv` challenge files directly.
- **Mathematical Optimization & Causal/Benchmark Engine (`src/engine/mathOptimizer.ts`)**:
  - Exact Cost per Outcome (`Eligible Spend / Qualifying Outcomes`) with strict `null` vs `0` handling.
  - Exact Net Value (`Qualifying Units × Signed Unit Contribution − Eligible Spend − Applicable Incentives`).
  - Constrained budget allocator enforcing budget ceilings, approved market spend limits, minimum evidence thresholds, booking deadlines, and hard secondary quality guardrails (return, cancellation, uninstall, delivery failure rates).
  - Causal creative edit analyzer separating observed visual differences from measured performance and flagging confounders (market, placement, audience, budget scale, sample size).
  - Historical benchmark validator rejecting misleading proxies with mismatched event definitions, markets, audiences, or stale periods.
- **12 Campaign-Scoped Tools (`src/engine/tools.ts`)**: `search_campaign_brief`, `get_campaign_constraints`, `retrieve_performance_data`, `compare_creative_versions`, `analyze_market_performance`, `inspect_creative_assets`, `calculate_cost_per_outcome`, `calculate_net_value`, `check_secondary_constraints`, `evaluate_historical_benchmark`, `optimize_budget_allocation`, and `validate_recommendation`.
- **Full-Stack Gemini Tool-Calling & Vision Server (`server.ts`)**: Runs Express + Vite on port 3000 with live multi-turn `gemini-4-hydrogen` function calling (`/api/agent/analyze`) and multimodal local creative image inspection (`/api/agent/inspect-creative`).
- **Independent Evaluation & Submission Artifacts (`src/engine/evaluator.ts`)**: Evaluates all 500 predictions across 10 independent dimensions plus 10 adversarial edge-case guardrail tests, and exports exact-schema `output.csv`, `agent_traces.jsonl`, and `log.txt`.

## Running Tests & Application

```bash
# Run automated unit tests (math, constraints, causal, benchmarks, 500-case solver, CSV schema)
npx --yes tsx --test src/engine/engine.test.ts

# Start development server (Express + Vite on port 3000)
npm run dev

# Build for production
npm run build
```

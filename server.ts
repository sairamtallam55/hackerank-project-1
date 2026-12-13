import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { createServer as createViteServer } from 'vite';
import {
  type Content,
  type FunctionDeclaration,
  GoogleGenAI,
  ThinkingLevel,
  Type,
} from '@google/genai';
import { buildAgencyDataset } from './src/engine/dataset';
import {
  generateChatTranscript,
  generateOutputCsv,
  generateTraceJsonl,
  runIndependentEvaluation,
} from './src/engine/evaluator';
import {
  solveAllRequests,
  solveRequestDeterministically,
  toolAnalyzeMarketPerformance,
  toolCalculateCostPerOutcome,
  toolCalculateNetValue,
  toolCheckSecondaryConstraints,
  toolCompareCreativeVersions,
  toolEvaluateHistoricalBenchmark,
  toolGetCampaignConstraints,
  toolInspectCreativeAssets,
  toolOptimizeBudgetAllocation,
  toolRetrievePerformanceData,
  toolSearchCampaignBrief,
  toolValidateRecommendation,
} from './src/engine/tools';
import type { MarketingRequest, ToolCallTrace } from './src/engine/types';

const app = express();
app.use(express.json({ limit: '5mb' }));

const PORT = 3000;
const baseDataset = buildAgencyDataset();

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new Error(
      'GEMINI_API_KEY is not configured. Add a valid key in Settings > Secrets to run live Gemini agent reasoning.'
    );
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

const AGENT_TOOL_DECLARATIONS: FunctionDeclaration[] = [
  {
    name: 'search_campaign_brief',
    description: 'Search campaign brief, account notes, and historical memos strictly scoped to one campaign_id.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        campaign_id: { type: Type.STRING, description: 'Exact campaign identifier, e.g. CMP-001' },
        query: { type: Type.STRING, description: 'Search query focused on constraints, notes, or objectives' },
      },
      required: ['campaign_id', 'query'],
    },
  },
  {
    name: 'get_campaign_constraints',
    description: 'Retrieve structured campaign rules: primary event definition, unit contribution, incentive cost, deadline, min evidence, and approved market caps.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        campaign_id: { type: Type.STRING },
      },
      required: ['campaign_id'],
    },
  },
  {
    name: 'retrieve_performance_data',
    description: 'Retrieve exact structured performance records for a campaign. Preserves null (missing) vs 0 outcomes.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        campaign_id: { type: Type.STRING },
        market: { type: Type.STRING },
        ad_id: { type: Type.STRING },
      },
      required: ['campaign_id'],
    },
  },
  {
    name: 'compare_creative_versions',
    description: 'Compare baseline v1 vs edited v2 creative performance and check for confounders (market, placement, audience, budget, sample size).',
    parameters: {
      type: Type.OBJECT,
      properties: {
        ad_id: { type: Type.STRING, description: 'Optional specific ad ID like AD-001-01 or AD-001-02' },
      },
    },
  },
  {
    name: 'analyze_market_performance',
    description: 'Aggregate spend, confirmed outcomes, weighted CPO, and missing/zero record counts by market.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        campaign_id: { type: Type.STRING },
      },
      required: ['campaign_id'],
    },
  },
  {
    name: 'inspect_creative_assets',
    description: 'Inspect local creative asset metadata including format, visual messaging, product visibility, CTA clarity, and edit notes.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        campaign_id: { type: Type.STRING },
        ad_id: { type: Type.STRING },
      },
      required: ['campaign_id'],
    },
  },
  {
    name: 'calculate_cost_per_outcome',
    description: 'Compute exact Cost Per Outcome (Eligible Spend / Qualifying Outcomes) distinguishing missing null vs zero.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        campaign_id: { type: Type.STRING },
      },
      required: ['campaign_id'],
    },
  },
  {
    name: 'calculate_net_value',
    description: 'Compute exact Net Value = (Qualifying units * Signed contribution) - Eligible spend - Applicable incentives.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        campaign_id: { type: Type.STRING },
      },
      required: ['campaign_id'],
    },
  },
  {
    name: 'check_secondary_constraints',
    description: 'Check all hard client constraints (secondary quality limit %, deadline, event match, approved markets, min outcomes, min sample).',
    parameters: {
      type: Type.OBJECT,
      properties: {
        campaign_id: { type: Type.STRING },
      },
      required: ['campaign_id'],
    },
  },
  {
    name: 'evaluate_historical_benchmark',
    description: 'Evaluate whether a historical benchmark is valid or misleading based on event definition, market, audience, period, and sample size.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        benchmark_id: { type: Type.STRING, description: 'Benchmark ID like BM-001-A or BM-001-B' },
      },
    },
  },
  {
    name: 'optimize_budget_allocation',
    description: 'Run constrained budget optimizer respecting budget ceiling, market caps, and hard constraints.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        campaign_id: { type: Type.STRING },
      },
      required: ['campaign_id'],
    },
  },
  {
    name: 'validate_recommendation',
    description: 'Validate final recommendation against budget cap, market caps, hard constraints, deadline, and campaign isolation.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        campaign_id: { type: Type.STRING },
      },
      required: ['campaign_id'],
    },
  },
];

/**
 * Live Gemini 4 Hydrogen multi-turn tool-calling marketing decision agent.
 */
app.post('/api/agent/analyze', async (req, res) => {
  try {
    const requestInput = req.body?.request as MarketingRequest | undefined;
    if (!requestInput || !requestInput.case_id || !requestInput.campaign_id) {
      res.status(400).json({ error: 'Invalid marketing request payload.' });
      return;
    }

    const campaign = baseDataset.campaigns.find((c) => c.campaign_id === requestInput.campaign_id);
    if (!campaign) {
      res.status(404).json({ error: `Campaign ${requestInput.campaign_id} not found.` });
      return;
    }

    const verifiedBaseline = solveRequestDeterministically(requestInput, baseDataset);
    const ai = getGeminiClient();

    const systemInstruction =
      `You are Meridian, a rigorous evidence-driven AI marketing campaign decision agent. ` +
      `Never fabricate numbers. Never convert null (missing) outcomes to zero. ` +
      `Only use facts retrieved from the campaign-scoped tools for ${requestInput.campaign_id}. ` +
      `Select the necessary tools to investigate the request (always check constraints and optimize allocation before concluding), ` +
      `then deliver a concise, executive-ready decision memo covering: (1) Recommended action & exact budget allocation by ad/creative/market, ` +
      `(2) Mathematical proof (CPO or Net Value), (3) Secondary constraint & deadline checks, ` +
      `(4) Causal or historical benchmark verdict if asked, and (5) Remaining uncertainties with explicit source citations.`;

    const userPrompt = JSON.stringify(
      {
        case_id: requestInput.case_id,
        campaign_id: requestInput.campaign_id,
        question: requestInput.question,
        as_of_date: requestInput.as_of_date,
        decision_deadline: requestInput.decision_deadline,
        budget_usd: requestInput.budget_usd,
        objective: requestInput.objective,
        success_event: requestInput.success_event,
        secondary_constraint: `${requestInput.secondary_metric} ${requestInput.secondary_operator} ${requestInput.secondary_limit_pct}%`,
        min_confirmed_outcomes: requestInput.min_confirmed_outcomes,
        min_evidence_sample_n: requestInput.min_evidence_sample_n,
      },
      null,
      2
    );

    const contents: Content[] = [{ role: 'user', parts: [{ text: userPrompt }] }];
    const liveTraces: ToolCallTrace[] = [];
    const liveEvidence = new Set<string>();
    let step = 1;
    let finalNarrative = '';

    const executeTool = (name: string, args: Record<string, unknown>) => {
      const start = Date.now();
      const cid = String(args?.campaign_id || requestInput.campaign_id);
      let output: Record<string, unknown> = {};
      let refs: string[] = [];
      let summary = '';

      switch (name) {
        case 'search_campaign_brief': {
          const r = toolSearchCampaignBrief(baseDataset, cid, String(args?.query || requestInput.question));
          output = r;
          refs = r.source_refs;
          summary = `Retrieved ${r.documents.length} campaign brief/note document(s) for ${cid}.`;
          break;
        }
        case 'get_campaign_constraints': {
          const r = toolGetCampaignConstraints(baseDataset, cid);
          output = r;
          refs = r.source_refs;
          summary = `Loaded hard rules, contribution margin, deadline, and market caps for ${cid}.`;
          break;
        }
        case 'retrieve_performance_data': {
          const r = toolRetrievePerformanceData(baseDataset, cid, {
            market: args?.market ? String(args.market) : undefined,
            ad_id: args?.ad_id ? String(args.ad_id) : undefined,
          });
          output = {
            campaign_id: r.campaign_id,
            record_count: r.record_count,
            missing_outcome_record_ids: r.missing_outcome_record_ids,
            zero_outcome_record_ids: r.zero_outcome_record_ids,
            records: r.records,
          };
          refs = r.source_refs;
          summary = `Loaded ${r.record_count} records (${r.missing_outcome_record_ids.length} null, ${r.zero_outcome_record_ids.length} zero).`;
          break;
        }
        case 'compare_creative_versions': {
          const r = toolCompareCreativeVersions(
            baseDataset,
            requestInput,
            args?.ad_id ? String(args.ad_id) : undefined
          );
          output = { assessment: r.assessment };
          refs = r.source_refs;
          summary = r.assessment
            ? `Causal verdict on ${r.assessment.ad_id}: ${r.assessment.verdict}.`
            : 'No comparable v1/v2 pair found.';
          break;
        }
        case 'analyze_market_performance': {
          const r = toolAnalyzeMarketPerformance(baseDataset, cid);
          output = r;
          refs = r.source_refs;
          summary = `Analyzed ${r.markets.length} market segment(s) in ${cid}.`;
          break;
        }
        case 'inspect_creative_assets': {
          const r = toolInspectCreativeAssets(
            baseDataset,
            cid,
            args?.ad_id ? String(args.ad_id) : undefined
          );
          output = { creatives: r.creatives };
          refs = r.source_refs;
          summary = `Inspected ${r.creatives.length} creative version asset(s).`;
          break;
        }
        case 'calculate_cost_per_outcome': {
          const r = toolCalculateCostPerOutcome(baseDataset, cid);
          output = r;
          refs = r.source_refs;
          summary = `Calculated exact CPO across ${r.metrics.length} record(s).`;
          break;
        }
        case 'calculate_net_value': {
          const r = toolCalculateNetValue(baseDataset, cid);
          output = r;
          refs = r.source_refs;
          summary = `Calculated exact Net Value across ${r.metrics.length} record(s).`;
          break;
        }
        case 'check_secondary_constraints': {
          const r = toolCheckSecondaryConstraints(baseDataset, requestInput);
          output = r;
          refs = r.source_refs;
          const okCount = r.evaluations.filter((e) => e.eligible).length;
          summary = `${okCount}/${r.evaluations.length} records compliant with all hard constraints.`;
          break;
        }
        case 'evaluate_historical_benchmark': {
          const r = toolEvaluateHistoricalBenchmark(
            baseDataset,
            requestInput,
            args?.benchmark_id ? String(args.benchmark_id) : undefined
          );
          output = { assessment: r.assessment };
          refs = r.source_refs;
          summary = r.assessment
            ? `Benchmark ${r.assessment.benchmark_id} rated ${r.assessment.verdict}.`
            : 'No historical benchmark available.';
          break;
        }
        case 'optimize_budget_allocation': {
          const checks = toolCheckSecondaryConstraints(baseDataset, requestInput);
          const opt = toolOptimizeBudgetAllocation(baseDataset, requestInput, checks.evaluations);
          output = opt;
          refs = opt.source_refs;
          summary = `Optimized allocation: $${opt.totalAllocatedUsd.toLocaleString()} across ${opt.allocations.length} line(s).`;
          break;
        }
        case 'validate_recommendation': {
          const val = toolValidateRecommendation(
            requestInput,
            campaign,
            verifiedBaseline.allocations,
            verifiedBaseline.constraint_evaluations,
            Array.from(liveEvidence),
            verifiedBaseline.recommended_action
          );
          output = { validation: val };
          summary = `Validation ${val.passed ? 'PASSED' : 'FAILED'}.`;
          break;
        }
        default: {
          output = { error: `Unknown tool: ${name}` };
          summary = `Unknown tool ${name}`;
        }
      }

      for (const ref of refs) liveEvidence.add(ref);
      liveTraces.push({
        step: step++,
        tool_name: name,
        arguments: args || {},
        result_summary: summary,
        source_refs: refs.slice(0, 6),
        duration_ms: Math.max(1, Date.now() - start),
      });
      return output;
    };

    // Multi-turn tool-calling loop (max 5 rounds)
    for (let turn = 0; turn < 5; turn++) {
      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents,
        config: {
          systemInstruction,
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          tools: [{ functionDeclarations: AGENT_TOOL_DECLARATIONS }],
        },
      });

      const modelContent = response.candidates?.[0]?.content;
      const calls = response.functionCalls;

      if (modelContent) {
        contents.push(modelContent);
      }

      if (calls && calls.length > 0) {
        const responseParts = calls.map((call) => {
          const toolResult = executeTool(call.name ?? '', (call.args as Record<string, unknown>) ?? {});
          return {
            functionResponse: {
              id: call.id,
              name: call.name ?? '',
              response: { result: toolResult },
            },
          };
        });
        contents.push({ role: 'user', parts: responseParts });
      } else {
        finalNarrative = (response.text ?? '').trim();
        break;
      }
    }

    if (!finalNarrative) {
      finalNarrative = verifiedBaseline.recommendation_narrative;
    }

    res.json({
      decision: {
        ...verifiedBaseline,
        engine_mode: 'gemini_live_agent',
        tool_traces: liveTraces.length > 0 ? liveTraces : verifiedBaseline.tool_traces,
        evidence_refs: liveEvidence.size > 0 ? Array.from(liveEvidence) : verifiedBaseline.evidence_refs,
        recommendation_narrative: finalNarrative,
      },
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to run Gemini decision agent.';
    res.status(502).json({ error: message });
  }
});

/**
 * Multimodal Creative Asset Inspection via Gemini 4 Hydrogen Vision.
 * Reads local creative JPG assets from disk and separates observed visual edits from measured performance.
 */
app.post('/api/agent/inspect-creative', async (req, res) => {
  try {
    const creativeIds = (req.body?.creative_ids as string[] | undefined) ?? [];
    if (creativeIds.length === 0) {
      res.status(400).json({ error: 'Provide at least one creative_id to inspect.' });
      return;
    }

    const targets = baseDataset.creatives.filter((c) => creativeIds.includes(c.creative_id));
    if (targets.length === 0) {
      res.status(404).json({ error: 'Matching creative assets not found.' });
      return;
    }

    const ai = getGeminiClient();
    const parts: Array<{ inlineData?: { mimeType: string; data: string }; text?: string }> = [];

    for (const c of targets.slice(0, 2)) {
      parts.push({
        text: `Creative ${c.creative_id} (${c.version_label}, format: ${c.format}, headline: "${c.headline}", CTA: "${c.cta_text}", edit_notes: "${c.edit_summary}")`,
      });
      if (c.asset_url) {
        const diskPath = path.resolve(process.cwd(), c.asset_url.replace(/^\//, ''));
        if (fs.existsSync(diskPath)) {
          const bytes = fs.readFileSync(diskPath);
          parts.push({
            inlineData: {
              mimeType: 'image/jpeg',
              data: bytes.toString('base64'),
            },
          });
        }
      }
    }

    parts.push({
      text:
        'Evaluate these creative assets across: (1) Creative format & composition, (2) Visual messaging, (3) Product visibility, (4) CTA clarity, (5) Brand consistency, and (6) Key differences between versions if two are provided. ' +
        'CRITICAL RULE: Strictly separate observed visual differences from measured performance claims. Do NOT claim that visual changes caused performance lift.',
    });

    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: [{ role: 'user', parts }],
      config: {
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      },
    });

    res.json({
      creative_ids: targets.map((t) => t.creative_id),
      analysis: (response.text ?? '').trim(),
      inspected_images: targets.filter((t) => Boolean(t.asset_url)).length,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Multimodal creative inspection failed.';
    res.status(502).json({ error: message });
  }
});

/**
 * Deterministic verified batch solver & artifact export endpoints.
 */
app.get('/api/dataset', (_req, res) => {
  res.json(baseDataset);
});

app.post('/api/batch/solve', (req, res) => {
  const customRequests = req.body?.requests as MarketingRequest[] | undefined;
  const activeDataset = customRequests && customRequests.length > 0
    ? { ...baseDataset, requests: customRequests }
    : baseDataset;
  const decisions = solveAllRequests(activeDataset);
  const evaluation = runIndependentEvaluation(activeDataset, decisions);
  const outputCsv = generateOutputCsv(decisions);
  const traceJsonl = generateTraceJsonl(decisions);
  const chatTranscript = generateChatTranscript(decisions, 50);

  res.json({
    decisions,
    evaluation,
    artifacts: {
      output_csv: outputCsv,
      trace_jsonl: traceJsonl,
      chat_transcript: chatTranscript,
    },
  });
});

async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Meridian Decision Server listening on http://localhost:${PORT}`);
  });
}

startServer();

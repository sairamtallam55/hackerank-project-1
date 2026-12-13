import type {
  AgencyDataset,
  Campaign,
  CampaignBriefDocument,
  ComparisonOperator,
  CreativeAsset,
  HistoricalBenchmark,
  MarketingRequest,
  PerformanceRecord,
  RequestObjective,
  SecondaryMetricName,
} from './types';

function createRng(seed: number) {
  let state = seed >>> 0;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 0x100000000;
  };
}

const GENERATED_CREATIVE_ASSETS: Record<string, string> = {
  ev_v1: '/src/assets/images/creative_ev_launch_v1_1797144495587.jpg',
  ev_v2: '/src/assets/images/creative_ev_launch_v2_1797144497129.jpg',
  fintech_v1: '/src/assets/images/creative_fintech_card_v1_1797144497125.jpg',
  skincare_v1: '/src/assets/images/creative_skincare_serum_v1_1797144497069.jpg',
};

interface CampaignSeed {
  client: string;
  name: string;
  vertical: string;
  event: string;
  altEvent: string;
  contribution: number;
  incentive: number;
  secondaryMetric: SecondaryMetricName;
  limitPct: number;
  markets: string[];
  audiences: string[];
  visualTheme?: 'ev' | 'fintech' | 'skincare';
}

const CAMPAIGN_SEEDS: CampaignSeed[] = [
  {
    client: 'Aether Motors',
    name: 'Solstice EV Coastal Launch',
    vertical: 'Automotive EV',
    event: 'verified_test_drive_booking',
    altEvent: 'brochure_download',
    contribution: 640,
    incentive: 85,
    secondaryMetric: 'cancellation_rate_pct',
    limitPct: 14,
    markets: ['California', 'Washington', 'Oregon', 'Colorado'],
    audiences: ['Affluent Commuters 30-54', 'EV Intenders High-Income'],
    visualTheme: 'ev',
  },
  {
    client: 'Verve Financial',
    name: 'Titanium Corporate Card Q4',
    vertical: 'B2B Fintech',
    event: 'funded_business_account',
    altEvent: 'card_application_start',
    contribution: 920,
    incentive: 150,
    secondaryMetric: 'cancellation_rate_pct',
    limitPct: 9,
    markets: ['New York', 'Texas', 'Illinois', 'California'],
    audiences: ['CFO & Finance Leaders', 'Series A-C Founders'],
    visualTheme: 'fintech',
  },
  {
    client: 'Lumina Botanicals',
    name: 'Barrier Renewal Serum Direct',
    vertical: 'Luxury Skincare',
    event: 'net_settled_order',
    altEvent: 'add_to_cart',
    contribution: 94,
    incentive: 12,
    secondaryMetric: 'return_rate_pct',
    limitPct: 11,
    markets: ['New York', 'California', 'Florida', 'United Kingdom'],
    audiences: ['Skincare Enthusiasts 28-49', 'Clean Beauty Buyers'],
    visualTheme: 'skincare',
  },
  {
    client: 'Helios Home Energy',
    name: 'Roof Solar + Battery Bundle',
    vertical: 'Clean Energy',
    event: 'qualified_site_inspection',
    altEvent: 'calculator_submit',
    contribution: 1180,
    incentive: 120,
    secondaryMetric: 'cancellation_rate_pct',
    limitPct: 16,
    markets: ['Arizona', 'California', 'Texas', 'Nevada'],
    audiences: ['Single-Family Homeowners', 'High Utility Bill Households'],
  },
  {
    client: 'Kestrel Cloud',
    name: 'Observability Enterprise Trial',
    vertical: 'B2B SaaS',
    event: 'activated_production_cluster',
    altEvent: 'whitepaper_lead',
    contribution: 1450,
    incentive: 100,
    secondaryMetric: 'uninstall_rate_pct',
    limitPct: 18,
    markets: ['United States', 'United Kingdom', 'Germany', 'Canada'],
    audiences: ['Platform Engineering Leads', 'DevOps Directors'],
  },
  {
    client: 'Nordic Trail Gear',
    name: 'Alpine Gore-Tex Shell Launch',
    vertical: 'Outdoor Apparel',
    event: 'net_settled_order',
    altEvent: 'product_page_view',
    contribution: 165,
    incentive: 18,
    secondaryMetric: 'return_rate_pct',
    limitPct: 15,
    markets: ['Colorado', 'Washington', 'Utah', 'Canada'],
    audiences: ['Backcountry Skiers', 'Endurance Trail Runners'],
  },
  {
    client: 'PulseFit Studio',
    name: 'Connected Rower Annual Plan',
    vertical: 'Connected Fitness',
    event: 'confirmed_annual_subscription',
    altEvent: 'app_install',
    contribution: 420,
    incentive: 45,
    secondaryMetric: 'cancellation_rate_pct',
    limitPct: 12,
    markets: ['California', 'New York', 'Massachusetts', 'Texas'],
    audiences: ['Home Gym Builders', 'Boutique Studio Members'],
  },
  {
    client: 'HarborFresh Logistics',
    name: 'Cold-Chain Meal Kit Expansion',
    vertical: 'Food Subscription',
    event: 'second_box_retained',
    altEvent: 'first_box_promo',
    contribution: 138,
    incentive: 28,
    secondaryMetric: 'delivery_failure_rate_pct',
    limitPct: 4.5,
    markets: ['Illinois', 'Ohio', 'Pennsylvania', 'New Jersey'],
    audiences: ['Dual-Income Urban Families', 'Health-Focused Professionals'],
  },
  {
    client: 'Cinder Acoustic',
    name: 'Studio Monitor Headphones Pro',
    vertical: 'Consumer Audio',
    event: 'net_settled_order',
    altEvent: 'checkout_initiated',
    contribution: 215,
    incentive: 20,
    secondaryMetric: 'return_rate_pct',
    limitPct: 10,
    markets: ['California', 'New York', 'Germany', 'Japan'],
    audiences: ['Audio Producers & Engineers', 'Hi-Fi Collectors'],
  },
  {
    client: 'Beacon Telehealth',
    name: 'Dermatology Care Membership',
    vertical: 'Digital Health',
    event: 'completed_initial_consult',
    altEvent: 'account_signup',
    contribution: 240,
    incentive: 25,
    secondaryMetric: 'cancellation_rate_pct',
    limitPct: 13,
    markets: ['Texas', 'Florida', 'California', 'Georgia'],
    audiences: ['Adults 25-45 Seeking Care', 'HSA/FSA Benefits Holders'],
  },
  {
    client: 'Stratos Travel',
    name: 'Direct Alpine Rail Packages',
    vertical: 'Travel & Hospitality',
    event: 'confirmed_itinerary_booking',
    altEvent: 'fare_search',
    contribution: 510,
    incentive: 60,
    secondaryMetric: 'cancellation_rate_pct',
    limitPct: 11,
    markets: ['United Kingdom', 'Germany', 'France', 'United States'],
    audiences: ['Premium Leisure Travelers', 'Sustainable Tourism Planners'],
  },
  {
    client: 'VaultPay Mobile',
    name: 'Cross-Border FX Wallet',
    vertical: 'Consumer Fintech',
    event: 'first_fx_transfer_completed',
    altEvent: 'app_download',
    contribution: 185,
    incentive: 22,
    secondaryMetric: 'uninstall_rate_pct',
    limitPct: 24,
    markets: ['United Kingdom', 'Canada', 'Australia', 'Singapore'],
    audiences: ['Remote International Contractors', 'Frequent Business Flyers'],
  },
  {
    client: 'Oakhaven Sleep',
    name: 'Cooling Hybrid Mattress Q3',
    vertical: 'Home Furnishings',
    event: 'post_trial_retained_sale',
    altEvent: 'mattress_shipped',
    contribution: 580,
    incentive: 75,
    secondaryMetric: 'return_rate_pct',
    limitPct: 9.5,
    markets: ['California', 'Texas', 'New York', 'North Carolina'],
    audiences: ['Recent Homebuyers', 'Hot Sleepers 30-60'],
  },
  {
    client: 'Quarry Data Systems',
    name: 'Warehouse Governance Suite',
    vertical: 'Enterprise Data',
    event: 'sql_connector_deployed',
    altEvent: 'demo_request',
    contribution: 1850,
    incentive: 150,
    secondaryMetric: 'uninstall_rate_pct',
    limitPct: 14,
    markets: ['United States', 'United Kingdom', 'Germany', 'Netherlands'],
    audiences: ['VP Data Architecture', 'Analytics Engineering Teams'],
  },
  {
    client: 'Marigold Pet Nutrition',
    name: 'Fresh Canine Subscription',
    vertical: 'Pet Care DTC',
    event: 'second_delivery_billed',
    altEvent: 'quiz_completed',
    contribution: 162,
    incentive: 30,
    secondaryMetric: 'delivery_failure_rate_pct',
    limitPct: 5,
    markets: ['California', 'Florida', 'Texas', 'New York'],
    audiences: ['Urban Dog Owners', 'Veterinary Wellness Seekers'],
  },
  {
    client: 'Cobalt Mobility',
    name: 'Urban Commuter E-Bike S2',
    vertical: 'Micromobility',
    event: 'delivered_non_returned_bike',
    altEvent: 'financing_prequal',
    contribution: 490,
    incentive: 55,
    secondaryMetric: 'return_rate_pct',
    limitPct: 8.5,
    markets: ['California', 'New York', 'Washington', 'Netherlands'],
    audiences: ['Urban Bike Commuters', 'Car-Lite Metro Residents'],
  },
  {
    client: 'Sable Espresso',
    name: 'Dual-Boiler Home Espresso',
    vertical: 'Kitchen Appliances',
    event: 'net_settled_order',
    altEvent: 'bundle_view',
    contribution: 340,
    incentive: 35,
    secondaryMetric: 'return_rate_pct',
    limitPct: 8,
    markets: ['California', 'New York', 'Australia', 'United Kingdom'],
    audiences: ['Specialty Coffee Enthusiasts', 'Home Design Readers'],
  },
  {
    client: 'Atlas Fleet Telematics',
    name: 'Commercial ELD & Routing',
    vertical: 'B2B Logistics',
    event: 'ten_vehicle_contract_signed',
    altEvent: 'pricing_download',
    contribution: 2100,
    incentive: 180,
    secondaryMetric: 'cancellation_rate_pct',
    limitPct: 7,
    markets: ['Texas', 'Illinois', 'Georgia', 'Ohio'],
    audiences: ['Regional Fleet Operators', 'Supply Chain Directors'],
  },
  {
    client: 'Veridian Diagnostics',
    name: 'At-Home Biomarker Panel',
    vertical: 'Preventive Health',
    event: 'lab_sample_processed',
    altEvent: 'kit_ordered',
    contribution: 195,
    incentive: 15,
    secondaryMetric: 'delivery_failure_rate_pct',
    limitPct: 4,
    markets: ['California', 'New York', 'Texas', 'Massachusetts'],
    audiences: ['Longevity & Endurance Athletes', 'Preventive Health Buyers'],
  },
  {
    client: 'Keystone Cyber',
    name: 'Zero-Trust Endpoint Shield',
    vertical: 'Cybersecurity SaaS',
    event: 'paid_poc_converted',
    altEvent: 'webinar_attended',
    contribution: 1620,
    incentive: 110,
    secondaryMetric: 'uninstall_rate_pct',
    limitPct: 12,
    markets: ['United States', 'United Kingdom', 'Germany', 'Singapore'],
    audiences: ['CISOs & Security Architects', 'Mid-Market IT Directors'],
  },
  {
    client: 'Solstice Eyewear',
    name: 'Prescription Titanium Frames',
    vertical: 'Optical Retail',
    event: 'verified_rx_fulfilled',
    altEvent: 'home_tryon_ordered',
    contribution: 128,
    incentive: 16,
    secondaryMetric: 'return_rate_pct',
    limitPct: 13,
    markets: ['New York', 'California', 'Illinois', 'Canada'],
    audiences: ['Design-Forward Professionals', 'FSA Vision Shoppers'],
  },
  {
    client: 'Crestline Insurance',
    name: 'Digital Renters & Auto Bundle',
    vertical: 'InsurTech',
    event: 'bound_policy_30d_active',
    altEvent: 'quote_generated',
    contribution: 380,
    incentive: 40,
    secondaryMetric: 'cancellation_rate_pct',
    limitPct: 10.5,
    markets: ['Texas', 'Florida', 'Arizona', 'North Carolina'],
    audiences: ['Young Urban Movers', 'Multi-Policy Households'],
  },
  {
    client: 'TerraForm Lawn Care',
    name: 'Organic Seasonal Treatment',
    vertical: 'Home Services',
    event: 'season_plan_confirmed',
    altEvent: 'yard_estimate_req',
    contribution: 265,
    incentive: 25,
    secondaryMetric: 'cancellation_rate_pct',
    limitPct: 14,
    markets: ['Ohio', 'Pennsylvania', 'North Carolina', 'Georgia'],
    audiences: ['Suburban Homeowners', 'Pet-Safe Lawn Seekers'],
  },
  {
    client: 'Monolith Workspace',
    name: 'Ergonomic Standing Desk Pro',
    vertical: 'Office Furniture',
    event: 'net_settled_order',
    altEvent: 'configurator_saved',
    contribution: 310,
    incentive: 30,
    secondaryMetric: 'delivery_failure_rate_pct',
    limitPct: 5.5,
    markets: ['California', 'New York', 'Washington', 'Texas'],
    audiences: ['Remote Software Engineers', 'Studio Procurement Buyers'],
  },
  {
    client: 'Kinetix Learning',
    name: 'Executive AI Analytics Cohort',
    vertical: 'EdTech',
    event: 'paid_seat_enrolled',
    altEvent: 'syllabus_download',
    contribution: 780,
    incentive: 65,
    secondaryMetric: 'cancellation_rate_pct',
    limitPct: 9,
    markets: ['United States', 'United Kingdom', 'Singapore', 'Canada'],
    audiences: ['Product Managers & Analysts', 'L&D Corporate Sponsors'],
  },
  {
    client: 'Boreal Cold Plunge',
    name: 'Insulated Recovery Tub V3',
    vertical: 'Wellness Hardware',
    event: 'delivered_retained_unit',
    altEvent: 'financing_click',
    contribution: 890,
    incentive: 95,
    secondaryMetric: 'delivery_failure_rate_pct',
    limitPct: 6,
    markets: ['California', 'Texas', 'Colorado', 'Florida'],
    audiences: ['Triathletes & CrossFitters', 'Home Wellness Enthusiasts'],
  },
  {
    client: 'ClearLedger Payroll',
    name: 'Multi-State SMB Payroll',
    vertical: 'B2B HR Tech',
    event: 'first_payroll_run_settled',
    altEvent: 'trial_created',
    contribution: 1120,
    incentive: 125,
    secondaryMetric: 'uninstall_rate_pct',
    limitPct: 11,
    markets: ['Texas', 'California', 'New York', 'Florida'],
    audiences: ['SMB Owners 10-150 Staff', 'Bookkeeping Agencies'],
  },
  {
    client: 'Artisan Roasters Co.',
    name: 'Single-Origin Weekly Drops',
    vertical: 'Specialty Beverage',
    event: 'third_shipment_billed',
    altEvent: 'sample_pack_order',
    contribution: 88,
    incentive: 14,
    secondaryMetric: 'return_rate_pct',
    limitPct: 6.5,
    markets: ['Washington', 'Oregon', 'California', 'New York'],
    audiences: ['Pour-Over Coffee Fans', 'Office Pantry Managers'],
  },
  {
    client: 'Meridian Freight API',
    name: 'Customs Automation Gateway',
    vertical: 'Trade Tech',
    event: 'production_manifest_filed',
    altEvent: 'sandbox_key_issued',
    contribution: 1540,
    incentive: 90,
    secondaryMetric: 'uninstall_rate_pct',
    limitPct: 13,
    markets: ['United States', 'Germany', 'Netherlands', 'Singapore'],
    audiences: ['Import Compliance Leads', 'Freight Forwarder CTOs'],
  },
  {
    client: 'Alpenglow Resorts',
    name: 'Winter Ski Pass Early Bird',
    vertical: 'Hospitality',
    event: 'non_refundable_pass_sold',
    altEvent: 'resort_guide_view',
    contribution: 460,
    incentive: 40,
    secondaryMetric: 'cancellation_rate_pct',
    limitPct: 8,
    markets: ['Colorado', 'Utah', 'California', 'Canada'],
    audiences: ['Season Skiers 24-52', 'Family Winter Planners'],
  },
];

const PLACEMENTS: PerformanceRecord['placement'][] = [
  'Paid Social Feed',
  'Connected TV',
  'Search Brand',
  'Programmatic Display',
  'Short-Form Video',
];

function pad(n: number, width = 3): string {
  return String(n).padStart(width, '0');
}

export function buildAgencyDataset(): AgencyDataset {
  const rng = createRng(20261212);
  const campaigns: Campaign[] = [];
  const creatives: CreativeAsset[] = [];
  const performance: PerformanceRecord[] = [];
  const requests: MarketingRequest[] = [];

  for (let i = 0; i < CAMPAIGN_SEEDS.length; i++) {
    const seed = CAMPAIGN_SEEDS[i];
    const campaignId = `CMP-${pad(i + 1)}`;
    const minSampleN = 120 + Math.floor(rng() * 80);
    const minConfirmed = 12 + Math.floor(rng() * 14);
    const deadlineDay = 15 + (i % 14);
    const deadlineMonth = i % 5 === 4 ? '2026-11' : '2026-12';
    const bookingDeadline = `${deadlineMonth}-${String(deadlineDay).padStart(2, '0')}`;

    const approvedMarkets = seed.markets.map((market, mIdx) => ({
      market,
      max_spend_usd: Math.round((18000 + mIdx * 4500 + rng() * 12000) / 500) * 500,
    }));

    // Build 2 historical benchmarks per campaign: 1 clean comparable, 1 misleading (event or market mismatch)
    const cleanBenchmarkValue = Math.round(seed.contribution * (0.28 + rng() * 0.14));
    const misleadingBenchmarkValue = Math.round(seed.contribution * (0.09 + rng() * 0.06));

    const benchmarks: HistoricalBenchmark[] = [
      {
        benchmark_id: `BM-${pad(i + 1)}-A`,
        campaign_id: campaignId,
        reference_campaign_name: `${seed.client} Q2 ${seed.vertical} Core`,
        period_start: '2026-04-01',
        period_end: '2026-06-30',
        market: seed.markets[0],
        audience_segment: seed.audiences[0],
        event_definition: seed.event,
        metric_name: 'cost_per_outcome_usd',
        metric_value: cleanBenchmarkValue,
        metric_unit: 'usd',
        sample_size_n: 480 + Math.floor(rng() * 320),
        notes: `Matched attribution window and verified ${seed.event} definition across ${seed.markets[0]}.`,
      },
      {
        benchmark_id: `BM-${pad(i + 1)}-B`,
        campaign_id: campaignId,
        reference_campaign_name: `${seed.client} 2024 Upper-Funnel Promo`,
        period_start: '2024-01-15',
        period_end: '2024-03-31',
        market: 'EMEA Broad',
        audience_segment: 'Broad Interest Retargeting',
        event_definition: seed.altEvent,
        metric_name: 'cost_per_outcome_usd',
        metric_value: misleadingBenchmarkValue,
        metric_unit: 'usd',
        sample_size_n: 62,
        notes: `Legacy upper-funnel proxy (${seed.altEvent}) from 2024 holiday clearance; incompatible event definition and low sample.`,
      },
    ];

    const docs: CampaignBriefDocument[] = [
      {
        doc_id: `DOC-${pad(i + 1)}-BRIEF`,
        campaign_id: campaignId,
        doc_type: 'campaign_brief',
        title: `${seed.client} — ${seed.name} Campaign Brief`,
        updated_at: '2026-11-28',
        content:
          `Primary qualifying event is strictly "${seed.event}" (do not substitute "${seed.altEvent}"). ` +
          `Signed contribution margin is $${seed.contribution}/unit with $${seed.incentive}/unit applicable incentive cost. ` +
          `Hard quality guardrail: ${seed.secondaryMetric.replace(/_/g, ' ')} must remain <= ${seed.limitPct}%. ` +
          `Minimum evidence threshold is n >= ${minSampleN} impressions/click cohort units and >= ${minConfirmed} confirmed outcomes before scaling budget. ` +
          `Approved markets and hard caps: ${approvedMarkets.map((m) => `${m.market} ($${m.max_spend_usd.toLocaleString()})`).join(', ')}. ` +
          `Media booking cutoff is ${bookingDeadline}.`,
      },
      {
        doc_id: `DOC-${pad(i + 1)}-NOTES`,
        campaign_id: campaignId,
        doc_type: 'account_note',
        title: `Account Strategy & Measurement Notes (${campaignId})`,
        updated_at: '2026-12-05',
        content:
          `Account lead flagged telemetry lag on AD-${pad(i + 1)}-04 where qualifying outcomes are currently missing (null, NOT zero) pending partner reconciliation. ` +
          `Creative edit v2 on AD-${pad(i + 1)}-01 was tested cleanly in ${seed.markets[0]} on identical placement and audience. ` +
          `Creative edit v2 on AD-${pad(i + 1)}-02 simultaneously shifted placement from Paid Social Feed to Search Brand and changed audience segment — do not claim pure creative causality without controlling confounders.`,
      },
      {
        doc_id: `DOC-${pad(i + 1)}-HIST`,
        campaign_id: campaignId,
        doc_type: 'historical_report',
        title: `Historical Benchmark Memo (${campaignId})`,
        updated_at: '2026-11-18',
        content:
          `Two reference benchmarks exist: ${benchmarks[0].benchmark_id} ($${cleanBenchmarkValue} CPO on ${seed.event}, Q2 2026, ${seed.markets[0]}) is methodologically comparable; ` +
          `${benchmarks[1].benchmark_id} ($${misleadingBenchmarkValue} on ${seed.altEvent}, Q1 2024, EMEA Broad, n=${benchmarks[1].sample_size_n}) tracks an upper-funnel proxy and must be rejected for efficiency benchmarking.`,
      },
    ];

    campaigns.push({
      campaign_id: campaignId,
      client_name: seed.client,
      campaign_name: seed.name,
      vertical: seed.vertical,
      primary_event_definition: seed.event,
      unit_contribution_usd: seed.contribution,
      incentive_cost_per_unit_usd: seed.incentive,
      booking_deadline: bookingDeadline,
      min_evidence_sample_n: minSampleN,
      min_confirmed_outcomes: minConfirmed,
      approved_markets: approvedMarkets,
      documents: docs,
      historical_benchmarks: benchmarks,
    });

    // Create 4 ads per campaign with distinct analytical profiles:
    // AD-01: Strong compliant winner with clean v1 -> v2 creative A/B improvement
    // AD-02: Secondary compliant option, but v1 -> v2 creative edit is CONFOUNDED (placement + audience + budget shift)
    // AD-03: Tempting low CPO, but VIOLATES hard secondary constraint (high return/cancel/uninstall/delivery failure rate)
    // AD-04: Contains explicit NULL (missing outcome data) or ZERO confirmed outcomes / insufficient sample edge cases
    const adSpecs = [
      {
        suffix: '01',
        versions: ['v1', 'v2'] as const,
        profile: 'clean_winner_causal',
      },
      {
        suffix: '02',
        versions: ['v1', 'v2'] as const,
        profile: 'confounded_edit',
      },
      {
        suffix: '03',
        versions: ['v1'] as const,
        profile: 'constraint_violator',
      },
      {
        suffix: '04',
        versions: ['v1', 'v2'] as const,
        profile: 'missing_and_zero_edge',
      },
    ];

    for (const adSpec of adSpecs) {
      const adId = `AD-${pad(i + 1)}-${adSpec.suffix}`;

      for (const ver of adSpec.versions) {
        const creativeId = `CR-${pad(i + 1)}-${adSpec.suffix}-${ver.toUpperCase()}`;
        let assetUrl: string | null = null;
        if (seed.visualTheme === 'ev') {
          assetUrl = ver === 'v1' ? GENERATED_CREATIVE_ASSETS.ev_v1 : GENERATED_CREATIVE_ASSETS.ev_v2;
        } else if (seed.visualTheme === 'fintech') {
          assetUrl = GENERATED_CREATIVE_ASSETS.fintech_v1;
        } else if (seed.visualTheme === 'skincare') {
          assetUrl = GENERATED_CREATIVE_ASSETS.skincare_v1;
        }

        const isV2 = ver === 'v2';
        creatives.push({
          creative_id: creativeId,
          ad_id: adId,
          campaign_id: campaignId,
          version_label: ver,
          format: adSpec.suffix === '02' && isV2 ? 'short_video_15s' : 'static_image_4x3',
          headline: isV2
            ? `${seed.name}: Verified Value & Transparent Terms`
            : `${seed.name}: Discover ${seed.client}`,
          cta_text: isV2 ? 'Reserve Now — Instant Verification' : 'Learn More',
          visual_messaging: isV2
            ? `Direct product demonstration with concrete ownership benefit and clear ${seed.event.replace(/_/g, ' ')} framing.`
            : `Atmospheric lifestyle brand hero introducing ${seed.client} with subtle logo lockup.`,
          product_visibility: isV2 ? 'high' : 'medium',
          cta_clarity: isV2 ? 'high' : 'medium',
          brand_consistency: 'high',
          launch_date: isV2 ? '2026-11-16' : '2026-10-15',
          edit_summary: isV2
            ? 'Replaced wide lifestyle framing with close-up product utility frame and sharpened CTA specificity.'
            : 'Initial baseline creative launch.',
          asset_url: assetUrl,
          aspect_ratio: '4:3',
        });

        // Generate 2 performance records per creative across markets/placements
        const recCount = adSpec.profile === 'constraint_violator' ? 2 : 2;
        for (let r = 0; r < recCount; r++) {
          const recId = `PERF-${pad(i + 1)}-${adSpec.suffix}-${ver.toUpperCase()}-${r + 1}`;
          let market = seed.markets[r % seed.markets.length];
          let placement: PerformanceRecord['placement'] =
            adSpec.suffix === '01'
              ? PLACEMENTS[0]
              : adSpec.suffix === '02'
                ? PLACEMENTS[isV2 ? 2 : 0] // Confounder: v2 shifted to Search Brand!
                : adSpec.suffix === '03'
                  ? PLACEMENTS[3]
                  : PLACEMENTS[4];

          let audience =
            adSpec.profile === 'confounded_edit' && isV2
              ? seed.audiences[1] // Confounder: audience changed in v2!
              : seed.audiences[0];

          if (adSpec.profile === 'clean_winner_causal' && r === 0) {
            market = seed.markets[0];
            placement = 'Paid Social Feed';
            audience = seed.audiences[0];
          }

          let spend = Math.round((6500 + rng() * 5500) / 100) * 100;
          if (adSpec.profile === 'clean_winner_causal' && r === 0) {
            // Keep budget tightly comparable between v1 and v2 for clean causal analysis
            spend = isV2 ? 10400 : 10000;
          } else if (adSpec.profile === 'confounded_edit' && isV2) {
            spend = 2800; // Budget & sample mismatch confounder
          }

          const targetCpo =
            adSpec.profile === 'clean_winner_causal'
              ? seed.contribution * (isV2 ? 0.24 : 0.34)
              : adSpec.profile === 'confounded_edit'
                ? seed.contribution * (isV2 ? 0.25 : 0.36)
                : adSpec.profile === 'constraint_violator'
                  ? seed.contribution * 0.19 // Looks super cheap on CPO, but violates hard constraint!
                  : seed.contribution * 0.41;

          let outcomes: number | null = Math.max(
            minConfirmed + 6,
            Math.round((spend / Math.max(targetCpo, 18)) * (0.92 + rng() * 0.16))
          );
          let sampleN = Math.max(minSampleN + 90, Math.round(outcomes * (9 + rng() * 5)));

          if (adSpec.profile === 'confounded_edit' && isV2) {
            sampleN = Math.max(35, Math.round(minSampleN * 0.45)); // Inadequate sample size
          }

          if (adSpec.profile === 'missing_and_zero_edge') {
            if (ver === 'v1' && r === 0) {
              // Explicit NULL (missing outcome data) — must NEVER be treated as 0
              outcomes = null;
              sampleN = minSampleN + 50;
            } else if (ver === 'v1' && r === 1) {
              // Explicit ZERO confirmed outcomes (real zero, not missing)
              outcomes = 0;
              sampleN = minSampleN + 40;
            } else {
              // Below min evidence sample threshold
              outcomes = Math.max(3, Math.floor(minConfirmed * 0.4));
              sampleN = Math.max(25, Math.floor(minSampleN * 0.35));
            }
          }

          const secondaryVal =
            adSpec.profile === 'constraint_violator'
              ? Number((seed.limitPct + 3.8 + rng() * 4.5).toFixed(1)) // Hard violation!
              : Number(Math.max(1.1, seed.limitPct - (2.4 + rng() * 3.8)).toFixed(1));

          const makeMetric = (metricName: SecondaryMetricName): number | null => {
            if (metricName === seed.secondaryMetric) {
              return adSpec.profile === 'missing_and_zero_edge' && ver === 'v1' && r === 0
                ? null
                : secondaryVal;
            }
            return Number((1.5 + rng() * 4.2).toFixed(1));
          };

          const impressions = Math.round(spend * (48 + rng() * 26));
          const clicks = Math.round(impressions * (0.014 + rng() * 0.018));

          performance.push({
            record_id: recId,
            campaign_id: campaignId,
            ad_id: adId,
            creative_id: creativeId,
            creative_version: ver,
            market,
            placement,
            audience_segment: audience,
            date_start: isV2 ? '2026-11-16' : '2026-10-15',
            date_end: isV2 ? '2026-12-08' : '2026-11-15',
            eligible_spend_usd: spend,
            impressions,
            clicks,
            qualifying_outcomes: outcomes,
            event_definition: seed.event,
            sample_size_n: sampleN,
            return_rate_pct: makeMetric('return_rate_pct'),
            cancellation_rate_pct: makeMetric('cancellation_rate_pct'),
            uninstall_rate_pct: makeMetric('uninstall_rate_pct'),
            delivery_failure_rate_pct: makeMetric('delivery_failure_rate_pct'),
            incentive_cost_total_usd: outcomes !== null ? outcomes * seed.incentive : 0,
            source_file: `performance_${campaignId.toLowerCase()}.csv`,
          });
        }
      }
    }
  }

  // Generate 500 diverse, realistic marketing requests distributed evenly across all 30 campaigns
  const objectives: RequestObjective[] = [
    'max_net_value',
    'min_cost_per_outcome',
    'max_confirmed_outcomes',
    'causal_creative_edit',
    'historical_benchmark',
  ];

  for (let idx = 0; idx < 500; idx++) {
    const campaign = campaigns[idx % campaigns.length];
    const objective = objectives[idx % objectives.length];
    const caseId = `REQ-${pad(idx + 1)}`;
    const budgetBase = 12000 + ((idx * 1750) % 38000);
    const budgetUsd = Math.round(budgetBase / 500) * 500;
    const marketFocus = idx % 3 === 0 ? campaign.approved_markets[0].market : undefined;

    // Make ~4% of cases hit a deadline-expired check so the agent must catch deadline traps
    const isExpired = idx % 25 === 24;
    const asOfDate = isExpired ? '2026-12-30' : '2026-12-10';
    const decisionDeadline = campaign.booking_deadline;
    const seed = CAMPAIGN_SEEDS[idx % CAMPAIGN_SEEDS.length];
    const secondaryOperator: ComparisonOperator = '<=';

    let question = '';
    if (objective === 'max_net_value') {
      question = `Allocate up to $${budgetUsd.toLocaleString()} for ${campaign.client_name} (${campaign.campaign_name}) to maximize net value on ${campaign.primary_event_definition} while keeping ${seed.secondaryMetric.replace(/_/g, ' ')} <= ${seed.limitPct}%${marketFocus ? ` prioritizing ${marketFocus}` : ''}.`;
    } else if (objective === 'min_cost_per_outcome') {
      question = `Which compliant advertisements and creative versions for ${campaign.client_name} achieve the lowest cost per ${campaign.primary_event_definition} within a $${budgetUsd.toLocaleString()} budget without breaching the ${seed.limitPct}% ${seed.secondaryMetric.replace(/_/g, ' ')} cap?`;
    } else if (objective === 'max_confirmed_outcomes') {
      question = `How should we distribute $${budgetUsd.toLocaleString()} across eligible ads and approved markets for ${campaign.campaign_name} to maximize confirmed ${campaign.primary_event_definition} outcomes before ${decisionDeadline}?`;
    } else if (objective === 'causal_creative_edit') {
      const targetAd = idx % 2 === 0 ? `${campaign.campaign_id.replace('CMP', 'AD')}-01` : `${campaign.campaign_id.replace('CMP', 'AD')}-02`;
      question = `Did the creative edit from v1 to v2 on ${targetAd} in ${campaign.campaign_name} causally improve ${campaign.primary_event_definition} efficiency, or are there confounding factors? Recommend budget action up to $${budgetUsd.toLocaleString()}.`;
    } else {
      const bmChoice = idx % 2 === 0 ? campaign.historical_benchmarks[0].benchmark_id : campaign.historical_benchmarks[1].benchmark_id;
      question = `Is historical benchmark ${bmChoice} a reliable efficiency reference for ${campaign.campaign_name} (${campaign.primary_event_definition}), and how should we allocate $${budgetUsd.toLocaleString()} based on validated campaign evidence?`;
    }

    requests.push({
      case_id: caseId,
      campaign_id: campaign.campaign_id,
      question,
      as_of_date: asOfDate,
      decision_deadline: decisionDeadline,
      budget_usd: budgetUsd,
      objective,
      success_event: campaign.primary_event_definition,
      secondary_metric: seed.secondaryMetric,
      secondary_operator: secondaryOperator,
      secondary_limit_pct: seed.limitPct,
      min_confirmed_outcomes: campaign.min_confirmed_outcomes,
      min_evidence_sample_n: campaign.min_evidence_sample_n,
      target_market: marketFocus,
    });
  }

  return { campaigns, creatives, performance, requests };
}

/**
 * Parse a user-uploaded marketing_requests.csv file into MarketingRequest records.
 * Handles quoted CSV values and maps standard HackerRank column names cleanly.
 */
export function parseMarketingRequestsCsv(csvText: string): {
  requests: MarketingRequest[];
  errors: string[];
} {
  const lines = csvText
    .replace(/\r\n/g, '\n')
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l.length > 0);

  if (lines.length < 2) {
    return { requests: [], errors: ['CSV must include a header row and at least one request row.'] };
  }

  const splitCsvLine = (line: string): string[] => {
    const cols: string[] = [];
    let current = '';
    let inQuotes = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (ch === '"') {
        if (inQuotes && line[i + 1] === '"') {
          current += '"';
          i++;
        } else {
          inQuotes = !inQuotes;
        }
      } else if (ch === ',' && !inQuotes) {
        cols.push(current.trim());
        current = '';
      } else {
        current += ch;
      }
    }
    cols.push(current.trim());
    return cols;
  };

  const headers = splitCsvLine(lines[0]).map((h) => h.toLowerCase().replace(/\s+/g, '_'));
  const colIndex = (name: string) => headers.indexOf(name);

  const requiredCols = ['case_id', 'campaign_id', 'question'];
  const missing = requiredCols.filter((c) => colIndex(c) === -1);
  if (missing.length > 0) {
    return {
      requests: [],
      errors: [`Missing required CSV columns: ${missing.join(', ')}`],
    };
  }

  const normalizeObjective = (raw: string, question: string): RequestObjective => {
    const val = (raw || '').toLowerCase();
    const q = question.toLowerCase();
    if (val.includes('net_value') || q.includes('net value')) return 'max_net_value';
    if (val.includes('cost') || val.includes('cpo') || q.includes('cost per')) return 'min_cost_per_outcome';
    if (val.includes('causal') || q.includes('creative edit') || q.includes('causally')) return 'causal_creative_edit';
    if (val.includes('benchmark') || q.includes('historical benchmark')) return 'historical_benchmark';
    return 'max_confirmed_outcomes';
  };

  const normalizeSecondary = (raw: string): SecondaryMetricName => {
    const val = (raw || '').toLowerCase();
    if (val.includes('return')) return 'return_rate_pct';
    if (val.includes('uninstall')) return 'uninstall_rate_pct';
    if (val.includes('delivery')) return 'delivery_failure_rate_pct';
    return 'cancellation_rate_pct';
  };

  const requests: MarketingRequest[] = [];
  const errors: string[] = [];

  for (let i = 1; i < lines.length; i++) {
    const row = splitCsvLine(lines[i]);
    const get = (col: string, fallback = '') => {
      const idx = colIndex(col);
      return idx >= 0 && idx < row.length && row[idx] !== '' ? row[idx] : fallback;
    };

    const caseId = get('case_id');
    const campaignId = get('campaign_id');
    const question = get('question');
    if (!caseId || !campaignId) {
      errors.push(`Row ${i + 1}: missing case_id or campaign_id.`);
      continue;
    }

    const budgetParsed = Number(get('budget_usd', '20000'));
    const limitParsed = Number(get('secondary_limit_pct', '12'));

    requests.push({
      case_id: caseId,
      campaign_id: campaignId,
      question,
      as_of_date: get('as_of_date', get('as_of', '2026-12-10')),
      decision_deadline: get('decision_deadline', '2026-12-20'),
      budget_usd: Number.isFinite(budgetParsed) && budgetParsed >= 0 ? budgetParsed : 20000,
      objective: normalizeObjective(get('objective'), question),
      success_event: get('success_event', 'verified_outcome'),
      secondary_metric: normalizeSecondary(get('secondary_metric')),
      secondary_operator: get('secondary_operator') === '>=' ? '>=' : '<=',
      secondary_limit_pct: Number.isFinite(limitParsed) ? limitParsed : 12,
      min_confirmed_outcomes: Number(get('min_confirmed_outcomes', '12')) || 12,
      min_evidence_sample_n: Number(get('min_evidence_sample_n', '120')) || 120,
      target_market: get('target_market') || undefined,
    });
  }

  return { requests, errors };
}

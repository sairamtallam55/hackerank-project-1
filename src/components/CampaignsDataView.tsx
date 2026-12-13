import { useMemo, useState } from 'react';
import { FileSpreadsheet, RotateCcw, Search, Upload } from 'lucide-react';
import { parseMarketingRequestsCsv } from '../engine/dataset';
import type { AgencyDataset, MarketingRequest } from '../engine/types';

interface CampaignsDataViewProps {
  dataset: AgencyDataset;
  isCustomRequestsLoaded: boolean;
  onImportCustomRequests: (requests: MarketingRequest[]) => void;
  onResetDefaultDataset: () => void;
}

export function CampaignsDataView({
  dataset,
  isCustomRequestsLoaded,
  onImportCustomRequests,
  onResetDefaultDataset,
}: CampaignsDataViewProps) {
  const [search, setSearch] = useState('');
  const [selectedCampaignId, setSelectedCampaignId] = useState(dataset.campaigns[0].campaign_id);
  const [importStatus, setImportStatus] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  const filteredCampaigns = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return dataset.campaigns;
    return dataset.campaigns.filter(
      (c) =>
        c.campaign_id.toLowerCase().includes(q) ||
        c.client_name.toLowerCase().includes(q) ||
        c.campaign_name.toLowerCase().includes(q) ||
        c.vertical.toLowerCase().includes(q)
    );
  }, [dataset.campaigns, search]);

  const activeCampaign = useMemo(
    () => dataset.campaigns.find((c) => c.campaign_id === selectedCampaignId) ?? dataset.campaigns[0],
    [dataset.campaigns, selectedCampaignId]
  );

  const activePerf = useMemo(
    () => dataset.performance.filter((p) => p.campaign_id === activeCampaign.campaign_id),
    [dataset.performance, activeCampaign.campaign_id]
  );

  async function handleCsvUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = parseMarketingRequestsCsv(text);
      if (parsed.errors.length > 0 && parsed.requests.length === 0) {
        setImportStatus({ type: 'error', message: parsed.errors.join(' ') });
        return;
      }
      onImportCustomRequests(parsed.requests);
      setImportStatus({
        type: 'success',
        message: `Loaded ${parsed.requests.length} custom marketing request(s) from ${file.name}.`,
      });
    } catch {
      setImportStatus({ type: 'error', message: 'Failed to read uploaded CSV file.' });
    } finally {
      e.target.value = '';
    }
  }

  return (
    <div className="space-y-6">
      {/* Custom Challenge CSV Importer Strip */}
      <section className="border border-slate-200 rounded-lg bg-white p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-start gap-2">
            <FileSpreadsheet aria-hidden="true" className="w-4 h-4 text-slate-600 shrink-0 mt-0.5" />
            <h2 className="text-sm font-semibold text-slate-900">
              Repository Data Dictionary & Custom CSV Import
            </h2>
          </div>
          <p className="text-xs text-slate-600">
            Currently indexed: 30 client campaigns · {dataset.creatives.length} creative versions ·{' '}
            {dataset.performance.length} performance records · {dataset.requests.length} marketing
            requests. Upload your own <span className="font-mono">marketing_requests.csv</span> to
            evaluate custom challenge cases.
          </p>
          {importStatus && (
            <p
              className={`text-xs font-medium ${
                importStatus.type === 'success' ? 'text-emerald-700' : 'text-red-700'
              }`}
            >
              {importStatus.message}
            </p>
          )}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {isCustomRequestsLoaded && (
            <button
              type="button"
              onClick={() => {
                onResetDefaultDataset();
                setImportStatus(null);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 whitespace-nowrap shrink-0"
            >
              <RotateCcw aria-hidden="true" className="w-3.5 h-3.5" />
              Restore 500-Case Suite
            </button>
          )}
          <label className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-slate-900 rounded-md hover:bg-slate-800 cursor-pointer whitespace-nowrap shrink-0">
            <Upload aria-hidden="true" className="w-3.5 h-3.5" />
            Upload Requests CSV
            <input
              type="file"
              accept=".csv,text/csv"
              onChange={handleCsvUpload}
              className="sr-only"
            />
          </label>
        </div>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* 30 Campaigns Directory */}
        <section
          aria-label="30 Client Campaigns Directory"
          className="lg:col-span-4 border border-slate-200 rounded-lg bg-white flex flex-col lg:max-h-[calc(100vh-240px)]"
        >
          <div className="p-4 border-b border-slate-200 space-y-3">
            <div className="flex items-baseline justify-between">
              <h2 className="text-sm font-semibold text-slate-900">Client Campaigns</h2>
              <span className="font-mono text-xs text-slate-500 tabular-nums">
                {filteredCampaigns.length} / {dataset.campaigns.length}
              </span>
            </div>
            <div className="relative">
              <Search
                aria-hidden="true"
                className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              />
              <input
                type="search"
                aria-label="Search client campaigns"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search client, vertical, ID..."
                className="w-full pl-9 pr-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-md text-slate-900 placeholder:text-slate-400 focus:outline-none focus:bg-white focus:border-blue-600 focus:ring-1 focus:ring-blue-600"
              />
            </div>
          </div>

          <div className="overflow-y-auto divide-y divide-slate-100 max-h-[360px] lg:max-h-none flex-1">
            {filteredCampaigns.map((camp) => {
              const selected = camp.campaign_id === activeCampaign.campaign_id;
              return (
                <button
                  key={camp.campaign_id}
                  type="button"
                  onClick={() => setSelectedCampaignId(camp.campaign_id)}
                  className={`w-full text-left px-4 py-3 transition-colors ${
                    selected ? 'bg-blue-50/70' : 'hover:bg-slate-50'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`font-mono text-xs font-semibold ${
                        selected ? 'text-blue-700' : 'text-slate-900'
                      }`}
                    >
                      {camp.campaign_id}
                    </span>
                    <span className="text-xs text-slate-500">{camp.vertical}</span>
                  </div>
                  <div className="mt-0.5 text-sm font-medium text-slate-900">
                    {camp.client_name}
                  </div>
                  <div className="text-xs text-slate-600 truncate">{camp.campaign_name}</div>
                </button>
              );
            })}
          </div>
        </section>

        {/* Selected Campaign Evidence & Benchmarks */}
        <section className="lg:col-span-8 space-y-6">
          <div className="border border-slate-200 rounded-lg bg-white p-6 space-y-4">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <div>
                <p className="text-xs text-slate-500">
                  {activeCampaign.campaign_id} · {activeCampaign.client_name} ·{' '}
                  {activeCampaign.vertical}
                </p>
                <h3 className="text-lg font-semibold text-slate-900 mt-0.5">
                  {activeCampaign.campaign_name}
                </h3>
              </div>
              <span className="font-mono text-xs text-slate-600 tabular-nums">
                Deadline: {activeCampaign.booking_deadline}
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 pt-4 border-t border-slate-100 text-xs">
              <div>
                <div className="text-slate-500">Primary Event</div>
                <div className="mt-1 font-mono font-medium text-slate-900 truncate">
                  {activeCampaign.primary_event_definition}
                </div>
              </div>
              <div>
                <div className="text-slate-500">Signed Unit Margin</div>
                <div className="mt-1 font-mono font-semibold text-slate-900 tabular-nums">
                  ${activeCampaign.unit_contribution_usd.toLocaleString()}
                </div>
              </div>
              <div>
                <div className="text-slate-500">Incentive / Unit</div>
                <div className="mt-1 font-mono font-semibold text-slate-900 tabular-nums">
                  ${activeCampaign.incentive_cost_per_unit_usd.toLocaleString()}
                </div>
              </div>
              <div>
                <div className="text-slate-500">Min Evidence Gate</div>
                <div className="mt-1 font-mono font-medium text-slate-900 tabular-nums">
                  n ≥ {activeCampaign.min_evidence_sample_n} · ≥{' '}
                  {activeCampaign.min_confirmed_outcomes} outcomes
                </div>
              </div>
            </div>

            {/* Briefs & Account Notes */}
            <div className="pt-4 border-t border-slate-100 space-y-4">
              {activeCampaign.documents.map((doc) => (
                <div key={doc.doc_id} className="space-y-1">
                  <div className="flex items-baseline justify-between gap-2">
                    <h4 className="text-xs font-semibold text-slate-900">{doc.title}</h4>
                    <span className="font-mono text-[11px] text-slate-500">
                      {doc.doc_id} · {doc.updated_at}
                    </span>
                  </div>
                  <p className="text-xs text-slate-700 leading-relaxed">{doc.content}</p>
                </div>
              ))}
            </div>
          </div>

          {/* Approved Market Limits & Historical Benchmarks */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="border border-slate-200 rounded-lg bg-white overflow-hidden">
              <div className="px-5 py-3.5 border-b border-slate-200">
                <h3 className="text-sm font-semibold text-slate-900">Approved Market Caps</h3>
              </div>
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
                    <th className="py-2 px-5 font-medium">Market</th>
                    <th className="py-2 px-5 font-medium text-right">Max Approved Spend</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {activeCampaign.approved_markets.map((m) => (
                    <tr key={m.market}>
                      <td className="py-2.5 px-5 text-slate-900">{m.market}</td>
                      <td className="py-2.5 px-5 text-right font-mono tabular-nums text-slate-900">
                        ${m.max_spend_usd.toLocaleString()}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="border border-slate-200 rounded-lg bg-white overflow-hidden">
              <div className="px-5 py-3.5 border-b border-slate-200">
                <h3 className="text-sm font-semibold text-slate-900">Historical Benchmarks</h3>
              </div>
              <div className="divide-y divide-slate-100">
                {activeCampaign.historical_benchmarks.map((bm) => (
                  <div key={bm.benchmark_id} className="p-4 space-y-1 text-xs">
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="font-mono font-semibold text-slate-900">
                        {bm.benchmark_id}
                      </span>
                      <span className="font-mono font-semibold text-slate-900 tabular-nums">
                        ${bm.metric_value.toLocaleString()} CPO
                      </span>
                    </div>
                    <div className="text-slate-700 font-medium">{bm.reference_campaign_name}</div>
                    <div className="text-slate-500">
                      {bm.market} · {bm.period_start} to {bm.period_end} · event:{' '}
                      <span className="font-mono">{bm.event_definition}</span> · n={bm.sample_size_n}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Campaign Performance Records */}
          <div className="border border-slate-200 rounded-lg bg-white overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-baseline justify-between">
              <h3 className="text-sm font-semibold text-slate-900">
                Raw Structured Performance Records ({activePerf.length})
              </h3>
              <span className="font-mono text-xs text-slate-500">
                performance_{activeCampaign.campaign_id.toLowerCase()}.csv
              </span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
                    <th className="py-2 px-4 font-medium">Record ID</th>
                    <th className="py-2 px-4 font-medium">Creative</th>
                    <th className="py-2 px-4 font-medium">Market / Placement</th>
                    <th className="py-2 px-4 font-medium text-right">Spend</th>
                    <th className="py-2 px-4 font-medium text-right">Outcomes</th>
                    <th className="py-2 px-4 font-medium text-right">Sample n</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {activePerf.map((p) => (
                    <tr key={p.record_id} className="hover:bg-slate-50">
                      <td className="py-2.5 px-4 font-mono text-slate-700">{p.record_id}</td>
                      <td className="py-2.5 px-4 font-mono text-slate-900">{p.creative_id}</td>
                      <td className="py-2.5 px-4 text-slate-700">
                        {p.market} · {p.placement}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-900">
                        ${p.eligible_spend_usd.toLocaleString()}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums">
                        {p.qualifying_outcomes === null ? (
                          <span className="text-amber-700">NULL</span>
                        ) : p.qualifying_outcomes === 0 ? (
                          <span className="text-red-700">0</span>
                        ) : (
                          <span className="text-slate-900">{p.qualifying_outcomes}</span>
                        )}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-700">
                        {p.sample_size_n}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}

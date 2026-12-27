import { useMemo } from 'react';
import { Trash2 } from 'lucide-react';
import type { AIUsageEntry } from '../../types/vision';
import { formatUsdCost } from '../../utils/modelCatalog';

interface UsageDashboardProps {
  entries: AIUsageEntry[];
  onClear: () => void;
  neonConnected: boolean;
}

export function UsageDashboard({ entries, onClear, neonConnected }: UsageDashboardProps) {
  const stats = useMemo(() => {
    const now = new Date();
    const todayKey = now.toISOString().slice(0, 10);
    const monthKey = now.toISOString().slice(0, 7);

    let todayRequests = 0;
    let monthRequests = 0;
    let todayTokens = 0;
    let monthTokens = 0;
    let todayCost = 0;
    let monthCost = 0;
    let hasAnyCost = false;
    let totalPrompt = 0;
    let totalCompletion = 0;

    const byProvider = new Map<string, { requests: number; tokens: number; cost: number; hasCost: boolean }>();
    const byModel = new Map<string, { provider: string; modelId: string; modelName: string; requests: number; tokens: number; cost: number; hasCost: boolean }>();

    for (const e of entries) {
      const day = e.timestamp.slice(0, 10);
      const month = e.timestamp.slice(0, 7);
      const tokens = e.totalTokens ?? (e.promptTokens ?? 0) + (e.completionTokens ?? 0);
      const cost = e.estimatedCostUsd;

      totalPrompt += e.promptTokens ?? 0;
      totalCompletion += e.completionTokens ?? 0;

      if (day === todayKey) {
        todayRequests += 1;
        todayTokens += tokens;
        if (cost !== undefined) todayCost += cost;
      }
      if (month === monthKey) {
        monthRequests += 1;
        monthTokens += tokens;
        if (cost !== undefined) monthCost += cost;
      }
      if (cost !== undefined) hasAnyCost = true;

      const pAgg = byProvider.get(e.provider) ?? { requests: 0, tokens: 0, cost: 0, hasCost: false };
      pAgg.requests += 1;
      pAgg.tokens += tokens;
      if (cost !== undefined) {
        pAgg.cost += cost;
        pAgg.hasCost = true;
      }
      byProvider.set(e.provider, pAgg);

      const mKey = `${e.provider}::${e.modelId}`;
      const mAgg = byModel.get(mKey) ?? {
        provider: e.provider,
        modelId: e.modelId,
        modelName: e.modelName || e.modelId,
        requests: 0,
        tokens: 0,
        cost: 0,
        hasCost: false,
      };
      mAgg.requests += 1;
      mAgg.tokens += tokens;
      if (cost !== undefined) {
        mAgg.cost += cost;
        mAgg.hasCost = true;
      }
      byModel.set(mKey, mAgg);
    }

    return {
      todayRequests,
      monthRequests,
      todayTokens,
      monthTokens,
      todayCost: hasAnyCost ? todayCost : undefined,
      monthCost: hasAnyCost ? monthCost : undefined,
      totalPrompt,
      totalCompletion,
      byProvider: Array.from(byProvider.entries()),
      byModel: Array.from(byModel.values()).sort((a, b) => b.requests - a.requests),
    };
  }, [entries]);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-slate-400">
          Tracks real request tokens returned by providers. Costs are <span className="text-slate-200">estimated</span> from API pricing metadata when available.
          Storage: {neonConnected ? 'Neon PostgreSQL + local' : 'Local browser storage'}.
        </p>
        {entries.length > 0 && (
          <button
            type="button"
            onClick={onClear}
            className="inline-flex items-center gap-1 rounded-lg border border-red-500/25 bg-red-950/30 px-2.5 py-1 text-[11px] text-red-200 hover:bg-red-950/60"
          >
            <Trash2 className="h-3 w-3" />
            Clear history
          </button>
        )}
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
        <div className="rounded-xl border border-slate-500/15 bg-[#0a1020] p-3">
          <div className="text-slate-500">Requests today</div>
          <div className="mt-1 font-mono-tabular text-lg font-medium text-slate-100">{stats.todayRequests}</div>
          <div className="text-[10.5px] text-slate-500">{stats.monthRequests} this month</div>
        </div>
        <div className="rounded-xl border border-slate-500/15 bg-[#0a1020] p-3">
          <div className="text-slate-500">Tokens today</div>
          <div className="mt-1 font-mono-tabular text-lg font-medium text-slate-100">
            {stats.todayTokens.toLocaleString()}
          </div>
          <div className="text-[10.5px] text-slate-500">{stats.monthTokens.toLocaleString()} this month</div>
        </div>
        <div className="rounded-xl border border-slate-500/15 bg-[#0a1020] p-3">
          <div className="text-slate-500">Input / Output</div>
          <div className="mt-1 font-mono-tabular text-sm font-medium text-slate-100">
            {stats.totalPrompt.toLocaleString()} / {stats.totalCompletion.toLocaleString()}
          </div>
          <div className="text-[10.5px] text-slate-500">All recorded calls</div>
        </div>
        <div className="rounded-xl border border-slate-500/15 bg-[#0a1020] p-3">
          <div className="text-slate-500">Est. cost (month)</div>
          <div className="mt-1 font-mono-tabular text-lg font-medium text-blue-200">
            {formatUsdCost(stats.monthCost)}
          </div>
          <div className="text-[10.5px] text-slate-500">Today: {formatUsdCost(stats.todayCost)}</div>
        </div>
      </div>

      {stats.byProvider.length > 0 && (
        <div className="rounded-xl border border-slate-500/15 bg-[#0a1020] p-3.5 space-y-2">
          <div className="text-xs font-medium text-slate-200">By provider</div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
            {stats.byProvider.map(([provider, agg]) => (
              <div
                key={provider}
                className="flex items-center justify-between rounded-lg border border-slate-500/12 bg-[#060a14] px-3 py-2"
              >
                <span className="uppercase font-medium text-slate-200">{provider}</span>
                <span className="font-mono-tabular text-[11px] text-slate-400">
                  {agg.requests} req · {agg.tokens.toLocaleString()} tok · {formatUsdCost(agg.hasCost ? agg.cost : undefined)}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="rounded-xl border border-slate-500/15 bg-[#0a1020] p-3.5 space-y-2">
        <div className="text-xs font-medium text-slate-200">By model</div>
        {stats.byModel.length === 0 ? (
          <p className="py-2 text-xs text-slate-500">No AI requests recorded yet.</p>
        ) : (
          <div className="max-h-56 overflow-y-auto vision-scroll divide-y divide-slate-500/10 text-xs">
            {stats.byModel.map((row) => (
              <div key={`${row.provider}::${row.modelId}`} className="flex items-center justify-between gap-3 py-2">
                <div className="min-w-0">
                  <div className="truncate font-medium text-slate-200">{row.modelName}</div>
                  <div className="truncate font-mono-tabular text-[10.5px] text-slate-500">
                    {row.provider} · {row.modelId}
                  </div>
                </div>
                <div className="shrink-0 text-right font-mono-tabular text-[11px] text-slate-300">
                  <div>{row.requests} req · {row.tokens.toLocaleString()} tok</div>
                  <div className="text-slate-500">Est. {formatUsdCost(row.hasCost ? row.cost : undefined)}</div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

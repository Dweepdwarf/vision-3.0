import { X } from 'lucide-react';
import type { ModelMetadata } from '../../types/vision';
import { formatContextWindow, formatPricePerMillion } from '../../utils/modelCatalog';
import { modelKey } from '../../utils/defaults';

interface ModelComparisonProps {
  comparisonIds: string[];
  allModels: ModelMetadata[];
  notes: Record<string, string>;
  onRemove: (key: string) => void;
  onClearAll: () => void;
  onSetPrimary: (model: ModelMetadata) => void;
}

export function ModelComparison({
  comparisonIds,
  allModels,
  notes,
  onRemove,
  onClearAll,
  onSetPrimary,
}: ModelComparisonProps) {
  const byKey = new Map(allModels.map((m) => [modelKey(m.provider, m.id), m]));
  const selected = comparisonIds
    .map((key) => ({ key, model: byKey.get(key) }))
    .filter((item): item is { key: string; model: ModelMetadata } => Boolean(item.model));

  if (selected.length === 0) {
    return (
      <div className="rounded-xl border border-slate-500/15 bg-[#0a1020] p-6 text-center text-xs text-slate-400">
        Select 2–4 models from the OpenRouter Library or NVIDIA Models tab using the{' '}
        <span className="text-slate-200 font-medium">Compare</span> button to compare real metadata side by side.
      </div>
    );
  }

  const rows: Array<{ label: string; render: (m: ModelMetadata, key: string) => React.ReactNode }> = [
    {
      label: 'Provider',
      render: (m) => (
        <span className="uppercase text-[10.5px] font-medium text-blue-300">{m.provider}</span>
      ),
    },
    {
      label: 'Model ID',
      render: (m) => <span className="font-mono-tabular text-[10.5px] text-slate-300 break-all">{m.id}</span>,
    },
    {
      label: 'Context window',
      render: (m) => <span className="font-mono-tabular text-slate-200">{formatContextWindow(m.contextLength)}</span>,
    },
    {
      label: 'Max output',
      render: (m) => <span className="font-mono-tabular text-slate-200">{formatContextWindow(m.maxOutputTokens)}</span>,
    },
    {
      label: 'Input price / 1M',
      render: (m) => (
        <span className={m.pricing?.isFree ? 'text-emerald-300 font-medium' : 'font-mono-tabular text-slate-200'}>
          {formatPricePerMillion(m.pricing?.promptPerMillion, m.pricing?.isFree)}
        </span>
      ),
    },
    {
      label: 'Output price / 1M',
      render: (m) => (
        <span className={m.pricing?.isFree ? 'text-emerald-300 font-medium' : 'font-mono-tabular text-slate-200'}>
          {formatPricePerMillion(m.pricing?.completionPerMillion, m.pricing?.isFree)}
        </span>
      ),
    },
    {
      label: 'Input modalities',
      render: (m) => <span className="text-slate-300 capitalize">{m.inputModalities.join(', ')}</span>,
    },
    {
      label: 'Reasoning',
      render: (m) => (
        <span className={m.capabilities.reasoning ? 'text-emerald-300' : 'text-slate-500'}>
          {m.capabilities.reasoning ? 'Supported' : 'Not advertised'}
        </span>
      ),
    },
    {
      label: 'Tool calling',
      render: (m) => (
        <span className={m.capabilities.toolCalling ? 'text-emerald-300' : 'text-slate-500'}>
          {m.capabilities.toolCalling ? 'Supported' : 'Not advertised'}
        </span>
      ),
    },
    {
      label: 'Vision',
      render: (m) => (
        <span className={m.capabilities.vision ? 'text-emerald-300' : 'text-slate-500'}>
          {m.capabilities.vision ? 'Supported' : 'No'}
        </span>
      ),
    },
    {
      label: 'JSON mode',
      render: (m) => (
        <span className={m.capabilities.jsonMode ? 'text-emerald-300' : 'text-slate-500'}>
          {m.capabilities.jsonMode ? 'Supported' : 'Not advertised'}
        </span>
      ),
    },
    {
      label: 'Source / status',
      render: (m) => (
        <span className="text-slate-400">
          {m.source === 'api' ? 'Live API metadata' : 'Reference ID (verify key)'}
        </span>
      ),
    },
    {
      label: 'Personal notes',
      render: (_m, k) => <span className="text-slate-300 italic">{notes[k] || '—'}</span>,
    },
  ];

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between text-xs">
        <span className="text-slate-400">
          Showing {selected.length} model{selected.length === 1 ? '' : 's'} using real provider API metadata only.
        </span>
        <button
          type="button"
          onClick={onClearAll}
          className="text-slate-400 hover:text-red-300"
        >
          Clear comparison
        </button>
      </div>

      <div className="overflow-x-auto rounded-xl border border-slate-500/15 bg-[#0a1020]">
        <table className="w-full min-w-[540px] border-collapse text-left text-xs">
          <thead>
            <tr className="border-b border-slate-500/15 bg-[#060a14]">
              <th className="w-[150px] px-3 py-2.5 font-medium text-slate-400">Attribute</th>
              {selected.map(({ key, model }) => (
                <th key={key} className="px-3 py-2.5 align-top">
                  <div className="flex items-start justify-between gap-2">
                    <span className="font-semibold text-slate-100">{model.name}</span>
                    <button
                      type="button"
                      onClick={() => onRemove(key)}
                      aria-label={`Remove ${model.name} from comparison`}
                      className="text-slate-500 hover:text-red-300"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={() => onSetPrimary(model)}
                    className="mt-1.5 rounded border border-blue-400/30 bg-blue-500/12 px-2 py-0.5 text-[10.5px] font-medium text-blue-200 hover:bg-blue-500/22"
                  >
                    Set primary
                  </button>
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-500/10">
            {rows.map((row) => (
              <tr key={row.label}>
                <td className="px-3 py-2 text-slate-400">{row.label}</td>
                {selected.map(({ key, model }) => (
                  <td key={key} className="px-3 py-2 align-top">
                    {row.render(model, key)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

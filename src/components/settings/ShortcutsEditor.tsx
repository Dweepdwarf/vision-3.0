import { ArrowDown, ArrowUp, RotateCcw } from 'lucide-react';
import type {
  AIProviderId,
  HomeShortcutSlot,
  ModelMetadata,
  ShortcutIconId,
} from '../../types/vision';
import { DEFAULT_HOME_SHORTCUTS } from '../../utils/defaults';
import { SHORTCUT_ICON_OPTIONS, ShortcutIcon } from './ShortcutIcon';

interface ShortcutsEditorProps {
  shortcuts: HomeShortcutSlot[];
  openrouterModels: ModelMetadata[];
  nvidiaModels: ModelMetadata[];
  onChange: (next: HomeShortcutSlot[]) => void;
}

export function ShortcutsEditor({
  shortcuts,
  openrouterModels,
  nvidiaModels,
  onChange,
}: ShortcutsEditorProps) {
  const ordered = [...shortcuts].sort((a, b) => a.slotIndex - b.slotIndex).slice(0, 5);

  const updateSlot = (slotIndex: number, patch: Partial<HomeShortcutSlot>) => {
    const next = ordered.map((slot) =>
      slot.slotIndex === slotIndex ? { ...slot, ...patch } : slot,
    );
    onChange(next);
  };

  const moveSlot = (index: number, delta: -1 | 1) => {
    const target = index + delta;
    if (target < 0 || target >= ordered.length) return;
    const copy = [...ordered];
    const [item] = copy.splice(index, 1);
    copy.splice(target, 0, item);
    onChange(copy.map((s, idx) => ({ ...s, slotIndex: idx })));
  };

  const resetSlot = (idx: number) => {
    const def = DEFAULT_HOME_SHORTCUTS[idx];
    if (!def) return;
    updateSlot(idx, { ...def, slotIndex: idx });
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-slate-400">
          Customize the five quick-switch AI shortcut slots shown on the VISION home screen. Changes apply immediately.
        </p>
        <button
          type="button"
          onClick={() => onChange(DEFAULT_HOME_SHORTCUTS.map((s, i) => ({ ...s, slotIndex: i })))}
          className="inline-flex items-center gap-1 rounded-lg border border-slate-500/20 px-2.5 py-1 text-[11px] text-slate-300 hover:text-white"
        >
          <RotateCcw className="h-3 w-3" />
          Reset all 5
        </button>
      </div>

      <div className="space-y-3">
        {ordered.map((slot, idx) => {
          const catalog = slot.provider === 'openrouter' ? openrouterModels : nvidiaModels;
          const hasCurrent = catalog.some((m) => m.id === slot.modelId);

          return (
            <div
              key={slot.id}
              className={`rounded-xl border p-3.5 space-y-3 transition-colors ${
                slot.enabled
                  ? 'border-slate-500/18 bg-[#0a1020]'
                  : 'border-slate-500/10 bg-[#060912] opacity-70'
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="flex h-6 w-6 items-center justify-center rounded-md bg-blue-500/15 text-blue-300">
                    <ShortcutIcon id={slot.icon} className="h-3.5 w-3.5" />
                  </span>
                  <span className="text-xs font-medium text-slate-200">Slot {idx + 1}</span>
                  <span className="font-mono-tabular text-[10.5px] text-slate-500 truncate max-w-[200px]">
                    {slot.provider} · {slot.modelId}
                  </span>
                </div>

                <div className="flex items-center gap-1.5">
                  <label className="mr-1 inline-flex items-center gap-1.5 text-[11px] text-slate-300">
                    <input
                      type="checkbox"
                      checked={slot.enabled}
                      onChange={(e) => updateSlot(slot.slotIndex, { enabled: e.target.checked })}
                      className="h-3.5 w-3.5 accent-blue-500"
                    />
                    Visible
                  </label>
                  <button
                    type="button"
                    disabled={idx === 0}
                    onClick={() => moveSlot(idx, -1)}
                    aria-label={`Move slot ${idx + 1} up`}
                    className="rounded border border-slate-500/20 p-1 text-slate-400 hover:text-white disabled:opacity-30"
                  >
                    <ArrowUp className="h-3 w-3" />
                  </button>
                  <button
                    type="button"
                    disabled={idx === ordered.length - 1}
                    onClick={() => moveSlot(idx, 1)}
                    aria-label={`Move slot ${idx + 1} down`}
                    className="rounded border border-slate-500/20 p-1 text-slate-400 hover:text-white disabled:opacity-30"
                  >
                    <ArrowDown className="h-3 w-3" />
                  </button>
                  <button
                    type="button"
                    onClick={() => resetSlot(idx)}
                    title="Reset this slot"
                    className="rounded border border-slate-500/20 p-1 text-slate-400 hover:text-white"
                  >
                    <RotateCcw className="h-3 w-3" />
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 text-xs">
                <label className="sm:col-span-3 space-y-1">
                  <span className="text-[11px] text-slate-400">Display name</span>
                  <input
                    type="text"
                    maxLength={22}
                    value={slot.displayName}
                    onChange={(e) => updateSlot(slot.slotIndex, { displayName: e.target.value })}
                    className="h-8 w-full rounded-lg border border-slate-500/20 bg-[#050811] px-2.5 text-slate-100 outline-none focus:border-blue-400/50"
                  />
                </label>

                <label className="sm:col-span-2 space-y-1">
                  <span className="text-[11px] text-slate-400">Icon</span>
                  <select
                    value={slot.icon}
                    onChange={(e) =>
                      updateSlot(slot.slotIndex, { icon: e.target.value as ShortcutIconId })
                    }
                    className="h-8 w-full rounded-lg border border-slate-500/20 bg-[#050811] px-2 text-slate-100 outline-none"
                  >
                    {SHORTCUT_ICON_OPTIONS.map((opt) => (
                      <option key={opt.id} value={opt.id}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="sm:col-span-2 space-y-1">
                  <span className="text-[11px] text-slate-400">Provider</span>
                  <select
                    value={slot.provider}
                    onChange={(e) => {
                      const nextProvider = e.target.value as AIProviderId;
                      const list = nextProvider === 'openrouter' ? openrouterModels : nvidiaModels;
                      const first = list[0];
                      updateSlot(slot.slotIndex, {
                        provider: nextProvider,
                        modelId: first?.id ?? (nextProvider === 'nvidia' ? 'meta/llama-3.3-70b-instruct' : 'openai/gpt-4o-mini'),
                        modelName: first?.name ?? (nextProvider === 'nvidia' ? 'Llama 3.3 70B Instruct' : 'GPT-4o mini'),
                      });
                    }}
                    className="h-8 w-full rounded-lg border border-slate-500/20 bg-[#050811] px-2 text-slate-100 outline-none"
                  >
                    <option value="openrouter">OpenRouter</option>
                    <option value="nvidia">NVIDIA</option>
                  </select>
                </label>

                <label className="sm:col-span-5 space-y-1">
                  <span className="text-[11px] text-slate-400">Model</span>
                  <select
                    value={slot.modelId}
                    onChange={(e) => {
                      const id = e.target.value;
                      const found = catalog.find((m) => m.id === id);
                      updateSlot(slot.slotIndex, {
                        modelId: id,
                        modelName: found?.name ?? id,
                      });
                    }}
                    className="h-8 w-full rounded-lg border border-slate-500/20 bg-[#050811] px-2 font-mono-tabular text-[11px] text-slate-100 outline-none"
                  >
                    {!hasCurrent && (
                      <option value={slot.modelId}>{slot.modelName || slot.modelId}</option>
                    )}
                    {catalog.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.name} ({m.id})
                      </option>
                    ))}
                  </select>
                </label>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

import { useMemo, useState } from 'react';
import {
  Check,
  Columns2,
  Loader2,
  RefreshCw,
  Search,
  Star,
  X,
} from 'lucide-react';
import type {
  AIProviderId,
  ModelCatalogResponse,
  ModelCategoryId,
  ModelMetadata,
} from '../../types/vision';
import {
  formatContextWindow,
  formatPricePerMillion,
  MODEL_CATEGORIES,
} from '../../utils/modelCatalog';
import { modelKey } from '../../utils/defaults';

type SortMode = 'name' | 'context_desc' | 'price_asc' | 'price_desc';

interface ModelExplorerProps {
  provider: AIProviderId;
  catalog: ModelCatalogResponse | null;
  loading: boolean;
  onRefresh: () => void;
  primaryKey: string;
  favourites: string[];
  comparisonIds: string[];
  notes: Record<string, string>;
  onSetPrimary: (model: ModelMetadata) => void;
  onAssignShortcut: (slotIndex: number, model: ModelMetadata) => void;
  onToggleFavourite: (key: string) => void;
  onToggleCompare: (key: string) => void;
  onUpdateNote: (key: string, note: string) => void;
  shortcutNames: string[];
  filterFavouritesOnly?: boolean;
}

export function ModelExplorer({
  provider,
  catalog,
  loading,
  onRefresh,
  primaryKey,
  favourites,
  comparisonIds,
  notes,
  onSetPrimary,
  onAssignShortcut,
  onToggleFavourite,
  onToggleCompare,
  onUpdateNote,
  shortcutNames,
  filterFavouritesOnly = false,
}: ModelExplorerProps) {
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<ModelCategoryId | 'all'>('all');
  const [vendorFilter, setVendorFilter] = useState<string>('all');
  const [onlyFree, setOnlyFree] = useState(false);
  const [onlyVision, setOnlyVision] = useState(false);
  const [onlyTools, setOnlyTools] = useState(false);
  const [onlyReasoning, setOnlyReasoning] = useState(false);
  const [sortBy, setSortBy] = useState<SortMode>('name');
  const [visibleCount, setVisibleCount] = useState(50);
  const [selectedModelId, setSelectedModelId] = useState<string | null>(null);
  const [assignToast, setAssignToast] = useState<string | null>(null);

  const models = catalog?.models ?? [];
  const favSet = useMemo(() => new Set(favourites), [favourites]);
  const cmpSet = useMemo(() => new Set(comparisonIds), [comparisonIds]);

  const vendors = useMemo(() => {
    const set = new Set<string>();
    for (const m of models) {
      if (m.vendor) set.add(m.vendor);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [models]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = models.filter((m) => {
      const k = modelKey(m.provider, m.id);
      if (filterFavouritesOnly && !favSet.has(k)) return false;
      if (category !== 'all' && !m.categories.includes(category)) return false;
      if (vendorFilter !== 'all' && m.vendor !== vendorFilter) return false;
      if (onlyFree && !m.pricing?.isFree) return false;
      if (onlyVision && !m.capabilities.vision) return false;
      if (onlyTools && !m.capabilities.toolCalling) return false;
      if (onlyReasoning && !m.capabilities.reasoning) return false;
      if (q) {
        const hay = `${m.id} ${m.name} ${m.vendor} ${m.description ?? ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    list.sort((a, b) => {
      if (sortBy === 'context_desc') {
        return (b.contextLength ?? -1) - (a.contextLength ?? -1);
      }
      if (sortBy === 'price_asc') {
        const ap = a.pricing?.isFree ? 0 : a.pricing?.promptPerMillion ?? Number.POSITIVE_INFINITY;
        const bp = b.pricing?.isFree ? 0 : b.pricing?.promptPerMillion ?? Number.POSITIVE_INFINITY;
        return ap - bp;
      }
      if (sortBy === 'price_desc') {
        const ap = a.pricing?.isFree ? 0 : a.pricing?.promptPerMillion ?? -1;
        const bp = b.pricing?.isFree ? 0 : b.pricing?.promptPerMillion ?? -1;
        return bp - ap;
      }
      return a.name.localeCompare(b.name);
    });
    return list;
  }, [
    models,
    query,
    category,
    vendorFilter,
    onlyFree,
    onlyVision,
    onlyTools,
    onlyReasoning,
    sortBy,
    filterFavouritesOnly,
    favSet,
  ]);

  const selectedModel = useMemo(
    () => (selectedModelId ? models.find((m) => m.id === selectedModelId) ?? null : null),
    [selectedModelId, models],
  );

  const handleAssign = (slotIndex: number, model: ModelMetadata) => {
    onAssignShortcut(slotIndex, model);
    setAssignToast(`Assigned ${model.name} to Slot ${slotIndex + 1}.`);
    setTimeout(() => setAssignToast(null), 2400);
  };

  return (
    <div className="space-y-3.5">
      {/* Header status & refresh */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="text-slate-400">
          <span className="font-medium text-slate-200">
            {filtered.length}
          </span>{' '}
          of {models.length} models
          {catalog?.fetchedAt && (
            <span className="ml-2 text-[11px] text-slate-500">
              Updated {new Date(catalog.fetchedAt).toLocaleTimeString()}
            </span>
          )}
          {catalog?.source === 'reference' && (
            <span className="ml-2 rounded border border-amber-500/30 bg-amber-950/40 px-1.5 py-0.5 text-[10px] text-amber-200">
              Reference IDs (add key to verify)
            </span>
          )}
        </div>

        <button
          type="button"
          onClick={onRefresh}
          disabled={loading}
          className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-500/20 bg-[#0b1120] px-2.5 text-[11px] text-slate-200 hover:border-blue-400/40 disabled:opacity-50"
        >
          {loading ? <Loader2 className="h-3 w-3 animate-spin" /> : <RefreshCw className="h-3 w-3" />}
          Refresh catalogue
        </button>
      </div>

      {catalog?.error && (
        <div className="rounded-lg border border-amber-500/25 bg-amber-950/30 px-3 py-2 text-[11px] text-amber-100">
          {catalog.error}
        </div>
      )}

      {assignToast && (
        <div className="rounded-lg border border-emerald-500/30 bg-emerald-950/40 px-3 py-1.5 text-[11px] text-emerald-200">
          {assignToast}
        </div>
      )}

      {/* Search, vendor, sort */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-[200px] flex-1">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
          <input
            type="text"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setVisibleCount(50);
            }}
            placeholder={`Search ${provider === 'openrouter' ? 'OpenRouter' : 'NVIDIA'} models by name, ID, or vendor...`}
            className="h-9 w-full rounded-lg border border-slate-500/20 bg-[#050811] pl-8 pr-3 text-xs text-slate-100 placeholder-slate-500 outline-none focus:border-blue-400/50"
          />
        </div>

        <select
          value={vendorFilter}
          onChange={(e) => setVendorFilter(e.target.value)}
          aria-label="Filter by vendor"
          className="h-9 rounded-lg border border-slate-500/20 bg-[#050811] px-2.5 text-xs text-slate-200 outline-none"
        >
          <option value="all">All vendors</option>
          {vendors.map((v) => (
            <option key={v} value={v}>
              {v}
            </option>
          ))}
        </select>

        <select
          value={sortBy}
          onChange={(e) => setSortBy(e.target.value as SortMode)}
          aria-label="Sort models"
          className="h-9 rounded-lg border border-slate-500/20 bg-[#050811] px-2.5 text-xs text-slate-200 outline-none"
        >
          <option value="name">Sort: Name (A–Z)</option>
          <option value="context_desc">Sort: Context (largest)</option>
          <option value="price_asc">Sort: Price (lowest)</option>
          <option value="price_desc">Sort: Price (highest)</option>
        </select>
      </div>

      {/* Capability toggles */}
      <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
        {[
          { active: onlyFree, toggle: () => setOnlyFree((v) => !v), label: 'Free only' },
          { active: onlyVision, toggle: () => setOnlyVision((v) => !v), label: 'Vision' },
          { active: onlyTools, toggle: () => setOnlyTools((v) => !v), label: 'Tool calling' },
          { active: onlyReasoning, toggle: () => setOnlyReasoning((v) => !v), label: 'Reasoning' },
        ].map((chip) => (
          <button
            key={chip.label}
            type="button"
            onClick={chip.toggle}
            className={`rounded-md border px-2 py-1 transition-colors ${
              chip.active
                ? 'border-blue-400/45 bg-blue-500/18 text-blue-100'
                : 'border-slate-500/18 bg-[#070c18] text-slate-400 hover:text-slate-200'
            }`}
          >
            {chip.label}
          </button>
        ))}
      </div>

      {/* 16 Category filter bar */}
      <div className="flex flex-wrap gap-1.5">
        <button
          type="button"
          onClick={() => {
            setCategory('all');
            setVisibleCount(50);
          }}
          className={`rounded-md border px-2 py-1 text-[11px] transition-colors ${
            category === 'all'
              ? 'border-blue-400/45 bg-blue-500/18 text-white'
              : 'border-slate-500/15 bg-[#060a14] text-slate-400 hover:text-slate-200'
          }`}
        >
          All
        </button>
        {MODEL_CATEGORIES.map((cat) => (
          <button
            key={cat.id}
            type="button"
            title={cat.description}
            onClick={() => {
              setCategory(cat.id);
              setVisibleCount(50);
            }}
            className={`rounded-md border px-2 py-1 text-[11px] transition-colors ${
              category === cat.id
                ? 'border-blue-400/45 bg-blue-500/18 text-white'
                : 'border-slate-500/15 bg-[#060a14] text-slate-400 hover:text-slate-200'
            }`}
          >
            {cat.shortLabel}
          </button>
        ))}
      </div>

      {/* Selected model detail panel */}
      {selectedModel && (() => {
        const k = modelKey(selectedModel.provider, selectedModel.id);
        const isPrimary = primaryKey === k;
        const isFav = favSet.has(k);
        const isCmp = cmpSet.has(k);
        return (
          <div className="rounded-xl border border-blue-400/30 bg-[#080f1f] p-4 space-y-3 text-xs">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-semibold text-white">{selectedModel.name}</span>
                  {selectedModel.pricing?.isFree && (
                    <span className="rounded border border-emerald-500/35 bg-emerald-950/50 px-1.5 py-0.5 text-[10px] text-emerald-200">
                      Free
                    </span>
                  )}
                  {isPrimary && (
                    <span className="rounded border border-blue-400/40 bg-blue-500/20 px-1.5 py-0.5 text-[10px] text-blue-100">
                      Primary AI
                    </span>
                  )}
                </div>
                <div className="mt-0.5 font-mono-tabular text-[11px] text-slate-400 break-all">
                  {selectedModel.id}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedModelId(null)}
                aria-label="Close model details"
                className="text-slate-500 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {selectedModel.description && (
              <p className="text-[11.5px] leading-relaxed text-slate-300">
                {selectedModel.description}
              </p>
            )}
            {selectedModel.notes && (
              <p className="text-[11px] text-amber-200/90">{selectedModel.notes}</p>
            )}

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px]">
              <div className="rounded-lg border border-slate-500/15 bg-[#050811] p-2">
                <div className="text-slate-500">Context</div>
                <div className="font-mono-tabular text-slate-100">
                  {formatContextWindow(selectedModel.contextLength)}
                </div>
              </div>
              <div className="rounded-lg border border-slate-500/15 bg-[#050811] p-2">
                <div className="text-slate-500">Input / 1M</div>
                <div className="font-mono-tabular text-slate-100">
                  {formatPricePerMillion(selectedModel.pricing?.promptPerMillion, selectedModel.pricing?.isFree)}
                </div>
              </div>
              <div className="rounded-lg border border-slate-500/15 bg-[#050811] p-2">
                <div className="text-slate-500">Output / 1M</div>
                <div className="font-mono-tabular text-slate-100">
                  {formatPricePerMillion(selectedModel.pricing?.completionPerMillion, selectedModel.pricing?.isFree)}
                </div>
              </div>
              <div className="rounded-lg border border-slate-500/15 bg-[#050811] p-2">
                <div className="text-slate-500">Modalities</div>
                <div className="capitalize text-slate-100 truncate">
                  {selectedModel.inputModalities.join(', ')}
                </div>
              </div>
            </div>

            {selectedModel.supportedParameters.length > 0 && (
              <div className="text-[11px] text-slate-400">
                Supported params:{' '}
                <span className="font-mono-tabular text-slate-300">
                  {selectedModel.supportedParameters.join(', ')}
                </span>
              </div>
            )}

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => onSetPrimary(selectedModel)}
                className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-blue-600 px-3 text-[11.5px] font-medium text-white hover:bg-blue-500"
              >
                <Check className="h-3.5 w-3.5" />
                {isPrimary ? 'Primary AI' : 'Set as Primary AI'}
              </button>
              <button
                type="button"
                onClick={() => onToggleFavourite(k)}
                className={`inline-flex h-8 items-center gap-1 rounded-lg border px-2.5 text-[11.5px] ${
                  isFav
                    ? 'border-amber-400/40 bg-amber-500/15 text-amber-200'
                    : 'border-slate-500/20 bg-[#050811] text-slate-300 hover:text-white'
                }`}
              >
                <Star className={`h-3.5 w-3.5 ${isFav ? 'fill-amber-300' : ''}`} />
                {isFav ? 'Favourited' : 'Favourite'}
              </button>
              <button
                type="button"
                onClick={() => onToggleCompare(k)}
                className={`inline-flex h-8 items-center gap-1 rounded-lg border px-2.5 text-[11.5px] ${
                  isCmp
                    ? 'border-blue-400/40 bg-blue-500/15 text-blue-100'
                    : 'border-slate-500/20 bg-[#050811] text-slate-300 hover:text-white'
                }`}
              >
                <Columns2 className="h-3.5 w-3.5" />
                {isCmp ? 'In compare' : 'Compare'}
              </button>
              <select
                defaultValue=""
                onChange={(e) => {
                  const val = e.target.value;
                  if (val === '') return;
                  handleAssign(Number(val), selectedModel);
                  e.target.value = '';
                }}
                aria-label="Assign to home shortcut slot"
                className="h-8 rounded-lg border border-slate-500/20 bg-[#050811] px-2 text-[11px] text-slate-200 outline-none"
              >
                <option value="">Assign to shortcut...</option>
                {[0, 1, 2, 3, 4].map((slotIdx) => (
                  <option key={slotIdx} value={slotIdx}>
                    Slot {slotIdx + 1}: {shortcutNames[slotIdx] || `Slot ${slotIdx + 1}`}
                  </option>
                ))}
              </select>
            </div>

            <label className="block space-y-1">
              <span className="text-[11px] text-slate-400">Personal note</span>
              <input
                type="text"
                value={notes[k] ?? ''}
                onChange={(e) => onUpdateNote(k, e.target.value)}
                placeholder="Add a personal note about when to use this model..."
                className="h-8 w-full rounded-lg border border-slate-500/20 bg-[#050811] px-2.5 text-[11.5px] text-slate-100 placeholder-slate-500 outline-none focus:border-blue-400/50"
              />
            </label>
          </div>
        );
      })()}

      {/* Model list */}
      {loading && models.length === 0 ? (
        <div className="flex items-center justify-center gap-2 rounded-xl border border-slate-500/15 bg-[#0a1020] py-10 text-xs text-slate-400">
          <Loader2 className="h-4 w-4 animate-spin text-blue-400" />
          Loading live {provider === 'openrouter' ? 'OpenRouter' : 'NVIDIA'} catalogue...
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-xl border border-slate-500/15 bg-[#0a1020] p-6 text-center text-xs text-slate-400">
          {filterFavouritesOnly
            ? 'No favourited models yet. Star any model in the OpenRouter Library or NVIDIA Models tab.'
            : 'No models match your current filters.'}
        </div>
      ) : (
        <div className="space-y-1.5">
          {filtered.slice(0, visibleCount).map((model) => {
            const k = modelKey(model.provider, model.id);
            const isPrimary = primaryKey === k;
            const isFav = favSet.has(k);
            const isCmp = cmpSet.has(k);
            const isSelected = selectedModelId === model.id;

            return (
              <div
                key={model.id}
                onClick={() => setSelectedModelId(isSelected ? null : model.id)}
                className={`cursor-pointer rounded-xl border px-3 py-2.5 text-xs transition-colors ${
                  isSelected
                    ? 'border-blue-400/45 bg-blue-500/10'
                    : isPrimary
                      ? 'border-blue-400/30 bg-[#0b1326]'
                      : 'border-slate-500/14 bg-[#080d1a] hover:border-slate-400/30'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-medium text-slate-100 truncate">{model.name}</span>
                      {model.pricing?.isFree && (
                        <span className="rounded border border-emerald-500/30 bg-emerald-950/50 px-1 py-0 text-[9.5px] text-emerald-200">
                          Free
                        </span>
                      )}
                      {model.capabilities.reasoning && (
                        <span className="rounded border border-violet-500/30 bg-violet-950/40 px-1 py-0 text-[9.5px] text-violet-200">
                          Reason
                        </span>
                      )}
                      {model.capabilities.vision && (
                        <span className="rounded border border-sky-500/30 bg-sky-950/40 px-1 py-0 text-[9.5px] text-sky-200">
                          Vision
                        </span>
                      )}
                      {model.capabilities.toolCalling && (
                        <span className="rounded border border-slate-500/30 bg-slate-800/50 px-1 py-0 text-[9.5px] text-slate-300">
                          Tools
                        </span>
                      )}
                      {isPrimary && (
                        <span className="rounded border border-blue-400/40 bg-blue-500/20 px-1.5 py-0 text-[9.5px] text-blue-100">
                          Primary
                        </span>
                      )}
                    </div>
                    <div className="mt-0.5 flex flex-wrap items-center gap-2 font-mono-tabular text-[10.5px] text-slate-500">
                      <span className="truncate max-w-[280px]">{model.id}</span>
                      <span>· {formatContextWindow(model.contextLength)} ctx</span>
                      {model.pricing && (
                        <span>
                          · {formatPricePerMillion(model.pricing.promptPerMillion, model.pricing.isFree)} in /{' '}
                          {formatPricePerMillion(model.pricing.completionPerMillion, model.pricing.isFree)} out
                        </span>
                      )}
                    </div>
                  </div>

                  <div
                    className="flex shrink-0 items-center gap-1"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <button
                      type="button"
                      onClick={() => onToggleFavourite(k)}
                      title={isFav ? 'Remove favourite' : 'Add favourite'}
                      aria-label={isFav ? `Unfavourite ${model.name}` : `Favourite ${model.name}`}
                      className="rounded-md border border-slate-500/18 p-1.5 text-slate-400 hover:text-amber-300"
                    >
                      <Star className={`h-3 w-3 ${isFav ? 'fill-amber-300 text-amber-300' : ''}`} />
                    </button>
                    <button
                      type="button"
                      onClick={() => onToggleCompare(k)}
                      title={isCmp ? 'Remove from comparison' : 'Add to comparison'}
                      aria-label={`Compare ${model.name}`}
                      className={`rounded-md border p-1.5 ${
                        isCmp
                          ? 'border-blue-400/40 bg-blue-500/15 text-blue-200'
                          : 'border-slate-500/18 text-slate-400 hover:text-white'
                      }`}
                    >
                      <Columns2 className="h-3 w-3" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onSetPrimary(model)}
                      className={`h-7 rounded-md border px-2 text-[11px] font-medium ${
                        isPrimary
                          ? 'border-blue-400/40 bg-blue-500/20 text-blue-100'
                          : 'border-slate-500/20 bg-[#0b1120] text-slate-200 hover:border-blue-400/40'
                      }`}
                    >
                      {isPrimary ? 'Primary' : 'Use'}
                    </button>
                  </div>
                </div>
              </div>
            );
          })}

          {filtered.length > visibleCount && (
            <button
              type="button"
              onClick={() => setVisibleCount((n) => n + 60)}
              className="w-full rounded-lg border border-slate-500/18 bg-[#080d1a] py-2 text-xs text-slate-300 hover:border-blue-400/35 hover:text-white"
            >
              Show more ({filtered.length - visibleCount} remaining)
            </button>
          )}
        </div>
      )}
    </div>
  );
}

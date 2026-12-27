import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Check,
  Cpu,
  Globe,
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
} from '../types/vision';
import {
  formatContextWindow,
  formatPricePerMillion,
  MODEL_CATEGORIES,
} from '../utils/modelCatalog';
import { modelKey } from '../utils/defaults';

type SortMode = 'alpha' | 'context_desc' | 'price_asc' | 'price_desc';

const ALPHABET = [
  'A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J', 'K', 'L', 'M',
  'N', 'O', 'P', 'Q', 'R', 'S', 'T', 'U', 'V', 'W', 'X', 'Y', 'Z', '#',
] as const;

function getFirstLetterBucket(model: ModelMetadata): string {
  const clean = (model.name || model.id).trim();
  const ch = clean.charAt(0).toUpperCase();
  if (ch >= 'A' && ch <= 'Z') return ch;
  return '#';
}

interface HomeModelPickerProps {
  open: boolean;
  onClose: () => void;
  activeProvider: AIProviderId;
  activeModel: string;
  activeModelName: string;
  openrouterCatalog: ModelCatalogResponse | null;
  nvidiaCatalog: ModelCatalogResponse | null;
  catalogLoading: Record<AIProviderId, boolean>;
  onRefreshCatalog: (provider: AIProviderId, force?: boolean) => void;
  favourites: string[];
  onToggleFavourite: (key: string) => void;
  onSelectModel: (provider: AIProviderId, modelId: string, modelName: string) => void;
  onOpenAISettings: () => void;
}

export function HomeModelPicker({
  open,
  onClose,
  activeProvider,
  activeModel,
  activeModelName,
  openrouterCatalog,
  nvidiaCatalog,
  catalogLoading,
  onRefreshCatalog,
  favourites,
  onToggleFavourite,
  onSelectModel,
  onOpenAISettings,
}: HomeModelPickerProps) {
  // Starts at null so the user is always asked: OpenRouter or NVIDIA first
  const [selectedProvider, setSelectedProvider] = useState<AIProviderId | null>(null);
  const [searchDraft, setSearchDraft] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedLetter, setSelectedLetter] = useState<string>('ALL');
  const [category, setCategory] = useState<ModelCategoryId | 'all'>('all');
  const [vendorFilter, setVendorFilter] = useState<string>('all');
  const [onlyFree, setOnlyFree] = useState(false);
  const [onlyVision, setOnlyVision] = useState(false);
  const [onlyTools, setOnlyTools] = useState(false);
  const [onlyReasoning, setOnlyReasoning] = useState(false);
  const [onlyFavourites, setOnlyFavourites] = useState(false);
  const [sortBy, setSortBy] = useState<SortMode>('alpha');

  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const listContainerRef = useRef<HTMLDivElement | null>(null);

  // Reset to provider prompt each time the picker opens
  useEffect(() => {
    if (open) {
      setSelectedProvider(null);
      setSearchDraft('');
      setSearchQuery('');
      setSelectedLetter('ALL');
      setCategory('all');
      setVendorFilter('all');
      setOnlyFree(false);
      setOnlyVision(false);
      setOnlyTools(false);
      setOnlyReasoning(false);
      setOnlyFavourites(false);
      setSortBy('alpha');
    }
  }, [open]);

  // Escape key closes picker
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  // Focus search input when switching into a provider catalog
  useEffect(() => {
    if (open && selectedProvider) {
      const id = window.setTimeout(() => searchInputRef.current?.focus(), 60);
      return () => clearTimeout(id);
    }
  }, [open, selectedProvider]);

  const favSet = useMemo(() => new Set(favourites), [favourites]);

  const currentCatalog =
    selectedProvider === 'openrouter'
      ? openrouterCatalog
      : selectedProvider === 'nvidia'
        ? nvidiaCatalog
        : null;
  const models = currentCatalog?.models ?? [];
  const isLoading = selectedProvider ? catalogLoading[selectedProvider] : false;

  const openrouterStats = useMemo(() => {
    const list = openrouterCatalog?.models ?? [];
    return {
      total: list.length,
      free: list.filter((m) => m.pricing?.isFree).length,
      vision: list.filter((m) => m.capabilities.vision).length,
      tools: list.filter((m) => m.capabilities.toolCalling).length,
    };
  }, [openrouterCatalog]);

  const nvidiaStats = useMemo(() => {
    const list = nvidiaCatalog?.models ?? [];
    return {
      total: list.length,
      source: nvidiaCatalog?.source ?? 'reference',
      configured: Boolean(nvidiaCatalog?.configured),
    };
  }, [nvidiaCatalog]);

  const vendors = useMemo(() => {
    const set = new Set<string>();
    for (const m of models) {
      if (m.vendor) set.add(m.vendor);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [models]);

  // Filter BEFORE letter bucket so A-Z counts reflect current search + filters accurately
  const filteredWithoutLetter = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return models.filter((m) => {
      const k = modelKey(m.provider, m.id);
      if (onlyFavourites && !favSet.has(k)) return false;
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
  }, [
    models,
    searchQuery,
    category,
    vendorFilter,
    onlyFree,
    onlyVision,
    onlyTools,
    onlyReasoning,
    onlyFavourites,
    favSet,
  ]);

  const letterCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const m of filteredWithoutLetter) {
      const bucket = getFirstLetterBucket(m);
      counts[bucket] = (counts[bucket] ?? 0) + 1;
    }
    return counts;
  }, [filteredWithoutLetter]);

  const displayedModels = useMemo(() => {
    const base =
      selectedLetter === 'ALL'
        ? filteredWithoutLetter
        : filteredWithoutLetter.filter((m) => getFirstLetterBucket(m) === selectedLetter);

    const copy = [...base];
    copy.sort((a, b) => {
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
    return copy;
  }, [filteredWithoutLetter, selectedLetter, sortBy]);

  // Letter-wise groups when sorted alphabetically
  const groupedModels = useMemo(() => {
    if (sortBy !== 'alpha') return null;
    const map = new Map<string, ModelMetadata[]>();
    for (const m of displayedModels) {
      const bucket = getFirstLetterBucket(m);
      const arr = map.get(bucket) ?? [];
      arr.push(m);
      map.set(bucket, arr);
    }
    return Array.from(map.entries()).sort(([a], [b]) => {
      if (a === '#') return 1;
      if (b === '#') return -1;
      return a.localeCompare(b);
    });
  }, [displayedModels, sortBy]);

  if (!open) return null;

  const chooseProvider = (provider: AIProviderId) => {
    setSelectedProvider(provider);
    setSelectedLetter('ALL');
    setCategory('all');
    setVendorFilter('all');
    setSearchDraft('');
    setSearchQuery('');
    setOnlyFree(false);
    setOnlyVision(false);
    setOnlyTools(false);
    setOnlyReasoning(false);
    setOnlyFavourites(false);
    if (
      (provider === 'openrouter' && !openrouterCatalog?.models?.length) ||
      (provider === 'nvidia' && !nvidiaCatalog?.models?.length)
    ) {
      onRefreshCatalog(provider, false);
    }
  };

  const resetAllFilters = () => {
    setSearchDraft('');
    setSearchQuery('');
    setSelectedLetter('ALL');
    setCategory('all');
    setVendorFilter('all');
    setOnlyFree(false);
    setOnlyVision(false);
    setOnlyTools(false);
    setOnlyReasoning(false);
    setOnlyFavourites(false);
    setSortBy('alpha');
  };

  const hasActiveFilters =
    Boolean(searchQuery) ||
    selectedLetter !== 'ALL' ||
    category !== 'all' ||
    vendorFilter !== 'all' ||
    onlyFree ||
    onlyVision ||
    onlyTools ||
    onlyReasoning ||
    onlyFavourites;

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setSearchQuery(searchDraft);
    setSelectedLetter('ALL');
    listContainerRef.current?.scrollTo({ top: 0 });
  };

  const renderModelRow = (model: ModelMetadata) => {
    const k = modelKey(model.provider, model.id);
    const isActive = model.provider === activeProvider && model.id === activeModel;
    const isFav = favSet.has(k);

    return (
      <div
        key={k}
        onClick={() => {
          onSelectModel(model.provider, model.id, model.name);
          onClose();
        }}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            onSelectModel(model.provider, model.id, model.name);
            onClose();
          }
        }}
        className={`flex cursor-pointer items-center justify-between gap-3 rounded-xl border px-3 py-2.5 text-left text-xs transition-colors ${
          isActive
            ? 'border-blue-400/55 bg-blue-500/16 text-white'
            : 'border-slate-500/14 bg-[#080e1c] text-slate-200 hover:border-blue-400/35 hover:bg-[#0d162c]'
        }`}
      >
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="font-medium text-slate-100">{model.name}</span>
            {model.pricing?.isFree && (
              <span className="rounded border border-emerald-500/35 bg-emerald-950/50 px-1.5 py-0 text-[9.5px] font-medium text-emerald-200">
                Free
              </span>
            )}
            {model.capabilities.reasoning && (
              <span className="rounded border border-violet-500/30 bg-violet-950/40 px-1.5 py-0 text-[9.5px] text-violet-200">
                Reason
              </span>
            )}
            {model.capabilities.vision && (
              <span className="rounded border border-sky-500/30 bg-sky-950/40 px-1.5 py-0 text-[9.5px] text-sky-200">
                Vision
              </span>
            )}
            {model.capabilities.toolCalling && (
              <span className="rounded border border-slate-500/30 bg-slate-800/60 px-1.5 py-0 text-[9.5px] text-slate-300">
                Tools
              </span>
            )}
            {model.capabilities.jsonMode && (
              <span className="rounded border border-slate-500/25 bg-slate-900/60 px-1.5 py-0 text-[9.5px] text-slate-400">
                JSON
              </span>
            )}
            {isActive && (
              <span className="inline-flex items-center gap-0.5 rounded border border-blue-400/45 bg-blue-500/20 px-1.5 py-0 text-[9.5px] text-blue-100">
                <Check className="h-2.5 w-2.5" />
                Active
              </span>
            )}
          </div>
          <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 font-mono-tabular text-[10.5px] text-slate-400">
            <span className="truncate max-w-[340px]">{model.id}</span>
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
          className="flex shrink-0 items-center gap-1.5"
          onClick={(e) => e.stopPropagation()}
        >
          <button
            type="button"
            onClick={() => onToggleFavourite(k)}
            title={isFav ? 'Remove from favourites' : 'Add to favourites'}
            aria-label={isFav ? `Unfavourite ${model.name}` : `Favourite ${model.name}`}
            className="flex h-7 w-7 items-center justify-center rounded-lg border border-slate-500/18 bg-[#050811] text-slate-400 hover:text-amber-300"
          >
            <Star className={`h-3.5 w-3.5 ${isFav ? 'fill-amber-300 text-amber-300' : ''}`} />
          </button>
          <button
            type="button"
            onClick={() => {
              onSelectModel(model.provider, model.id, model.name);
              onClose();
            }}
            className={`h-7 rounded-lg border px-2.5 text-[11px] font-medium transition-colors ${
              isActive
                ? 'border-blue-400/45 bg-blue-500/25 text-blue-100'
                : 'border-slate-500/25 bg-[#0b1224] text-slate-200 hover:border-blue-400/50 hover:text-white'
            }`}
          >
            {isActive ? 'Selected' : 'Select'}
          </button>
        </div>
      </div>
    );
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Choose AI provider and model"
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-3 sm:p-5"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[min(820px,92vh)] w-[min(1040px,96vw)] flex-col overflow-hidden rounded-2xl border border-slate-500/22 bg-[#060a14] shadow-2xl"
      >
        {/* Top Modal Header */}
        <header className="flex shrink-0 items-center justify-between gap-3 border-b border-slate-500/15 bg-[#04070f] px-5 py-3.5">
          <div className="flex min-w-0 items-center gap-2.5">
            {selectedProvider && (
              <button
                type="button"
                onClick={() => setSelectedProvider(null)}
                aria-label="Back to provider choice"
                className="inline-flex h-8 items-center gap-1 rounded-lg border border-slate-500/20 bg-[#0a1020] px-2.5 text-xs text-slate-300 hover:border-blue-400/40 hover:text-white"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                Providers
              </button>
            )}
            <div className="min-w-0">
              <h2 className="truncate text-sm font-semibold text-white">
                {selectedProvider === null
                  ? 'Which AI provider do you want to use?'
                  : selectedProvider === 'openrouter'
                    ? `OpenRouter Full Catalogue (${displayedModels.length} / ${models.length} models)`
                    : `NVIDIA NIM Models (${displayedModels.length} / ${models.length} models)`}
              </h2>
              <p className="truncate text-[11px] text-slate-400">
                Active:{' '}
                <span className="font-medium text-slate-200">{activeModelName}</span>{' '}
                <span className="font-mono-tabular text-slate-500">
                  ({activeProvider} · {activeModel})
                </span>
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            {selectedProvider && (
              <div className="hidden sm:flex items-center rounded-lg border border-slate-500/20 bg-[#080d1a] p-0.5 text-[11px]">
                <button
                  type="button"
                  onClick={() => chooseProvider('openrouter')}
                  className={`rounded-md px-2.5 py-1 font-medium transition-colors ${
                    selectedProvider === 'openrouter'
                      ? 'bg-blue-600/80 text-white'
                      : 'text-slate-400 hover:text-slate-100'
                  }`}
                >
                  OpenRouter ({openrouterStats.total})
                </button>
                <button
                  type="button"
                  onClick={() => chooseProvider('nvidia')}
                  className={`rounded-md px-2.5 py-1 font-medium transition-colors ${
                    selectedProvider === 'nvidia'
                      ? 'bg-emerald-600/80 text-white'
                      : 'text-slate-400 hover:text-slate-100'
                  }`}
                >
                  NVIDIA ({nvidiaStats.total})
                </button>
              </div>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close AI model picker"
              className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-500/18 text-slate-400 hover:bg-slate-800/70 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </header>

        {/* STEP 1: Ask which provider — OpenRouter or NVIDIA */}
        {selectedProvider === null ? (
          <div className="flex-1 overflow-y-auto vision-scroll p-6 sm:p-8">
            <div className="mx-auto max-w-2xl space-y-6">
              <div className="text-center space-y-1.5">
                <p className="text-xs text-slate-400">
                  Pick a provider below to browse, search, filter A–Z, and choose from the full catalogue right on the home screen.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {/* OpenRouter Choice Card */}
                <button
                  type="button"
                  onClick={() => chooseProvider('openrouter')}
                  className="group flex flex-col items-start rounded-2xl border border-slate-500/22 bg-[#0a1020] p-5 text-left transition-all hover:border-blue-400/60 hover:bg-[#0d1630] hover:shadow-[0_0_28px_rgba(37,99,235,0.16)]"
                >
                  <div className="flex w-full items-center justify-between">
                    <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-blue-400/30 bg-blue-500/15 text-blue-300">
                      <Globe className="h-5 w-5" />
                    </div>
                    <span className="rounded-lg border border-blue-400/30 bg-blue-500/12 px-2.5 py-1 font-mono-tabular text-[11px] font-medium text-blue-100">
                      {catalogLoading.openrouter && openrouterStats.total === 0
                        ? 'Loading...'
                        : `${openrouterStats.total} models`}
                    </span>
                  </div>

                  <div className="mt-4 text-lg font-semibold text-white">OpenRouter</div>
                  <p className="mt-1 text-xs leading-relaxed text-slate-400">
                    Browse the entire live marketplace of 400+ models with real pricing, context length, vision, reasoning, and tool-calling filters.
                  </p>

                  <div className="mt-4 flex flex-wrap gap-1.5 text-[10.5px] text-slate-300">
                    <span className="rounded-md border border-emerald-500/30 bg-emerald-950/40 px-2 py-0.5 text-emerald-200">
                      {openrouterStats.free} free
                    </span>
                    <span className="rounded-md border border-sky-500/25 bg-sky-950/35 px-2 py-0.5 text-sky-200">
                      {openrouterStats.vision} vision
                    </span>
                    <span className="rounded-md border border-slate-500/25 bg-slate-900/60 px-2 py-0.5 text-slate-300">
                      {openrouterStats.tools} tool-calling
                    </span>
                  </div>

                  <div className="mt-5 text-xs font-medium text-blue-300 group-hover:text-blue-200">
                    Browse OpenRouter catalogue →
                  </div>
                </button>

                {/* NVIDIA Choice Card */}
                <button
                  type="button"
                  onClick={() => chooseProvider('nvidia')}
                  className="group flex flex-col items-start rounded-2xl border border-slate-500/22 bg-[#0a1020] p-5 text-left transition-all hover:border-emerald-400/55 hover:bg-[#0b1919] hover:shadow-[0_0_28px_rgba(16,185,129,0.14)]"
                >
                  <div className="flex w-full items-center justify-between">
                    <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-emerald-400/30 bg-emerald-500/15 text-emerald-300">
                      <Cpu className="h-5 w-5" />
                    </div>
                    <span className="rounded-lg border border-emerald-400/30 bg-emerald-500/12 px-2.5 py-1 font-mono-tabular text-[11px] font-medium text-emerald-100">
                      {catalogLoading.nvidia && nvidiaStats.total === 0
                        ? 'Loading...'
                        : `${nvidiaStats.total} models`}
                    </span>
                  </div>

                  <div className="mt-4 text-lg font-semibold text-white">NVIDIA NIM</div>
                  <p className="mt-1 text-xs leading-relaxed text-slate-400">
                    Browse NVIDIA-hosted Llama, Nemotron, DeepSeek, Qwen, and Mistral models independently of OpenRouter.
                  </p>

                  <div className="mt-4 flex flex-wrap gap-1.5 text-[10.5px]">
                    {nvidiaStats.source === 'api' ? (
                      <span className="rounded-md border border-emerald-500/30 bg-emerald-950/40 px-2 py-0.5 text-emerald-200">
                        Live API verified
                      </span>
                    ) : (
                      <span className="rounded-md border border-amber-500/30 bg-amber-950/40 px-2 py-0.5 text-amber-200">
                        Reference IDs · add key for live list
                      </span>
                    )}
                  </div>

                  <div className="mt-5 text-xs font-medium text-emerald-300 group-hover:text-emerald-200">
                    Browse NVIDIA catalogue →
                  </div>
                </button>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-500/15 bg-[#04070f] px-4 py-3 text-xs text-slate-400">
                <span>Need to add API keys, compare models, or edit the 5 home shortcuts?</span>
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenAISettings();
                  }}
                  className="font-medium text-blue-300 hover:text-blue-200"
                >
                  Open AI Control Centre
                </button>
              </div>
            </div>
          </div>
        ) : (
          /* STEP 2: Full searchable, A-Z letter-wise, filtered catalog */
          <div className="flex min-h-0 flex-1 flex-col">
            {/* Top Search Bar + Explicit Search Button + Refresh */}
            <div className="shrink-0 space-y-2.5 border-b border-slate-500/15 bg-[#050912] px-4 py-3">
              <form onSubmit={handleSearchSubmit} className="flex items-center gap-2">
                <div className="relative min-w-0 flex-1">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
                  <input
                    ref={searchInputRef}
                    type="text"
                    value={searchDraft}
                    onChange={(e) => {
                      const val = e.target.value;
                      setSearchDraft(val);
                      setSearchQuery(val);
                      if (val) setSelectedLetter('ALL');
                    }}
                    placeholder={`Search all ${models.length} ${selectedProvider === 'openrouter' ? 'OpenRouter' : 'NVIDIA'} models by name, ID, or vendor...`}
                    aria-label="Search AI models"
                    className="h-10 w-full rounded-xl border border-slate-500/24 bg-[#0a1020] pl-9 pr-8 text-xs text-slate-100 placeholder-slate-500 outline-none focus:border-blue-400/55"
                  />
                  {searchDraft && (
                    <button
                      type="button"
                      onClick={() => {
                        setSearchDraft('');
                        setSearchQuery('');
                        searchInputRef.current?.focus();
                      }}
                      aria-label="Clear search"
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-500 hover:text-white"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>

                <button
                  type="submit"
                  className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-xl bg-blue-600 px-4 text-xs font-medium text-white hover:bg-blue-500"
                >
                  <Search className="h-3.5 w-3.5" />
                  Search
                </button>

                <button
                  type="button"
                  onClick={() => onRefreshCatalog(selectedProvider, true)}
                  disabled={isLoading}
                  title="Refresh live catalogue"
                  aria-label="Refresh catalogue"
                  className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-slate-500/20 bg-[#0a1020] text-slate-300 hover:border-blue-400/40 hover:text-white disabled:opacity-40"
                >
                  {isLoading ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <RefreshCw className="h-4 w-4" />
                  )}
                </button>
              </form>

              {currentCatalog?.error && (
                <div className="rounded-lg border border-amber-500/25 bg-amber-950/35 px-3 py-1.5 text-[11px] text-amber-100">
                  {currentCatalog.error}
                </div>
              )}

              {/* Letter-wise A–Z Filter Bar */}
              <div className="flex flex-wrap items-center gap-1" aria-label="Filter models by starting letter">
                <button
                  type="button"
                  onClick={() => {
                    setSelectedLetter('ALL');
                    listContainerRef.current?.scrollTo({ top: 0 });
                  }}
                  className={`h-7 rounded-md border px-2 text-[11px] font-medium transition-colors ${
                    selectedLetter === 'ALL'
                      ? 'border-blue-400/55 bg-blue-500/22 text-white'
                      : 'border-slate-500/18 bg-[#080d1a] text-slate-300 hover:border-slate-400/35'
                  }`}
                >
                  All ({filteredWithoutLetter.length})
                </button>
                {ALPHABET.map((letter) => {
                  const count = letterCounts[letter] ?? 0;
                  const active = selectedLetter === letter;
                  return (
                    <button
                      key={letter}
                      type="button"
                      disabled={count === 0}
                      onClick={() => {
                        setSelectedLetter(letter);
                        listContainerRef.current?.scrollTo({ top: 0 });
                      }}
                      title={`${letter}: ${count} model${count === 1 ? '' : 's'}`}
                      className={`h-7 min-w-[26px] rounded-md border px-1.5 font-mono-tabular text-[11px] transition-colors ${
                        active
                          ? 'border-blue-400/55 bg-blue-500/24 font-semibold text-white'
                          : count === 0
                            ? 'cursor-not-allowed border-slate-500/8 bg-[#04070f] text-slate-700'
                            : 'border-slate-500/16 bg-[#080d1a] text-slate-300 hover:border-blue-400/35 hover:text-white'
                      }`}
                    >
                      {letter}
                    </button>
                  );
                })}
              </div>

              {/* Capability toggles, vendor filter, sort, clear */}
              <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                {[
                  { active: onlyFree, toggle: () => setOnlyFree((v) => !v), label: 'Free only' },
                  { active: onlyVision, toggle: () => setOnlyVision((v) => !v), label: 'Vision' },
                  { active: onlyTools, toggle: () => setOnlyTools((v) => !v), label: 'Tool calling' },
                  { active: onlyReasoning, toggle: () => setOnlyReasoning((v) => !v), label: 'Reasoning' },
                  { active: onlyFavourites, toggle: () => setOnlyFavourites((v) => !v), label: 'Favourites' },
                ].map((chip) => (
                  <button
                    key={chip.label}
                    type="button"
                    onClick={() => {
                      chip.toggle();
                      listContainerRef.current?.scrollTo({ top: 0 });
                    }}
                    className={`h-7 rounded-md border px-2 transition-colors ${
                      chip.active
                        ? 'border-blue-400/45 bg-blue-500/18 text-blue-100'
                        : 'border-slate-500/18 bg-[#080d1a] text-slate-400 hover:text-slate-100'
                    }`}
                  >
                    {chip.label}
                  </button>
                ))}

                <select
                  value={vendorFilter}
                  onChange={(e) => {
                    setVendorFilter(e.target.value);
                    setSelectedLetter('ALL');
                  }}
                  aria-label="Filter by vendor"
                  className="ml-auto h-7 rounded-md border border-slate-500/20 bg-[#080d1a] px-2 text-[11px] text-slate-200 outline-none"
                >
                  <option value="all">All vendors ({vendors.length})</option>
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
                  className="h-7 rounded-md border border-slate-500/20 bg-[#080d1a] px-2 text-[11px] text-slate-200 outline-none"
                >
                  <option value="alpha">Sort: A–Z (Letter-wise)</option>
                  <option value="context_desc">Sort: Context (largest)</option>
                  <option value="price_asc">Sort: Price (lowest)</option>
                  <option value="price_desc">Sort: Price (highest)</option>
                </select>

                {hasActiveFilters && (
                  <button
                    type="button"
                    onClick={resetAllFilters}
                    className="h-7 rounded-md border border-slate-500/20 px-2 text-[11px] text-blue-300 hover:text-blue-200"
                  >
                    Reset filters
                  </button>
                )}
              </div>

              {/* All 16 Category Filters */}
              <div className="flex flex-wrap gap-1">
                <button
                  type="button"
                  onClick={() => {
                    setCategory('all');
                    setSelectedLetter('ALL');
                  }}
                  className={`rounded-md border px-2 py-0.5 text-[10.5px] transition-colors ${
                    category === 'all'
                      ? 'border-blue-400/45 bg-blue-500/18 text-white'
                      : 'border-slate-500/14 bg-[#070b15] text-slate-400 hover:text-slate-200'
                  }`}
                >
                  All categories
                </button>
                {MODEL_CATEGORIES.map((cat) => (
                  <button
                    key={cat.id}
                    type="button"
                    title={cat.description}
                    onClick={() => {
                      setCategory(cat.id);
                      setSelectedLetter('ALL');
                    }}
                    className={`rounded-md border px-2 py-0.5 text-[10.5px] transition-colors ${
                      category === cat.id
                        ? 'border-blue-400/45 bg-blue-500/18 text-white'
                        : 'border-slate-500/14 bg-[#070b15] text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {cat.shortLabel}
                  </button>
                ))}
              </div>
            </div>

            {/* Full Scrollable Model List (no 60-model cap) */}
            <div
              ref={listContainerRef}
              className="vision-scroll min-h-0 flex-1 overflow-y-auto px-4 py-3"
            >
              {isLoading && models.length === 0 ? (
                <div className="flex items-center justify-center gap-2 py-16 text-xs text-slate-400">
                  <Loader2 className="h-4 w-4 animate-spin text-blue-400" />
                  Loading full {selectedProvider === 'openrouter' ? 'OpenRouter' : 'NVIDIA'} catalogue...
                </div>
              ) : displayedModels.length === 0 ? (
                <div className="py-16 text-center space-y-2 text-xs text-slate-400">
                  <p>No models match your search and filters.</p>
                  {hasActiveFilters && (
                    <button
                      type="button"
                      onClick={resetAllFilters}
                      className="rounded-lg border border-blue-400/35 bg-blue-500/15 px-3 py-1.5 text-blue-100 hover:bg-blue-500/25"
                    >
                      Clear all filters
                    </button>
                  )}
                </div>
              ) : groupedModels ? (
                <div className="space-y-4">
                  {groupedModels.map(([letter, items]) => (
                    <section key={letter} className="space-y-1.5">
                      <div className="sticky top-0 z-10 flex items-center justify-between rounded-lg border border-slate-500/15 bg-[#04070f]/95 px-2.5 py-1 text-[11px] font-semibold text-blue-300 backdrop-blur-sm">
                        <span>{letter === '#' ? '0–9 & Symbols' : letter}</span>
                        <span className="font-mono-tabular font-normal text-slate-500">
                          {items.length} model{items.length === 1 ? '' : 's'}
                        </span>
                      </div>
                      <div className="space-y-1.5">{items.map(renderModelRow)}</div>
                    </section>
                  ))}
                </div>
              ) : (
                <div className="space-y-1.5">{displayedModels.map(renderModelRow)}</div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

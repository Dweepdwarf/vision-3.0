import { useMemo, useState } from 'react';
import {
  CheckCircle2,
  KeyRound,
  Loader2,
  RefreshCw,
  Trash2,
  AlertCircle,
} from 'lucide-react';
import type {
  AIControlSection,
  AIProviderId,
  AIUsageEntry,
  ModelCatalogResponse,
  ModelMetadata,
  ProviderSecretMeta,
  SecretProviderId,
  VisionSettings,
} from '../../types/vision';
import { modelKey } from '../../utils/defaults';
import { formatContextWindow, formatPricePerMillion } from '../../utils/modelCatalog';
import { ModelExplorer } from './ModelExplorer';
import { ShortcutsEditor } from './ShortcutsEditor';
import { ModelComparison } from './ModelComparison';
import { UsageDashboard } from './UsageDashboard';

interface AIControlCentreProps {
  settings: VisionSettings;
  onUpdateSettings: (updater: (prev: VisionSettings) => VisionSettings) => void;
  secrets: ProviderSecretMeta[];
  onSaveSecret: (provider: SecretProviderId, value: string) => Promise<{ ok: boolean; error?: string }>;
  onRemoveSecret: (provider: SecretProviderId) => Promise<{ ok: boolean; error?: string }>;
  onTestSecret: (
    provider: SecretProviderId,
  ) => Promise<{ ok: boolean; error?: string | null; detail?: Record<string, unknown> }>;
  openrouterCatalog: ModelCatalogResponse | null;
  nvidiaCatalog: ModelCatalogResponse | null;
  catalogLoading: Record<AIProviderId, boolean>;
  onRefreshCatalog: (provider: AIProviderId, force?: boolean) => void;
  usageEntries: AIUsageEntry[];
  onClearUsage: () => void;
  neonConnected: boolean;
}

const SECTIONS: Array<{ id: AIControlSection; label: string }> = [
  { id: 'providers', label: 'AI Providers' },
  { id: 'primary', label: 'Primary AI' },
  { id: 'openrouter', label: 'OpenRouter Library' },
  { id: 'nvidia', label: 'NVIDIA Models' },
  { id: 'shortcuts', label: 'Home Shortcuts (5)' },
  { id: 'compare', label: 'Compare' },
  { id: 'favourites', label: 'Favourites' },
  { id: 'fallback', label: 'Fallback' },
  { id: 'usage', label: 'Usage & Costs' },
  { id: 'parameters', label: 'Parameters' },
];

export function AIControlCentre({
  settings,
  onUpdateSettings,
  secrets,
  onSaveSecret,
  onRemoveSecret,
  onTestSecret,
  openrouterCatalog,
  nvidiaCatalog,
  catalogLoading,
  onRefreshCatalog,
  usageEntries,
  onClearUsage,
  neonConnected,
}: AIControlCentreProps) {
  const [section, setSection] = useState<AIControlSection>('providers');
  const [keyDrafts, setKeyDrafts] = useState<Record<AIProviderId, string>>({ openrouter: '', nvidia: '' });
  const [providerMsg, setProviderMsg] = useState<Record<AIProviderId, string | null>>({
    openrouter: null,
    nvidia: null,
  });
  const [providerBusy, setProviderBusy] = useState<Record<AIProviderId, boolean>>({
    openrouter: false,
    nvidia: false,
  });

  const openrouterModels = openrouterCatalog?.models ?? [];
  const nvidiaModels = nvidiaCatalog?.models ?? [];
  const allModels = useMemo(
    () => [...openrouterModels, ...nvidiaModels],
    [openrouterModels, nvidiaModels],
  );

  const primaryKey = modelKey(settings.ai.primary.provider, settings.ai.primary.modelId);
  const primaryModelMeta = useMemo(
    () => allModels.find((m) => modelKey(m.provider, m.id) === primaryKey) ?? null,
    [allModels, primaryKey],
  );

  const shortcutNames = useMemo(
    () =>
      [...settings.ai.shortcuts]
        .sort((a, b) => a.slotIndex - b.slotIndex)
        .map((s) => s.displayName),
    [settings.ai.shortcuts],
  );

  const setPrimaryModel = (model: ModelMetadata) => {
    const now = new Date().toISOString();
    onUpdateSettings((p) => ({
      ...p,
      ai: {
        ...p.ai,
        defaultProvider: model.provider,
        primary: {
          provider: model.provider,
          modelId: model.id,
          modelName: model.name,
          selectedAt: now,
        },
        openrouter:
          model.provider === 'openrouter' ? { ...p.ai.openrouter, model: model.id } : p.ai.openrouter,
        nvidia:
          model.provider === 'nvidia' ? { ...p.ai.nvidia, model: model.id } : p.ai.nvidia,
      },
    }));
  };

  const assignShortcut = (slotIndex: number, model: ModelMetadata) => {
    onUpdateSettings((p) => ({
      ...p,
      ai: {
        ...p.ai,
        shortcuts: p.ai.shortcuts.map((s) =>
          s.slotIndex === slotIndex
            ? {
                ...s,
                provider: model.provider,
                modelId: model.id,
                modelName: model.name,
              }
            : s,
        ),
      },
    }));
  };

  const toggleFavourite = (key: string) => {
    onUpdateSettings((p) => {
      const exists = p.ai.favourites.includes(key);
      return {
        ...p,
        ai: {
          ...p.ai,
          favourites: exists
            ? p.ai.favourites.filter((k) => k !== key)
            : [...p.ai.favourites, key],
        },
      };
    });
  };

  const toggleCompare = (key: string) => {
    onUpdateSettings((p) => {
      const exists = p.ai.comparisonIds.includes(key);
      if (exists) {
        return {
          ...p,
          ai: { ...p.ai, comparisonIds: p.ai.comparisonIds.filter((k) => k !== key) },
        };
      }
      const next = [...p.ai.comparisonIds, key].slice(-4);
      return { ...p, ai: { ...p.ai, comparisonIds: next } };
    });
  };

  const updateNote = (key: string, note: string) => {
    onUpdateSettings((p) => ({
      ...p,
      ai: {
        ...p.ai,
        notes: { ...p.ai.notes, [key]: note },
      },
    }));
  };

  const handleSaveKey = async (provider: AIProviderId) => {
    const val = keyDrafts[provider].trim();
    if (!val) return;
    setProviderBusy((b) => ({ ...b, [provider]: true }));
    setProviderMsg((m) => ({ ...m, [provider]: null }));
    const res = await onSaveSecret(provider, val);
    setProviderBusy((b) => ({ ...b, [provider]: false }));
    if (res.ok) {
      setKeyDrafts((d) => ({ ...d, [provider]: '' }));
      setProviderMsg((m) => ({ ...m, [provider]: 'API key saved to encrypted vault. Click Test connection to verify.' }));
      onRefreshCatalog(provider, true);
    } else {
      setProviderMsg((m) => ({ ...m, [provider]: res.error ?? 'Failed to save API key.' }));
    }
  };

  const handleRemoveKey = async (provider: AIProviderId) => {
    setProviderBusy((b) => ({ ...b, [provider]: true }));
    const res = await onRemoveSecret(provider);
    setProviderBusy((b) => ({ ...b, [provider]: false }));
    setProviderMsg((m) => ({ ...m, [provider]: res.ok ? 'API key removed.' : res.error ?? 'Remove failed.' }));
    if (res.ok) onRefreshCatalog(provider, true);
  };

  const handleTestKey = async (provider: AIProviderId) => {
    setProviderBusy((b) => ({ ...b, [provider]: true }));
    setProviderMsg((m) => ({ ...m, [provider]: 'Testing live connection...' }));
    const res = await onTestSecret(provider);
    setProviderBusy((b) => ({ ...b, [provider]: false }));
    if (res.ok) {
      const count = typeof res.detail?.modelCount === 'number' ? ` (${res.detail.modelCount} models)` : '';
      setProviderMsg((m) => ({ ...m, [provider]: `Connection verified${count}.` }));
      onRefreshCatalog(provider, true);
    } else {
      setProviderMsg((m) => ({ ...m, [provider]: res.error ?? 'Verification failed.' }));
    }
  };

  const renderProviderCard = (provider: AIProviderId) => {
    const meta = secrets.find((s) => s.provider === provider);
    const catalog = provider === 'openrouter' ? openrouterCatalog : nvidiaCatalog;
    const isLoading = catalogLoading[provider];
    const isBusy = providerBusy[provider];
    const msg = providerMsg[provider];
    const label = provider === 'openrouter' ? 'OpenRouter' : 'NVIDIA NIM';

    return (
      <div key={provider} className="rounded-xl border border-slate-500/18 bg-[#0a1020] p-4 space-y-3 text-xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="flex items-center gap-2">
              <span className="text-sm font-semibold text-slate-100">{label}</span>
              <span
                className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[10px] ${
                  meta?.configured
                    ? 'border-blue-400/35 bg-blue-500/15 text-blue-100'
                    : 'border-slate-500/25 bg-slate-800/40 text-slate-400'
                }`}
              >
                <KeyRound className="h-2.5 w-2.5" />
                {meta?.configured ? 'Key saved' : 'Key missing'}
              </span>
              <span
                className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[10px] ${
                  meta?.status === 'verified'
                    ? 'border-emerald-500/35 bg-emerald-950/50 text-emerald-200'
                    : meta?.status === 'failed'
                      ? 'border-red-500/35 bg-red-950/50 text-red-200'
                      : 'border-slate-500/20 bg-slate-900/40 text-slate-400'
                }`}
              >
                {meta?.status === 'verified' ? (
                  <CheckCircle2 className="h-2.5 w-2.5" />
                ) : meta?.status === 'failed' ? (
                  <AlertCircle className="h-2.5 w-2.5" />
                ) : null}
                {meta?.status === 'verified'
                  ? 'Connection verified'
                  : meta?.status === 'failed'
                    ? 'Verification failed'
                    : 'Not verified'}
              </span>
            </div>
            <div className="mt-1 text-[11px] text-slate-400">
              {meta?.configured ? (
                <>
                  Stored key: <span className="font-mono-tabular text-slate-300">{meta.maskedValue}</span>
                  <span className="mx-1.5 text-slate-600">·</span>
                  Source: {meta.source}
                </>
              ) : (
                'No API key configured. Keys are stored strictly server-side in the encrypted vault.'
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={() => onRefreshCatalog(provider, true)}
            disabled={isLoading}
            className="inline-flex h-8 items-center gap-1 rounded-lg border border-slate-500/20 px-2.5 text-[11px] text-slate-300 hover:text-white disabled:opacity-40"
          >
            {isLoading ? <Loader2 className="h-3 w-3 animate-spin" /> : <RefreshCw className="h-3 w-3" />}
            Refresh catalogue
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            type="password"
            value={keyDrafts[provider]}
            onChange={(e) => setKeyDrafts((d) => ({ ...d, [provider]: e.target.value }))}
            placeholder={meta?.configured ? 'Enter new key to replace...' : `Paste ${label} API key...`}
            aria-label={`${label} API key`}
            className="h-9 min-w-[200px] flex-1 rounded-lg border border-slate-500/20 bg-[#050811] px-3 font-mono-tabular text-xs text-slate-100 placeholder-slate-500 outline-none focus:border-blue-400/50"
          />
          <button
            type="button"
            disabled={isBusy || !keyDrafts[provider].trim()}
            onClick={() => handleSaveKey(provider)}
            className="h-9 rounded-lg bg-blue-600 px-3 text-xs font-medium text-white hover:bg-blue-500 disabled:opacity-40"
          >
            {meta?.configured ? 'Replace' : 'Save key'}
          </button>
          <button
            type="button"
            disabled={isBusy || !meta?.configured}
            onClick={() => handleTestKey(provider)}
            className="h-9 rounded-lg border border-slate-500/22 bg-[#0b1120] px-3 text-xs text-slate-200 hover:border-blue-400/40 disabled:opacity-40"
          >
            Test connection
          </button>
          {meta?.configured && meta.source === 'vault' && (
            <button
              type="button"
              disabled={isBusy}
              onClick={() => handleRemoveKey(provider)}
              aria-label={`Remove ${label} API key`}
              className="flex h-9 w-9 items-center justify-center rounded-lg border border-red-500/25 bg-red-950/30 text-red-200 hover:bg-red-950/60"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        {provider === 'nvidia' && (
          <label className="block space-y-1">
            <span className="text-[11px] text-slate-400">NVIDIA API Base URL</span>
            <input
              type="text"
              value={settings.ai.nvidia.baseUrl}
              onChange={(e) =>
                onUpdateSettings((p) => ({
                  ...p,
                  ai: { ...p.ai, nvidia: { ...p.ai.nvidia, baseUrl: e.target.value } },
                }))
              }
              className="h-8 w-full rounded-lg border border-slate-500/20 bg-[#050811] px-2.5 font-mono-tabular text-[11px] text-slate-100 outline-none focus:border-blue-400/50"
            />
          </label>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400">
          <span>
            Catalogue:{' '}
            <span className="font-mono-tabular text-slate-200">
              {catalog?.totalCount ?? 0} models
            </span>{' '}
            {catalog?.source === 'reference' ? '(reference IDs until key verified)' : '(live API)'}
          </span>
          {catalog?.fetchedAt && (
            <span>Fetched {new Date(catalog.fetchedAt).toLocaleTimeString()}</span>
          )}
        </div>

        {msg && <div className="text-[11px] text-blue-200">{msg}</div>}
        {meta?.lastError && !msg && (
          <div className="text-[11px] text-red-300">{meta.lastError}</div>
        )}
      </div>
    );
  };

  const paramsSupported =
    primaryModelMeta?.supportedParameters && primaryModelMeta.supportedParameters.length > 0
      ? new Set(primaryModelMeta.supportedParameters.map((s) => s.toLowerCase()))
      : null;
  const supportsParam = (name: string) => (paramsSupported ? paramsSupported.has(name) : true);

  return (
    <div className="space-y-4">
      <div>
        <h3 className="text-base font-semibold text-slate-100">AI Control Centre</h3>
        <p className="mt-1 text-xs text-slate-400">
          Manage OpenRouter and NVIDIA providers, explore the live model catalogue, configure your Primary AI and five home shortcuts, and monitor usage.
        </p>
      </div>

      {/* Horizontal sub-section bar */}
      <div className="flex flex-wrap gap-1.5 border-b border-slate-500/15 pb-3">
        {SECTIONS.map((s) => {
          const active = section === s.id;
          return (
            <button
              key={s.id}
              type="button"
              onClick={() => setSection(s.id)}
              className={`rounded-lg border px-2.5 py-1.5 text-[11.5px] font-medium transition-colors whitespace-nowrap ${
                active
                  ? 'border-blue-400/45 bg-blue-500/18 text-blue-100'
                  : 'border-slate-500/14 bg-[#060a14] text-slate-400 hover:border-slate-400/30 hover:text-slate-200'
              }`}
            >
              {s.label}
              {s.id === 'compare' && settings.ai.comparisonIds.length > 0
                ? ` (${settings.ai.comparisonIds.length})`
                : s.id === 'favourites' && settings.ai.favourites.length > 0
                  ? ` (${settings.ai.favourites.length})`
                  : ''}
            </button>
          );
        })}
      </div>

      {section === 'providers' && (
        <div className="space-y-4">
          {renderProviderCard('openrouter')}
          {renderProviderCard('nvidia')}
        </div>
      )}

      {section === 'primary' && (
        <div className="space-y-4 max-w-2xl">
          <div className="rounded-xl border border-blue-400/30 bg-[#080f1f] p-4 space-y-2 text-xs">
            <div className="text-[11px] uppercase tracking-wider text-blue-300 font-medium">
              Current Primary AI
            </div>
            <div className="text-lg font-semibold text-white">
              {settings.ai.primary.modelName || settings.ai.primary.modelId}
            </div>
            <div className="font-mono-tabular text-[11.5px] text-slate-300">
              {settings.ai.primary.provider.toUpperCase()} · {settings.ai.primary.modelId}
            </div>
            {primaryModelMeta && (
              <div className="pt-1 flex flex-wrap gap-3 text-[11px] text-slate-400">
                <span>Context: {formatContextWindow(primaryModelMeta.contextLength)}</span>
                <span>
                  Input: {formatPricePerMillion(primaryModelMeta.pricing?.promptPerMillion, primaryModelMeta.pricing?.isFree)}
                </span>
                <span>
                  Output: {formatPricePerMillion(primaryModelMeta.pricing?.completionPerMillion, primaryModelMeta.pricing?.isFree)}
                </span>
              </div>
            )}
            <div className="text-[10.5px] text-slate-500">
              Selected {new Date(settings.ai.primary.selectedAt).toLocaleString()} · New conversations start with this model.
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <label className="space-y-1.5">
              <span className="text-slate-300">Primary provider</span>
              <select
                value={settings.ai.primary.provider}
                onChange={(e) => {
                  const nextP = e.target.value as AIProviderId;
                  const list = nextP === 'openrouter' ? openrouterModels : nvidiaModels;
                  const fallbackId = nextP === 'openrouter' ? settings.ai.openrouter.model : settings.ai.nvidia.model;
                  const found = list.find((m) => m.id === fallbackId) ?? list[0];
                  if (found) {
                    setPrimaryModel(found);
                  } else {
                    onUpdateSettings((p) => ({
                      ...p,
                      ai: {
                        ...p.ai,
                        defaultProvider: nextP,
                        primary: {
                          provider: nextP,
                          modelId: fallbackId,
                          modelName: fallbackId,
                          selectedAt: new Date().toISOString(),
                        },
                      },
                    }));
                  }
                }}
                className="h-9 w-full rounded-lg border border-slate-500/20 bg-[#050811] px-3 text-slate-100 outline-none"
              >
                <option value="openrouter">OpenRouter</option>
                <option value="nvidia">NVIDIA NIM</option>
              </select>
            </label>

            <label className="space-y-1.5">
              <span className="text-slate-300">Primary model</span>
              <select
                value={settings.ai.primary.modelId}
                onChange={(e) => {
                  const id = e.target.value;
                  const list = settings.ai.primary.provider === 'openrouter' ? openrouterModels : nvidiaModels;
                  const found = list.find((m) => m.id === id);
                  if (found) setPrimaryModel(found);
                }}
                className="h-9 w-full rounded-lg border border-slate-500/20 bg-[#050811] px-2.5 font-mono-tabular text-[11px] text-slate-100 outline-none"
              >
                {!(settings.ai.primary.provider === 'openrouter' ? openrouterModels : nvidiaModels).some(
                  (m) => m.id === settings.ai.primary.modelId,
                ) && (
                  <option value={settings.ai.primary.modelId}>{settings.ai.primary.modelId}</option>
                )}
                {(settings.ai.primary.provider === 'openrouter' ? openrouterModels : nvidiaModels).map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name} ({m.id})
                  </option>
                ))}
              </select>
            </label>
          </div>

          <p className="text-[11px] text-slate-500">
            Tip: Use the <button type="button" onClick={() => setSection('openrouter')} className="text-blue-400 hover:underline">OpenRouter Library</button> or{' '}
            <button type="button" onClick={() => setSection('nvidia')} className="text-blue-400 hover:underline">NVIDIA Models</button> tab to browse, filter, compare, and pick from the full catalogue.
          </p>
        </div>
      )}

      {section === 'openrouter' && (
        <ModelExplorer
          provider="openrouter"
          catalog={openrouterCatalog}
          loading={catalogLoading.openrouter}
          onRefresh={() => onRefreshCatalog('openrouter', true)}
          primaryKey={primaryKey}
          favourites={settings.ai.favourites}
          comparisonIds={settings.ai.comparisonIds}
          notes={settings.ai.notes}
          onSetPrimary={setPrimaryModel}
          onAssignShortcut={assignShortcut}
          onToggleFavourite={toggleFavourite}
          onToggleCompare={toggleCompare}
          onUpdateNote={updateNote}
          shortcutNames={shortcutNames}
        />
      )}

      {section === 'nvidia' && (
        <ModelExplorer
          provider="nvidia"
          catalog={nvidiaCatalog}
          loading={catalogLoading.nvidia}
          onRefresh={() => onRefreshCatalog('nvidia', true)}
          primaryKey={primaryKey}
          favourites={settings.ai.favourites}
          comparisonIds={settings.ai.comparisonIds}
          notes={settings.ai.notes}
          onSetPrimary={setPrimaryModel}
          onAssignShortcut={assignShortcut}
          onToggleFavourite={toggleFavourite}
          onToggleCompare={toggleCompare}
          onUpdateNote={updateNote}
          shortcutNames={shortcutNames}
        />
      )}

      {section === 'shortcuts' && (
        <ShortcutsEditor
          shortcuts={settings.ai.shortcuts}
          openrouterModels={openrouterModels}
          nvidiaModels={nvidiaModels}
          onChange={(next) =>
            onUpdateSettings((p) => ({ ...p, ai: { ...p.ai, shortcuts: next } }))
          }
        />
      )}

      {section === 'compare' && (
        <ModelComparison
          comparisonIds={settings.ai.comparisonIds}
          allModels={allModels}
          notes={settings.ai.notes}
          onRemove={toggleCompare}
          onClearAll={() =>
            onUpdateSettings((p) => ({ ...p, ai: { ...p.ai, comparisonIds: [] } }))
          }
          onSetPrimary={setPrimaryModel}
        />
      )}

      {section === 'favourites' && (
        <div className="space-y-4">
          {settings.ai.recents.length > 0 && (
            <div className="rounded-xl border border-slate-500/15 bg-[#0a1020] p-3.5 space-y-2 text-xs">
              <div className="font-medium text-slate-200">Recently used</div>
              <div className="flex flex-wrap gap-1.5">
                {settings.ai.recents.slice(0, 8).map((r) => (
                  <button
                    key={`${r.provider}::${r.modelId}`}
                    type="button"
                    onClick={() => {
                      const found = allModels.find((m) => m.provider === r.provider && m.id === r.modelId);
                      if (found) {
                        setPrimaryModel(found);
                      } else {
                        onUpdateSettings((p) => ({
                          ...p,
                          ai: {
                            ...p.ai,
                            defaultProvider: r.provider,
                            primary: {
                              provider: r.provider,
                              modelId: r.modelId,
                              modelName: r.modelName,
                              selectedAt: new Date().toISOString(),
                            },
                          },
                        }));
                      }
                    }}
                    className="rounded-lg border border-slate-500/20 bg-[#050811] px-2.5 py-1 text-[11px] text-slate-300 hover:border-blue-400/40 hover:text-white"
                  >
                    {r.provider} · {r.modelName}
                  </button>
                ))}
              </div>
            </div>
          )}

          <ModelExplorer
            provider="openrouter"
            catalog={{
              provider: 'openrouter',
              models: allModels,
              fetchedAt: openrouterCatalog?.fetchedAt ?? new Date().toISOString(),
              totalCount: allModels.length,
              source: 'api',
              configured: true,
            }}
            loading={catalogLoading.openrouter || catalogLoading.nvidia}
            onRefresh={() => {
              onRefreshCatalog('openrouter', true);
              onRefreshCatalog('nvidia', true);
            }}
            primaryKey={primaryKey}
            favourites={settings.ai.favourites}
            comparisonIds={settings.ai.comparisonIds}
            notes={settings.ai.notes}
            onSetPrimary={setPrimaryModel}
            onAssignShortcut={assignShortcut}
            onToggleFavourite={toggleFavourite}
            onToggleCompare={toggleCompare}
            onUpdateNote={updateNote}
            shortcutNames={shortcutNames}
            filterFavouritesOnly
          />
        </div>
      )}

      {section === 'fallback' && (
        <div className="space-y-4 max-w-2xl text-xs">
          <p className="text-slate-400">
            By default, VISION never silently switches models. Enable explicit fallback below to automatically retry with your chosen backup models only under the conditions you allow. Any fallback is clearly labeled in the chat thread.
          </p>

          <label className="flex items-center justify-between rounded-xl border border-slate-500/18 bg-[#0a1020] px-4 py-3">
            <span className="font-medium text-slate-100">Enable automatic fallback routing</span>
            <input
              type="checkbox"
              checked={settings.ai.fallback.enabled}
              onChange={(e) =>
                onUpdateSettings((p) => ({
                  ...p,
                  ai: { ...p.ai, fallback: { ...p.ai.fallback, enabled: e.target.checked } },
                }))
              }
              className="h-4 w-4 accent-blue-500"
            />
          </label>

          {(['first', 'second'] as const).map((tier) => {
            const current = settings.ai.fallback[tier];
            const tierLabel = tier === 'first' ? 'First Fallback Model' : 'Second Fallback Model';
            const list = current?.provider === 'nvidia' ? nvidiaModels : openrouterModels;

            return (
              <div key={tier} className="rounded-xl border border-slate-500/15 bg-[#0a1020] p-4 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="font-medium text-slate-200">{tierLabel}</span>
                  {current && (
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateSettings((p) => ({
                          ...p,
                          ai: { ...p.ai, fallback: { ...p.ai.fallback, [tier]: null } },
                        }))
                      }
                      className="text-[11px] text-slate-400 hover:text-red-300"
                    >
                      Clear
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <select
                    value={current?.provider ?? ''}
                    onChange={(e) => {
                      const val = e.target.value as AIProviderId | '';
                      if (!val) {
                        onUpdateSettings((p) => ({
                          ...p,
                          ai: { ...p.ai, fallback: { ...p.ai.fallback, [tier]: null } },
                        }));
                        return;
                      }
                      const targetList = val === 'nvidia' ? nvidiaModels : openrouterModels;
                      const firstModel = targetList[0];
                      onUpdateSettings((p) => ({
                        ...p,
                        ai: {
                          ...p.ai,
                          fallback: {
                            ...p.ai.fallback,
                            [tier]: {
                              provider: val,
                              modelId: firstModel?.id ?? (val === 'nvidia' ? 'meta/llama-3.3-70b-instruct' : 'openai/gpt-4o-mini'),
                              modelName: firstModel?.name ?? (val === 'nvidia' ? 'Llama 3.3 70B Instruct' : 'GPT-4o mini'),
                            },
                          },
                        },
                      }));
                    }}
                    className="h-9 rounded-lg border border-slate-500/20 bg-[#050811] px-2.5 text-slate-100 outline-none"
                  >
                    <option value="">None</option>
                    <option value="openrouter">OpenRouter</option>
                    <option value="nvidia">NVIDIA NIM</option>
                  </select>

                  <select
                    disabled={!current}
                    value={current?.modelId ?? ''}
                    onChange={(e) => {
                      if (!current) return;
                      const id = e.target.value;
                      const found = list.find((m) => m.id === id);
                      onUpdateSettings((p) => ({
                        ...p,
                        ai: {
                          ...p.ai,
                          fallback: {
                            ...p.ai.fallback,
                            [tier]: {
                              ...current,
                              modelId: id,
                              modelName: found?.name ?? id,
                            },
                          },
                        },
                      }));
                    }}
                    className="sm:col-span-2 h-9 rounded-lg border border-slate-500/20 bg-[#050811] px-2.5 font-mono-tabular text-[11px] text-slate-100 outline-none disabled:opacity-40"
                  >
                    {!current ? (
                      <option value="">Select a provider first</option>
                    ) : (
                      <>
                        {!list.some((m) => m.id === current.modelId) && (
                          <option value={current.modelId}>{current.modelName || current.modelId}</option>
                        )}
                        {list.map((m) => (
                          <option key={m.id} value={m.id}>
                            {m.name} ({m.id})
                          </option>
                        ))}
                      </>
                    )}
                  </select>
                </div>
              </div>
            );
          })}

          <div className="rounded-xl border border-slate-500/15 bg-[#0a1020] p-4 space-y-2.5">
            <div className="font-medium text-slate-200">Trigger fallback when</div>
            {[
              { key: 'onUnavailable' as const, label: 'Selected model or provider is unavailable / not configured' },
              { key: 'onRateLimit' as const, label: 'Provider returns a rate limit (HTTP 429)' },
              { key: 'onServerError' as const, label: 'Provider returns a server error (5xx) or times out' },
            ].map((item) => (
              <label key={item.key} className="flex items-center gap-2.5 text-slate-300">
                <input
                  type="checkbox"
                  checked={settings.ai.fallback[item.key]}
                  onChange={(e) =>
                    onUpdateSettings((p) => ({
                      ...p,
                      ai: {
                        ...p.ai,
                        fallback: { ...p.ai.fallback, [item.key]: e.target.checked },
                      },
                    }))
                  }
                  className="h-4 w-4 accent-blue-500"
                />
                {item.label}
              </label>
            ))}
          </div>
        </div>
      )}

      {section === 'usage' && (
        <UsageDashboard
          entries={usageEntries}
          onClear={onClearUsage}
          neonConnected={neonConnected}
        />
      )}

      {section === 'parameters' && (
        <div className="space-y-4 max-w-xl text-xs">
          <p className="text-slate-400">
            Active model:{' '}
            <span className="font-medium text-slate-200">{settings.ai.primary.modelName}</span>{' '}
            <span className="font-mono-tabular text-[10.5px] text-slate-500">
              ({settings.ai.primary.provider} · {settings.ai.primary.modelId})
            </span>
            . Only parameters supported by the active model are sent upstream.
          </p>

          <label className="flex items-center justify-between rounded-xl border border-slate-500/15 bg-[#0a1020] px-4 py-3">
            <div>
              <div className="font-medium text-slate-100">Stream responses</div>
              <div className="text-[11px] text-slate-400">Display tokens live as they arrive via SSE.</div>
            </div>
            <input
              type="checkbox"
              checked={settings.ai.params.stream}
              onChange={(e) =>
                onUpdateSettings((p) => ({
                  ...p,
                  ai: { ...p.ai, params: { ...p.ai.params, stream: e.target.checked } },
                }))
              }
              className="h-4 w-4 accent-blue-500"
            />
          </label>

          {supportsParam('temperature') && (
            <div className="rounded-xl border border-slate-500/15 bg-[#0a1020] p-4 space-y-2">
              <div className="flex justify-between">
                <span className="text-slate-200">Temperature</span>
                <span className="font-mono-tabular text-slate-400">
                  {settings.ai.params.temperature !== undefined
                    ? settings.ai.params.temperature.toFixed(2)
                    : 'Model default'}
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={2}
                step={0.05}
                value={settings.ai.params.temperature ?? 0.65}
                onChange={(e) =>
                  onUpdateSettings((p) => ({
                    ...p,
                    ai: {
                      ...p.ai,
                      params: { ...p.ai.params, temperature: parseFloat(e.target.value) },
                    },
                  }))
                }
                className="vision-slider"
              />
            </div>
          )}

          {supportsParam('top_p') && (
            <div className="rounded-xl border border-slate-500/15 bg-[#0a1020] p-4 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-slate-200">Top-p</span>
                <div className="flex items-center gap-2">
                  <span className="font-mono-tabular text-slate-400">
                    {settings.ai.params.topP !== undefined
                      ? settings.ai.params.topP.toFixed(2)
                      : 'Model default'}
                  </span>
                  {settings.ai.params.topP !== undefined && (
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateSettings((p) => ({
                          ...p,
                          ai: { ...p.ai, params: { ...p.ai.params, topP: undefined } },
                        }))
                      }
                      className="text-[10.5px] text-blue-400 hover:underline"
                    >
                      Reset
                    </button>
                  )}
                </div>
              </div>
              <input
                type="range"
                min={0.05}
                max={1}
                step={0.05}
                value={settings.ai.params.topP ?? 1}
                onChange={(e) =>
                  onUpdateSettings((p) => ({
                    ...p,
                    ai: {
                      ...p.ai,
                      params: { ...p.ai.params, topP: parseFloat(e.target.value) },
                    },
                  }))
                }
                className="vision-slider"
              />
            </div>
          )}

          {(supportsParam('max_tokens') || supportsParam('max_completion_tokens')) && (
            <label className="block rounded-xl border border-slate-500/15 bg-[#0a1020] p-4 space-y-1.5">
              <span className="text-slate-200">Max output tokens</span>
              <input
                type="number"
                min={64}
                max={primaryModelMeta?.maxOutputTokens ?? 65536}
                step={64}
                value={settings.ai.params.maxTokens ?? ''}
                onChange={(e) =>
                  onUpdateSettings((p) => ({
                    ...p,
                    ai: {
                      ...p.ai,
                      params: {
                        ...p.ai.params,
                        maxTokens: e.target.value ? Number(e.target.value) : undefined,
                      },
                    },
                  }))
                }
                placeholder="Model default"
                className="h-9 w-full rounded-lg border border-slate-500/20 bg-[#050811] px-3 font-mono-tabular text-xs text-slate-100 outline-none"
              />
            </label>
          )}

          {(supportsParam('reasoning') || supportsParam('include_reasoning')) && (
            <label className="block rounded-xl border border-slate-500/15 bg-[#0a1020] p-4 space-y-1.5">
              <span className="text-slate-200">Reasoning effort</span>
              <select
                value={settings.ai.params.reasoningEffort ?? ''}
                onChange={(e) =>
                  onUpdateSettings((p) => ({
                    ...p,
                    ai: {
                      ...p.ai,
                      params: {
                        ...p.ai.params,
                        reasoningEffort: (e.target.value || undefined) as
                          | 'low'
                          | 'medium'
                          | 'high'
                          | undefined,
                      },
                    },
                  }))
                }
                className="h-9 w-full rounded-lg border border-slate-500/20 bg-[#050811] px-3 text-slate-100 outline-none"
              >
                <option value="">Model default</option>
                <option value="low">Low</option>
                <option value="medium">Medium</option>
                <option value="high">High</option>
              </select>
            </label>
          )}
        </div>
      )}
    </div>
  );
}

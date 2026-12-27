import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Globe,
  Loader2,
  Play,
  RefreshCw,
  Search,
  Square,
  Star,
  User,
  Volume2,
} from 'lucide-react';
import type { ElevenLabsVoiceEntry, VisionSettings } from '../../types/vision';
import type { VisionAudioEngine } from '../../engine/AudioEngine';

const PREVIEW_SAMPLE_PHRASE = 'Hello. I am VISION. How can I help you today?';

interface VoiceCatalogueTabProps {
  settings: VisionSettings;
  onUpdateSettings: (updater: (prev: VisionSettings) => VisionSettings) => void;
  audioEngine: VisionAudioEngine | null;
}

type CatalogueSource = 'account' | 'shared';

export function VoiceCatalogueTab({
  settings,
  onUpdateSettings,
  audioEngine,
}: VoiceCatalogueTabProps) {
  const [source, setSource] = useState<CatalogueSource>('account');
  const [accountVoices, setAccountVoices] = useState<ElevenLabsVoiceEntry[]>([]);
  const [sharedVoices, setSharedVoices] = useState<ElevenLabsVoiceEntry[]>([]);
  const [loading, setLoading] = useState(false);
  const [configured, setConfigured] = useState<boolean | null>(null);
  const [statusError, setStatusError] = useState<string | null>(null);
  const [fetchedAt, setFetchedAt] = useState<string | null>(null);

  const [search, setSearch] = useState('');
  const [filterLanguage, setFilterLanguage] = useState('');
  const [filterGender, setFilterGender] = useState('');
  const [filterAccent, setFilterAccent] = useState('');
  const [filterCategory, setFilterCategory] = useState('');
  const [favouritesOnly, setFavouritesOnly] = useState(false);

  const [previewingId, setPreviewingId] = useState<string | null>(null);
  const [previewLoadingId, setPreviewLoadingId] = useState<string | null>(null);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const previewAbortRef = useRef<AbortController | null>(null);
  const localAudioRef = useRef<HTMLAudioElement | null>(null);

  const stopPreview = useCallback(() => {
    previewAbortRef.current?.abort();
    previewAbortRef.current = null;
    audioEngine?.stopPreview();
    if (localAudioRef.current) {
      try {
        localAudioRef.current.pause();
        localAudioRef.current.src = '';
      } catch {
        // ignore
      }
      localAudioRef.current = null;
    }
    setPreviewingId(null);
    setPreviewLoadingId(null);
  }, [audioEngine]);

  useEffect(() => {
    return () => {
      stopPreview();
    };
  }, [stopPreview]);

  const loadAccountVoices = useCallback(async () => {
    setLoading(true);
    setStatusError(null);
    try {
      const res = await fetch('/api/voice/voices');
      const json = (await res.json()) as {
        voices?: ElevenLabsVoiceEntry[];
        configured?: boolean;
        fetchedAt?: string;
        error?: string;
      };
      setConfigured(Boolean(json.configured));
      if (json.fetchedAt) setFetchedAt(json.fetchedAt);
      if (json.error) {
        setStatusError(json.error);
        setAccountVoices([]);
      } else {
        setAccountVoices(Array.isArray(json.voices) ? json.voices : []);
      }
    } catch {
      setStatusError('Unable to reach the VISION voice server.');
    } finally {
      setLoading(false);
    }
  }, []);

  const loadSharedVoices = useCallback(async (query?: string) => {
    setLoading(true);
    setStatusError(null);
    try {
      const params = new URLSearchParams();
      if (query?.trim()) params.set('search', query.trim());
      if (filterLanguage) params.set('language', filterLanguage);
      if (filterGender) params.set('gender', filterGender);
      if (filterAccent) params.set('accent', filterAccent);
      if (filterCategory) params.set('category', filterCategory);
      params.set('pageSize', '40');
      const res = await fetch(`/api/voice/shared?${params.toString()}`);
      const json = (await res.json()) as {
        voices?: ElevenLabsVoiceEntry[];
        configured?: boolean;
        fetchedAt?: string;
        error?: string;
      };
      setConfigured(Boolean(json.configured));
      if (json.fetchedAt) setFetchedAt(json.fetchedAt);
      if (json.error) {
        setStatusError(json.error);
        setSharedVoices([]);
      } else {
        setSharedVoices(Array.isArray(json.voices) ? json.voices : []);
      }
    } catch {
      setStatusError('Unable to load shared ElevenLabs voices.');
    } finally {
      setLoading(false);
    }
  }, [filterLanguage, filterGender, filterAccent, filterCategory]);

  useEffect(() => {
    if (source === 'account') {
      void loadAccountVoices();
    } else {
      void loadSharedVoices(search);
    }
    // Intentionally omit `search` so shared library refetches on button/Enter rather than every keystroke
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [source, loadAccountVoices]);

  const activeList = source === 'account' ? accountVoices : sharedVoices;
  const favourites = settings.voice.elevenLabs.favouriteVoiceIds ?? [];

  const filterOptions = useMemo(() => {
    const langs = new Set<string>();
    const genders = new Set<string>();
    const accents = new Set<string>();
    const cats = new Set<string>();
    for (const v of activeList) {
      if (v.language) langs.add(v.language);
      if (v.gender) genders.add(v.gender);
      if (v.accent) accents.add(v.accent);
      if (v.category) cats.add(v.category);
    }
    return {
      languages: Array.from(langs).sort(),
      genders: Array.from(genders).sort(),
      accents: Array.from(accents).sort(),
      categories: Array.from(cats).sort(),
    };
  }, [activeList]);

  const filteredVoices = useMemo(() => {
    const q = search.trim().toLowerCase();
    return activeList.filter((v) => {
      if (favouritesOnly && !favourites.includes(v.voiceId)) return false;
      if (filterLanguage && v.language?.toLowerCase() !== filterLanguage.toLowerCase()) return false;
      if (filterGender && v.gender?.toLowerCase() !== filterGender.toLowerCase()) return false;
      if (filterAccent && v.accent?.toLowerCase() !== filterAccent.toLowerCase()) return false;
      if (filterCategory && v.category?.toLowerCase() !== filterCategory.toLowerCase()) return false;
      if (q) {
        const hay = `${v.name} ${v.voiceId} ${v.description ?? ''} ${v.accent ?? ''} ${v.language ?? ''} ${v.gender ?? ''} ${v.useCase ?? ''} ${v.descriptive ?? ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [activeList, favouritesOnly, favourites, filterLanguage, filterGender, filterAccent, filterCategory, search]);

  const handlePreviewVoice = async (voice: ElevenLabsVoiceEntry) => {
    if (previewingId === voice.voiceId || previewLoadingId === voice.voiceId) {
      stopPreview();
      return;
    }

    stopPreview();
    setPreviewError(null);
    setPreviewLoadingId(voice.voiceId);

    const ac = new AbortController();
    previewAbortRef.current = ac;

    try {
      // Synthesize the canonical VISION phrase with the selected model and tuning when key is configured,
      // falling back to the real ElevenLabs previewUrl only if synthesis fails.
      const res = await fetch('/api/voice/preview', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: ac.signal,
        body: JSON.stringify({
          voiceId: voice.voiceId,
          text: PREVIEW_SAMPLE_PHRASE,
          modelId: settings.voice.elevenLabs.modelId,
          stability: settings.voice.elevenLabs.stability,
          similarityBoost: settings.voice.elevenLabs.similarityBoost,
          style: settings.voice.elevenLabs.style,
          speed: settings.voice.elevenLabs.speed,
          speakerBoost: settings.voice.elevenLabs.speakerBoost,
          outputFormat: settings.voice.elevenLabs.outputFormat,
        }),
      });

      if (ac.signal.aborted) return;

      if (res.ok) {
        const blob = await res.blob();
        if (ac.signal.aborted) return;
        setPreviewLoadingId(null);
        setPreviewingId(voice.voiceId);
        if (audioEngine) {
          await audioEngine.playPreviewFromBlob(blob, voice.voiceId, () => {
            setPreviewingId((cur) => (cur === voice.voiceId ? null : cur));
          });
        } else {
          const url = URL.createObjectURL(blob);
          const el = new Audio(url);
          localAudioRef.current = el;
          el.addEventListener(
            'ended',
            () => {
              URL.revokeObjectURL(url);
              if (localAudioRef.current === el) localAudioRef.current = null;
              setPreviewingId((cur) => (cur === voice.voiceId ? null : cur));
            },
            { once: true },
          );
          await el.play();
        }
        return;
      }

      if (voice.previewUrl && audioEngine) {
        setPreviewLoadingId(null);
        setPreviewingId(voice.voiceId);
        await audioEngine.playPreviewFromUrl(voice.previewUrl, voice.voiceId, () => {
          setPreviewingId((cur) => (cur === voice.voiceId ? null : cur));
        });
        return;
      }

      const json = (await res.json().catch(() => ({}))) as { error?: string };
      setPreviewError(json.error ?? `Unable to preview ${voice.name}.`);
      setPreviewLoadingId(null);
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return;
      if (voice.previewUrl && audioEngine) {
        try {
          setPreviewLoadingId(null);
          setPreviewingId(voice.voiceId);
          await audioEngine.playPreviewFromUrl(voice.previewUrl, voice.voiceId, () => {
            setPreviewingId((cur) => (cur === voice.voiceId ? null : cur));
          });
          return;
        } catch {
          // fall through to honest error
        }
      }
      setPreviewError(err instanceof Error ? err.message : `Preview failed for ${voice.name}.`);
      setPreviewLoadingId(null);
      setPreviewingId(null);
    }
  };

  const handleSelectVoice = (voice: ElevenLabsVoiceEntry) => {
    onUpdateSettings((p) => ({
      ...p,
      voice: {
        ...p.voice,
        elevenLabs: {
          ...p.voice.elevenLabs,
          voiceId: voice.voiceId,
          voiceName: voice.name,
        },
      },
    }));
  };

  const handleToggleFavourite = (voiceId: string) => {
    onUpdateSettings((p) => {
      const cur = p.voice.elevenLabs.favouriteVoiceIds ?? [];
      const next = cur.includes(voiceId) ? cur.filter((id) => id !== voiceId) : [...cur, voiceId];
      return {
        ...p,
        voice: {
          ...p.voice,
          elevenLabs: {
            ...p.voice.elevenLabs,
            favouriteVoiceIds: next,
          },
        },
      };
    });
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex rounded-lg border border-slate-500/20 bg-[#050811] p-0.5 text-xs">
          <button
            type="button"
            onClick={() => setSource('account')}
            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 font-medium transition-colors ${
              source === 'account' ? 'bg-blue-500/22 text-blue-100' : 'text-slate-400 hover:text-slate-100'
            }`}
          >
            <User className="h-3.5 w-3.5" />
            Account Voices
          </button>
          <button
            type="button"
            onClick={() => setSource('shared')}
            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 font-medium transition-colors ${
              source === 'shared' ? 'bg-blue-500/22 text-blue-100' : 'text-slate-400 hover:text-slate-100'
            }`}
          >
            <Globe className="h-3.5 w-3.5" />
            Shared Library
          </button>
        </div>

        <div className="flex items-center gap-2">
          {previewingId && (
            <button
              type="button"
              onClick={stopPreview}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-red-400/35 bg-red-500/15 px-2.5 text-[11px] font-medium text-red-200 hover:bg-red-500/25"
            >
              <Square className="h-2.5 w-2.5 fill-current" />
              Stop Preview
            </button>
          )}
          <button
            type="button"
            disabled={loading}
            onClick={() => (source === 'account' ? loadAccountVoices() : loadSharedVoices(search))}
            className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-500/22 bg-[#0b1120] px-2.5 text-[11px] font-medium text-slate-200 hover:border-blue-400/40 disabled:opacity-50"
          >
            <RefreshCw className={`h-3 w-3 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        </div>
      </div>

      {/* Currently active voice banner */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-blue-400/20 bg-[#070f22] px-3 py-2 text-xs">
        <div className="min-w-0">
          <div className="text-[10px] uppercase tracking-wider text-blue-300/80">Selected Voice</div>
          <div className="mt-0.5 flex flex-wrap items-center gap-2">
            <span className="font-medium text-slate-100">{settings.voice.elevenLabs.voiceName}</span>
            <span className="font-mono-tabular text-[10.5px] text-slate-500">
              {settings.voice.elevenLabs.voiceId}
            </span>
          </div>
        </div>
        {fetchedAt && (
          <span className="text-[10px] text-slate-500">
            Updated {new Date(fetchedAt).toLocaleTimeString()}
          </span>
        )}
      </div>

      {/* Search & filters */}
      <div className="space-y-2 rounded-xl border border-slate-500/14 bg-[#0a1020] p-3">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (source === 'shared') void loadSharedVoices(search);
          }}
          className="flex gap-2"
        >
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search name, voice ID, accent, tone, or use case…"
              className="h-8 w-full rounded-lg border border-slate-500/20 bg-[#050811] pl-8 pr-3 text-xs text-slate-100 placeholder-slate-500 outline-none focus:border-blue-400/50"
            />
          </div>
          {source === 'shared' && (
            <button
              type="submit"
              className="h-8 rounded-lg border border-blue-400/35 bg-blue-500/15 px-3 text-xs font-medium text-blue-200 hover:bg-blue-500/25"
            >
              Search
            </button>
          )}
          <button
            type="button"
            onClick={() => setFavouritesOnly((v) => !v)}
            aria-pressed={favouritesOnly}
            className={`inline-flex h-8 items-center gap-1 rounded-lg border px-2.5 text-xs transition-colors ${
              favouritesOnly
                ? 'border-amber-400/45 bg-amber-500/18 text-amber-200'
                : 'border-slate-500/20 bg-[#050811] text-slate-400 hover:text-slate-100'
            }`}
          >
            <Star className={`h-3 w-3 ${favouritesOnly ? 'fill-current' : ''}`} />
            Favourites
          </button>
        </form>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px]">
          <select
            value={filterLanguage}
            onChange={(e) => setFilterLanguage(e.target.value)}
            aria-label="Filter by language"
            className="h-7 rounded-md border border-slate-500/20 bg-[#050811] px-2 text-slate-200 outline-none"
          >
            <option value="">All languages</option>
            {filterOptions.languages.map((l) => (
              <option key={l} value={l}>
                {l}
              </option>
            ))}
          </select>
          <select
            value={filterGender}
            onChange={(e) => setFilterGender(e.target.value)}
            aria-label="Filter by gender"
            className="h-7 rounded-md border border-slate-500/20 bg-[#050811] px-2 text-slate-200 outline-none"
          >
            <option value="">All genders</option>
            {filterOptions.genders.map((g) => (
              <option key={g} value={g}>
                {g}
              </option>
            ))}
          </select>
          <select
            value={filterAccent}
            onChange={(e) => setFilterAccent(e.target.value)}
            aria-label="Filter by accent"
            className="h-7 rounded-md border border-slate-500/20 bg-[#050811] px-2 text-slate-200 outline-none"
          >
            <option value="">All accents</option>
            {filterOptions.accents.map((a) => (
              <option key={a} value={a}>
                {a}
              </option>
            ))}
          </select>
          <select
            value={filterCategory}
            onChange={(e) => setFilterCategory(e.target.value)}
            aria-label="Filter by category"
            className="h-7 rounded-md border border-slate-500/20 bg-[#050811] px-2 text-slate-200 outline-none"
          >
            <option value="">All categories</option>
            {filterOptions.categories.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </div>
      </div>

      {previewError && (
        <div className="rounded-lg border border-red-400/30 bg-red-950/35 px-3 py-2 text-xs text-red-200">
          {previewError}
        </div>
      )}

      {loading ? (
        <div className="flex items-center justify-center gap-2 rounded-xl border border-slate-500/14 bg-[#0a1020] py-10 text-xs text-slate-400">
          <Loader2 className="h-4 w-4 animate-spin text-blue-400" />
          Fetching live voices from ElevenLabs…
        </div>
      ) : statusError ? (
        <div className="space-y-2 rounded-xl border border-amber-500/25 bg-amber-950/20 p-4 text-xs">
          <div className="font-medium text-amber-200">
            {configured === false ? 'ElevenLabs API key required' : 'Could not load voice catalogue'}
          </div>
          <p className="leading-relaxed text-slate-300">{statusError}</p>
          <p className="text-[11px] text-slate-400">
            No placeholder or fake voices are shown. Add your real ElevenLabs key under{' '}
            <span className="text-slate-200 font-medium">Settings → Secrets</span> and click Refresh.
          </p>
        </div>
      ) : filteredVoices.length === 0 ? (
        <div className="rounded-xl border border-slate-500/14 bg-[#0a1020] px-4 py-8 text-center text-xs text-slate-400">
          {activeList.length === 0
            ? 'No voices returned by ElevenLabs for this library.'
            : 'No voices match your current search or filter criteria.'}
        </div>
      ) : (
        <div className="space-y-2 max-h-[380px] overflow-y-auto pr-1 vision-scroll">
          {filteredVoices.map((voice) => {
            const selected = settings.voice.elevenLabs.voiceId === voice.voiceId;
            const fav = favourites.includes(voice.voiceId);
            const isPreviewing = previewingId === voice.voiceId;
            const isLoadingPreview = previewLoadingId === voice.voiceId;
            const traits = [
              voice.language,
              voice.accent,
              voice.gender,
              voice.age,
              voice.descriptive,
              voice.useCase,
            ].filter(Boolean);

            return (
              <div
                key={`${voice.source}-${voice.voiceId}`}
                className={`rounded-xl border p-3 transition-colors ${
                  selected
                    ? 'border-blue-400/45 bg-blue-500/10'
                    : 'border-slate-500/14 bg-[#0a1020] hover:border-slate-400/30'
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs font-semibold text-slate-100">{voice.name}</span>
                      {voice.category && (
                        <span className="rounded bg-slate-800/90 px-1.5 py-0.5 text-[10px] capitalize text-slate-300">
                          {voice.category}
                        </span>
                      )}
                      {voice.previewUrl && (
                        <span className="inline-flex items-center gap-1 rounded bg-emerald-950/50 px-1.5 py-0.5 text-[10px] text-emerald-300">
                          <Volume2 className="h-2.5 w-2.5" />
                          Preview
                        </span>
                      )}
                    </div>
                    <div className="font-mono-tabular text-[10px] text-slate-500">
                      ID: {voice.voiceId}
                    </div>
                    {voice.description && (
                      <p className="text-[11px] leading-snug text-slate-400 line-clamp-2">
                        {voice.description}
                      </p>
                    )}
                    {traits.length > 0 && (
                      <div className="flex flex-wrap gap-1.5 pt-0.5">
                        {traits.map((t, idx) => (
                          <span
                            key={`${voice.voiceId}-t-${idx}`}
                            className="rounded border border-slate-500/18 bg-[#060b16] px-1.5 py-0.5 text-[10px] text-slate-300 capitalize"
                          >
                            {t}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="flex shrink-0 items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => handleToggleFavourite(voice.voiceId)}
                      aria-label={fav ? `Remove ${voice.name} from favourites` : `Add ${voice.name} to favourites`}
                      className={`inline-flex h-7 w-7 items-center justify-center rounded-md border transition-colors ${
                        fav
                          ? 'border-amber-400/45 bg-amber-500/18 text-amber-300'
                          : 'border-slate-500/20 bg-[#060b16] text-slate-500 hover:text-amber-200'
                      }`}
                    >
                      <Star className={`h-3.5 w-3.5 ${fav ? 'fill-current' : ''}`} />
                    </button>

                    <button
                      type="button"
                      onClick={() => void handlePreviewVoice(voice)}
                      className={`inline-flex h-7 items-center gap-1 rounded-md border px-2 text-[11px] font-medium transition-colors ${
                        isPreviewing
                          ? 'border-red-400/40 bg-red-500/15 text-red-200 hover:bg-red-500/25'
                          : 'border-slate-500/22 bg-[#060b16] text-slate-200 hover:border-blue-400/40'
                      }`}
                    >
                      {isLoadingPreview ? (
                        <Loader2 className="h-3 w-3 animate-spin" />
                      ) : isPreviewing ? (
                        <Square className="h-2.5 w-2.5 fill-current" />
                      ) : (
                        <Play className="h-2.5 w-2.5 fill-current" />
                      )}
                      {isPreviewing ? 'Stop' : 'Preview'}
                    </button>

                    <button
                      type="button"
                      onClick={() => handleSelectVoice(voice)}
                      className={`inline-flex h-7 items-center gap-1 rounded-md border px-2.5 text-[11px] font-medium transition-colors ${
                        selected
                          ? 'border-blue-400/50 bg-blue-500/25 text-blue-100'
                          : 'border-blue-400/30 bg-blue-500/12 text-blue-200 hover:bg-blue-500/22'
                      }`}
                    >
                      {selected && <Check className="h-3 w-3" />}
                      {selected ? 'Active' : 'Select'}
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

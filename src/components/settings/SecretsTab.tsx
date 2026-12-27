import { useState } from 'react';
import {
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  ShieldCheck,
  Trash2,
  XCircle,
} from 'lucide-react';
import type {
  ConnectionStatus,
  ProviderSecretMeta,
  SecretProviderId,
} from '../../types/vision';

interface SecretsTabProps {
  secrets: ProviderSecretMeta[];
  nvidiaBaseUrl: string;
  onSaveSecret: (provider: SecretProviderId, value: string) => Promise<{ ok: boolean; error?: string }>;
  onRemoveSecret: (provider: SecretProviderId) => Promise<{ ok: boolean; error?: string }>;
  onTestSecret: (
    provider: SecretProviderId,
  ) => Promise<{ ok: boolean; error?: string | null; detail?: Record<string, unknown> }>;
}

const STATUS_META: Record<ConnectionStatus, { label: string; className: string }> = {
  not_configured: { label: 'Not configured', className: 'text-slate-400' },
  configured: { label: 'Configured (unverified)', className: 'text-amber-300' },
  verified: { label: 'Connection verified', className: 'text-emerald-300' },
  failed: { label: 'Connection failed', className: 'text-red-300' },
};

const PLACEHOLDERS: Record<SecretProviderId, string> = {
  nvidia: 'nvapi-...',
  openrouter: 'sk-or-v1-...',
  neon: 'postgresql://user:password@ep-...neon.tech/neondb?sslmode=require',
  serper: 'Enter Serper API key for Google Search API results',
  brave_search: 'BSA...',
  elevenlabs: 'sk_... (ElevenLabs API Key)',
};

export function SecretsTab({
  secrets,
  onSaveSecret,
  onRemoveSecret,
  onTestSecret,
}: SecretsTabProps) {
  const [inputs, setInputs] = useState<Partial<Record<SecretProviderId, string>>>({});
  const [reveal, setReveal] = useState<Partial<Record<SecretProviderId, boolean>>>({});
  const [busy, setBusy] = useState<Partial<Record<SecretProviderId, string>>>({});
  const [feedback, setFeedback] = useState<
    Partial<Record<SecretProviderId, { type: 'ok' | 'err'; text: string }>>
  >({});

  const handleSave = async (provider: SecretProviderId, hasExisting: boolean) => {
    const val = (inputs[provider] ?? '').trim();
    if (!val) {
      setFeedback((prev) => ({
        ...prev,
        [provider]: { type: 'err', text: 'Enter a credential before saving.' },
      }));
      return;
    }
    setBusy((prev) => ({ ...prev, [provider]: 'save' }));
    setFeedback((prev) => ({ ...prev, [provider]: undefined }));
    const res = await onSaveSecret(provider, val);
    setBusy((prev) => ({ ...prev, [provider]: undefined }));
    if (res.ok) {
      setInputs((prev) => ({ ...prev, [provider]: '' }));
      setReveal((prev) => ({ ...prev, [provider]: false }));
      setFeedback((prev) => ({
        ...prev,
        [provider]: {
          type: 'ok',
          text: `${hasExisting ? 'Updated' : 'Saved'} securely. Run Test Connection to verify.`,
        },
      }));
    } else {
      setFeedback((prev) => ({
        ...prev,
        [provider]: { type: 'err', text: res.error ?? 'Failed to save credential.' },
      }));
    }
  };

  const handleRemove = async (provider: SecretProviderId) => {
    setBusy((prev) => ({ ...prev, [provider]: 'remove' }));
    setFeedback((prev) => ({ ...prev, [provider]: undefined }));
    const res = await onRemoveSecret(provider);
    setBusy((prev) => ({ ...prev, [provider]: undefined }));
    if (res.ok) {
      setFeedback((prev) => ({
        ...prev,
        [provider]: { type: 'ok', text: 'Credential removed from encrypted vault.' },
      }));
    } else {
      setFeedback((prev) => ({
        ...prev,
        [provider]: { type: 'err', text: res.error ?? 'Unable to remove credential.' },
      }));
    }
  };

  const handleTest = async (provider: SecretProviderId) => {
    setBusy((prev) => ({ ...prev, [provider]: 'test' }));
    setFeedback((prev) => ({ ...prev, [provider]: undefined }));
    const res = await onTestSecret(provider);
    setBusy((prev) => ({ ...prev, [provider]: undefined }));
    if (res.ok) {
      let extra = '';
      if (typeof res.detail?.modelCount === 'number') {
        extra = ` (${res.detail.modelCount} models available)`;
      } else if (typeof res.detail?.resultCount === 'number') {
        extra = ` (${res.detail.resultCount} live results returned)`;
      } else if (typeof res.detail?.database === 'string') {
        extra = ` (Connected to ${res.detail.database})`;
      } else if (typeof res.detail?.charactersRemaining === 'number') {
        extra = ` (${res.detail.charactersRemaining.toLocaleString()} chars remaining)`;
      }
      setFeedback((prev) => ({
        ...prev,
        [provider]: { type: 'ok', text: `Verified successfully${extra}.` },
      }));
    } else {
      setFeedback((prev) => ({
        ...prev,
        [provider]: { type: 'err', text: res.error ?? 'Connection test failed.' },
      }));
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h3 className="text-base font-semibold text-slate-100">API &amp; Integrations · Secrets</h3>
        <p className="mt-1 text-xs leading-relaxed text-slate-400">
          Credentials are encrypted on the server using AES-256-GCM and never returned in full to the browser.
          Saved credentials remain marked as unverified until Test Connection succeeds.
        </p>
      </div>

      <div className="flex items-start gap-2.5 rounded-lg border border-blue-400/20 bg-blue-500/8 px-3.5 py-2.5 text-xs text-blue-200">
        <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-blue-400" />
        <span>
          All requests to NVIDIA, OpenRouter, Neon PostgreSQL, Serper, Brave Search, and ElevenLabs are routed
          exclusively through server-side endpoints so keys stay protected. Local Kokoro-82M voice output requires no API key.
        </span>
      </div>

      <div className="space-y-4">
        {secrets.map((item) => {
          const status = STATUS_META[item.status] ?? STATUS_META.not_configured;
          const isBusy = busy[item.provider];
          const isRevealed = Boolean(reveal[item.provider]);
          const fb = feedback[item.provider];

          return (
            <div
              key={item.provider}
              className="rounded-xl border border-slate-500/18 bg-[#090f1e] p-4 space-y-3"
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <KeyRound className="h-4 w-4 text-blue-400 shrink-0" />
                  <div>
                    <div className="text-sm font-medium text-slate-100">{item.label}</div>
                    <div className="text-[11px] text-slate-500">{item.credentialType}</div>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 text-[11px] font-medium">
                  {item.status === 'verified' && <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />}
                  {item.status === 'failed' && <XCircle className="h-3.5 w-3.5 text-red-400" />}
                  <span className={status.className}>{status.label}</span>
                </div>
              </div>

              {item.configured && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-[#050811] border border-slate-500/12 px-3 py-2 text-[11px]">
                  <span className="font-mono-tabular text-slate-300">
                    Stored: {item.maskedValue}
                  </span>
                  <span className="text-slate-500">
                    Source: {item.source === 'env' ? 'Environment variable' : 'Encrypted vault'}
                    {item.lastTestedAt
                      ? ` · Tested ${new Date(item.lastTestedAt).toLocaleString()}`
                      : ''}
                  </span>
                </div>
              )}

              <div className="flex items-center gap-2">
                <div className="relative flex-1 min-w-0">
                  <input
                    type={isRevealed ? 'text' : 'password'}
                    autoComplete="off"
                    value={inputs[item.provider] ?? ''}
                    onChange={(e) =>
                      setInputs((prev) => ({ ...prev, [item.provider]: e.target.value }))
                    }
                    placeholder={
                      item.configured
                        ? `Enter new ${item.credentialType} to replace`
                        : PLACEHOLDERS[item.provider]
                    }
                    aria-label={`${item.label} ${item.credentialType}`}
                    className="h-9 w-full rounded-lg border border-slate-500/20 bg-[#050811] pl-3 pr-9 font-mono-tabular text-xs text-slate-100 placeholder-slate-600 outline-none focus:border-blue-400/50"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      setReveal((prev) => ({ ...prev, [item.provider]: !isRevealed }))
                    }
                    aria-label={
                      isRevealed
                        ? `Hide ${item.label} input`
                        : `Reveal newly entered ${item.label} credential`
                    }
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-100"
                  >
                    {isRevealed ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                  </button>
                </div>

                <button
                  type="button"
                  disabled={Boolean(isBusy)}
                  onClick={() => handleSave(item.provider, item.configured)}
                  className="h-9 shrink-0 rounded-lg bg-blue-600 px-3 text-xs font-medium text-white hover:bg-blue-500 disabled:opacity-50 whitespace-nowrap"
                >
                  {isBusy === 'save' ? 'Saving...' : item.configured ? 'Update Secret' : 'Save Secret'}
                </button>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={Boolean(isBusy) || !item.configured}
                    onClick={() => handleTest(item.provider)}
                    className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-500/20 bg-[#0c1428] px-3 text-xs font-medium text-slate-200 hover:border-blue-400/40 hover:text-white disabled:opacity-40 disabled:pointer-events-none"
                  >
                    {isBusy === 'test' && <Loader2 className="h-3 w-3 animate-spin" />}
                    Test Connection
                  </button>

                  {item.configured && item.source === 'vault' && (
                    <button
                      type="button"
                      disabled={Boolean(isBusy)}
                      onClick={() => handleRemove(item.provider)}
                      className="inline-flex h-8 items-center gap-1 rounded-lg border border-red-500/25 bg-red-500/10 px-2.5 text-xs font-medium text-red-300 hover:bg-red-500/20 disabled:opacity-40"
                    >
                      <Trash2 className="h-3 w-3" />
                      Remove Secret
                    </button>
                  )}
                </div>

                {fb ? (
                  <span
                    className={`text-[11px] ${
                      fb.type === 'ok' ? 'text-emerald-300' : 'text-red-300'
                    }`}
                  >
                    {fb.text}
                  </span>
                ) : item.lastError ? (
                  <span className="text-[11px] text-red-300 truncate max-w-[280px]">
                    {item.lastError}
                  </span>
                ) : null}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

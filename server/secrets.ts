import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type {
  ConnectionStatus,
  ProviderSecretMeta,
  SecretProviderId,
} from '../src/types/vision';
import { maskSecret } from '../src/utils/urlSecurity';

interface StoredSecretRecord {
  iv: string;
  tag: string;
  ciphertext: string;
  maskedValue: string;
  updatedAt: string;
  status: ConnectionStatus;
  lastTestedAt: string | null;
  lastError: string | null;
}

type VaultFile = Partial<Record<SecretProviderId, StoredSecretRecord>>;

const VAULT_DIR = path.resolve(process.cwd(), '.vision');
const VAULT_FILE = path.join(VAULT_DIR, 'secrets.enc.json');
const MASTER_KEY_FILE = path.join(VAULT_DIR, '.masterkey');

const PROVIDER_META: Record<
  SecretProviderId,
  { label: string; credentialType: string; envKey: string }
> = {
  nvidia: {
    label: 'NVIDIA',
    credentialType: 'NVIDIA API Key',
    envKey: 'NVIDIA_API_KEY',
  },
  openrouter: {
    label: 'OpenRouter',
    credentialType: 'OpenRouter API Key',
    envKey: 'OPENROUTER_API_KEY',
  },
  neon: {
    label: 'Neon PostgreSQL',
    credentialType: 'PostgreSQL Connection String',
    envKey: 'NEON_DATABASE_URL',
  },
  serper: {
    label: 'Serper (Google Search API)',
    credentialType: 'Serper API Key (optional)',
    envKey: 'SERPER_API_KEY',
  },
  brave_search: {
    label: 'Brave Search API',
    credentialType: 'Brave Search Subscription Token (optional)',
    envKey: 'BRAVE_SEARCH_API_KEY',
  },
  elevenlabs: {
    label: 'ElevenLabs (Cloud TTS)',
    credentialType: 'ElevenLabs API Key (optional)',
    envKey: 'ELEVENLABS_API_KEY',
  },
};

export const SECRET_PROVIDER_IDS: SecretProviderId[] = [
  'nvidia',
  'openrouter',
  'neon',
  'serper',
  'brave_search',
  'elevenlabs',
];

function ensureVaultDir() {
  if (!fs.existsSync(VAULT_DIR)) {
    fs.mkdirSync(VAULT_DIR, { recursive: true, mode: 0o700 });
  }
}

let cachedMasterKey: Buffer | null = null;

function getMasterKey(): Buffer {
  if (cachedMasterKey) return cachedMasterKey;

  const envMaster = process.env.VISION_MASTER_KEY?.trim();
  if (envMaster && envMaster.length >= 16) {
    cachedMasterKey = crypto.scryptSync(envMaster, 'vision-vault-v2-salt', 32);
    return cachedMasterKey;
  }

  ensureVaultDir();
  if (fs.existsSync(MASTER_KEY_FILE)) {
    const raw = fs.readFileSync(MASTER_KEY_FILE, 'utf8').trim();
    const buf = Buffer.from(raw, 'base64');
    if (buf.length === 32) {
      cachedMasterKey = buf;
      return cachedMasterKey;
    }
  }

  const generated = crypto.randomBytes(32);
  fs.writeFileSync(MASTER_KEY_FILE, generated.toString('base64'), { mode: 0o600 });
  cachedMasterKey = generated;
  return generated;
}

function encryptValue(plaintext: string): { iv: string; tag: string; ciphertext: string } {
  const key = getMasterKey();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return {
    iv: iv.toString('base64'),
    tag: tag.toString('base64'),
    ciphertext: encrypted.toString('base64'),
  };
}

function decryptValue(record: StoredSecretRecord): string | null {
  try {
    const key = getMasterKey();
    const decipher = crypto.createDecipheriv(
      'aes-256-gcm',
      key,
      Buffer.from(record.iv, 'base64'),
    );
    decipher.setAuthTag(Buffer.from(record.tag, 'base64'));
    const decrypted = Buffer.concat([
      decipher.update(Buffer.from(record.ciphertext, 'base64')),
      decipher.final(),
    ]);
    return decrypted.toString('utf8');
  } catch {
    return null;
  }
}

function readVault(): VaultFile {
  try {
    if (!fs.existsSync(VAULT_FILE)) return {};
    const raw = fs.readFileSync(VAULT_FILE, 'utf8');
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as VaultFile) : {};
  } catch {
    return {};
  }
}

function writeVault(vault: VaultFile): void {
  ensureVaultDir();
  fs.writeFileSync(VAULT_FILE, JSON.stringify(vault, null, 2), { mode: 0o600 });
}

export function getDecryptedSecret(provider: SecretProviderId): string | null {
  const vault = readVault();
  const record = vault[provider];
  if (record) {
    const value = decryptValue(record);
    if (value && value.trim()) return value.trim();
  }
  const envVal = process.env[PROVIDER_META[provider].envKey];
  if (envVal && envVal.trim()) return envVal.trim();
  return null;
}

export function saveSecret(provider: SecretProviderId, secretValue: string): ProviderSecretMeta {
  const trimmed = secretValue.trim();
  if (!trimmed) {
    throw new Error('Secret value cannot be empty.');
  }
  const vault = readVault();
  const encrypted = encryptValue(trimmed);
  vault[provider] = {
    ...encrypted,
    maskedValue: maskSecret(trimmed),
    updatedAt: new Date().toISOString(),
    // Newly saved credentials are configured, NOT verified until tested
    status: 'configured',
    lastTestedAt: null,
    lastError: null,
  };
  writeVault(vault);
  return getSecretMetadata(provider);
}

export function removeSecret(provider: SecretProviderId): ProviderSecretMeta {
  const vault = readVault();
  delete vault[provider];
  writeVault(vault);
  return getSecretMetadata(provider);
}

export function recordSecretTestResult(
  provider: SecretProviderId,
  ok: boolean,
  errorMessage: string | null,
): ProviderSecretMeta {
  const vault = readVault();
  const now = new Date().toISOString();
  const existing = vault[provider];
  if (existing) {
    existing.status = ok ? 'verified' : 'failed';
    existing.lastTestedAt = now;
    existing.lastError = ok ? null : (errorMessage ?? 'Connection test failed.').slice(0, 300);
    writeVault(vault);
  }
  return getSecretMetadata(provider);
}

export function getSecretMetadata(provider: SecretProviderId): ProviderSecretMeta {
  const meta = PROVIDER_META[provider];
  const vault = readVault();
  const record = vault[provider];

  if (record) {
    return {
      provider,
      label: meta.label,
      credentialType: meta.credentialType,
      configured: true,
      maskedValue: record.maskedValue,
      status: record.status,
      lastTestedAt: record.lastTestedAt,
      lastError: record.lastError,
      source: 'vault',
    };
  }

  const envVal = process.env[meta.envKey]?.trim();
  if (envVal) {
    return {
      provider,
      label: meta.label,
      credentialType: meta.credentialType,
      configured: true,
      maskedValue: maskSecret(envVal),
      status: 'configured',
      lastTestedAt: null,
      lastError: null,
      source: 'env',
    };
  }

  return {
    provider,
    label: meta.label,
    credentialType: meta.credentialType,
    configured: false,
    maskedValue: '',
    status: 'not_configured',
    lastTestedAt: null,
    lastError: null,
    source: 'none',
  };
}

export function listAllSecretMetadata(): ProviderSecretMeta[] {
  return SECRET_PROVIDER_IDS.map((id) => getSecretMetadata(id));
}

import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildSearchUrl,
  isBlockedHostname,
  maskSecret,
  normalizeBrowserInput,
  validateExternalHttpUrl,
} from './urlSecurity';

test('normalizes URLs and search queries properly', () => {
  assert.equal(normalizeBrowserInput(''), 'about:vision');
  assert.equal(normalizeBrowserInput('wikipedia.org'), 'https://wikipedia.org');
  assert.equal(normalizeBrowserInput('https://example.com/docs'), 'https://example.com/docs');
  assert.equal(
    normalizeBrowserInput('quantum physics', 'google'),
    'https://www.google.com/search?q=quantum%20physics',
  );
  assert.equal(
    buildSearchUrl('ai research', 'duckduckgo'),
    'https://duckduckgo.com/?q=ai%20research',
  );
  // Blocks javascript: protocol in browser input
  assert.ok(normalizeBrowserInput('javascript:alert(1)', 'google').startsWith('https://www.google.com/search'));
});

test('blocks loopback, private, and link-local addresses against SSRF', () => {
  assert.equal(isBlockedHostname('localhost'), true);
  assert.equal(isBlockedHostname('127.0.0.1'), true);
  assert.equal(isBlockedHostname('169.254.169.254'), true);
  assert.equal(isBlockedHostname('10.0.0.5'), true);
  assert.equal(isBlockedHostname('172.16.4.1'), true);
  assert.equal(isBlockedHostname('192.168.1.20'), true);
  assert.equal(isBlockedHostname('::1'), true);
  assert.equal(isBlockedHostname('metadata.google.internal'), true);
  assert.equal(isBlockedHostname('en.wikipedia.org'), false);
  assert.equal(isBlockedHostname('arxiv.org'), false);
});

test('validates external HTTP URLs and rejects unsafe schemes', () => {
  assert.equal(validateExternalHttpUrl('file:///etc/passwd').ok, false);
  assert.equal(validateExternalHttpUrl('http://127.0.0.1:3000/api/secrets').ok, false);
  assert.equal(validateExternalHttpUrl('https://en.wikipedia.org/wiki/Main_Page').ok, true);
});

test('masks API keys and Postgres connection strings without exposing plaintext', () => {
  const key = 'nvapi-1234567890abcdefXYZ9';
  const masked = maskSecret(key);
  assert.ok(masked.startsWith('nvap'));
  assert.ok(masked.endsWith('XYZ9'));
  assert.ok(!masked.includes('1234567890'));

  const dbUrl = 'postgresql://user:supersecretpassword@ep-cool.us-east-2.aws.neon.tech/neondb';
  const maskedDb = maskSecret(dbUrl);
  assert.ok(maskedDb.startsWith('postgresql://'));
  assert.ok(!maskedDb.includes('supersecretpassword'));
  assert.ok(maskedDb.endsWith('neondb'));
});

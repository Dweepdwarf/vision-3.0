import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildGoogleVerticalUrl,
  buildSearchUrl,
  extractSearchFromUrl,
  isBlockedHostname,
  isSafeHttpUrl,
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
    normalizeBrowserInput('site:github.com vision', 'google'),
    'https://www.google.com/search?q=site%3Agithub.com%20vision',
  );
  assert.equal(
    normalizeBrowserInput('filetype:pdf', 'google'),
    'https://www.google.com/search?q=filetype%3Apdf',
  );
  assert.equal(
    buildSearchUrl('ai research', 'duckduckgo'),
    'https://duckduckgo.com/?q=ai%20research',
  );
  // Blocks javascript: protocol in browser input
  assert.ok(normalizeBrowserInput('javascript:alert(1)', 'google').startsWith('https://www.google.com/search'));
});

test('builds and parses Google vertical search URLs accurately', () => {
  assert.equal(
    buildGoogleVerticalUrl('Latest developments in artificial intelligence', 'all'),
    'https://www.google.com/search?q=Latest+developments+in+artificial+intelligence',
  );
  assert.equal(
    buildGoogleVerticalUrl('neural networks', 'images'),
    'https://www.google.com/search?q=neural+networks&tbm=isch',
  );
  assert.equal(
    buildGoogleVerticalUrl('ai regulation', 'news'),
    'https://www.google.com/search?q=ai+regulation&tbm=nws',
  );
  assert.equal(
    buildGoogleVerticalUrl('robotics demo', 'videos'),
    'https://www.google.com/search?q=robotics+demo&tbm=vid',
  );
  assert.equal(
    buildGoogleVerticalUrl('coffee shop near me', 'maps'),
    'https://www.google.com/maps/search/?api=1&query=coffee+shop+near+me',
  );

  assert.deepEqual(
    extractSearchFromUrl('https://www.google.com/search?q=Latest+AI&tbm=nws'),
    { query: 'Latest AI', vertical: 'news' },
  );
  assert.deepEqual(
    extractSearchFromUrl('https://www.google.com/maps/search/?api=1&query=Tokyo+Tower'),
    { query: 'Tokyo Tower', vertical: 'maps' },
  );
  assert.deepEqual(
    extractSearchFromUrl('https://duckduckgo.com/?q=vitest'),
    { query: 'vitest', vertical: 'all' },
  );
  assert.equal(extractSearchFromUrl('https://en.wikipedia.org/wiki/AI'), null);
});

test('checks safe HTTP URLs strictly for rendered links', () => {
  assert.equal(isSafeHttpUrl('https://www.google.com/search?q=ai'), true);
  assert.equal(isSafeHttpUrl('http://example.com'), true);
  assert.equal(isSafeHttpUrl('javascript:alert(1)'), false);
  assert.equal(isSafeHttpUrl('data:text/html,<script>alert(1)</script>'), false);
  assert.equal(isSafeHttpUrl('file:///etc/passwd'), false);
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

import type { WebContents } from 'electron';

export interface RawDOMElement {
  ref: string;
  tag: string;
  role: string;
  type?: string;
  label: string;
  text: string;
  href?: string;
  name?: string;
  id?: string;
  placeholder?: string;
  disabled?: boolean;
  sensitive?: boolean;
  consequential?: boolean;
  rect?: { x: number; y: number; width: number; height: number };
}

export interface RawPageInspection {
  url: string;
  title: string;
  description: string;
  lang: string;
  textContent: string;
  selectedText: string;
  headings: Array<{ level: number; text: string }>;
  links: Array<{ ref: string; text: string; url: string }>;
  buttons: RawDOMElement[];
  formFields: RawDOMElement[];
  metadata: Record<string, string>;
  scrollY: number;
  scrollHeight: number;
  viewportHeight: number;
}

export interface RawAXNode {
  role: string;
  name: string;
  depth: number;
  ref?: string;
  focused?: boolean;
  disabled?: boolean;
  value?: string;
}

const SENSITIVE_FIELD_SCRIPT = `
function isSensitiveEl(el) {
  const type = String(el.getAttribute('type') || '').toLowerCase();
  const name = String(el.getAttribute('name') || '').toLowerCase();
  const id = String(el.getAttribute('id') || '').toLowerCase();
  const ac = String(el.getAttribute('autocomplete') || '').toLowerCase();
  const aria = String(el.getAttribute('aria-label') || '').toLowerCase();
  const combined = [type, name, id, ac, aria].join(' ');
  return (
    type === 'password' ||
    ac.includes('password') ||
    ac.includes('cc-') ||
    ac.includes('one-time-code') ||
    /password|passwd|secret|token|cvv|cvc|card.?number|ssn|otp|pin\\b|auth.?code/.test(combined)
  );
}
function isConsequentialEl(el, labelText) {
  const txt = String(labelText || '').toLowerCase();
  const type = String(el.getAttribute('type') || '').toLowerCase();
  const tag = el.tagName.toLowerCase();
  if (tag === 'button' && type === 'submit') return true;
  if (tag === 'input' && type === 'submit') return true;
  return /\\b(send|post|publish|share|delete|remove|trash|unfollow|block|report|buy|purchase|checkout|pay\\b|place order|confirm|transfer|withdraw|submit|log\\s?out|sign\\s?out|deactivate)\\b/.test(txt);
}
function isVisible(el) {
  if (!el || el.nodeType !== 1) return false;
  const style = window.getComputedStyle(el);
  if (style.display === 'none' || style.visibility === 'hidden' || parseFloat(style.opacity || '1') <= 0.02) return false;
  const rect = el.getBoundingClientRect();
  return rect.width >= 2 && rect.height >= 2;
}
function getAccessibleName(el) {
  const ariaLabel = el.getAttribute('aria-label');
  if (ariaLabel && ariaLabel.trim()) return ariaLabel.trim().slice(0, 140);
  const labelledBy = el.getAttribute('aria-labelledby');
  if (labelledBy) {
    const labelText = labelledBy
      .split(/\\s+/)
      .map(id => document.getElementById(id)?.textContent?.trim() || '')
      .filter(Boolean)
      .join(' ');
    if (labelText) return labelText.slice(0, 140);
  }
  if (el.id) {
    const lbl = document.querySelector('label[for="' + CSS.escape(el.id) + '"]');
    if (lbl && lbl.textContent && lbl.textContent.trim()) return lbl.textContent.trim().slice(0, 140);
  }
  const title = el.getAttribute('title');
  if (title && title.trim()) return title.trim().slice(0, 140);
  const ph = el.getAttribute('placeholder');
  if (ph && ph.trim()) return ph.trim().slice(0, 140);
  const alt = el.getAttribute('alt');
  if (alt && alt.trim()) return alt.trim().slice(0, 140);
  const inner = (el.innerText || el.textContent || el.value || '').replace(/\\s+/g, ' ').trim();
  return inner.slice(0, 140);
}
`;

export async function inspectWebContentsPage(wc: WebContents): Promise<RawPageInspection | null> {
  if (wc.isDestroyed()) return null;
  const script = `(() => {
    ${SENSITIVE_FIELD_SCRIPT}
    let refCounter = 1;
    function assignRef(el) {
      let existing = el.getAttribute('data-vision-ref');
      if (!existing) {
        existing = 'v' + (refCounter++);
        el.setAttribute('data-vision-ref', existing);
      }
      return existing;
    }

    const headings = [];
    document.querySelectorAll('h1, h2, h3, h4').forEach(el => {
      if (headings.length >= 24 || !isVisible(el)) return;
      const t = (el.innerText || '').replace(/\\s+/g, ' ').trim();
      if (t) headings.push({ level: Number(el.tagName.slice(1)) || 2, text: t.slice(0, 160) });
    });

    const links = [];
    const seenUrls = new Set();
    document.querySelectorAll('a[href]').forEach(el => {
      if (links.length >= 35 || !isVisible(el)) return;
      const rawHref = el.getAttribute('href') || '';
      if (!rawHref || rawHref.startsWith('#') || rawHref.startsWith('javascript:')) return;
      let abs = '';
      try {
        const u = new URL(rawHref, location.href);
        if (u.protocol !== 'http:' && u.protocol !== 'https:') return;
        abs = u.toString();
      } catch { return; }
      if (seenUrls.has(abs)) return;
      const label = getAccessibleName(el);
      if (!label) return;
      seenUrls.add(abs);
      links.push({ ref: assignRef(el), text: label.slice(0, 120), url: abs });
    });

    const buttons = [];
    document.querySelectorAll('button, [role="button"], input[type="submit"], input[type="button"]').forEach(el => {
      if (buttons.length >= 30 || !isVisible(el)) return;
      const label = getAccessibleName(el);
      if (!label) return;
      const r = el.getBoundingClientRect();
      buttons.push({
        ref: assignRef(el),
        tag: el.tagName.toLowerCase(),
        role: el.getAttribute('role') || 'button',
        type: el.getAttribute('type') || undefined,
        label: label.slice(0, 120),
        text: label.slice(0, 120),
        disabled: Boolean(el.disabled || el.getAttribute('aria-disabled') === 'true'),
        sensitive: false,
        consequential: isConsequentialEl(el, label),
        rect: { x: Math.round(r.left), y: Math.round(r.top), width: Math.round(r.width), height: Math.round(r.height) },
      });
    });

    const formFields = [];
    document.querySelectorAll('input:not([type="hidden"]):not([type="submit"]):not([type="button"]), textarea, select, [contenteditable="true"]').forEach(el => {
      if (formFields.length >= 25 || !isVisible(el)) return;
      const sensitive = isSensitiveEl(el);
      const label = getAccessibleName(el);
      const r = el.getBoundingClientRect();
      formFields.push({
        ref: assignRef(el),
        tag: el.tagName.toLowerCase(),
        role: el.getAttribute('role') || (el.tagName.toLowerCase() === 'select' ? 'combobox' : 'textbox'),
        type: el.getAttribute('type') || undefined,
        label: label.slice(0, 120) || (el.getAttribute('name') || 'Input'),
        text: sensitive ? '[REDACTED SENSITIVE FIELD]' : '',
        name: el.getAttribute('name') || undefined,
        id: el.id || undefined,
        placeholder: el.getAttribute('placeholder') || undefined,
        disabled: Boolean(el.disabled || el.getAttribute('aria-disabled') === 'true'),
        sensitive,
        consequential: false,
        rect: { x: Math.round(r.left), y: Math.round(r.top), width: Math.round(r.width), height: Math.round(r.height) },
      });
    });

    const metadata = {};
    document.querySelectorAll('meta[name], meta[property]').forEach(el => {
      const k = el.getAttribute('name') || el.getAttribute('property') || '';
      const v = el.getAttribute('content') || '';
      if (!k || !v) return;
      if (/^(description|og:title|og:description|og:site_name|author|article:published_time|twitter:title)$/i.test(k)) {
        metadata[k.toLowerCase()] = v.slice(0, 260);
      }
    });

    const sel = window.getSelection ? String(window.getSelection() || '').trim().slice(0, 2000) : '';
    const desc = metadata['description'] || metadata['og:description'] || '';
    const rawBodyText = String((document.body && document.body.innerText) || '').replace(/\\n{3,}/g, '\\n\\n').trim().slice(0, 12000);

    return {
      url: location.href,
      title: document.title || location.href,
      description: desc,
      lang: document.documentElement?.lang || '',
      textContent: rawBodyText,
      selectedText: sel,
      headings,
      links,
      buttons,
      formFields,
      metadata,
      scrollY: Math.round(window.scrollY || 0),
      scrollHeight: Math.round(document.documentElement?.scrollHeight || 0),
      viewportHeight: Math.round(window.innerHeight || 0),
    };
  })()`;

  try {
    return (await wc.executeJavaScript(script, true)) as RawPageInspection;
  } catch {
    return null;
  }
}

export async function readWebContentsAXTree(wc: WebContents): Promise<RawAXNode[]> {
  if (wc.isDestroyed()) return [];
  const script = `(() => {
    ${SENSITIVE_FIELD_SCRIPT}
    const nodes = [];
    const selector = 'main, header, nav, footer, section, article, aside, h1, h2, h3, h4, a[href], button, input:not([type="hidden"]), textarea, select, [role], [contenteditable="true"]';
    const seen = new Set();
    let refCounter = 1;
    function walk(el, depth) {
      if (nodes.length >= 110 || !el || el.nodeType !== 1 || depth > 7) return;
      if (!isVisible(el)) return;
      const matches = el.matches(selector);
      if (matches && !seen.has(el)) {
        seen.add(el);
        const tag = el.tagName.toLowerCase();
        const role = el.getAttribute('role') || (
          tag === 'a' ? 'link' :
          tag === 'button' ? 'button' :
          tag === 'select' ? 'combobox' :
          tag === 'input' ? (el.getAttribute('type') === 'checkbox' ? 'checkbox' : el.getAttribute('type') === 'radio' ? 'radio' : 'textbox') :
          tag === 'textarea' ? 'textbox' :
          /^h[1-6]$/.test(tag) ? 'heading' :
          tag === 'nav' ? 'navigation' :
          tag === 'main' ? 'main' :
          tag === 'header' ? 'banner' :
          tag === 'footer' ? 'contentinfo' :
          tag
        );
        const sensitive = (tag === 'input' || tag === 'textarea') && isSensitiveEl(el);
        let ref = el.getAttribute('data-vision-ref');
        if (!ref && (tag === 'a' || tag === 'button' || tag === 'input' || tag === 'textarea' || tag === 'select' || role === 'button' || role === 'link')) {
          ref = 'v' + (refCounter++);
          el.setAttribute('data-vision-ref', ref);
        }
        const name = getAccessibleName(el).slice(0, 100);
        if (name || role === 'main' || role === 'navigation') {
          nodes.push({
            role,
            name: sensitive ? '[SENSITIVE FIELD]' : name,
            depth,
            ref: ref || undefined,
            focused: document.activeElement === el,
            disabled: Boolean(el.disabled || el.getAttribute('aria-disabled') === 'true'),
          });
        }
      }
      for (const child of el.children) walk(child, matches ? depth + 1 : depth);
    }
    if (document.body) walk(document.body, 0);
    return nodes;
  })()`;

  try {
    const out = await wc.executeJavaScript(script, true);
    return Array.isArray(out) ? (out as RawAXNode[]) : [];
  } catch {
    return [];
  }
}

export interface DOMActionResponse {
  ok: boolean;
  message: string;
  targetLabel?: string;
  sensitiveBlocked?: boolean;
  requiresConfirmation?: boolean;
  value?: string;
}

export async function clickElementInWebContents(
  wc: WebContents,
  target: { ref?: string; selector?: string; text?: string },
): Promise<DOMActionResponse> {
  if (wc.isDestroyed()) return { ok: false, message: 'Tab is closed.' };
  const payload = JSON.stringify({
    ref: target.ref ?? '',
    selector: target.selector ?? '',
    text: target.text ?? '',
  });
  const script = `(() => {
    ${SENSITIVE_FIELD_SCRIPT}
    const req = ${payload};
    let el = null;
    if (req.ref) el = document.querySelector('[data-vision-ref="' + CSS.escape(req.ref) + '"]');
    if (!el && req.selector) {
      try { el = document.querySelector(req.selector); } catch { return { ok: false, message: 'Invalid CSS selector.' }; }
    }
    if (!el && req.text) {
      const needle = req.text.toLowerCase().trim();
      const candidates = Array.from(document.querySelectorAll('a, button, [role="button"], input[type="submit"], input[type="button"], [role="link"]'));
      el = candidates.find(c => isVisible(c) && getAccessibleName(c).toLowerCase().includes(needle)) || null;
    }
    if (!el) return { ok: false, message: 'Could not find a matching visible element on the page.' };
    if (el.disabled || el.getAttribute('aria-disabled') === 'true') {
      return { ok: false, message: 'The target element is disabled.' };
    }
    const label = getAccessibleName(el) || el.tagName.toLowerCase();
    el.scrollIntoView({ behavior: 'instant', block: 'center' });
    el.click();
    return { ok: true, message: 'Clicked "' + label + '".', targetLabel: label };
  })()`;
  try {
    return (await wc.executeJavaScript(script, true)) as DOMActionResponse;
  } catch (err) {
    return { ok: false, message: err instanceof Error ? err.message : 'Click failed.' };
  }
}

export async function fillElementInWebContents(
  wc: WebContents,
  target: { ref?: string; selector?: string; label?: string; text: string; submit?: boolean; mode: 'type' | 'fill' },
): Promise<DOMActionResponse> {
  if (wc.isDestroyed()) return { ok: false, message: 'Tab is closed.' };
  const payload = JSON.stringify({
    ref: target.ref ?? '',
    selector: target.selector ?? '',
    label: target.label ?? '',
    text: target.text.slice(0, 4000),
    submit: Boolean(target.submit),
    mode: target.mode,
  });
  const script = `(() => {
    ${SENSITIVE_FIELD_SCRIPT}
    const req = ${payload};
    let el = null;
    if (req.ref) el = document.querySelector('[data-vision-ref="' + CSS.escape(req.ref) + '"]');
    if (!el && req.selector) {
      try { el = document.querySelector(req.selector); } catch { return { ok: false, message: 'Invalid CSS selector.' }; }
    }
    if (!el && req.label) {
      const needle = req.label.toLowerCase().trim();
      const candidates = Array.from(document.querySelectorAll('input, textarea, [contenteditable="true"]'));
      el = candidates.find(c => isVisible(c) && getAccessibleName(c).toLowerCase().includes(needle)) || null;
    }
    if (!el) return { ok: false, message: 'Could not find matching input field.' };
    if (isSensitiveEl(el)) {
      return { ok: false, sensitiveBlocked: true, message: 'Blocked writing to a sensitive credential/payment field. Enter passwords or payment details directly in the browser.' };
    }
    el.scrollIntoView({ behavior: 'instant', block: 'center' });
    el.focus();
    const isContentEditable = el.getAttribute('contenteditable') === 'true';
    if (isContentEditable) {
      if (req.mode === 'fill') el.textContent = req.text;
      else el.textContent = (el.textContent || '') + req.text;
      el.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'insertText', data: req.text }));
    } else {
      const nextVal = req.mode === 'fill' ? req.text : String(el.value || '') + req.text;
      const proto = el.tagName.toLowerCase() === 'textarea' ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
      const setter = Object.getOwnPropertyDescriptor(proto, 'value')?.set;
      if (setter) setter.call(el, nextVal);
      else el.value = nextVal;
      el.dispatchEvent(new Event('input', { bubbles: true }));
      el.dispatchEvent(new Event('change', { bubbles: true }));
    }
    if (req.submit) {
      if (el.form && typeof el.form.requestSubmit === 'function') el.form.requestSubmit();
      else el.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', code: 'Enter', bubbles: true }));
    }
    const label = getAccessibleName(el) || el.getAttribute('name') || 'field';
    return { ok: true, message: (req.mode === 'fill' ? 'Filled' : 'Typed into') + ' "' + label + '"' + (req.submit ? ' and submitted.' : '.'), targetLabel: label };
  })()`;
  try {
    return (await wc.executeJavaScript(script, true)) as DOMActionResponse;
  } catch (err) {
    return { ok: false, message: err instanceof Error ? err.message : 'Input action failed.' };
  }
}

export async function selectOptionInWebContents(
  wc: WebContents,
  target: { ref?: string; selector?: string; option: string },
): Promise<DOMActionResponse> {
  if (wc.isDestroyed()) return { ok: false, message: 'Tab is closed.' };
  const payload = JSON.stringify({
    ref: target.ref ?? '',
    selector: target.selector ?? '',
    option: target.option.slice(0, 300),
  });
  const script = `(() => {
    const req = ${payload};
    let el = null;
    if (req.ref) el = document.querySelector('[data-vision-ref="' + CSS.escape(req.ref) + '"]');
    if (!el && req.selector) {
      try { el = document.querySelector(req.selector); } catch { return { ok: false, message: 'Invalid selector.' }; }
    }
    if (!el || el.tagName.toLowerCase() !== 'select') return { ok: false, message: 'Select dropdown not found.' };
    const needle = req.option.toLowerCase().trim();
    const match = Array.from(el.options).find(o => o.value.toLowerCase() === needle || o.text.toLowerCase().includes(needle));
    if (!match) return { ok: false, message: 'Option "' + req.option + '" not found in dropdown.' };
    el.value = match.value;
    el.dispatchEvent(new Event('change', { bubbles: true }));
    return { ok: true, message: 'Selected "' + match.text + '".', value: match.value };
  })()`;
  try {
    return (await wc.executeJavaScript(script, true)) as DOMActionResponse;
  } catch (err) {
    return { ok: false, message: err instanceof Error ? err.message : 'Select failed.' };
  }
}

export async function scrollWebContents(
  wc: WebContents,
  direction: 'up' | 'down' | 'top' | 'bottom',
  amount = 520,
): Promise<DOMActionResponse> {
  if (wc.isDestroyed()) return { ok: false, message: 'Tab is closed.' };
  const safeAmt = Math.max(80, Math.min(4000, Math.round(amount)));
  const script = `(() => {
    const dir = ${JSON.stringify(direction)};
    const amt = ${safeAmt};
    if (dir === 'top') window.scrollTo({ top: 0, behavior: 'smooth' });
    else if (dir === 'bottom') window.scrollTo({ top: document.documentElement.scrollHeight, behavior: 'smooth' });
    else if (dir === 'up') window.scrollBy({ top: -amt, behavior: 'smooth' });
    else window.scrollBy({ top: amt, behavior: 'smooth' });
    return { ok: true, message: 'Scrolled ' + dir + ' (y=' + Math.round(window.scrollY) + ').' };
  })()`;
  try {
    return (await wc.executeJavaScript(script, true)) as DOMActionResponse;
  } catch (err) {
    return { ok: false, message: err instanceof Error ? err.message : 'Scroll failed.' };
  }
}

export async function captureWebContentsScreenshot(
  wc: WebContents,
): Promise<{ dataUrl: string; width: number; height: number } | null> {
  if (wc.isDestroyed()) return null;
  try {
    const img = await wc.capturePage();
    if (img.isEmpty()) return null;
    const size = img.getSize();
    return {
      dataUrl: img.toDataURL(),
      width: size.width,
      height: size.height,
    };
  } catch {
    return null;
  }
}

export async function extractStructuredInfoFromWebContents(
  wc: WebContents,
  query: string,
): Promise<{ url: string; title: string; matches: string[]; prices: string[] } | null> {
  if (wc.isDestroyed()) return null;
  const script = `(() => {
    const q = ${JSON.stringify(query.toLowerCase().trim())};
    const text = String((document.body && document.body.innerText) || '');
    const lines = text.split('\\n').map(l => l.trim()).filter(Boolean);
    const terms = q.split(/\\s+/).filter(t => t.length >= 2);
    const matches = [];
    for (const line of lines) {
      const lower = line.toLowerCase();
      if (terms.length > 0 && terms.some(t => lower.includes(t))) {
        matches.push(line.slice(0, 260));
      }
      if (matches.length >= 15) break;
    }
    const priceRx = /(?:[$€£₹]|USD|INR|EUR|GBP)\\s?\\d[\\d,]*(?:\\.\\d{1,2})?/gi;
    const prices = Array.from(new Set((text.match(priceRx) || []).slice(0, 12)));
    return { url: location.href, title: document.title || location.href, matches, prices };
  })()`;
  try {
    return (await wc.executeJavaScript(script, true)) as {
      url: string;
      title: string;
      matches: string[];
      prices: string[];
    };
  } catch {
    return null;
  }
}

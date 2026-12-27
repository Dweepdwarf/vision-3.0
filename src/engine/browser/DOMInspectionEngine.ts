import { sanitizeUntrustedWebText } from './BrowserActionValidator';
import type { DOMElementInfo, DOMHeading, DOMLinkInfo } from './types';

export interface CompactVisibleElements {
  headings: DOMHeading[];
  links: DOMLinkInfo[];
  buttons: DOMElementInfo[];
  formFields: DOMElementInfo[];
}

/**
 * Normalizes and trims DOM inspection results so the AI receives structured,
 * compact, safe element references without raw HTML bloat or sensitive values.
 */
export class DOMInspectionEngine {
  public normalizeElements(input: {
    headings?: DOMHeading[];
    links?: DOMLinkInfo[];
    buttons?: DOMElementInfo[];
    formFields?: DOMElementInfo[];
  }): CompactVisibleElements {
    const headings: DOMHeading[] = (input.headings ?? [])
      .slice(0, 20)
      .map((h) => ({
        level: Math.max(1, Math.min(6, Math.round(h.level || 2))),
        text: sanitizeUntrustedWebText(String(h.text || ''), 140),
      }))
      .filter((h) => h.text.length > 0);

    const links: DOMLinkInfo[] = (input.links ?? [])
      .slice(0, 30)
      .map((l, idx) => ({
        ref: l.ref || `l${idx + 1}`,
        text: sanitizeUntrustedWebText(String(l.text || ''), 110),
        url: String(l.url || ''),
      }))
      .filter((l) => l.text.length > 0 && /^https?:\/\//i.test(l.url));

    const buttons: DOMElementInfo[] = (input.buttons ?? [])
      .slice(0, 25)
      .map((b, idx) => ({
        ref: b.ref || `b${idx + 1}`,
        tag: b.tag || 'button',
        role: b.role || 'button',
        type: b.type,
        label: sanitizeUntrustedWebText(String(b.label || b.text || ''), 110),
        text: sanitizeUntrustedWebText(String(b.text || b.label || ''), 110),
        disabled: Boolean(b.disabled),
        sensitive: Boolean(b.sensitive),
        consequential: Boolean(b.consequential),
        rect: b.rect,
      }))
      .filter((b) => b.label.length > 0);

    const formFields: DOMElementInfo[] = (input.formFields ?? [])
      .slice(0, 20)
      .map((f, idx) => ({
        ref: f.ref || `f${idx + 1}`,
        tag: f.tag || 'input',
        role: f.role || 'textbox',
        type: f.type,
        label: sanitizeUntrustedWebText(String(f.label || f.name || f.placeholder || 'Field'), 110),
        text: f.sensitive ? '[REDACTED SENSITIVE FIELD]' : '',
        name: f.name,
        id: f.id,
        placeholder: f.placeholder ? sanitizeUntrustedWebText(f.placeholder, 80) : undefined,
        disabled: Boolean(f.disabled),
        sensitive: Boolean(f.sensitive),
        consequential: Boolean(f.consequential),
        rect: f.rect,
      }));

    return { headings, links, buttons, formFields };
  }

  public findElementByRefOrLabel(
    elements: CompactVisibleElements,
    target: { ref?: string; text?: string; label?: string },
  ): DOMElementInfo | undefined {
    const all: DOMElementInfo[] = [
      ...elements.buttons,
      ...elements.formFields,
      ...elements.links.map((l) => ({
        ref: l.ref,
        tag: 'a',
        role: 'link',
        label: l.text,
        text: l.text,
        href: l.url,
      })),
    ];
    if (target.ref) {
      const exact = all.find((e) => e.ref === target.ref);
      if (exact) return exact;
    }
    const needle = (target.text || target.label || '').toLowerCase().trim();
    if (needle) {
      return all.find((e) => e.label.toLowerCase().includes(needle));
    }
    return undefined;
  }
}

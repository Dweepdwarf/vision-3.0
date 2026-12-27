import { sanitizeUntrustedWebText } from './BrowserActionValidator';
import type { AXNode } from './types';

/**
 * Formats accessibility tree nodes into a compact indented outline suitable
 * for LLM grounding without shipping raw HTML documents.
 */
export class AccessibilityTreeReader {
  public formatCompact(nodes: AXNode[], maxLines = 70): string {
    if (!nodes.length) return 'No accessibility nodes available for this view.';
    const lines: string[] = [];
    for (const node of nodes) {
      if (lines.length >= maxLines) break;
      const indent = '  '.repeat(Math.max(0, Math.min(5, node.depth)));
      const safeName = sanitizeUntrustedWebText(node.name || '', 90);
      const refTag = node.ref ? ` [${node.ref}]` : '';
      const flags = [
        node.focused ? 'focused' : '',
        node.disabled ? 'disabled' : '',
      ]
        .filter(Boolean)
        .join(', ');
      const flagSuffix = flags ? ` (${flags})` : '';
      lines.push(`${indent}- ${node.role}${safeName ? `: "${safeName}"` : ''}${refTag}${flagSuffix}`);
    }
    return lines.join('\n');
  }
}

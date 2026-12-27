import type {
  BrowserToolName,
  DOMElementInfo,
  PermissionEvaluation,
} from './types';

const CONSEQUENTIAL_LABEL_RX =
  /\b(send|post|publish|share|delete|remove|trash|unfollow|block|report|buy|purchase|checkout|pay\b|place\s+order|confirm|transfer|withdraw|submit|log\s*out|sign\s*out|deactivate|cancel\s+subscription)\b/i;

const SENSITIVE_FIELD_RX =
  /\b(password|passwd|secret|token|cvv|cvc|card.?number|credit.?card|ssn|otp|pin|auth.?code|passcode|recovery.?code)\b/i;

const READ_TOOLS = new Set<BrowserToolName>([
  'browser_get_current_page',
  'browser_get_page_content',
  'browser_get_accessibility_tree',
  'browser_get_visible_elements',
  'browser_find_text',
  'browser_extract_information',
  'browser_take_screenshot',
]);

const NAV_TOOLS = new Set<BrowserToolName>([
  'browser_navigate',
  'browser_go_back',
  'browser_go_forward',
  'browser_reload',
  'browser_switch_tab',
  'browser_open_tab',
  'browser_close_tab',
  'browser_scroll',
]);

/**
 * Classifies every AI browser action by risk and enforces explicit user
 * confirmation before consequential or sensitive operations (including
 * Instagram messages, posts, comments, deletions, downloads, and submits).
 */
export class BrowserPermissionManager {
  public evaluate(
    tool: BrowserToolName,
    args: Record<string, unknown>,
    context?: { targetElement?: DOMElementInfo; activeUrl?: string },
  ): PermissionEvaluation {
    // 1. Always allow safe read-only inspection (sensitive values are redacted upstream)
    if (READ_TOOLS.has(tool)) {
      return {
        classification: 'safe_read',
        requiresConfirmation: false,
        blocked: false,
        reason: 'Read-only page inspection.',
      };
    }

    // 2. Downloads ALWAYS require explicit confirmation
    if (tool === 'browser_download') {
      return {
        classification: 'consequential',
        requiresConfirmation: true,
        blocked: false,
        reason: 'Downloading a file from the web requires your confirmation.',
      };
    }

    // 3. Block writes to sensitive credential/payment/OTP fields completely
    if (tool === 'browser_type' || tool === 'browser_fill') {
      const targetText = [
        String(args.label ?? ''),
        String(args.selector ?? ''),
        String(args.ref ?? ''),
        context?.targetElement?.label ?? '',
        context?.targetElement?.name ?? '',
        context?.targetElement?.type ?? '',
      ].join(' ');

      if (context?.targetElement?.sensitive || SENSITIVE_FIELD_RX.test(targetText)) {
        return {
          classification: 'blocked',
          requiresConfirmation: false,
          blocked: true,
          reason:
            'VISION will not type into password, OTP, payment card, or secret fields. Please enter credentials directly in the browser.',
        };
      }

      if (args.submit === true) {
        return {
          classification: 'consequential',
          requiresConfirmation: true,
          blocked: false,
          reason: 'Submitting a form requires your confirmation.',
        };
      }

      const isInstagramMessaging =
        Boolean(context?.activeUrl && /instagram\.com/i.test(context.activeUrl)) &&
        /\b(message|comment|reply|caption|bio)\b/i.test(targetText);
      if (isInstagramMessaging) {
        return {
          classification: 'interactive',
          requiresConfirmation: false,
          blocked: false,
          reason: 'Drafting text on Instagram (sending or publishing will still require confirmation).',
        };
      }

      return {
        classification: 'interactive',
        requiresConfirmation: false,
        blocked: false,
        reason: 'Filling a non-sensitive form field without submitting.',
      };
    }

    // 4. Clicking consequential buttons / links requires explicit confirmation
    if (tool === 'browser_click') {
      const label = [
        String(args.text ?? ''),
        String(args.label ?? ''),
        context?.targetElement?.label ?? '',
        context?.targetElement?.text ?? '',
      ].join(' ');

      if (context?.targetElement?.consequential || CONSEQUENTIAL_LABEL_RX.test(label)) {
        const siteNote =
          context?.activeUrl && /instagram\.com/i.test(context.activeUrl)
            ? ' on Instagram'
            : '';
        return {
          classification: 'consequential',
          requiresConfirmation: true,
          blocked: false,
          reason: `This action ("${(context?.targetElement?.label || String(args.text || 'control')).slice(0, 80)}")${siteNote} may send, publish, delete, submit, or modify account data.`,
        };
      }

      return {
        classification: 'interactive',
        requiresConfirmation: false,
        blocked: false,
        reason: 'Standard navigation or UI click.',
      };
    }

    // 5. Select dropdown
    if (tool === 'browser_select') {
      return {
        classification: 'interactive',
        requiresConfirmation: false,
        blocked: false,
        reason: 'Selecting an option from a non-sensitive dropdown.',
      };
    }

    // 6. Standard tab & navigation operations
    if (NAV_TOOLS.has(tool)) {
      return {
        classification: 'safe_nav',
        requiresConfirmation: false,
        blocked: false,
        reason: 'Safe navigation or tab management.',
      };
    }

    return {
      classification: 'consequential',
      requiresConfirmation: true,
      blocked: false,
      reason: 'Unrecognized browser action requires explicit confirmation.',
    };
  }
}

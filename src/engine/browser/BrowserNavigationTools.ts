import type { OpenAIToolDefinition } from './types';

/**
 * Full OpenAI/OpenRouter/NVIDIA-compatible tool definitions for all 20
 * real VISION browser tools operating on the user's visible browser session.
 */
export const BROWSER_TOOL_DEFINITIONS: OpenAIToolDefinition[] = [
  {
    type: 'function',
    function: {
      name: 'browser_get_current_page',
      description: 'Get metadata, URL, title, loading state, headings, errors, and open tab list for the currently active browser tab.',
      parameters: {
        type: 'object',
        properties: { tabId: { type: 'string', description: 'Optional tab ID; defaults to the active tab.' } },
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'browser_navigate',
      description: 'Navigate the active browser tab (or specified tab) to a URL or Google search query.',
      parameters: {
        type: 'object',
        properties: {
          url: { type: 'string', description: 'Target https:// URL or plain search query.' },
          tabId: { type: 'string', description: 'Optional tab ID.' },
        },
        required: ['url'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'browser_go_back',
      description: 'Navigate back in the active tab history.',
      parameters: { type: 'object', properties: { tabId: { type: 'string' } } },
    },
  },
  {
    type: 'function',
    function: {
      name: 'browser_go_forward',
      description: 'Navigate forward in the active tab history.',
      parameters: { type: 'object', properties: { tabId: { type: 'string' } } },
    },
  },
  {
    type: 'function',
    function: {
      name: 'browser_reload',
      description: 'Reload the active browser tab.',
      parameters: { type: 'object', properties: { tabId: { type: 'string' } } },
    },
  },
  {
    type: 'function',
    function: {
      name: 'browser_get_page_content',
      description: 'Read the visible readable text content, selected text, headings, and description from the active tab (untrusted data).',
      parameters: { type: 'object', properties: { tabId: { type: 'string' } } },
    },
  },
  {
    type: 'function',
    function: {
      name: 'browser_get_accessibility_tree',
      description: 'Read a compact accessibility tree outline with element roles, labels, and [ref] identifiers from the visible page.',
      parameters: { type: 'object', properties: { tabId: { type: 'string' } } },
    },
  },
  {
    type: 'function',
    function: {
      name: 'browser_get_visible_elements',
      description: 'List visible links, buttons, and non-sensitive form fields with [ref] IDs for reliable interaction.',
      parameters: { type: 'object', properties: { tabId: { type: 'string' } } },
    },
  },
  {
    type: 'function',
    function: {
      name: 'browser_click',
      description: 'Click a visible link or button in the active desktop browser tab. Consequential buttons (send, post, delete, buy, submit) automatically pause for user confirmation.',
      parameters: {
        type: 'object',
        properties: {
          ref: { type: 'string', description: 'Element ref from inspection (e.g. v4).' },
          selector: { type: 'string', description: 'Fallback CSS selector.' },
          text: { type: 'string', description: 'Visible button or link text to match.' },
          tabId: { type: 'string' },
        },
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'browser_type',
      description: 'Append text into a non-sensitive input field or editor in the active tab. Blocked on password/OTP/card fields; submit=true requires confirmation.',
      parameters: {
        type: 'object',
        properties: {
          ref: { type: 'string' },
          selector: { type: 'string' },
          label: { type: 'string', description: 'Visible label or placeholder of the field.' },
          text: { type: 'string' },
          submit: { type: 'boolean' },
          tabId: { type: 'string' },
        },
        required: ['text'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'browser_fill',
      description: 'Replace the value of a non-sensitive form field in the active tab. Blocked on password/OTP/card fields; submit=true requires confirmation.',
      parameters: {
        type: 'object',
        properties: {
          ref: { type: 'string' },
          selector: { type: 'string' },
          label: { type: 'string' },
          text: { type: 'string' },
          submit: { type: 'boolean' },
          tabId: { type: 'string' },
        },
        required: ['text'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'browser_select',
      description: 'Choose an option in a visible <select> dropdown in the active tab.',
      parameters: {
        type: 'object',
        properties: {
          ref: { type: 'string' },
          selector: { type: 'string' },
          option: { type: 'string' },
          tabId: { type: 'string' },
        },
        required: ['option'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'browser_scroll',
      description: 'Scroll the active browser tab viewport.',
      parameters: {
        type: 'object',
        properties: {
          direction: { type: 'string', enum: ['up', 'down', 'top', 'bottom'] },
          amount: { type: 'number', description: 'Pixels to scroll for up/down (default 520).' },
          tabId: { type: 'string' },
        },
        required: ['direction'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'browser_find_text',
      description: 'Highlight and search for text inside the active tab.',
      parameters: {
        type: 'object',
        properties: {
          query: { type: 'string' },
          tabId: { type: 'string' },
        },
        required: ['query'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'browser_extract_information',
      description: 'Extract lines matching a query plus detected prices with source URL from the active tab.',
      parameters: {
        type: 'object',
        properties: {
          query: { type: 'string' },
          tabId: { type: 'string' },
        },
        required: ['query'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'browser_take_screenshot',
      description: 'Capture a screenshot of the visible browser viewport (desktop mode). Only analyzed visually when the active AI model supports image input.',
      parameters: { type: 'object', properties: { tabId: { type: 'string' } } },
    },
  },
  {
    type: 'function',
    function: {
      name: 'browser_switch_tab',
      description: 'Switch the visible active tab by tab ID.',
      parameters: {
        type: 'object',
        properties: { tabId: { type: 'string' } },
        required: ['tabId'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'browser_open_tab',
      description: 'Open a new tab inside VISION browser, optionally navigating to a URL.',
      parameters: {
        type: 'object',
        properties: {
          url: { type: 'string' },
          activate: { type: 'boolean' },
        },
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'browser_close_tab',
      description: 'Close a tab by tab ID.',
      parameters: {
        type: 'object',
        properties: { tabId: { type: 'string' } },
        required: ['tabId'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'browser_download',
      description: 'Download a file from an http(s) URL into the user Downloads folder. Always pauses for user confirmation.',
      parameters: {
        type: 'object',
        properties: {
          url: { type: 'string' },
          tabId: { type: 'string' },
        },
        required: ['url'],
      },
    },
  },
];

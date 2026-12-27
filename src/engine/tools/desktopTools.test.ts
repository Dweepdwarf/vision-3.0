import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  VISION_TOOL_REGISTRY,
  detectDirectBrowserIntent,
  executeVisionTool,
  type BrowserToolContext,
} from './DesktopToolEngine';

const noopCtx: BrowserToolContext = {
  openWebsite: () => {},
  searchWeb: () => {},
  manageTabs: () => '1 tab open',
  summarizePage: () => 'Summary ready',
  explainSelection: () => 'Explanation ready',
  compareTabs: () => 'Comparison ready',
};

describe('DesktopToolEngine', () => {
  it('registers all 11 required browser and desktop tools', () => {
    const expected = [
      'open_website', 'search_web', 'manage_tabs', 'summarize_page', 'explain_selection', 'compare_tabs',
      'desktop_open_app', 'desktop_find_file', 'desktop_open_folder', 'desktop_create_file', 'desktop_system_setting',
    ];
    for (const name of expected) {
      assert.ok(name in VISION_TOOL_REGISTRY, `Missing tool ${name}`);
    }
  });

  it('requires confirmation for sensitive desktop actions', async () => {
    const rec = await executeVisionTool('desktop_create_file', { path: 'notes.txt' }, noopCtx);
    assert.equal(rec.status, 'pending_confirmation');
  });

  it('rejects non-http URLs safely', async () => {
    const rec = await executeVisionTool('open_website', { url: 'javascript:alert(1)' }, noopCtx);
    assert.equal(rec.status, 'error');
  });

  it('detects direct open website and search intents', () => {
    assert.deepEqual(detectDirectBrowserIntent('open wikipedia.org'), {
      name: 'open_website',
      args: { url: 'https://wikipedia.org' },
    });
    assert.deepEqual(detectDirectBrowserIntent('search for black holes'), {
      name: 'search_web',
      args: { query: 'black holes' },
    });
    assert.equal(detectDirectBrowserIntent('tell me a joke'), null);
  });
});

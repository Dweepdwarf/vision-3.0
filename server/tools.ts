import type { ToolCallRecord } from '../src/types/vision';

export interface ServerToolRequest {
  name: string;
  arguments: Record<string, unknown>;
  confirmed?: boolean;
}

const DESKTOP_ONLY_TOOLS = new Set([
  'desktop_open_app',
  'desktop_find_file',
  'desktop_open_folder',
  'desktop_create_file',
  'desktop_system_setting',
]);

const CONFIRMATION_REQUIRED_TOOLS = new Set([
  'desktop_create_file',
  'desktop_system_setting',
  'desktop_open_app',
]);

/**
 * Strictly safe server-side tool execution handler.
 * Never executes arbitrary shell commands or accesses arbitrary OS paths.
 * In web preview mode, desktop OS tools honestly report that the native
 * Electron desktop bridge is required.
 */
export function executeServerTool(req: ServerToolRequest): ToolCallRecord {
  const id = `tool-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
  const executedAt = new Date().toISOString();

  if (CONFIRMATION_REQUIRED_TOOLS.has(req.name) && !req.confirmed) {
    return {
      id,
      name: req.name,
      arguments: req.arguments,
      status: 'pending_confirmation',
      result: `Confirmation required before executing ${req.name}.`,
      runtime: 'web_preview',
      executedAt,
    };
  }

  if (DESKTOP_ONLY_TOOLS.has(req.name)) {
    return {
      id,
      name: req.name,
      arguments: req.arguments,
      status: 'unsupported_runtime',
      result: `The action "${req.name}" requires the native VISION desktop app (Electron bridge with explicit OS permissions). It is not available in the sandboxed web preview.`,
      runtime: 'web_preview',
      executedAt,
    };
  }

  return {
    id,
    name: req.name,
    arguments: req.arguments,
    status: 'error',
    error: `Unknown server tool: ${req.name}`,
    runtime: 'web_preview',
    executedAt,
  };
}

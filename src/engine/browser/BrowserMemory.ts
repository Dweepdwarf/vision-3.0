import { redactSensitiveText } from './BrowserActionValidator';
import type { BrowserActionLogEntry, BrowserToolName } from './types';

export interface RememberedFact {
  id: string;
  url: string;
  title: string;
  fact: string;
  timestamp: string;
}

/**
 * Stores compact non-sensitive browsing context, extracted facts with source URLs,
 * and executed browser action logs. Strictly excludes passwords, cookies, and tokens.
 */
export class BrowserMemory {
  private actionLog: BrowserActionLogEntry[] = [];
  private facts: RememberedFact[] = [];
  private maxLog = 80;
  private maxFacts = 40;

  public recordAction(entry: Omit<BrowserActionLogEntry, 'id' | 'timestamp'>): BrowserActionLogEntry {
    const saved: BrowserActionLogEntry = {
      ...entry,
      id: `bact-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      summary: redactSensitiveText(entry.summary).slice(0, 240),
      timestamp: new Date().toISOString(),
    };
    this.actionLog = [saved, ...this.actionLog].slice(0, this.maxLog);
    return saved;
  }

  public rememberFact(url: string, title: string, fact: string): void {
    const clean = redactSensitiveText(fact).trim().slice(0, 320);
    if (!clean) return;
    this.facts = [
      {
        id: `bfact-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        url,
        title: title.slice(0, 120),
        fact: clean,
        timestamp: new Date().toISOString(),
      },
      ...this.facts,
    ].slice(0, this.maxFacts);
  }

  public getActionLog(limit = 16): BrowserActionLogEntry[] {
    return this.actionLog.slice(0, limit);
  }

  public getFacts(limit = 12): RememberedFact[] {
    return this.facts.slice(0, limit);
  }

  public countToolCalls(tool: BrowserToolName): number {
    return this.actionLog.filter((e) => e.tool === tool).length;
  }

  public clear(): void {
    this.actionLog = [];
    this.facts = [];
  }
}

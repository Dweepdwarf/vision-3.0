import type { BrowserTaskPlan, BrowserTaskStep, BrowserToolName } from './types';

/**
 * Tracks multi-step AI browser task execution with real AbortController cancellation
 * and explicit step states so the user can monitor or stop any task immediately.
 */
export class BrowserTaskPlanner {
  private currentPlan: BrowserTaskPlan | null = null;
  private abortCtrl: AbortController | null = null;

  public startTask(goal: string): { plan: BrowserTaskPlan; signal: AbortSignal } {
    this.abort();
    const ac = new AbortController();
    this.abortCtrl = ac;
    this.currentPlan = {
      id: `btask-${Date.now()}`,
      goal: goal.slice(0, 240),
      status: 'running',
      steps: [],
      startedAt: new Date().toISOString(),
    };
    return { plan: this.clonePlan()!, signal: ac.signal };
  }

  public addStep(tool: BrowserToolName | undefined, description: string, status: BrowserTaskStep['status'] = 'running'): string {
    if (!this.currentPlan) return '';
    const id = `bstep-${this.currentPlan.steps.length + 1}-${Date.now()}`;
    this.currentPlan.steps.push({
      id,
      index: this.currentPlan.steps.length + 1,
      tool,
      description: description.slice(0, 180),
      status,
    });
    return id;
  }

  public updateStep(stepId: string, status: BrowserTaskStep['status'], resultSummary?: string): void {
    if (!this.currentPlan) return;
    const step = this.currentPlan.steps.find((s) => s.id === stepId);
    if (!step) return;
    step.status = status;
    if (resultSummary !== undefined) step.resultSummary = resultSummary.slice(0, 220);
    if (status === 'awaiting_confirmation') {
      this.currentPlan.status = 'awaiting_confirmation';
    } else if (status === 'running' && this.currentPlan.status === 'awaiting_confirmation') {
      this.currentPlan.status = 'running';
    }
  }

  public finishTask(status: 'completed' | 'failed' | 'cancelled'): void {
    if (!this.currentPlan) return;
    this.currentPlan.status = status;
    this.currentPlan.finishedAt = new Date().toISOString();
    if (status === 'cancelled') {
      for (const s of this.currentPlan.steps) {
        if (s.status === 'running' || s.status === 'pending' || s.status === 'awaiting_confirmation') {
          s.status = 'cancelled';
        }
      }
    }
    this.abortCtrl = null;
  }

  public abort(): void {
    if (this.abortCtrl) {
      this.abortCtrl.abort();
      this.abortCtrl = null;
    }
    if (this.currentPlan && (this.currentPlan.status === 'running' || this.currentPlan.status === 'awaiting_confirmation')) {
      this.finishTask('cancelled');
    }
  }

  public getPlan(): BrowserTaskPlan | null {
    return this.clonePlan();
  }

  private clonePlan(): BrowserTaskPlan | null {
    if (!this.currentPlan) return null;
    return {
      ...this.currentPlan,
      steps: this.currentPlan.steps.map((s) => ({ ...s })),
    };
  }
}

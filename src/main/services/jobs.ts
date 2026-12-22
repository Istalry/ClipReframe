/** Tracks in-flight cancellable jobs by id so `*:cancel` IPC calls can abort them. */
export class JobRegistry {
  private readonly controllers = new Map<string, AbortController>();
  private readonly userJobs = new Set<string>();

  start(jobId: string): AbortSignal {
    this.cancel(jobId);
    const controller = new AbortController();
    this.controllers.set(jobId, controller);
    return controller.signal;
  }

  /** Start a job whose result the user is waiting for: an update must not interrupt it. */
  startUserJob(jobId: string): AbortSignal {
    const signal = this.start(jobId);
    this.userJobs.add(jobId);
    return signal;
  }

  /** True until the job has really ended, so a cancelled export still counts while it cleans up. */
  hasUserJob(): boolean {
    return this.userJobs.size > 0;
  }

  finish(jobId: string): void {
    this.controllers.delete(jobId);
    this.userJobs.delete(jobId);
  }

  cancel(jobId: string): boolean {
    const controller = this.controllers.get(jobId);
    if (!controller) {
      return false;
    }
    controller.abort();
    this.controllers.delete(jobId);
    return true;
  }

  cancelAll(): void {
    for (const id of [...this.controllers.keys()]) {
      this.cancel(id);
    }
  }
}

export const jobs = new JobRegistry();

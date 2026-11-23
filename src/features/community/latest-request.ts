/** One in-flight read per panel. Invalidation fences even transports that ignore abort. */
export class LatestRequest<T> {
  private generation = 0;
  private flight: Promise<void> | null = null;
  private controller: AbortController | null = null;
  constructor(
    private read: (signal: AbortSignal) => Promise<T>,
    private commit: (value: T) => void,
    private fail: () => void,
  ) {}
  refresh(): Promise<void> {
    if (this.flight) return this.flight;
    const version = this.generation;
    const controller = new AbortController();
    this.controller = controller;
    const task = (async () => {
      try {
        const value = await this.read(controller.signal);
        if (version === this.generation) this.commit(value);
      } catch {
        if (version === this.generation) this.fail();
      }
    })();
    this.flight = task;
    void task.finally(() => {
      if (this.flight === task) this.flight = null;
    });
    return task;
  }
  invalidate() {
    this.generation++;
    this.controller?.abort();
    this.flight = null;
  }
}

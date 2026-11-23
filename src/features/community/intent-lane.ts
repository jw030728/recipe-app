/** Serialize one boolean resource; intermediate intentions may be collapsed, never abort writes. */
export class IntentLane {
  private desired = false;
  private version = 0;
  private running = false;
  private disposed = false;
  constructor(
    private send: (value: boolean) => Promise<void>,
    private pending: (value: boolean) => void,
    private settled: (failed: boolean) => void,
  ) {}
  set(value: boolean) {
    if (this.disposed) return;
    this.desired = value;
    this.version++;
    if (!this.running) void this.drain();
  }
  dispose() {
    this.disposed = true;
  }
  private async drain() {
    this.running = true;
    this.pending(true);
    let failed = false;
    while (!this.disposed) {
      const version = this.version,
        value = this.desired;
      try {
        await this.send(value);
        failed = false;
      } catch {
        failed = true;
      }
      if (this.disposed) break;
      if (version === this.version || (!failed && value === this.desired))
        break;
    }
    this.running = false;
    if (!this.disposed) {
      this.pending(false);
      this.settled(failed);
    }
  }
}

// Maps emulated time (instruction cycles) onto the audio clock. The emulator runs in lock-step with
// wall-clock time, so one anchor plus the cycle rate is enough; we re-anchor if we fall behind or run
// too far ahead (a stalled tab, a debugger pause).

export class EdgeClock {
  private anchorCycle = 0;
  private anchorTime = 0;
  private anchored = false;

  private readonly cyclesPerSec: number;
  /** How far ahead of the audio clock we schedule: absorbs frame-timing jitter. */
  readonly latency: number;

  constructor(cyclesPerSec: number, latency = 0.08) {
    this.cyclesPerSec = cyclesPerSec;
    this.latency = latency;
  }

  /** Call once per frame with the emulated cycle at the start of the frame and the audio clock now. */
  sync(cycleNow: number, audioNow: number): void {
    if (this.anchored) {
      const lead = this.timeOf(cycleNow) - audioNow;
      if (lead >= 0.01 && lead <= this.latency * 4) return;
    }
    this.anchorCycle = cycleNow;
    this.anchorTime = audioNow + this.latency;
    this.anchored = true;
  }

  timeOf(cycle: number): number {
    return this.anchorTime + (cycle - this.anchorCycle) / this.cyclesPerSec;
  }

  reset(): void {
    this.anchored = false;
  }
}

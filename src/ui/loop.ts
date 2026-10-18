// Frame pacing: turns wall-clock frame times into emulated milliseconds, without letting a long
// pause (hidden tab, debugger) make the machine race to catch up.

export const MAX_FRAME_MS = 100;

export class Pacer {
  private last: number | null = null;

  /** Emulated ms to run for a frame at wall-clock time `now` (ms), at `speed`x. */
  advance(now: number, speed = 1): number {
    const dt = this.last === null ? 0 : Math.min(Math.max(now - this.last, 0), MAX_FRAME_MS);
    this.last = now;
    return dt * speed;
  }

  /** Forget the last frame time (call when resuming from a pause). */
  reset(): void {
    this.last = null;
  }
}

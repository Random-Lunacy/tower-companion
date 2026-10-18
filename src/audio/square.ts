// Turns the speaker's timestamped level changes into audio samples. Pure code (no Web Audio), so the
// AudioWorklet is a thin shell around it and it can be unit-tested in Node.

export class SquareRenderer {
  private frames: number[] = [];
  private levels: number[] = [];
  private head = 0;
  private level = 0;
  private smooth = 0;
  private xPrev = 0;
  private yPrev = 0;

  /** Queue level changes; `frames` are absolute output sample indices, in increasing order. */
  push(frames: ArrayLike<number>, levels: ArrayLike<number>): void {
    for (let i = 0; i < frames.length; i++) {
      this.frames.push(frames[i]);
      this.levels.push(levels[i]);
    }
  }

  get pending(): number {
    return this.frames.length - this.head;
  }

  clear(): void {
    this.frames.length = this.levels.length = 0;
    this.head = 0;
  }

  /**
   * Fill `out` with samples for output frames [startFrame, startFrame + out.length).
   * The square wave is lightly low-passed (softens clicks) and DC-blocked (the speaker line idles
   * at either level).
   */
  render(out: Float32Array, startFrame: number, amplitude = 0.5): void {
    for (let i = 0; i < out.length; i++) {
      const frame = startFrame + i;
      while (this.head < this.frames.length && this.frames[this.head] <= frame) this.level = this.levels[this.head++];
      this.smooth += (this.level - this.smooth) * 0.5;
      const y = this.smooth - this.xPrev + 0.995 * this.yPrev;
      this.xPrev = this.smooth;
      this.yPrev = y;
      out[i] = y * amplitude;
    }
    if (this.head > 4096) {
      this.frames.splice(0, this.head);
      this.levels.splice(0, this.head);
      this.head = 0;
    }
  }
}

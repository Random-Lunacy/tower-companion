// Speaker on R10: record level changes with their cycle timestamps. The browser turns this into a
// square wave (M4); tests and the CLI just inspect the edge log.

export interface SpeakerEdge {
  cycle: number;
  level: number;
}

export class Speaker {
  level = 0;
  edges: SpeakerEdge[] = [];
  /** Keep memory bounded when nobody drains the log. */
  maxEdges = 1 << 16;

  update(r: number, cycle: number): void {
    const level = (r >> 10) & 1;
    if (level === this.level) return;
    this.level = level;
    if (this.edges.length >= this.maxEdges) this.edges.splice(0, this.edges.length >> 1);
    this.edges.push({ cycle, level });
  }

  /** Returns and clears the recorded edges. */
  drain(): SpeakerEdge[] {
    const out = this.edges;
    this.edges = [];
    return out;
  }
}

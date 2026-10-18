// Three lamps on R5 (lower), R6 (middle), R7 (upper), driven through the 75494 (enabled while R4 is low).

export class Lamps {
  lower = false;
  middle = false;
  upper = false;

  update(r: number): void {
    const enabled = !(r & (1 << 4));
    this.lower = enabled && !!(r & (1 << 5));
    this.middle = enabled && !!(r & (1 << 6));
    this.upper = enabled && !!(r & (1 << 7));
  }

  get text(): string {
    return `${this.upper ? 'U' : '-'}${this.middle ? 'M' : '-'}${this.lower ? 'L' : '-'}`;
  }
}

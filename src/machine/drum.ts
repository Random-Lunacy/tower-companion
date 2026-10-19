// Rotation sensor / drum. One revolution produces 8 sensor pulses: a long "home" pulse (detent 0)
// followed by 7 short pulses (detents 1-7). Position 0 has no symbols over the lamps; 1-7 each carry three. The ROM's ROTDRUM routine
// (L040 / S03D in darktower.asm) measures each pulse's high time while the motor (R9) runs, treats a
// pulse longer than twice the previous short one as home, and counts short pulses from there.
// The motor only runs while R9 is set; time advances only then.

export interface DrumTiming {
  /** High time of a short pulse, in CPU instruction cycles. */
  shortHigh: number;
  /** High time of the home pulse. Must exceed 2x shortHigh. */
  longHigh: number;
  /** Low time between pulses. */
  gap: number;
}

export const DETENTS = 8;

export interface DrumState {
  motor: boolean; detent: number; sensor: boolean; remaining: number;
}

export class Drum {
  motor = false;
  /** Index (0 = home, 1-7) of the current or most recent pulse. */
  detent: number;
  /** Sensor output (high during a pulse). */
  sensor = false;
  private remaining: number;

  readonly timing: DrumTiming;

  constructor(timing: DrumTiming, startDetent = 3) {
    this.timing = timing;
    this.detent = startDetent;
    this.remaining = Math.floor(timing.gap / 2);
  }

  /** Advance one instruction cycle. */
  tick(): void {
    if (!this.motor) return;
    if (--this.remaining > 0) return;
    if (this.sensor) {
      this.sensor = false;
      this.remaining = this.timing.gap;
    } else {
      this.detent = (this.detent + 1) % DETENTS;
      this.sensor = true;
      this.remaining = this.detent === 0 ? this.timing.longHigh : this.timing.shortHigh;
    }
  }

  saveState(): DrumState {
    return { motor: this.motor, detent: this.detent, sensor: this.sensor, remaining: this.remaining };
  }

  restoreState(s: DrumState): void {
    this.motor = s.motor;
    this.detent = s.detent;
    this.sensor = s.sensor;
    this.remaining = s.remaining;
  }
}

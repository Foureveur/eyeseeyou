import { HZ } from './math.js';

// Left and right as seen from the audience. Unlike the shader, EyeMech uses
// OPENNESS, as in the original Epsilon convention. No assumed servo angles.
export function command(seq, x, y, left, right) {
  return {
    seq, time: seq / HZ, x, y,
    TL: 1 - left.upper, TR: 1 - right.upper,
    BL: 1 - left.lower, BR: 1 - right.lower
  };
}

// Pull on the hardware clock. Only the newest sample can be sent, even after
// a late poll. The caller owns transport, actuator limits and the watchdog.
export class EyeMechClock {
  constructor(hz = 50) {
    if (!Number.isFinite(hz) || hz <= 0 || hz > HZ) throw new RangeError('Fréquence EyeMech invalide');
    this.hz = hz;
    this.reset();
  }

  reset() {
    this.slot = -1;
  }

  poll(frame) {
    const slot = Math.floor(frame.mech.seq * this.hz / HZ);
    if (slot <= this.slot) return null;
    this.slot = slot;
    return { ...frame.mech };
  }
}

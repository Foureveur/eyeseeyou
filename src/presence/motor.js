import { DT, axis, clamp, ease, follow } from './math.js';

const X_MAX = 28, Y_MAX = 20; // degrees

// Linear part of Harwood et al.'s duration–amplitude observations (4–20°).
// Extending the same fit to shorter/longer excursions is an animation choice.
export const duration = degrees => .024 + .00265 * degrees;

class Fixation {
  constructor(random) {
    this.r = random;
    this.x = this.y = this.vx = this.vy = 0;
    this.tx = this.ty = 0;
    this.wait = .66;
    this.elapsed = 0;
    this.flight = 0;
    this.phase = 0;
    this.count = 0;
  }

  tick(a, quiet, suppress) {
    if (quiet) {
      this.x = this.y = this.vx = this.vy = this.tx = this.ty = this.flight = 0;
      this.wait = .32;
      return;
    }
    // A correlated velocity drives a leaky integrator. Coordinates are degrees.
    this.vx = this.vx * .91 + this.r(-.22, .22);
    this.vy = this.vy * .91 + this.r(-.16, .16);
    this.phase = (this.phase + 2 * Math.PI * this.r(65, 87) * DT) % (2 * Math.PI);
    this.tx = Math.sin(this.phase) * .0014;
    this.ty = Math.sin(this.phase + 1.1) * .0009;
    if (suppress) {
      this.wait = Math.max(.17, this.wait);
      this.flight = 0;
      this.x = follow(this.x, 0, .024);
      this.y = follow(this.y, 0, .024);
      return;
    }
    if (this.flight) {
      this.elapsed += DT;
      const t = clamp(this.elapsed / this.flight);
      this.x = this.originX + this.dx * ease(t);
      this.y = this.originY + this.dy * ease(t);
      if (t >= 1) this.flight = 0;
      return;
    }
    this.x += (this.vx - 1.1 * this.x) * DT;
    this.y += (this.vy - 1.1 * this.y) * DT;
    this.wait -= DT;
    if (this.wait <= 0) {
      this.originX = this.x;
      this.originY = this.y;
      // Mix recentring and exploratory steps, with a bias toward the horizontal.
      const polarity = Math.abs(this.x) > .086 ? -Math.sign(this.x) : (this.r() < .5 ? 1 : -1);
      this.dx = -.88 * this.x + polarity * this.r(.063, .224);
      this.dy = -.83 * this.y + this.r(-.12, .12);
      this.flight = duration(Math.hypot(this.dx, this.dy));
      this.elapsed = 0;
      this.wait = this.r(.26, .64) + this.r() ** 2 * .74 - .15 * a.arousal;
      this.count++;
    }
  }
}

export class Motor {
  constructor(random, microRandom) {
    this.r = random;
    this.fix = new Fixation(microRandom);
    this.x = this.y = 0;
    this.commonX = this.commonY = this.tremorX = this.tremorY = 0;
    this.near = .16;
    this.lidY = 0;
    this.lockout = this.lag = this.flight = this.remaining = 0;
    this.revision = 0;
    this.count = 0;
    this.started = 0;
  }

  start(dx, dy, distance, speed) {
    // Program a ballistic movement once. Newly observed targets can influence
    // the correction after landing but cannot bend the movement in flight.
    this.started = distance;
    this.originX = this.x;
    this.originY = this.y;
    const gain = this.r(.94, 1.01);
    this.dx = dx * gain;
    this.dy = dy * gain;
    this.remaining = this.flight = duration(distance) * this.r(.94, 1.08) / speed;
    this.lockout = this.flight + .082;
    this.lag = 0;
    this.count++;
  }

  tick(a, c, blinking) {
    const tx = a.x * X_MAX, ty = a.y * Y_MAX;
    const dx = tx - this.x, dy = ty - this.y;
    const error = Math.hypot(dx, dy);
    this.started = 0;
    this.lockout -= DT;
    this.near = follow(this.near, a.near, c.reduced ? .46 : .15);
    const quiet = c.reduced || c.motion === 0;
    if (quiet) {
      this.remaining = this.lag = 0;
      this.revision = a.revision;
      this.x = follow(this.x, tx, .42);
      this.y = follow(this.y, ty, .42);
    } else {
      this.lag = error > 2.45 ? this.lag + DT : 0;
      const intent = a.revision !== this.revision;
      if (this.lockout <= 0 && !this.remaining) {
        if ((intent && error > .68) || this.lag > .081) this.start(dx, dy, error, c.saccadeSpeed);
        this.revision = a.revision;
      }
      if (this.remaining > 0) {
        this.remaining = Math.max(0, this.remaining - DT);
        const t = 1 - this.remaining / this.flight;
        // Mildly skewed peak on larger excursions.
        const u = ease(t + .32 * clamp(this.flight / .09) * t * (1 - t));
        this.x = this.originX + u * this.dx;
        this.y = this.originY + u * this.dy;
      } else if (error <= 2.45 || (!intent && this.lockout > 0)) {
        // Velocity-limited pursuit also settles the small landing error.
        const gain = Math.min(1 - Math.exp(-DT * c.trackingSpeed / .05), DT * 32 * c.trackingSpeed / Math.max(.001, error));
        this.x += dx * gain;
        this.y += dy * gain;
      }
    }
    this.fix.tick(a, quiet, this.remaining > 0 || blinking || error > 1.4);
    const gain = c.motion * (error > .4 ? .58 : 1);
    this.commonX = axis((this.x + this.fix.x * gain * c.microGain) / X_MAX);
    this.commonY = axis((this.y + this.fix.y * gain * c.microGain) / Y_MAX);
    this.tremorX = this.fix.tx * gain * c.tremorGain / X_MAX;
    this.tremorY = this.fix.ty * gain * c.tremorGain / Y_MAX;
    this.lidY = follow(this.lidY, this.commonY, this.commonY > this.lidY ? .012 : .006);
  }
}

// Convergence is capped symmetrically at the edge so the mean stays on target.
// near is a proxy for inverse distance, not a measured focal distance.
export function halfVergence(x, near) {
  return Math.min(1 - Math.abs(x), Math.atan(.097 * near) * 180 / Math.PI / X_MAX);
}

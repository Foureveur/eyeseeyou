import { clamp, DT, ease, follow } from './math.js';

export class Blinks {
  constructor(random) {
    this.r = random;
    this.left = this.right = 0;
    this.wetness = 1;
    this.elapsed = 0;
    this.length = 0;
    this.age = 1;
    this.double = false;
    this.wait = this.r(1.65, 4.65);
    this.count = this.partials = this.reflexes = 0;
  }

  start(a, reflex, c) {
    const {reduced} = c;
    const partial = !reflex && this.r() < c.partials;
    const scale = (partial ? .83 : 1) * (1 + .21 * a.fatigue + .06 * a.warmth);
    this.amplitude = partial ? this.r(.44, .85) : 1;
    this.down = reflex ? this.r(.052, .071) : clamp(this.r(.074, .1) * scale, .052, .129);
    this.hold = partial ? .007 : this.r(.023, .044);
    this.up = this.r(.133, .188) * scale;
    this.down /= c.blinkSpeed;
    this.hold /= c.blinkSpeed;
    this.up /= c.blinkSpeed;
    this.skew = this.r(-.009, .009) * c.skew / c.blinkSpeed;
    this.elapsed = 0;
    this.length = this.down + this.hold + this.up + Math.abs(this.skew);
    this.age = 0;
    this.double = !reflex && !this.double && !reduced && this.r() < .055;
    this.wait = this.double ? this.r(.13, .24) : this.r(1.7, 4.3) + this.r() ** 2 * 4.05;
    this.count++;
    if (partial) this.partials++;
    if (reflex) this.reflexes++;
  }

  closure(t) {
    if (t <= 0) return 0;
    if (t < this.down) return this.amplitude * ease(t / this.down);
    const u = clamp((t - this.down - this.hold) / this.up);
    // Linger briefly at contact, then recover quickly with a long soft tail.
    return this.amplitude * (1 - ease(u + .5 * u * (1 - u)));
  }

  tick(a, c, forced, jump) {
    this.age += DT;
    this.wetness *= Math.exp(-DT / 8.6);
    if (!this.length) {
      const rate = (1 + .49 * a.fatigue - .32 * a.tension + .11 * a.warmth)
        * (1 - .63 * a.surprise);
      this.wait -= DT * c.blinkRate * rate;
      const coupled = jump > 9 && this.age > 1.35 && this.r() < .19 && c.blinkRate > 0;
      if (forced || a.reflex || coupled || this.wait <= 0) this.start(a, forced || a.reflex, c);
    }
    if (this.length) {
      this.elapsed += DT;
      this.left = this.closure(this.elapsed - Math.max(0, this.skew));
      this.right = this.closure(this.elapsed + Math.min(0, this.skew));
      this.wetness = Math.max(this.wetness, this.left, this.right);
      if (this.elapsed >= this.length) this.length = 0;
    }
  }
}

export class Vitals {
  constructor(random) {
    this.r = random;
    this.breath = this.phase = this.hippus = this.pulse = 0;
    this.accommodation = .16;
    this.pupil = .402;
    this.dilation = 0;
    this.lidShift = this.squint = this.asymmetry = 0;
  }

  tick(a, c, near, light) {
    this.phase = (this.phase + DT * (.189 + .09 * a.arousal) * Math.PI * 2) % (Math.PI * 2);
    this.breath = Math.sin(this.phase) * (c.reduced ? .12 : 1);
    this.accommodation = follow(this.accommodation, near, .255);
    this.pulse = this.pulse * .996 + this.r(-.07, .07);
    this.hippus = follow(this.hippus, this.pulse, .65);
    this.dilation = follow(this.dilation, a.arousal + .17 * a.warmth, .58);
    const diameter = clamp(.611 - .376 * light ** .63 - .05 * this.accommodation
      + .083 * this.dilation + .017 * this.hippus + .004 * this.breath, .16, .68);
    this.pupil = follow(this.pupil, diameter, diameter < this.pupil ? c.contraction : c.dilation);

    // Independent, low-bandwidth expressive channels under the blink envelope.
    this.lidShift = follow(this.lidShift, .17 * a.fatigue - .052 * a.arousal
      - .09 * a.surprise - .054 * (a.curiosity - .45) + .008 * this.breath, .105);
    this.squint = follow(this.squint, .089 * a.warmth + .079 * (a.tension - .36)
      + (a.state === 'recherche' ? .031 : 0), .19);
    this.asymmetry = follow(this.asymmetry, a.state === 'exploration' ? .034 * a.curiosity : 0, .18);
  }
}

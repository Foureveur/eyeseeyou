import { DT, HZ, axis, clamp, follow, stream, value } from './math.js';
import { Attention, observe } from './attention.js';
import { Motor, halfVergence } from './motor.js';
import { Blinks, Vitals } from './physiology.js';
import { command } from './eyemech.js';
export { EyeMechClock } from './eyemech.js';
export { HZ } from './math.js';

const VISUAL_DELAY = 26; // ticks at 240 Hz
const LIGHT_DELAY = 51;

function options(s) {
  return {
    personality: s.personality ?? 'neutral',
    curiosity: value(s.curiosity, .5),
    tension: value(s.tension, .5),
    fatigue: value(s.fatigue, .15),
    motion: value(s.motion, 1, 0, 6),
    blinkRate: value(s.blinkRate, 1, 0, 10),
    saccadeSpeed: value(s.saccadeSpeed, 1, .05, 6),
    trackingSpeed: value(s.trackingSpeed, 1, .05, 7),
    microGain: value(s.microGain, 1, 0, 25),
    tremorGain: value(s.tremorGain, 1, 0, 150),
    blinkSpeed: value(s.blinkSpeed, 1, .05, 5),
    partials: value(s.partials, .22),
    skew: value(s.skew, 1, 0, 6),
    contraction: value(s.contraction, .285, .005, 10),
    dilation: value(s.dilation, 1.22, .005, 15),
    reduced: !!s.reduced
  };
}

function eye(side, x, y, lidY, pupil, blink, shift, squint, asymmetry) {
  const upper = clamp(.12 + shift - (lidY > 0 ? .13 : .32) * lidY
    + side * (.008 + asymmetry));
  const lower = clamp(.08 + squint + .12 * lidY - side * .005);
  return {
    x, y, pupil, blink,
    upper: upper + (1 - upper) * blink,
    lower: lower + (1 - lower) * blink
  };
}

/**
 * Standalone binocular simulation. step() holds its observation for dt seconds.
 * Each returned frame is a snapshot, independent of subsequent steps.
 * See docs/COMPORTEMENT.md for coordinates and manual/automatic precedence.
 */
export class Presence {
  constructor({ seed = 431 } = {}) {
    this.reset(seed);
  }

  reset(seed = this.seed) {
    this.seed = seed >>> 0;
    this.seq = this.fraction = 0;
    this.visual = Array(VISUAL_DELAY).fill(null);
    this.light = new Float64Array(LIGHT_DELAY).fill(.45);
    this.attention = new Attention(stream(this.seed));
    this.motor = new Motor(stream(this.seed ^ 0x452821e6), stream(this.seed ^ 0x38d01377));
    this.blinks = new Blinks(stream(this.seed ^ 0x299f31d0));
    this.vitals = new Vitals(stream(this.seed ^ 0x082efa98));
    this.attentionTime = this.engagement = this.movement = 0;
    this.force = false;
    this.frame = this.snapshot();
    return this.frame;
  }

  blink() {
    this.force = true;
  }

  step(dt, input = {}, settings = {}) {
    if (!Number.isFinite(dt) || dt < 0) throw new RangeError('Durée invalide');
    const target = observe(input);
    const light = value(input.light, .45);
    const c = options(settings);
    const total = this.fraction + dt * HZ;
    const steps = Math.floor(total + 1e-9);
    this.fraction = total - steps;
    for (let i = 0; i < steps; i++) {
      const vi = this.seq % VISUAL_DELAY, li = this.seq % LIGHT_DELAY;
      this.attention.tick(this.visual[vi], c);
      // Read-only traces for expressive layers. A short aversion softens the
      // signal without forgetting the visitor. No inference of mutual gaze.
      const a = this.attention;
      const attending = a.state === 'contact' || a.state === 'exploration';
      this.engagement = follow(this.engagement, attending ? 1 : a.memory ? .32 : 0, .22);
      if (attending) this.attentionTime += DT;
      else if (!a.memory && this.engagement < .006) this.attentionTime = 0;
      this.movement = follow(this.movement, a.movement, .095);
      this.motor.tick(this.attention, c, this.blinks.length > 0);
      this.blinks.tick(this.attention, c, this.force, this.motor.started);
      this.vitals.tick(this.attention, c, this.motor.near, this.light[li]);
      this.force = false;
      this.visual[vi] = target;
      this.light[li] = light;
      this.seq++;
    }
    this.frame = this.snapshot(settings.manual, settings);
    return this.frame;
  }

  snapshot(manual, settings = {}) {
    const a = this.attention, m = this.motor, b = this.blinks, v = this.vitals;
    const coupled = settings.syncLids && !manual;
    const aim = settings.aim;
    const weight = value(aim?.weight, 0);
    const bl = manual ? Math.max(value(manual.blink), value(aim?.blink, 0)) : coupled ? (b.left + b.right) / 2 : b.left;
    const br = manual || coupled ? bl : b.right;
    const blink = (bl + br) / 2;
    const near = manual ? value(manual.near) : m.near;
    const pupil = manual ? value(manual.pupil, .4, .01, .96) : clamp(v.pupil * value(settings.pupilGain, 1, .01, 6), .01, .96);
    // Blend a live direction at the binocular output. The attention engine
    // keeps running during the gesture, ready to take over on release.
    const baseX = manual ? axis(manual.x) : m.commonX;
    const baseY = manual ? axis(manual.y) : axis(m.commonY - .073 * blink);
    const mx = weight ? baseX + (axis(aim.x) - baseX) * weight : baseX;
    const my = weight ? baseY + (axis(aim.y) - baseY) * weight : baseY;
    const x = manual ? mx : axis(mx + m.tremorX);
    const y = manual ? my : axis(my + m.tremorY);
    const convergence = halfVergence(x, near * value(settings.vergence, 1, 0, 6));
    const lidY = manual ? my : m.lidY + (my - m.lidY) * weight;
    const shift = manual ? 0 : v.lidShift;
    const squint = manual ? 0 : v.squint;
    const asymmetry = manual ? 0 : v.asymmetry;
    const left = eye(settings.syncLids ? 0 : -1, x + convergence, y, lidY, pupil, bl, shift, squint, asymmetry);
    const right = eye(settings.syncLids ? 0 : 1, x - convergence, y, lidY, pupil, br, shift, squint, asymmetry);
    return {
      time: this.seq / HZ, x, y, near, pupil, blink, left, right,
      state: manual ? 'manuel' : a.state, focus: manual ? 'cible' : a.focus,
      curiosity: a.curiosity, tension: a.tension, fatigue: a.fatigue,
      arousal: a.arousal, habituation: a.habituation,
      attentionTime: this.attentionTime, engagement: this.engagement, movement: this.movement,
      breath: manual ? 0 : v.breath, wetness: manual ? 1 : b.wetness,
      accommodation: manual ? near : v.accommodation,
      mech: command(this.seq, mx, my, left, right),
      stats: {
        saccades: m.count, microsaccades: m.fix.count, blinks: b.count,
        partials: b.partials, reflexes: b.reflexes
      }
    };
  }
}

import { DT, axis, clamp, follow, value } from './math.js';

// Biases, not fixed sequences. Contact pressure and habituation evolve separately.
const profiles = {
  neutral:  { curiosity: -.08, tension: -.10, patience: 1.0, warmth: 0 },
  curious:  { curiosity:  .32, tension: -.04, patience: .9,  warmth: .28 },
  charming: { curiosity:  .06, tension: -.21, patience: 1.1, warmth: 1 },
  uncanny:  { curiosity: -.14, tension:  .26, patience: 2.2, warmth: -.3 }
};

const focusLabels = { eyeL: 'œil G', eyeR: 'œil D', mouth: 'bouche' };

export function observe(input) {
  const t = input.target;
  if (!Number.isFinite(t?.x) || !Number.isFinite(t?.y)) return null;
  const face = t.kind === 'face';
  const near = value(t.near, face ? .38 : .24);
  // No face mesh is required. Geometry below is a staging fallback in angle space.
  const x = axis(t.x), y = axis(t.y), half = .039 + .095 * near;
  const points = {};
  if (face) {
    for (const key of ['eyeL', 'eyeR', 'mouth']) {
      const p = t.features?.[key];
      const px = key === 'mouth' ? x : x + (key === 'eyeL' ? -half : half);
      const py = key === 'mouth' ? y - 2.5 * half : y;
      points[key] = {
        x: axis(value(p?.x, px, x - .24, x + .24)),
        y: axis(value(p?.y, py, y - .48, y + .24))
      };
    }
  }
  return { x, y, near, face, points, revision: face ? t.revision : undefined, confidence: value(t.confidence ?? 1) };
}

export class Attention {
  constructor(random) {
    this.r = random;
    this.state = 'repos';
    this.focus = 'axe';
    this.x = this.y = 0;
    this.near = .16;
    this.revision = 0;
    this.dwell = this.r(1.15, 2.45);
    this.memory = null;
    this.absence = 0;
    this.search = 0;
    this.strain = 0;
    this.movement = 0;
    this.patience = 1;
    this.habituation = this.surprise = this.cooldown = 0;
    this.curiosity = .45;
    this.tension = .32;
    this.arousal = .28;
    this.fatigue = .15;
    this.preferredEye = this.r() < .5 ? 'eyeL' : 'eyeR';
    this.warmth = 0;
    this.reflex = false;
  }

  choose(state, focus, seconds) {
    this.state = state;
    this.focus = focus;
    this.dwell = seconds;
    this.revision++;
  }

  notice(target, reduced) {
    this.cooldown -= DT;
    this.surprise *= Math.exp(-DT / .58);
    this.movement *= Math.exp(-DT / .32);
    this.reflex = false;
    const last = this.memory;
    // Hysteresis covers short detector dropouts without reacquiring a new person.
    if (!target || target.confidence < (last ? .34 : .56)) {
      this.absence += DT;
      if (last && this.absence > .29) {
        this.memory = null;
        this.trace = { x: last.x, y: last.y, near: last.near };
        this.search = this.r(1.9, 3.9) + this.curiosity * 1.4;
        this.x = last.x;
        this.y = last.y;
        this.choose('recherche', 'trace', this.r(.27, .61));
      }
      return;
    }
    this.memory = target;
    this.absence = 0;
    // A voluntary switch between two stationary faces must not be interpreted
    // as one person lunging toward the camera. The counter identifies a change,
    // never a person. Keep group habituation and allow a fresh fixation.
    const switched = last && target.face && last.face && last.revision !== target.revision;
    if (!last || last.face !== target.face || switched) {
      this.trace = null;
      this.baselineX = target.x;
      this.baselineY = target.y;
      this.baselineZ = target.near;
      this.surprise = switched ? .24 : .85 - .38 * this.habituation;
      this.strain = 0;
      this.patience = this.r(.73, 1.25);
      this.choose('alerte', 'trace', this.r(.072, .165) * (1.2 - this.arousal * .5));
      return;
    }
    // Contrast against a short motion history, not the last image. A swipe at
    // 120 fps should still register when each individual step is very small.
    const jump = Math.hypot((target.x - this.baselineX) * 28, (target.y - this.baselineY) * 20);
    const rush = target.near - this.baselineZ;
    this.baselineX = follow(this.baselineX, target.x, .053);
    this.baselineY = follow(this.baselineY, target.y, .053);
    this.baselineZ = follow(this.baselineZ, target.near, .069);
    this.movement = Math.max(this.movement, clamp((jump - .19) * 2.8));
    if (this.cooldown <= 0 && (jump > 5.5 || rush > .19)) {
      this.surprise = 1;
      this.habituation *= .64;
      this.reflex = !reduced && (rush > .28 || (jump > 16 && this.r() < .26));
      this.cooldown = 1.1;
      this.strain *= .25;
      // Give a sudden motion priority over the current facial fixation or aversion.
      this.choose('alerte', 'trace', this.r(.066, .112));
    }
  }

  updateMind(c, profile) {
    const engaged = !!this.memory;
    this.habituation = follow(this.habituation, +engaged, engaged ? 19 : 8);
    const novelty = Number(engaged) * (1 - this.habituation);
    this.curiosity = follow(this.curiosity, clamp(c.curiosity + profile.curiosity
      + .26 * novelty + .2 * this.surprise - .18 * this.habituation), 1.4);
    this.tension = follow(this.tension, clamp(c.tension + profile.tension
      + .22 * this.strain + .34 * this.surprise - .15 * this.habituation), .68);
    this.arousal = follow(this.arousal, clamp(.11 + .16 * this.curiosity
      + .36 * this.tension + .15 * novelty + .54 * this.surprise - .22 * this.fatigue), .35);
    this.fatigue = follow(this.fatigue, clamp(c.fatigue + .18 * this.habituation
      - .09 * novelty + .09 * this.strain), 5.2);
    this.warmth = follow(this.warmth, profile.warmth * (engaged ? 1 : .45), .52);
  }

  fixate(first = false) {
    const t = this.memory;
    const linger = (1.45 - .86 * this.curiosity) * (.93 + .25 * this.tension);
    const key = this.r() < .63 ? this.preferredEye :
      (this.preferredEye === 'eyeL' ? 'eyeR' : 'eyeL');
    // Initiate eye contact along the viewer's axis before exploring features.
    const axisPreference = .41 - .29 * this.curiosity + .26 * (this.tension - .4);
    if (!t.face || first || this.movement > .41 || this.r() < axisPreference) {
      this.choose('contact', t.face ? 'axe' : 'pointeur', this.r(.62, 1.56) * linger);
    } else if (this.focus !== 'bouche' && this.r() < .14 + .25 * this.curiosity) {
      this.choose('exploration', 'bouche', this.r(.29, .72));
      this.key = 'mouth';
    } else {
      this.key = this.focus === focusLabels[key] ? (key === 'eyeL' ? 'eyeR' : 'eyeL') : key;
      this.choose('exploration', focusLabels[this.key], this.r(.43, 1.15) * linger);
    }
  }

  interact(profile, c) {
    const t = this.memory;
    if (this.absence > 0) return; // Hold the fixation during an uncertain detection.
    if (this.state === 'alerte') {
      if (this.dwell > 0) return;
      this.fixate(true);
    }
    if (this.state === 'détour') {
      this.strain = follow(this.strain, 0, .24);
      if (this.dwell > 0) return;
      this.fixate(true);
    }
    const social = t.face ? 1 : .28;
    this.strain = clamp(this.strain + DT * (social * (.205 + .112 * this.habituation
      + .108 * this.fatigue + .061 * this.tension) / (profile.patience * this.patience)
      - .62 * this.movement));
    if (this.dwell <= 0) {
      if (this.strain > .89 && this.movement < .22 && !c.reduced && c.motion > 0) {
        const side = Math.abs(t.x) > .52 ? -Math.sign(t.x) : (this.r() < .5 ? 1 : -1);
        this.x = axis(t.x + side * this.r(.20, .52) * c.motion);
        this.y = axis(t.y + this.r(-.32, .09) * c.motion);
        this.near = t.near * .45;
        this.patience = this.r(.68, 1.34);
        this.choose('détour', 'hors champ', this.r(.4, 1.26) * (1.3 - .5 * this.curiosity));
        return;
      }
      if (c.reduced || !c.motion) this.strain = 0;
      this.fixate(c.reduced || !c.motion);
    }
    const point = this.state === 'exploration' && t.face ? t.points[this.key] : t;
    this.x = axis(t.x + (point.x - t.x) * c.motion);
    this.y = axis(t.y + (point.y - t.y) * c.motion);
    this.near = t.near;
  }

  alone(c) {
    const gain = c.motion * (c.reduced ? .24 : 1);
    this.strain = follow(this.strain, 0, .8);
    if (this.state === 'recherche') {
      this.search -= DT;
      if (this.search > 0 && this.dwell <= 0) {
        // Look back at the disappearance point once in a while. As the trace
        // fades, centre the search closer to the audience than the empty edge.
        const revisit = this.r() < .29;
        const strength = revisit ? 1 : clamp(.38 + this.search * .17);
        const radius = revisit ? 0 : this.r(.09, .31) * gain;
        this.x = axis(this.trace.x * strength + (this.r() < .5 ? 1 : -1) * radius);
        this.y = axis(this.trace.y * strength + this.r(-.84, .71) * radius);
        this.near = this.trace.near * strength;
        this.choose('recherche', 'trace', this.r(.4, 1.39));
      }
      if (this.search > 0) return;
      this.trace = null;
      this.x = this.y = 0;
      this.near = .16;
      this.choose('repos', 'axe', this.r(1.65, 3.6));
    }
    if (this.dwell <= 0) {
      const home = this.focus !== 'axe' && this.r() < .56;
      const amplitude = this.r() < .22 ? this.r(.24, .45) : this.r(.064, .22);
      const r = home ? 0 : amplitude * gain * (.72 + .62 * this.curiosity);
      const angle = this.r(0, Math.PI * 2);
      this.x = Math.cos(angle) * r;
      this.y = Math.sin(angle) * r * .64;
      this.near = home ? .16 : this.r(.05, .24);
      this.choose('repos', home ? 'axe' : 'horizon',
        this.r(.74, 2.95) * (1.52 - this.curiosity) * (c.reduced ? 1.8 : 1));
    }
  }

  tick(target, c) {
    const profile = Object.hasOwn(profiles, c.personality) ? profiles[c.personality] : profiles.neutral;
    this.dwell -= DT;
    this.notice(target, c.reduced);
    this.updateMind(c, profile);
    if (this.memory) this.interact(profile, c);
    else this.alone(c);
  }
}

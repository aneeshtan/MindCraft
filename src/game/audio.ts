// Cotton-candy sound: soft WebAudio synth voices, generative music and speech.
// All audio is generated locally — no assets, fully offline.
//
// Shape of the thing:
//   sfx voices ─► sfx bus ─┐
//   music engine ─► duck ─► music volume ─┤
//   echo send ─► soft feedback delay ─────┴► master (mute) ─► low-pass ─► compressor ─► trim ─► soft clip ─► out
//
// Every sound effect is tuned to C major pentatonic (C D E G A), the same five notes
// the music uses, so nothing ever clashes however the game happens to trigger them.
//
// Nothing here may throw: with no AudioContext (headless browsers, old WebViews) or a
// suspended one (before the first tap) every call is a quiet no-op.
import { MusicEngine } from "./music";
import type { MusicMood } from "./music";

export type { MusicMood } from "./music";

// ---------------------------------------------------------------------------
// The graph
// ---------------------------------------------------------------------------

/** One set of buses on one context. Live play and offline analysis build the same thing. */
interface Kit {
  ctx: BaseAudioContext;
  /** sound effects go here */
  sfx: GainNode;
  /** send into the soft echo */
  space: GainNode;
  /** the music engine plays into here; this is the gain that ducks under speech */
  duck: GainNode;
  musicVol: GainNode;
  /** mute lives here */
  master: GainNode;
  rnd: () => number;
  noise: AudioBuffer | null;
}

const SFX_LEVEL = 0.8;
const MUSIC_LEVEL = 0.15;
const OUT_TRIM = 1.0;
/** how far the music drops while a word is being spoken */
const DUCK_LEVEL = 0.2;

/** Transparent below 0.55, then eases into a ceiling of 0.92 — a safety net, not an effect. */
function softClipCurve(): Float32Array<ArrayBuffer> {
  const n = 2049;
  const curve = new Float32Array(n);
  const knee = 0.55;
  const top = 0.92;
  for (let i = 0; i < n; i++) {
    const x = (i / (n - 1)) * 2 - 1;
    const a = Math.abs(x);
    const y = a <= knee ? a : knee + (top - knee) * Math.tanh((a - knee) / (top - knee));
    curve[i] = x < 0 ? -y : y;
  }
  return curve;
}

function buildKit(c: BaseAudioContext, rnd: () => number): Kit {
  const clip = c.createWaveShaper();
  clip.curve = softClipCurve();
  clip.connect(c.destination);

  const trim = c.createGain();
  trim.gain.value = OUT_TRIM;
  trim.connect(clip);

  // glue + a ceiling for the moments several things fire at once
  const comp = c.createDynamicsCompressor();
  comp.threshold.value = -20;
  comp.knee.value = 14;
  comp.ratio.value = 4;
  comp.attack.value = 0.004;
  comp.release.value = 0.22;
  comp.connect(trim);

  // take the glassy top off everything
  const lp = c.createBiquadFilter();
  lp.type = "lowpass";
  lp.frequency.value = 7200;
  lp.Q.value = 0.5;
  lp.connect(comp);

  const master = c.createGain();
  master.gain.value = 1;
  master.connect(lp);

  const sfx = c.createGain();
  sfx.gain.value = SFX_LEVEL;
  sfx.connect(master);

  const musicVol = c.createGain();
  musicVol.gain.value = MUSIC_LEVEL;
  musicVol.connect(master);
  const duck = c.createGain();
  duck.connect(musicVol);

  // a soft, dark feedback echo — the only "room" the sound effects get
  const space = c.createGain();
  const delay = c.createDelay(1);
  delay.delayTime.value = 0.27;
  const dlp = c.createBiquadFilter();
  dlp.type = "lowpass";
  dlp.frequency.value = 2000;
  const fb = c.createGain();
  fb.gain.value = 0.3;
  space.connect(delay);
  delay.connect(dlp);
  dlp.connect(fb).connect(delay);
  dlp.connect(sfx);

  return { ctx: c, sfx, space, duck, musicVol, master, rnd, noise: null };
}

// ---------------------------------------------------------------------------
// Voices — small building blocks every effect is made from
// ---------------------------------------------------------------------------

const PENT = [0, 2, 4, 7, 9];
/** Pentatonic degree → Hz. P(0) = C4, P(5) = C5, P(10) = C6; negatives go down. */
function P(i: number): number {
  const oct = Math.floor(i / 5);
  const semi = oct * 12 + PENT[i - oct * 5];
  return 261.63 * Math.pow(2, semi / 12);
}

/** A few cents of drift so a sound repeated twenty times is never the same sound. */
function vary(k: Kit, cents = 12): number {
  return Math.pow(2, ((k.rnd() * 2 - 1) * cents) / 1200);
}

function pick<T>(k: Kit, list: T[]): T {
  return list[Math.floor(k.rnd() * list.length) % list.length];
}

/** Percussive envelope: quick linear rise, exponential fall, landed on exact zero. */
function perc(k: Kit, t: number, attack: number, dur: number, peak: number): GainNode {
  const g = k.ctx.createGain();
  const p = g.gain;
  p.setValueAtTime(0, t);
  p.linearRampToValueAtTime(peak, t + attack);
  p.exponentialRampToValueAtTime(Math.max(1e-5, peak * 0.002), t + dur);
  p.linearRampToValueAtTime(0, t + dur + 0.012);
  return g;
}

/** Held envelope for the voice-like sounds: rise, hold, fall — all linear, no edges. */
function held(k: Kit, t: number, attack: number, dur: number, release: number, peak: number): GainNode {
  const g = k.ctx.createGain();
  const p = g.gain;
  p.setValueAtTime(0, t);
  p.linearRampToValueAtTime(peak, t + attack);
  p.setValueAtTime(peak, t + Math.max(attack, dur - release));
  p.linearRampToValueAtTime(0, t + dur);
  return g;
}

function osc(k: Kit, type: OscillatorType, freq: number, t: number, stop: number): OscillatorNode {
  const o = k.ctx.createOscillator();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  o.start(t);
  o.stop(stop);
  return o;
}

interface PluckOpts {
  vol?: number;
  dur?: number;
  /** level of the knock partial two octaves up: 0 = pure, 0.4 = woody */
  bright?: number;
  send?: number;
}

/** Marimba / kalimba: a sine with a brief woody knock on top. */
function pluck(k: Kit, t: number, f: number, o: PluckOpts = {}): void {
  const { vol = 0.25, dur = 0.25, bright = 0.25, send = 0 } = o;
  const end = t + dur + 0.03;
  const g = perc(k, t, 0.004, dur, vol);
  osc(k, "sine", f, t, end).connect(g);
  g.connect(k.sfx);
  if (bright > 0) {
    const g2 = perc(k, t, 0.002, Math.max(0.03, dur * 0.22), vol * bright * Math.min(1, 600 / f));
    osc(k, "sine", f * 4, t, end).connect(g2);
    g2.connect(k.sfx);
  }
  if (send > 0) {
    const s = k.ctx.createGain();
    s.gain.value = send;
    g.connect(s).connect(k.space);
  }
}

interface BellOpts {
  vol?: number;
  dur?: number;
  /** FM depth: how much "ting" the strike has */
  index?: number;
  send?: number;
}

/** Soft FM bell: the shimmer is only in the strike, the tail is nearly a pure sine. */
function bell(k: Kit, t: number, f: number, o: BellOpts = {}): void {
  const { vol = 0.2, dur = 0.6, index = 0.6, send = 0.25 } = o;
  const end = t + dur + 0.03;
  const car = osc(k, "sine", f, t, end);
  const mod = osc(k, "sine", f * 3, t, end);
  const depth = k.ctx.createGain();
  // higher bells get less shimmer so they never turn glassy
  const dev = index * f * Math.min(1, 900 / f);
  depth.gain.setValueAtTime(dev, t);
  depth.gain.exponentialRampToValueAtTime(Math.max(0.01, dev * 0.02), t + dur * 0.35);
  mod.connect(depth).connect(car.frequency);
  const g = perc(k, t, 0.006, dur, vol);
  car.connect(g).connect(k.sfx);
  if (send > 0) {
    const s = k.ctx.createGain();
    s.gain.value = send;
    g.connect(s).connect(k.space);
  }
}

interface BlipOpts {
  dur?: number;
  vol?: number;
  type?: OscillatorType;
  attack?: number;
}

/** Bubble / boop: one oscillator sliding from f0 to f1. */
function blip(k: Kit, t: number, f0: number, f1: number, o: BlipOpts = {}): void {
  const { dur = 0.1, vol = 0.2, type = "sine", attack = 0.008 } = o;
  const src = osc(k, type, f0, t, t + dur + 0.03);
  src.frequency.exponentialRampToValueAtTime(Math.max(30, f1), t + dur);
  const g = perc(k, t, attack, dur, vol);
  src.connect(g).connect(k.sfx);
}

function noiseBuffer(k: Kit): AudioBuffer {
  if (!k.noise) {
    const c = k.ctx;
    const len = Math.floor(c.sampleRate * 1.5);
    k.noise = c.createBuffer(1, len, c.sampleRate);
    const data = k.noise.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = k.rnd() * 2 - 1;
  }
  return k.noise;
}

interface PoofOpts {
  dur?: number;
  vol?: number;
  f0?: number;
  f1?: number;
  q?: number;
  type?: BiquadFilterType;
  attack?: number;
}

/** Filtered-noise puff: poofs, plops, splashes — never a hiss. */
function poof(k: Kit, t: number, o: PoofOpts = {}): void {
  const { dur = 0.15, vol = 0.25, f0 = 800, f1 = f0, q = 0.7, type = "lowpass", attack = 0.008 } = o;
  const c = k.ctx;
  const src = c.createBufferSource();
  src.buffer = noiseBuffer(k);
  const f = c.createBiquadFilter();
  f.type = type;
  f.Q.value = q;
  f.frequency.setValueAtTime(f0, t);
  if (f1 !== f0) f.frequency.exponentialRampToValueAtTime(Math.max(40, f1), t + dur);
  const g = perc(k, t, attack, dur, vol);
  src.connect(f).connect(g).connect(k.sfx);
  src.start(t, k.rnd() * 1.0);
  src.stop(t + dur + 0.03);
}

interface VoxOpts {
  vol?: number;
  type?: OscillatorType;
  /** low-pass on the "mouth" */
  lp?: number;
  /** optional vowel resonance */
  formant?: number;
  vib?: [hz: number, depthHz: number];
  trem?: [hz: number, depth: number];
  attack?: number;
  release?: number;
}

/** A cartoon throat: an oscillator following a pitch contour through a soft mouth filter. */
function vox(k: Kit, t: number, contour: [at: number, hz: number][], o: VoxOpts = {}): void {
  const { vol = 0.15, type = "sawtooth", lp = 900, formant, vib, trem, attack = 0.03, release = 0.08 } = o;
  const c = k.ctx;
  const dur = contour[contour.length - 1][0];
  const end = t + dur + 0.03;
  const src = osc(k, type, contour[0][1], t, end);
  for (let i = 1; i < contour.length; i++) {
    src.frequency.exponentialRampToValueAtTime(Math.max(30, contour[i][1]), t + contour[i][0]);
  }
  if (vib) {
    const l = osc(k, "sine", vib[0], t, end);
    const d = c.createGain();
    d.gain.value = vib[1];
    l.connect(d).connect(src.frequency);
  }
  const mouth = c.createBiquadFilter();
  mouth.type = "lowpass";
  mouth.frequency.value = lp;
  mouth.Q.value = 0.6;
  let node: AudioNode = src.connect(mouth);
  if (formant) {
    const pk = c.createBiquadFilter();
    pk.type = "peaking";
    pk.frequency.value = formant;
    pk.Q.value = 2;
    pk.gain.value = 7;
    node = node.connect(pk);
  }
  if (trem) {
    const tg = c.createGain();
    tg.gain.value = 1 - trem[1] / 2;
    const l = osc(k, "sine", trem[0], t, end);
    const d = c.createGain();
    d.gain.value = trem[1] / 2;
    l.connect(d).connect(tg.gain);
    node = node.connect(tg);
  }
  node.connect(held(k, t, attack, dur, release, vol)).connect(k.sfx);
}

/** A warm swell under the big jingles. */
function swell(k: Kit, t: number, freqs: number[], dur: number, vol: number): void {
  const c = k.ctx;
  const f = c.createBiquadFilter();
  f.type = "lowpass";
  f.frequency.value = 1100;
  f.Q.value = 0.3;
  const g = held(k, t, dur * 0.4, dur, dur * 0.5, vol);
  for (const hz of freqs) osc(k, "triangle", hz, t, t + dur + 0.03).connect(f);
  f.connect(g).connect(k.sfx);
}

/** Notes one after another, marimba and bell together. */
function run(k: Kit, t: number, degrees: number[], step: number, vol: number, dur = 0.4): number {
  degrees.forEach((d, i) => {
    const at = t + i * step;
    pluck(k, at, P(d), { vol: vol * 0.9, dur: dur * 0.6, bright: 0.2 });
    bell(k, at, P(d), { vol: vol * 0.6, dur, index: 0.4, send: 0.2 });
  });
  return t + degrees.length * step;
}

function chord(k: Kit, t: number, degrees: number[], vol: number, dur: number): void {
  degrees.forEach((d, i) => bell(k, t + i * 0.012, P(d), { vol, dur, index: 0.35, send: 0.25 }));
}

/** A scatter of tiny high notes. */
function twinkle(k: Kit, t: number, count: number, vol: number, span = 0.05): void {
  for (let i = 0; i < count; i++) {
    const f = P(10 + Math.floor(k.rnd() * 7));
    const at = t + i * span + k.rnd() * span * 0.4;
    const g = perc(k, at, 0.004, 0.13, vol * (0.7 + k.rnd() * 0.3));
    osc(k, "sine", f, at, at + 0.17).connect(g);
    g.connect(k.sfx);
    const s = k.ctx.createGain();
    s.gain.value = 0.3;
    g.connect(s).connect(k.space);
  }
}

// ---------------------------------------------------------------------------
// The sound effects
// ---------------------------------------------------------------------------

type Voice = (k: Kit, t: number) => void;

const VOICES = {
  /** UI tap, and the engine's gentle "not that" — a little kalimba tick. */
  click(k, t) {
    pluck(k, t, P(pick(k, [5, 6, 7, 8])) * vary(k, 8), { vol: 0.32, dur: 0.1, bright: 0.2 });
  },
  /** A block comes apart: a soft poof with a wooden "tok" inside it. */
  breakBlock(k, t) {
    poof(k, t, { dur: 0.17, vol: 0.4, f0: 1100, f1: 320, q: 0.6 });
    pluck(k, t, P(pick(k, [-2, -1, 0, 1])) * vary(k), { vol: 0.26, dur: 0.15, bright: 0.3 });
  },
  /** A block goes down: a round "plop". */
  place(k, t) {
    const f = P(pick(k, [0, 1, 2])) * vary(k);
    blip(k, t, f * 0.8, f * 1.45, { dur: 0.09, vol: 0.36 });
    poof(k, t, { dur: 0.05, vol: 0.1, f0: 900, q: 0.8 });
  },
  /** Ouch, but make it a cartoon: a soft sliding "oof". */
  hurt(k, t) {
    vox(k, t, [[0, 392 * vary(k)], [0.07, 330], [0.27, 165]], {
      vol: 0.17, type: "triangle", lp: 1000, attack: 0.012, release: 0.12,
    });
    blip(k, t, 196, 98, { dur: 0.2, vol: 0.12 });
  },
  /** Bonk. */
  hitMob(k, t) {
    const f = P(pick(k, [1, 2, 3])) * vary(k);
    blip(k, t, f, f * 0.62, { dur: 0.1, vol: 0.38, type: "triangle" });
    poof(k, t, { dur: 0.05, vol: 0.12, f0: 700, type: "bandpass", q: 1 });
  },
  /** The sleepy zombie: a big wobbly yawn, more pyjamas than peril. */
  groan(k, t) {
    const v = vary(k, 60);
    vox(k, t, [[0, 150 * v], [0.28, 240 * v], [0.6, 205 * v], [1.0, 118 * v]], {
      vol: 0.12, type: "triangle", lp: 750, formant: 520, vib: [5.5, 9], attack: 0.14, release: 0.3,
    });
  },
  /** Zombie goes poof: a deflating "bwooop" and a pop. */
  zombieDie(k, t) {
    vox(k, t, [[0, 349 * vary(k)], [0.12, 392], [0.46, 110]], {
      vol: 0.16, type: "triangle", lp: 1100, vib: [12, 14], attack: 0.015, release: 0.14,
    });
    blip(k, t + 0.44, 520, 880, { dur: 0.06, vol: 0.16 });
    poof(k, t + 0.44, { dur: 0.14, vol: 0.16, f0: 1200, f1: 500 });
  },
  /** Bubble pop. Picks a different note of the scale each time, so a run of them is a tune. */
  pop(k, t) {
    const f = P(pick(k, [5, 6, 7, 8, 9])) * vary(k);
    blip(k, t, f * 0.82, f * 1.5, { dur: 0.09, vol: 0.33 });
  },
  /** Right answer: two bright bell notes, G up to C. */
  ding(k, t) {
    bell(k, t, P(8), { vol: 0.2, dur: 0.32, index: 0.5 });
    bell(k, t + 0.1, P(10), { vol: 0.22, dur: 0.6, index: 0.5 });
  },
  /** Not quite: two low, soft marimba notes. A shrug, never a buzzer. */
  wordFail(k, t) {
    pluck(k, t, P(3), { vol: 0.2, dur: 0.2, bright: 0.12 });
    pluck(k, t + 0.14, P(2) * 0.995, { vol: 0.18, dur: 0.3, bright: 0.1 });
  },
  /** A word is learned: arpeggio up, a little chord, a handful of sparkle. */
  fanfare(k, t) {
    const end = run(k, t, [5, 7, 8, 10], 0.1, 0.19);
    chord(k, end + 0.03, [7, 8, 10, 12], 0.1, 0.9);
    twinkle(k, end + 0.12, 5, 0.06, 0.07);
  },
  /** Firework going up: a soft rising whistle. */
  rocket(k, t) {
    vox(k, t, [[0, 330], [0.7, 1320]], { vol: 0.09, type: "sine", lp: 4000, vib: [9, 12], attack: 0.1, release: 0.25 });
    poof(k, t, { dur: 0.7, vol: 0.07, f0: 500, f1: 2200, type: "bandpass", q: 1.2, attack: 0.2 });
  },
  /** Firework bursting: soft pops with glitter falling out of them. */
  crackle(k, t) {
    for (let i = 0; i < 5; i++) {
      poof(k, t + i * 0.07 + k.rnd() * 0.04, {
        dur: 0.08, vol: 0.3, f0: 1400 + k.rnd() * 800, type: "bandpass", q: 1.4, attack: 0.004,
      });
    }
    twinkle(k, t + 0.03, 6, 0.09, 0.06);
  },
  splash(k, t) {
    poof(k, t, { dur: 0.38, vol: 0.5, f0: 1500, f1: 380, q: 0.6, attack: 0.012 });
    blip(k, t + 0.05, 330, 620, { dur: 0.07, vol: 0.2 });
    blip(k, t + 0.14, 440, 780, { dur: 0.06, vol: 0.15 });
  },
  /** Level up: a longer climb that lands on a chord. */
  levelUp(k, t) {
    const end = run(k, t, [3, 5, 7, 8, 10], 0.09, 0.19);
    chord(k, end + 0.03, [5, 8, 10, 12], 0.1, 1.0);
    twinkle(k, end + 0.15, 6, 0.06, 0.07);
  },
  /** Something's happening (sunset, treasure nearby): three slow, airy bells. */
  chime(k, t) {
    [7, 9, 11].forEach((d, i) => bell(k, t + i * 0.2, P(d), { vol: 0.16, dur: 0.8, index: 0.4, send: 0.35 }));
  },
  /** Treasure chest: lid knocks open, gold notes tumble out. */
  chestOpen(k, t) {
    pluck(k, t, P(0), { vol: 0.24, dur: 0.12, bright: 0.35 });
    blip(k, t + 0.03, 196, 330, { dur: 0.14, vol: 0.18, type: "triangle" });
    const end = run(k, t + 0.2, [5, 7, 8, 10], 0.075, 0.18);
    bell(k, end + 0.02, P(12), { vol: 0.12, dur: 0.7, index: 0.3 });
    twinkle(k, end + 0.05, 5, 0.055, 0.06);
  },
  sparkle(k, t) {
    twinkle(k, t, 5, 0.15, 0.045);
  },
  /** Sheep: a wobbly little bleat. */
  baa(k, t) {
    const v = vary(k, 80);
    vox(k, t, [[0, 400 * v], [0.1, 430 * v], [0.38, 350 * v]], {
      vol: 0.15, lp: 1500, formant: 1000, trem: [11, 0.7], attack: 0.03, release: 0.12,
    });
  },
  /** Pig: two snuffly grunts. */
  oink(k, t) {
    const v = vary(k, 80);
    for (const at of [0, 0.15]) {
      vox(k, t + at, [[0, 150 * v], [0.05, 205 * v], [0.12, 140 * v]], {
        vol: 0.2, lp: 650, formant: 480, trem: [38, 0.6], attack: 0.015, release: 0.05,
      });
    }
  },
  /** Chicken: "bok-bok". */
  cluck(k, t) {
    const v = vary(k, 80);
    for (const [at, f] of [[0, 620], [0.12, 700]]) {
      vox(k, t + at, [[0, f * v], [0.025, f * 1.4 * v], [0.075, f * 0.8 * v]], {
        vol: 0.13, type: "triangle", lp: 2400, formant: 1500, attack: 0.008, release: 0.035,
      });
    }
  },
  /** Bunny hop / little jump. */
  hop(k, t) {
    const f = P(pick(k, [1, 2, 3])) * vary(k);
    blip(k, t, f, f * 1.55, { dur: 0.09, vol: 0.24 });
  },
  /** Love: two warm rising notes, like a tiny kiss. */
  heart(k, t) {
    blip(k, t, P(7) * 0.94, P(7), { dur: 0.1, vol: 0.2 });
    bell(k, t + 0.09, P(9), { vol: 0.18, dur: 0.45, index: 0.35 });
  },
  /** Cow: low, slow and round. */
  moo(k, t) {
    const v = vary(k, 60);
    vox(k, t, [[0, 150 * v], [0.16, 196 * v], [0.42, 185 * v], [0.62, 135 * v]], {
      vol: 0.16, lp: 620, formant: 420, attack: 0.09, release: 0.2,
    });
  },
  /** Horse: a short whinny that tumbles downhill. */
  neigh(k, t) {
    const v = vary(k, 60);
    vox(k, t, [[0, 620 * v], [0.09, 780 * v], [0.45, 400 * v]], {
      vol: 0.11, lp: 1700, formant: 1200, vib: [15, 34], attack: 0.03, release: 0.16,
    });
  },
  /** Nom nom. */
  munch(k, t) {
    for (const at of [0, 0.11]) {
      poof(k, t + at, { dur: 0.07, vol: 0.4, f0: 950 + k.rnd() * 250, type: "bandpass", q: 1.1, attack: 0.005 });
      blip(k, t + at, 220, 160, { dur: 0.07, vol: 0.26, type: "triangle" });
    }
  },

  // ----- extras (not wired by default; see the report for suggested call sites) -----

  /** A sticker / award is earned: bigger than `fanfare`. */
  award(k, t) {
    swell(k, t + 0.3, [P(0), P(3)], 1.6, 0.07);
    const end = run(k, t, [5, 6, 7, 8, 9, 10], 0.075, 0.18);
    chord(k, end + 0.04, [4, 5, 7, 9], 0.09, 0.6);
    chord(k, end + 0.36, [5, 7, 8, 10, 12], 0.09, 1.2);
    twinkle(k, end + 0.42, 8, 0.055, 0.075);
  },
  /** Every word finished / the day's goal met: the biggest, slowest, proudest one. */
  allDone(k, t) {
    swell(k, t + 0.2, [P(-5), P(0), P(3)], 3.0, 0.07);
    let at = run(k, t, [3, 5, 7, 8], 0.13, 0.18, 0.45);
    at = run(k, at, [9, 8, 7, 8], 0.13, 0.18, 0.45);
    at = run(k, at, [10], 0.2, 0.2, 0.9);
    chord(k, at, [5, 7, 8, 10], 0.085, 1.5);
    chord(k, at + 0.45, [7, 8, 10, 12], 0.08, 1.6);
    twinkle(k, at + 0.1, 12, 0.05, 0.09);
  },
  /** A panel floats open. */
  open(k, t) {
    blip(k, t, P(3), P(5), { dur: 0.11, vol: 0.22 });
    poof(k, t, { dur: 0.14, vol: 0.07, f0: 600, f1: 1600, type: "bandpass", q: 1, attack: 0.04 });
  },
  /** A panel floats away. */
  close(k, t) {
    blip(k, t, P(5), P(3), { dur: 0.11, vol: 0.2 });
    poof(k, t, { dur: 0.14, vol: 0.06, f0: 1500, f1: 600, type: "bandpass", q: 1, attack: 0.02 });
  },
  /** One tap of mining progress — softer than `breakBlock`, safe to spam. */
  mine(k, t) {
    pluck(k, t, P(pick(k, [-2, -1, 0])) * vary(k, 20), { vol: 0.26, dur: 0.08, bright: 0.35 });
    poof(k, t, { dur: 0.05, vol: 0.14, f0: 800, q: 0.7 });
  },
} satisfies Record<string, Voice>;

export type SfxName = keyof typeof VOICES;
export const SFX_NAMES = Object.keys(VOICES) as SfxName[];

/** Shortest time between two plays of the same effect, ms. Spam is dropped, not queued. */
const DEFAULT_GAP = 45;
const MIN_GAP: Partial<Record<SfxName, number>> = {
  click: 40,
  mine: 55,
  breakBlock: 75,
  place: 60,
  pop: 45,
  hop: 110,
  hurt: 280,
  hitMob: 90,
  groan: 1400,
  zombieDie: 200,
  ding: 90,
  wordFail: 160,
  sparkle: 130,
  crackle: 180,
  splash: 220,
  rocket: 150,
  chime: 500,
  heart: 120,
  baa: 300,
  oink: 300,
  cluck: 300,
  moo: 300,
  neigh: 300,
  munch: 160,
  fanfare: 500,
  levelUp: 500,
  chestOpen: 500,
  award: 700,
  allDone: 1200,
};
/** Never more than this many effects started within one quarter second. */
const BURST_LIMIT = 10;

// ---------------------------------------------------------------------------
// Live state
// ---------------------------------------------------------------------------

let ctx: AudioContext | null = null;
let kit: Kit | null = null;
let ctxFailed = false;
let muted = false;
/** initAudio has been called from a real user gesture */
let unlocked = false;
let hidden = false;
let listenersOn = false;

try {
  muted = localStorage.getItem("wc_muted") === "1";
} catch {
  muted = false;
}

function live(): Kit | null {
  if (kit) return kit;
  if (ctxFailed || typeof window === "undefined") return null;
  try {
    const AC: typeof AudioContext | undefined =
      window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) {
      ctxFailed = true;
      return null;
    }
    ctx = new AC();
    kit = buildKit(ctx, Math.random);
    kit.master.gain.value = muted ? 0 : 1;
    kit.musicVol.gain.value = MUSIC_LEVEL * musicVolume;
    ctx.onstatechange = () => {
      // iOS parks the context as "interrupted" after a call, Siri or the microphone
      if (ctx && ctx.state !== "running" && ctx.state !== "closed") syncRunning();
    };
  } catch {
    ctxFailed = true;
    ctx = null;
    kit = null;
  }
  return kit;
}

function isRunning(): boolean {
  return !!ctx && ctx.state === "running";
}

/** Run the context only while there is something to hear: not muted, app in front. */
function syncRunning(): void {
  if (!ctx || ctx.state === "closed") return;
  try {
    if (!hidden && !muted) {
      if (ctx.state !== "running") void ctx.resume().catch(() => undefined);
    } else if (ctx.state === "running") {
      void ctx.suspend().catch(() => undefined);
    }
  } catch {
    /* noop */
  }
}

function installListeners(): void {
  if (listenersOn || typeof document === "undefined") return;
  listenersOn = true;
  const onVis = () => {
    hidden = document.visibilityState === "hidden";
    if (hidden) {
      try {
        if (typeof speechSynthesis !== "undefined" && speechSynthesis.speaking) speechSynthesis.cancel();
      } catch {
        /* noop */
      }
    }
    syncRunning();
  };
  document.addEventListener("visibilitychange", onVis);
  window.addEventListener("pagehide", () => {
    hidden = true;
    syncRunning();
  });
  window.addEventListener("pageshow", onVis);
  // any later touch is another chance to wake a context the OS put to sleep
  const wake = () => {
    if (ctx && ctx.state !== "running") syncRunning();
  };
  window.addEventListener("pointerdown", wake, { capture: true, passive: true });
  window.addEventListener("touchend", wake, { capture: true, passive: true });
  window.addEventListener("keydown", wake, { capture: true, passive: true });
  onVis();
}

/** Call from the first user gesture (and freely afterwards): unlocks audio, starts the music. */
export function initAudio(): void {
  try {
    unlocked = true;
    installListeners();
    if (muted) return; // nothing to hear: don't even open a context yet
    live();
    syncRunning();
    ensureMusic();
  } catch {
    /* audio is never worth an error */
  }
}

export function setMuted(m: boolean): void {
  muted = m;
  try {
    localStorage.setItem("wc_muted", m ? "1" : "0");
  } catch {
    /* noop */
  }
  try {
    if (m) {
      stopSpeak();
      if (kit && ctx) {
        kit.master.gain.setTargetAtTime(0, ctx.currentTime, 0.03);
        // let the fade finish, then stop burning CPU on sound nobody hears
        window.setTimeout(syncRunning, 300);
      }
    } else {
      if (unlocked) live();
      if (kit && ctx) kit.master.gain.setTargetAtTime(1, ctx.currentTime, 0.03);
      syncRunning();
      ensureMusic();
    }
  } catch {
    /* noop */
  }
}

export function isMuted(): boolean {
  return muted;
}

// ---------------------------------------------------------------------------
// Triggering effects
// ---------------------------------------------------------------------------

const lastPlayed: Partial<Record<SfxName, number>> = {};
let recent: number[] = [];
let pendingStart: { name: SfxName; at: number } | null = null;

function clock(): number {
  return typeof performance !== "undefined" ? performance.now() : Date.now();
}

function fire(name: SfxName): void {
  if (!kit || !ctx) return;
  try {
    VOICES[name](kit, ctx.currentTime + 0.012);
  } catch {
    /* a sound that fails to build is just silence */
  }
}

function play(name: SfxName): void {
  if (muted || hidden) return;
  try {
    const now = clock();
    if (now - (lastPlayed[name] ?? -1e9) < (MIN_GAP[name] ?? DEFAULT_GAP)) return;
    recent = recent.filter((at) => now - at < 250);
    if (recent.length >= BURST_LIMIT) return;
    if (!live() || !ctx) return;
    lastPlayed[name] = now;
    recent.push(now);
    if (isRunning()) {
      fire(name);
      return;
    }
    // Context still waking (first tap, or back from the background). Scheduling now
    // would dump everything in one burst the moment it wakes, so keep only the most
    // recent sound and play it if the context comes up promptly.
    const first = pendingStart === null;
    pendingStart = { name, at: now };
    if (!first) return;
    const done = () => {
      const p = pendingStart;
      pendingStart = null;
      if (p && isRunning() && !muted && clock() - p.at < 400) fire(p.name);
    };
    ctx.resume().then(done, () => {
      pendingStart = null;
    });
  } catch {
    pendingStart = null;
  }
}

const boundSfx = {} as Record<SfxName, () => void>;
for (const name of SFX_NAMES) boundSfx[name] = () => play(name);

/** `sfx.pop()`, `sfx.ding()`, … — every one is safe to call at any time, any number of times. */
export const sfx: Readonly<Record<SfxName, () => void>> = boundSfx;

// ---------------------------------------------------------------------------
// Music
// ---------------------------------------------------------------------------

let engine: MusicEngine | null = null;
let wantMusic = true;
let mood: MusicMood = "title";
let musicVolume = 1;
let musicTimer: number | null = null;
let duckUntil = 0;
let listening = false;
let duckTimer: number | null = null;

const LOOKAHEAD = 0.45;
const TICK_MS = 120;

function musicTick(): void {
  if (!engine || !ctx || muted || hidden || ctx.state !== "running") return;
  try {
    engine.advance(ctx.currentTime + LOOKAHEAD);
  } catch {
    /* noop */
  }
}

function ensureMusic(): void {
  if (!wantMusic || !unlocked || muted) return;
  const k = live();
  if (!k || !ctx) return;
  try {
    if (!engine) {
      engine = new MusicEngine(ctx, k.duck, mood);
      engine.fade(1, ctx.currentTime, 2);
      applyDuck();
    }
    if (musicTimer === null) musicTimer = window.setInterval(musicTick, TICK_MS);
    musicTick();
  } catch {
    engine = null;
  }
}

function applyDuck(): void {
  if (duckTimer !== null) {
    window.clearTimeout(duckTimer);
    duckTimer = null;
  }
  const now = clock();
  const target = listening ? 0 : now < duckUntil ? DUCK_LEVEL : 1;
  if (!listening && now < duckUntil) duckTimer = window.setTimeout(applyDuck, duckUntil - now + 20);
  if (!kit || !ctx) return;
  try {
    const g = kit.duck.gain;
    const t = ctx.currentTime;
    g.cancelScheduledValues(t);
    // down fast (speech starts right away), back up slowly (nobody notices)
    g.setTargetAtTime(target, t, target < 1 ? 0.045 : 0.4);
  } catch {
    /* noop */
  }
}

export const music = {
  /** Ask for music. It begins once audio is unlocked by a gesture (`initAudio`) and not muted. */
  start(): void {
    wantMusic = true;
    ensureMusic();
  },
  /** Fade out and release every music node. */
  stop(): void {
    wantMusic = false;
    if (musicTimer !== null) {
      window.clearInterval(musicTimer);
      musicTimer = null;
    }
    const e = engine;
    engine = null;
    if (!e) return;
    try {
      if (ctx) e.fade(0, ctx.currentTime, 0.6);
    } catch {
      /* noop */
    }
    window.setTimeout(() => e.dispose(), 1500);
  },
  /** Crossfades on the next beat. Remembered if the music isn't running yet. */
  setMood(m: MusicMood): void {
    if (m !== "title" && m !== "day" && m !== "night" && m !== "rain") return;
    mood = m;
    try {
      engine?.setMood(m);
    } catch {
      /* noop */
    }
  },
  getMood(): MusicMood {
    return mood;
  },
  /** 0..1 on top of the built-in (already quiet) music level. */
  setVolume(v: number): void {
    musicVolume = Number.isFinite(v) ? Math.max(0, Math.min(1, v)) : 1;
    if (!kit || !ctx) return;
    try {
      kit.musicVol.gain.setTargetAtTime(MUSIC_LEVEL * musicVolume, ctx.currentTime, 0.1);
    } catch {
      /* noop */
    }
  },
  /** Drop the music right down for this many seconds (speech does this by itself). */
  duck(seconds: number): void {
    const s = Number.isFinite(seconds) ? Math.max(0, seconds) : 0;
    duckUntil = Math.max(duckUntil, clock() + s * 1000);
    applyDuck();
  },
  /**
   * Silence the music completely while the microphone is open, so speech recognition
   * hears the child and nothing else. Call with `false` when listening ends.
   */
  setListening(on: boolean): void {
    listening = !!on;
    applyDuck();
  },
  isPlaying(): boolean {
    return !!engine && !muted && isRunning();
  },
};

// ---------------------------------------------------------------------------
// Text-to-speech (on-device, offline) — this is how words are taught, so it comes first
// ---------------------------------------------------------------------------

let voice: SpeechSynthesisVoice | null = null;
/** held so the utterance can't be collected before it finishes (an old WebKit habit) */
let speaking: SpeechSynthesisUtterance | null = null;

// Clear, friendly voices, best first.
const NICE_VOICES =
  /samantha|ava|allison|susan|zoe|nicky|joelle|noelle|karen|moira|tessa|serena|kate|google us english|google uk english female|aria|jenny|michelle|zira|libby|sonia/i;
// macOS / iOS novelty and robot voices — never for teaching words.
const SILLY_VOICES =
  /albert|bad news|bahh|bells|boing|bubbles|cellos|good news|jester|organ|superstar|trinoids|whisper|wobble|zarvox|deranged|hysterical|pipe organ|fred|junior|ralph|kathy|princess|eddy|flo\b|grandma|grandpa|reed|rocko|sandy|shelley|eloquence|espeak/i;

function voiceScore(v: SpeechSynthesisVoice): number {
  const lang = (v.lang || "").replace("_", "-").toLowerCase();
  if (!lang.startsWith("en")) return -1000;
  const id = `${v.name} ${v.voiceURI || ""}`;
  let s = 0;
  if (lang === "en-us") s += 30;
  else if (lang === "en-gb" || lang === "en-au" || lang === "en-ca") s += 12;
  if (NICE_VOICES.test(v.name)) s += 40;
  if (/premium/i.test(id)) s += 26;
  else if (/enhanced|natural|neural/i.test(id)) s += 20;
  if (/siri/i.test(id)) s += 10;
  if (/compact/i.test(id)) s -= 4;
  if (v.localService) s += 6; // works offline, starts instantly
  if (SILLY_VOICES.test(v.name)) s -= 200;
  return s;
}

function pickVoice(): SpeechSynthesisVoice | null {
  if (typeof speechSynthesis === "undefined") return null;
  let voices: SpeechSynthesisVoice[] = [];
  try {
    voices = speechSynthesis.getVoices();
  } catch {
    return null;
  }
  if (!voices.length) return null;
  let best = voices[0];
  let bestScore = -Infinity;
  for (const v of voices) {
    const sc = voiceScore(v);
    if (sc > bestScore) {
      bestScore = sc;
      best = v;
    }
  }
  return best;
}

if (typeof speechSynthesis !== "undefined") {
  try {
    speechSynthesis.onvoiceschanged = () => {
      voice = pickVoice();
    };
    voice = pickVoice();
  } catch {
    voice = null;
  }
}

export function speak(text: string, opts?: { rate?: number; pitch?: number; onend?: () => void }): void {
  if (typeof speechSynthesis === "undefined" || muted) {
    opts?.onend?.();
    return;
  }
  try {
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    if (!voice) voice = pickVoice();
    if (voice) u.voice = voice;
    u.lang = voice?.lang ?? "en-US";
    // a single word is the lesson itself: give it a little more room than a sentence
    const words = text.trim().split(/\s+/).filter(Boolean).length;
    const rate = opts?.rate ?? (words <= 1 ? 0.78 : 0.86);
    u.rate = rate;
    u.pitch = opts?.pitch ?? 1.1;
    u.volume = 1;
    const finish = () => {
      if (speaking === u) {
        speaking = null;
        // let the last syllable ring out before the music comes back
        duckUntil = clock() + 250;
        applyDuck();
      }
      opts?.onend?.();
    };
    u.onend = finish;
    u.onerror = finish;
    speaking = u;
    // Music steps back for the word. The estimate is only a safety net for engines
    // that never report the end; the real end releases it.
    duckUntil = Math.max(duckUntil, clock() + (1200 + (words * 520 + text.length * 30) / Math.max(0.4, rate)));
    applyDuck();
    speechSynthesis.speak(u);
  } catch {
    speaking = null;
    opts?.onend?.();
  }
}

export function stopSpeak(): void {
  try {
    if (typeof speechSynthesis !== "undefined") speechSynthesis.cancel();
  } catch {
    /* noop */
  }
  if (speaking) {
    speaking = null;
    duckUntil = clock() + 150;
    applyDuck();
  }
}

// ---------------------------------------------------------------------------
// Offline rendering — for the analysis script, not the game. Renders through the
// exact graph the game plays through, so what is measured is what is heard.
// ---------------------------------------------------------------------------

function seeded(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let x = a;
    x = Math.imul(x ^ (x >>> 15), x | 1);
    x ^= x + Math.imul(x ^ (x >>> 7), x | 61);
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
}

function offline(seconds: number, sampleRate: number): OfflineAudioContext | null {
  const OAC: typeof OfflineAudioContext | undefined =
    typeof window === "undefined"
      ? undefined
      : window.OfflineAudioContext ||
        (window as unknown as { webkitOfflineAudioContext?: typeof OfflineAudioContext }).webkitOfflineAudioContext;
  if (!OAC) return null;
  return new OAC(1, Math.ceil(seconds * sampleRate), sampleRate);
}

/** One effect, or several fired in the same instant (optionally over music) to test the pile-up. */
export async function renderSfxOffline(
  name: SfxName | SfxName[],
  seconds = 4,
  sampleRate = 44100,
  seed = 7,
  overMood?: MusicMood
): Promise<Float32Array | null> {
  const oc = offline(seconds, sampleRate);
  if (!oc) return null;
  const k = buildKit(oc, seeded(seed));
  const at = overMood ? 1.5 : 0.05;
  if (overMood) {
    const e = new MusicEngine(oc, k.duck, overMood, seeded(seed + 1));
    e.fade(1, 0, 0.3);
    e.advance(seconds);
  }
  for (const n of Array.isArray(name) ? name : [name]) VOICES[n](k, at);
  return (await oc.startRendering()).getChannelData(0);
}

/** `thenMood` switches mood halfway through, to measure the crossfade. */
export async function renderMusicOffline(
  startMood: MusicMood,
  seconds = 20,
  sampleRate = 44100,
  thenMood?: MusicMood,
  seed = 11
): Promise<Float32Array | null> {
  const oc = offline(seconds, sampleRate);
  if (!oc) return null;
  const k = buildKit(oc, seeded(seed));
  const e = new MusicEngine(oc, k.duck, startMood, seeded(seed + 1));
  e.fade(1, 0, 0.6);
  if (thenMood) {
    e.advance(seconds / 2);
    e.setMood(thenMood);
  }
  e.advance(seconds);
  return (await oc.startRendering()).getChannelData(0);
}

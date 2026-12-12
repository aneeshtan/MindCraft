// Generative background music — a tiny music box, a soft pad and a round little bass.
//
// Everything is procedural WebAudio: no files. The engine owns a FIXED set of nodes
// (a handful of oscillators that run for as long as the music does) and only ever
// schedules parameter automation on them, so a note costs no allocation and no
// garbage. The only per-event nodes are the rare ambience one-shots (a bird chirp
// every several seconds).
//
// It knows nothing about the page: it is handed a context and a node to play into,
// and `advance(until)` schedules every step that starts before `until`. The live
// game calls that from a look-ahead timer; the offline analysis script calls it
// once with the whole render length. Same code, same notes.
//
// Everything stays inside C major pentatonic (C D E G A) with pad chords that are
// friendly to it, so the sound effects in audio.ts — tuned to the same five notes —
// always land in key.

export type MusicMood = "title" | "day" | "night" | "rain";

type Ambience = "birds" | "crickets" | "chimes" | "rain";

interface MoodDef {
  bpm: number;
  /** three pad notes per bar (MIDI), four bars per cycle */
  chords: number[][];
  bass: number[];
  /** the notes the melody may walk over */
  scale: number[];
  /** how likely an eighth-note step carries a melody note */
  density: number;
  melVol: number;
  /** decay time-constant of a melody note, seconds */
  melDecay: number;
  /** level of the glassy upper partial — the "music box" edge */
  bright: number;
  padVol: number;
  padCutoff: number;
  bassVol: number;
  /** accompaniment: which steps of the bar play a soft chord tone */
  comp: number[];
  compVol: number;
  /** extra bass pluck on the "and" of three */
  bassBounce: boolean;
  echo: number;
  ambience: Ambience;
  /** a written tune (title only): four two-bar phrases of scale indices, -1 = rest */
  theme?: number[][];
}

const R = -1;

const MOODS: Record<MusicMood, MoodDef> = {
  // Cosy lullaby: a written tune so the title screen has a melody you can hum.
  title: {
    bpm: 76,
    chords: [
      [48, 55, 64],
      [45, 52, 60],
      [53, 57, 64],
      [55, 62, 69],
    ],
    bass: [48, 45, 53, 55],
    scale: [72, 74, 76, 79, 81, 84],
    density: 0,
    melVol: 0.23,
    melDecay: 0.42,
    bright: 0.2,
    padVol: 0.06,
    padCutoff: 780,
    bassVol: 0.16,
    comp: [2, 6],
    compVol: 0.055,
    bassBounce: false,
    echo: 0.34,
    ambience: "chimes",
    theme: [
      [2, R, 3, R, 4, R, 3, R, 2, R, 1, R, 0, R, R, R],
      [1, R, 2, R, 3, R, 2, R, 1, R, R, R, R, R, R, R],
      [2, R, 3, R, 4, R, 5, R, 4, R, 3, R, 2, R, R, R],
      [1, R, 2, 1, 0, R, R, R, R, R, R, R, R, R, R, R],
    ],
  },
  // Bright and bouncy: quicker, plinkier, with an off-beat marimba bounce.
  day: {
    bpm: 96,
    chords: [
      [48, 55, 64],
      [45, 52, 60],
      [53, 57, 64],
      [55, 62, 69],
    ],
    bass: [48, 45, 53, 55],
    scale: [67, 69, 72, 74, 76, 79, 81, 84],
    density: 0.46,
    melVol: 0.23,
    melDecay: 0.24,
    bright: 0.28,
    padVol: 0.042,
    padCutoff: 950,
    bassVol: 0.17,
    comp: [2, 6],
    compVol: 0.075,
    bassBounce: true,
    echo: 0.26,
    ambience: "birds",
  },
  // Dreamy: slow, low, long tails, a harp-like broken chord under very few notes.
  night: {
    bpm: 60,
    chords: [
      [57, 60, 67],
      [53, 60, 64],
      [52, 60, 67],
      [55, 62, 69],
    ],
    bass: [45, 53, 52, 55],
    scale: [60, 62, 64, 67, 69, 72, 74, 76],
    density: 0.24,
    melVol: 0.218,
    melDecay: 0.62,
    bright: 0.1,
    padVol: 0.072,
    padCutoff: 620,
    bassVol: 0.13,
    comp: [0, 3, 6],
    compVol: 0.06,
    bassBounce: false,
    echo: 0.42,
    ambience: "crickets",
  },
  // Rainy day: high staccato "drops" with lots of echo over a soft wash.
  rain: {
    bpm: 72,
    chords: [
      [53, 57, 64],
      [48, 55, 64],
      [57, 60, 67],
      [55, 62, 69],
    ],
    bass: [53, 48, 45, 55],
    scale: [76, 79, 81, 84, 86, 88, 91],
    density: 0.3,
    melVol: 0.2,
    melDecay: 0.13,
    bright: 0.16,
    padVol: 0.066,
    padCutoff: 700,
    bassVol: 0.12,
    comp: [4],
    compVol: 0.05,
    bassBounce: false,
    echo: 0.5,
    ambience: "rain",
  },
};

const STEPS_PER_BAR = 8;
const PHRASE_STEPS = 16;
const MEL_VOICES = 5;
/** the upper partial of a melody note, as a multiple of its fundamental */
const PARTIAL = 4;
const RAIN_LEVEL = 0.05;

const mtof = (m: number): number => 440 * Math.pow(2, (m - 69) / 12);

interface MelVoice {
  o1: OscillatorNode;
  o2: OscillatorNode;
  g1: GainNode;
  g2: GainNode;
}

export class MusicEngine {
  private readonly ctx: BaseAudioContext;
  private readonly rnd: () => number;
  /** everything the engine makes goes through here */
  readonly out: GainNode;

  private mood: MusicMood;
  private pending: MusicMood | null = null;
  private def: MoodDef;

  private mel: MelVoice[] = [];
  private melNext = 0;
  private melBus: GainNode;
  private echoWet: GainNode;
  private pad: OscillatorNode[] = [];
  private padFilter: BiquadFilterNode;
  private padGain: GainNode;
  private bassOsc: OscillatorNode;
  private bassGain: GainNode;
  private amb: GainNode;
  private rainSrc: AudioBufferSourceNode | null = null;
  private rainGain: GainNode | null = null;
  private oscs: OscillatorNode[] = [];

  private step = 0;
  private bar = 0;
  private nextTime = -1;
  private ambNext = -1;
  private phrases: number[][] = [];
  private disposed = false;

  constructor(ctx: BaseAudioContext, dest: AudioNode, mood: MusicMood = "title", rnd: () => number = Math.random) {
    this.ctx = ctx;
    this.rnd = rnd;
    this.mood = mood;
    this.def = MOODS[mood];

    const c = ctx;
    this.out = c.createGain();
    this.out.gain.value = 0;
    this.out.connect(dest);

    // --- melody: a small pool of two-partial "music box" voices ---
    this.melBus = c.createGain();
    this.melBus.connect(this.out);
    for (let i = 0; i < MEL_VOICES; i++) {
      const o1 = c.createOscillator();
      const o2 = c.createOscillator();
      const g1 = c.createGain();
      const g2 = c.createGain();
      g1.gain.value = 0;
      g2.gain.value = 0;
      o1.connect(g1).connect(this.melBus);
      o2.connect(g2).connect(this.melBus);
      this.mel.push({ o1, o2, g1, g2 });
      this.oscs.push(o1, o2);
    }

    // --- a soft feedback echo, the only "room" there is ---
    const delay = c.createDelay(1);
    delay.delayTime.value = 0.34;
    const echoLp = c.createBiquadFilter();
    echoLp.type = "lowpass";
    echoLp.frequency.value = 1700;
    const fb = c.createGain();
    fb.gain.value = 0.34;
    this.echoWet = c.createGain();
    this.echoWet.gain.value = this.def.echo;
    this.melBus.connect(delay);
    delay.connect(echoLp);
    echoLp.connect(fb).connect(delay);
    echoLp.connect(this.echoWet).connect(this.out);

    // --- pad: three triangles behind a low-pass, breathing once a bar ---
    this.padFilter = c.createBiquadFilter();
    this.padFilter.type = "lowpass";
    this.padFilter.frequency.value = this.def.padCutoff;
    this.padFilter.Q.value = 0.3;
    this.padGain = c.createGain();
    this.padGain.gain.value = 0;
    this.padFilter.connect(this.padGain).connect(this.out);
    for (let i = 0; i < 3; i++) {
      const o = c.createOscillator();
      o.type = "triangle";
      o.frequency.value = mtof(this.def.chords[0][i]);
      o.detune.value = (i - 1) * 5;
      o.connect(this.padFilter);
      this.pad.push(o);
      this.oscs.push(o);
    }

    // --- bass: one round sine ---
    this.bassOsc = c.createOscillator();
    this.bassOsc.frequency.value = mtof(this.def.bass[0]);
    this.bassGain = c.createGain();
    this.bassGain.gain.value = 0;
    this.bassOsc.connect(this.bassGain).connect(this.out);
    this.oscs.push(this.bassOsc);

    // --- ambience one-shots ---
    this.amb = c.createGain();
    this.amb.connect(this.out);

    for (const o of this.oscs) o.start();
    this.newCycle();
  }

  getMood(): MusicMood {
    return this.pending ?? this.mood;
  }

  /** Fade the whole engine in or out. */
  fade(to: number, at: number, seconds: number): void {
    if (this.disposed) return;
    const g = this.out.gain;
    g.cancelScheduledValues(at);
    g.setTargetAtTime(to, at, Math.max(0.01, seconds / 3));
  }

  /** Change mood. The switch lands on the next beat, with a gentle dip across it. */
  setMood(m: MusicMood): void {
    if (m === this.mood && this.pending === null) return;
    this.pending = m === this.mood ? null : m;
  }

  /**
   * Schedule every step that starts before `until`. Safe to call as often as you
   * like; cheap when there is nothing to do.
   */
  advance(until: number): void {
    if (this.disposed) return;
    const now = this.ctx.currentTime;
    // first call, or we fell behind (tab was asleep): pick up cleanly from "now"
    if (this.nextTime < now + 0.02) this.nextTime = now + 0.08;
    if (this.ambNext < now) this.ambNext = now + 2 + this.rnd() * 3;
    let guard = 0;
    while (this.nextTime < until && guard++ < 4096) {
      if (this.pending && this.step % 2 === 0) this.applyMood(this.nextTime);
      this.scheduleStep(this.nextTime);
      this.nextTime += 60 / this.def.bpm / 2;
      this.step++;
      if (this.step >= STEPS_PER_BAR) {
        this.step = 0;
        this.bar++;
        if (this.bar % 8 === 0) this.newCycle();
      }
    }
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    for (const o of this.oscs) {
      try {
        o.stop();
        o.disconnect();
      } catch {
        /* already stopped */
      }
    }
    try {
      this.rainSrc?.stop();
    } catch {
      /* never started */
    }
    try {
      this.out.disconnect();
    } catch {
      /* noop */
    }
  }

  // ------------------------------------------------------------------

  private applyMood(t: number): void {
    if (!this.pending) return;
    this.mood = this.pending;
    this.pending = null;
    this.def = MOODS[this.mood];
    this.step = 0;
    this.bar = 0;
    this.newCycle();
    // breathe out across the change, then back in — reads as a crossfade
    const g = this.melBus.gain;
    g.setTargetAtTime(0.35, Math.max(0, t - 0.25), 0.1);
    g.setTargetAtTime(1, t + 0.25, 0.5);
    this.padFilter.frequency.setTargetAtTime(this.def.padCutoff, t, 0.8);
    this.echoWet.gain.setTargetAtTime(this.def.echo, t, 0.5);
    this.ambNext = t + 2 + this.rnd() * 3;
    this.rainTo(this.def.ambience === "rain" ? RAIN_LEVEL : 0, t);
  }

  /** A fresh eight bars of melody: A, A', B, A'' — so it sounds like a tune, not dice. */
  private newCycle(): void {
    const d = this.def;
    if (d.theme) {
      this.phrases = d.theme;
      return;
    }
    const a = this.genPhrase(Math.floor(d.scale.length / 2) - 1);
    const a2 = a.slice();
    this.fillRandom(a2, 10, PHRASE_STEPS, this.lastNote(a2, 10));
    const b = this.genPhrase(d.scale.length - 3);
    const a3 = a.slice();
    // come home: finish on C with room to breathe
    for (let i = 11; i < PHRASE_STEPS; i++) a3[i] = R;
    a3[12] = this.tonicIndex();
    this.phrases = [a, a2, b, a3];
  }

  private tonicIndex(): number {
    const s = this.def.scale;
    const mid = Math.floor(s.length / 2);
    let best = 0;
    let bestD = 99;
    for (let i = 0; i < s.length; i++) {
      if (s[i] % 12 !== 0) continue;
      const dist = Math.abs(i - mid);
      if (dist < bestD) {
        bestD = dist;
        best = i;
      }
    }
    return best;
  }

  private lastNote(p: number[], before: number): number {
    for (let i = before - 1; i >= 0; i--) if (p[i] !== R) return p[i];
    return Math.floor(this.def.scale.length / 2);
  }

  private genPhrase(start: number): number[] {
    const p = new Array<number>(PHRASE_STEPS).fill(R);
    this.fillRandom(p, 0, PHRASE_STEPS, start);
    if (p[0] === R) p[0] = start; // always state the downbeat
    return p;
  }

  private fillRandom(p: number[], from: number, to: number, start: number): void {
    const d = this.def;
    const n = d.scale.length;
    let pos = Math.max(0, Math.min(n - 1, start));
    for (let i = from; i < to; i++) {
      const strong = i % 4 === 0;
      const off = i % 2 === 1;
      const prob = d.density * (strong ? 1.7 : off ? 0.55 : 1);
      if (this.rnd() < prob) {
        const r = this.rnd();
        const move = r < 0.1 ? -2 : r < 0.4 ? -1 : r < 0.5 ? 0 : r < 0.85 ? 1 : 2;
        pos += move;
        if (pos < 0) pos = 1;
        if (pos > n - 1) pos = n - 2;
        p[i] = pos;
      } else {
        p[i] = R;
      }
    }
  }

  private scheduleStep(t: number): void {
    const d = this.def;
    const chordIx = this.bar % d.chords.length;
    const chord = d.chords[chordIx];
    const stepDur = 60 / d.bpm / 2;
    const barDur = stepDur * STEPS_PER_BAR;

    if (this.step === 0) {
      // pad glides to the new chord and takes one slow breath per bar
      for (let i = 0; i < 3; i++) this.pad[i].frequency.setTargetAtTime(mtof(chord[i]), t, 0.09);
      this.padGain.gain.setTargetAtTime(d.padVol, t, 0.45);
      this.padGain.gain.setTargetAtTime(d.padVol * 0.6, t + barDur * 0.6, 0.5);
      this.bassNote(t, d.bass[chordIx], d.bassVol);
    } else if (d.bassBounce && this.step === 5) {
      this.bassNote(t, d.bass[chordIx] + 7, d.bassVol * 0.55);
    }

    // accompaniment: a soft chord tone, walking up the chord
    const ci = d.comp.indexOf(this.step);
    if (ci >= 0) {
      const tone = chord[(ci + this.bar) % 3] + 12;
      this.melNote(t, tone, d.compVol, d.melDecay * 0.8, d.bright * 0.5);
    }

    // melody
    const phrase = this.phrases[Math.floor(this.bar / 2) % this.phrases.length];
    const ix = phrase[(this.bar % 2) * STEPS_PER_BAR + this.step];
    if (ix !== R && ix !== undefined) {
      const human = 0.85 + this.rnd() * 0.3;
      const accent = this.step % 4 === 0 ? 1 : 0.82;
      this.melNote(t + this.rnd() * 0.008, d.scale[ix], d.melVol * human * accent, d.melDecay, d.bright);
    }

    // ambience, very quietly and only now and then
    if (t >= this.ambNext) this.ambience(t + this.rnd() * stepDur);
  }

  private melNote(t: number, midi: number, vol: number, decay: number, bright: number): void {
    const v = this.mel[this.melNext];
    this.melNext = (this.melNext + 1) % MEL_VOICES;
    const f = mtof(midi) * (1 + (this.rnd() - 0.5) * 0.003);
    const pre = Math.max(0, t - 0.016);
    // hush whatever is left of the voice's last note, retune, then strike
    v.g1.gain.setTargetAtTime(0, pre, 0.004);
    v.g2.gain.setTargetAtTime(0, pre, 0.004);
    v.o1.frequency.setValueAtTime(f, t);
    v.o2.frequency.setValueAtTime(f * PARTIAL, t);
    v.g1.gain.setTargetAtTime(vol, t, 0.006);
    v.g1.gain.setTargetAtTime(0, t + 0.03, decay);
    // the glassy partial is softer the higher the note, and gone in a blink
    const b = bright * Math.min(1, 700 / f);
    v.g2.gain.setTargetAtTime(vol * b, t, 0.003);
    v.g2.gain.setTargetAtTime(0, t + 0.014, Math.max(0.03, decay * 0.22));
  }

  private bassNote(t: number, midi: number, vol: number): void {
    const g = this.bassGain.gain;
    g.setTargetAtTime(0, Math.max(0, t - 0.03), 0.008);
    this.bassOsc.frequency.setValueAtTime(mtof(midi), t);
    g.setTargetAtTime(vol, t, 0.014);
    g.setTargetAtTime(0, t + 0.07, 0.42);
  }

  private ambience(t: number): void {
    const kind = this.def.ambience;
    const r = this.rnd;
    if (kind === "birds") {
      this.chirp(t, 2300 + r() * 900, 2 + Math.floor(r() * 3));
      this.ambNext = t + 5 + r() * 8;
    } else if (kind === "crickets") {
      this.crickets(t);
      this.ambNext = t + 4 + r() * 6;
    } else if (kind === "chimes") {
      // two or three faint high notes, like a wind chime nudged by a breeze
      const notes = [84, 86, 88, 91, 93];
      const n = 2 + Math.floor(r() * 2);
      let tt = t;
      for (let i = 0; i < n; i++) {
        this.melNote(tt, notes[Math.floor(r() * notes.length)], 0.035 + r() * 0.02, 0.5, 0.1);
        tt += 0.16 + r() * 0.3;
      }
      this.ambNext = t + 6 + r() * 7;
    } else {
      this.ambNext = t + 8;
    }
    this.rainTo(kind === "rain" ? RAIN_LEVEL : 0, t);
  }

  /** A little "tweedle": a few quick up-down sine sweeps. One-shot nodes, a few per minute. */
  private chirp(t: number, base: number, count: number): void {
    const c = this.ctx;
    const o = c.createOscillator();
    const g = c.createGain();
    g.gain.value = 0;
    o.connect(g).connect(this.amb);
    let tt = t;
    const vol = 0.014 + this.rnd() * 0.008;
    for (let i = 0; i < count; i++) {
      const f = base * (1 + (this.rnd() - 0.5) * 0.12);
      o.frequency.setValueAtTime(f, tt);
      o.frequency.linearRampToValueAtTime(f * 1.28, tt + 0.045);
      o.frequency.linearRampToValueAtTime(f * 0.94, tt + 0.1);
      g.gain.setValueAtTime(0, tt);
      g.gain.linearRampToValueAtTime(vol, tt + 0.02);
      g.gain.linearRampToValueAtTime(0, tt + 0.1);
      tt += 0.13 + this.rnd() * 0.05;
    }
    o.start(t);
    o.stop(tt + 0.05);
  }

  /** Soft cricket: three short pulsed trills, far away. */
  private crickets(t: number): void {
    const c = this.ctx;
    const o = c.createOscillator();
    const g = c.createGain();
    g.gain.value = 0;
    o.frequency.value = 3100 + this.rnd() * 500;
    o.connect(g).connect(this.amb);
    const vol = 0.007 + this.rnd() * 0.004;
    let tt = t;
    for (let burst = 0; burst < 3; burst++) {
      for (let p = 0; p < 4; p++) {
        g.gain.setValueAtTime(0, tt);
        g.gain.linearRampToValueAtTime(vol, tt + 0.008);
        g.gain.linearRampToValueAtTime(0, tt + 0.024);
        tt += 0.034;
      }
      tt += 0.22;
    }
    o.start(t);
    o.stop(tt + 0.05);
  }

  /** Rain wash: one looping noise buffer, made the first time it rains. */
  private rainTo(level: number, t: number): void {
    if (!this.rainGain) {
      if (level <= 0) return;
      const c = this.ctx;
      const len = Math.floor(c.sampleRate * 2);
      const buf = c.createBuffer(1, len, c.sampleRate);
      const data = buf.getChannelData(0);
      // brown-ish noise: soft and low, nothing hissy
      let last = 0;
      for (let i = 0; i < len; i++) {
        last = (last + (this.rnd() * 2 - 1) * 0.06) / 1.06;
        data[i] = last * 6;
      }
      // fold the ends together so the loop point is silent of clicks
      const fadeN = Math.floor(c.sampleRate * 0.05);
      for (let i = 0; i < fadeN; i++) {
        const k = i / fadeN;
        data[i] = data[i] * k + data[len - fadeN + i] * (1 - k);
      }
      const src = c.createBufferSource();
      src.buffer = buf;
      src.loop = true;
      src.loopEnd = (len - fadeN) / c.sampleRate;
      const bp = c.createBiquadFilter();
      bp.type = "bandpass";
      bp.frequency.value = 1300;
      bp.Q.value = 0.4;
      this.rainGain = c.createGain();
      this.rainGain.gain.value = 0;
      src.connect(bp).connect(this.rainGain).connect(this.amb);
      src.start(t);
      this.rainSrc = src;
    }
    this.rainGain.gain.setTargetAtTime(level, t, 1.2);
  }
}

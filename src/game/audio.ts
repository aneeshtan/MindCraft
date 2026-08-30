// Tiny WebAudio synth + speech synthesis. All audio generated locally — no assets, fully offline.
let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let muted = false;

try {
  muted = localStorage.getItem("wc_muted") === "1";
} catch {
  muted = false;
}

function ac(): AudioContext | null {
  if (typeof window === "undefined") return null;
  const AC: typeof AudioContext | undefined =
    window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AC) return null;
  if (!ctx) {
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = muted ? 0 : 0.5;
    master.connect(ctx.destination);
  }
  if (ctx.state === "suspended") void ctx.resume();
  return ctx;
}

export function initAudio(): void {
  ac();
}

export function setMuted(m: boolean): void {
  muted = m;
  try {
    localStorage.setItem("wc_muted", m ? "1" : "0");
  } catch {
    /* noop */
  }
  if (master && ctx) master.gain.setTargetAtTime(m ? 0 : 0.5, ctx.currentTime, 0.02);
}

export function isMuted(): boolean {
  return muted;
}

interface ToneOpts {
  freq: number;
  end?: number;
  type?: OscillatorType;
  dur?: number;
  vol?: number;
  delay?: number;
}

function tone({ freq, end, type = "square", dur = 0.1, vol = 0.3, delay = 0 }: ToneOpts): void {
  const c = ac();
  if (!c || !master) return;
  const t0 = c.currentTime + delay;
  const osc = c.createOscillator();
  const g = c.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (end !== undefined) osc.frequency.exponentialRampToValueAtTime(Math.max(20, end), t0 + dur);
  g.gain.setValueAtTime(vol, t0);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(g).connect(master);
  osc.start(t0);
  osc.stop(t0 + dur + 0.02);
}

let noiseBuf: AudioBuffer | null = null;
function noise(dur: number, vol: number, freq = 1200, delay = 0): void {
  const c = ac();
  if (!c || !master) return;
  if (!noiseBuf) {
    noiseBuf = c.createBuffer(1, c.sampleRate * 0.5, c.sampleRate);
    const data = noiseBuf.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  }
  const t0 = c.currentTime + delay;
  const src = c.createBufferSource();
  src.buffer = noiseBuf;
  const f = c.createBiquadFilter();
  f.type = "lowpass";
  f.frequency.value = freq;
  const g = c.createGain();
  g.gain.setValueAtTime(vol, t0);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  src.connect(f).connect(g).connect(master);
  src.start(t0);
  src.stop(t0 + dur + 0.02);
}

export const sfx = {
  click(): void {
    tone({ freq: 660, end: 520, type: "square", dur: 0.06, vol: 0.18 });
  },
  breakBlock(): void {
    noise(0.14, 0.4, 900);
    tone({ freq: 140, end: 70, type: "triangle", dur: 0.1, vol: 0.25 });
  },
  place(): void {
    tone({ freq: 220, end: 130, type: "triangle", dur: 0.09, vol: 0.3 });
    noise(0.05, 0.15, 2000);
  },
  hurt(): void {
    tone({ freq: 320, end: 90, type: "sawtooth", dur: 0.28, vol: 0.32 });
  },
  hitMob(): void {
    tone({ freq: 210, end: 130, type: "square", dur: 0.08, vol: 0.24 });
    noise(0.06, 0.2, 1500);
  },
  groan(): void {
    tone({ freq: 95, end: 62, type: "sawtooth", dur: 0.55, vol: 0.16 });
    tone({ freq: 140, end: 90, type: "sawtooth", dur: 0.5, vol: 0.08, delay: 0.05 });
  },
  zombieDie(): void {
    tone({ freq: 180, end: 40, type: "sawtooth", dur: 0.4, vol: 0.2 });
  },
  pop(): void {
    tone({ freq: 480, end: 940, type: "sine", dur: 0.09, vol: 0.25 });
  },
  ding(): void {
    tone({ freq: 880, type: "sine", dur: 0.12, vol: 0.3 });
    tone({ freq: 1318, type: "sine", dur: 0.22, vol: 0.3, delay: 0.1 });
  },
  wordFail(): void {
    tone({ freq: 240, end: 170, type: "triangle", dur: 0.18, vol: 0.18 });
  },
  fanfare(): void {
    const notes = [523, 659, 784, 1047, 1318];
    notes.forEach((n, i) => tone({ freq: n, type: "square", dur: 0.16, vol: 0.22, delay: i * 0.11 }));
  },
  rocket(): void {
    tone({ freq: 220, end: 900, type: "sawtooth", dur: 0.7, vol: 0.12 });
    noise(0.6, 0.08, 3000);
  },
  crackle(): void {
    for (let i = 0; i < 7; i++) noise(0.05, 0.16, 4000, i * 0.05 + Math.random() * 0.04);
  },
  splash(): void {
    noise(0.3, 0.3, 700);
    tone({ freq: 300, end: 120, type: "sine", dur: 0.25, vol: 0.2 });
  },
  levelUp(): void {
    [392, 523, 659, 784].forEach((n, i) => tone({ freq: n, type: "triangle", dur: 0.2, vol: 0.25, delay: i * 0.09 }));
  },
  chime(): void {
    [660, 880, 990].forEach((n, i) => tone({ freq: n, type: "sine", dur: 0.5, vol: 0.18, delay: i * 0.18 }));
  },
  chestOpen(): void {
    tone({ freq: 200, end: 320, type: "triangle", dur: 0.12, vol: 0.28 });
    [784, 988, 1175].forEach((n, i) => tone({ freq: n, type: "sine", dur: 0.14, vol: 0.22, delay: 0.12 + i * 0.08 }));
  },
  sparkle(): void {
    [1200, 1600, 2000, 2400].forEach((n, i) => tone({ freq: n, type: "sine", dur: 0.08, vol: 0.14, delay: i * 0.045 }));
  },
  baa(): void {
    tone({ freq: 340, end: 260, type: "sawtooth", dur: 0.32, vol: 0.16 });
  },
  oink(): void {
    tone({ freq: 240, end: 180, type: "square", dur: 0.1, vol: 0.14 });
    tone({ freq: 210, end: 150, type: "square", dur: 0.12, vol: 0.14, delay: 0.13 });
  },
  cluck(): void {
    tone({ freq: 700, end: 420, type: "square", dur: 0.07, vol: 0.13 });
    tone({ freq: 620, end: 380, type: "square", dur: 0.08, vol: 0.13, delay: 0.11 });
  },
  hop(): void {
    tone({ freq: 300, end: 520, type: "sine", dur: 0.08, vol: 0.1 });
  },
  heart(): void {
    tone({ freq: 740, end: 1180, type: "sine", dur: 0.16, vol: 0.2 });
  },
  moo(): void {
    tone({ freq: 160, end: 110, type: "sawtooth", dur: 0.5, vol: 0.16 });
  },
  neigh(): void {
    tone({ freq: 480, end: 620, type: "sawtooth", dur: 0.14, vol: 0.15 });
    tone({ freq: 560, end: 380, type: "sawtooth", dur: 0.22, vol: 0.14, delay: 0.12 });
  },
  munch(): void {
    tone({ freq: 220, end: 160, type: "square", dur: 0.07, vol: 0.12 });
    tone({ freq: 190, end: 140, type: "square", dur: 0.07, vol: 0.12, delay: 0.09 });
  },
};

// ---------- Text-to-speech (on-device, offline) ----------
let voice: SpeechSynthesisVoice | null = null;

function pickVoice(): SpeechSynthesisVoice | null {
  if (typeof speechSynthesis === "undefined") return null;
  const voices = speechSynthesis.getVoices();
  if (!voices.length) return null;
  return (
    voices.find((v) => v.lang.startsWith("en") && /samantha|karen|victoria|zira|google us/i.test(v.name)) ||
    voices.find((v) => v.lang.startsWith("en-US")) ||
    voices.find((v) => v.lang.startsWith("en")) ||
    voices[0]
  );
}

if (typeof speechSynthesis !== "undefined") {
  speechSynthesis.onvoiceschanged = () => {
    voice = pickVoice();
  };
  voice = pickVoice();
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
    u.rate = opts?.rate ?? 0.82;
    u.pitch = opts?.pitch ?? 1.15;
    u.onend = () => opts?.onend?.();
    u.onerror = () => opts?.onend?.();
    speechSynthesis.speak(u);
  } catch {
    opts?.onend?.();
  }
}

export function stopSpeak(): void {
  try {
    speechSynthesis.cancel();
  } catch {
    /* noop */
  }
}

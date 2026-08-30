import { useEffect, useMemo, useRef, useState } from "react";
import type { Engine } from "../game/engine";
import {
  getTodaySet, recordWord, recordSentence, WORDS, type DailyWord, type SentenceDef, type TodaySet, type Achievement, loadStats,
} from "../game/words";
import { speak, stopSpeak, sfx } from "../game/audio";
import { IconMic, IconSpeaker, IconX, IconStar, IconCheck, IconTrophy, IconChest } from "./icons";
import { Confetti } from "./Screens";
import { isNative } from "../native/platform";
import { listenNative, nativeSpeechAvailable } from "../native/speech";

// ---------- speech recognition helpers ----------
type AnyRec = {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  maxAlternatives: number;
  onresult: ((e: unknown) => void) | null;
  onend: (() => void) | null;
  onerror: ((e: unknown) => void) | null;
  start: () => void;
  stop: () => void;
  abort?: () => void;
};

export type ListenReason = "spoke" | "silent" | "denied" | "unsupported";

export interface ListenHandle {
  stop: () => void;
}

export function speechSupported(): boolean {
  // On iOS the native build uses SFSpeechRecognizer, which is always present —
  // WKWebView never exposes webkitSpeechRecognition, so the web check would
  // wrongly retire the microphone for every native user.
  if (isNative()) return true;
  const w = window as unknown as Record<string, unknown>;
  return !!(w.SpeechRecognition || w.webkitSpeechRecognition);
}

/** Warm the native availability cache so the first card does not stall. */
export function primeSpeech(): void {
  if (isNative()) void nativeSpeechAvailable();
}

/**
 * One bounded listening attempt.
 *
 * iOS Safari ignores `continuous` and ends the session whenever it likes, so
 * scoring whatever is in the buffer when `onend` fires marked silence as a
 * wrong answer and re-prompted forever. An attempt that heard nothing now
 * reports "silent" and lets the caller decide.
 */
export function listenForSpeech(opts: {
  onPartial?: (text: string) => void;
  onDone: (heard: string, reason: ListenReason) => void;
  maxMs?: number;
  /** word on screen — the native backend biases recognition toward it */
  target?: string;
}): ListenHandle {
  // native build: hand off to SFSpeechRecognizer, same contract
  if (isNative()) return listenNative(opts);
  const w = window as unknown as Record<string, new () => AnyRec>;
  const SR = w.SpeechRecognition || w.webkitSpeechRecognition;
  if (!SR) {
    opts.onDone("", "unsupported");
    return { stop: () => undefined };
  }
  let rec: AnyRec;
  try {
    rec = new SR();
  } catch {
    opts.onDone("", "unsupported");
    return { stop: () => undefined };
  }

  let finished = false;
  let heard = "";
  let denied = false;
  let timer: number | null = null;
  let grace: number | null = null;

  const clearTimers = () => {
    if (timer !== null) window.clearTimeout(timer);
    if (grace !== null) window.clearTimeout(grace);
    timer = null;
    grace = null;
  };

  const finish = (reason?: ListenReason) => {
    if (finished) return;
    finished = true;
    clearTimers();
    try {
      rec.stop();
    } catch {
      /* noop */
    }
    const text = heard.trim();
    opts.onDone(text, reason ?? (denied ? "denied" : text ? "spoke" : "silent"));
  };

  rec.lang = "en-US";
  rec.interimResults = true;
  // single-shot is far more reliable than continuous mode on iOS
  rec.continuous = false;
  rec.maxAlternatives = 3;

  rec.onresult = (e: unknown) => {
    const ev = e as {
      resultIndex?: number;
      results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal?: boolean; length: number }>;
    };
    let interim = "";
    for (let i = ev.resultIndex ?? 0; i < ev.results.length; i++) {
      const r = ev.results[i];
      if (r.isFinal) {
        // keep every alternative — a five-year-old's "flower" may only land in alt 2
        for (let a = 0; a < r.length; a++) heard += " " + r[a].transcript;
      } else {
        interim += " " + r[0].transcript;
      }
    }
    if (interim.trim()) opts.onPartial?.(interim.trim());
    if (heard.trim() && grace === null) grace = window.setTimeout(() => finish("spoke"), 250);
  };

  rec.onerror = (e: unknown) => {
    const err = (e as { error?: string })?.error ?? "";
    if (err === "not-allowed" || err === "service-not-allowed") {
      denied = true;
      finish("denied");
      return;
    }
    // no-speech / network / aborted are not wrong answers
    if (err === "aborted") return;
    finish();
  };

  rec.onend = () => finish();

  timer = window.setTimeout(() => finish(), opts.maxMs ?? 7000);

  try {
    rec.start();
  } catch {
    // already running (iOS throws on a rapid restart) — onend will settle it
  }

  return {
    stop: () => {
      if (finished) return;
      finished = true;
      clearTimers();
      try {
        if (rec.abort) rec.abort();
        else rec.stop();
      } catch {
        /* noop */
      }
    },
  };
}

function norm(s: string): string[] {
  return s.toLowerCase().replace(/[^a-z ]/g, " ").split(/\s+/).filter(Boolean);
}

function lev(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  const dp = Array.from({ length: m + 1 }, () => new Array<number>(n + 1).fill(0));
  for (let i = 0; i <= m; i++) dp[i][0] = i;
  for (let j = 0; j <= n; j++) dp[0][j] = j;
  for (let i = 1; i <= m; i++)
    for (let j = 1; j <= n; j++)
      dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  return dp[m][n];
}

/** Generous matching — a 5-year-old is never told "wrong". */
export function speechMatches(heard: string, target: string, tolerance: number): boolean {
  const h = norm(heard);
  const t = norm(target);
  if (!t.length || !h.length) return false;
  if (t.length === 1) {
    const best = Math.min(...h.map((w) => lev(w, t[0])));
    const allow = tolerance >= 2 ? 0 : tolerance === 1 ? 1 : 2;
    return best <= allow;
  }
  const hit = t.filter((tw) => h.some((hw) => lev(hw, tw) <= (tolerance === 2 ? 0 : 1)));
  if (tolerance === 2) return hit.length === t.length;
  return hit.length >= Math.max(1, t.length - 1);
}

// letter -> a rough phonetic spelling that a TTS voice reads as the letter's
// *sound* ("t" -> "tuh") rather than its name ("t" -> "tee") — the building
// block a pre-reader needs before they can blend a whole word.
const PHONEME: Record<string, string> = {
  a: "a", b: "buh", c: "kuh", d: "duh", e: "eh", f: "fff", g: "guh", h: "huh",
  i: "ih", j: "juh", k: "kuh", l: "lll", m: "mmm", n: "nnn", o: "ah", p: "puh",
  q: "kwuh", r: "rrr", s: "sss", t: "tuh", u: "uh", v: "vvv", w: "wuh",
  x: "ks", y: "yuh", z: "zzz",
};

/** Speaks each letter's sound in turn, then the whole word — a "sound it out" pass. */
function soundOutWord(word: string, onDone: () => void): void {
  const letters = word.replace(/[^a-z]/gi, "").toLowerCase().split("");
  let i = 0;
  const next = () => {
    if (i >= letters.length) {
      speak(word, { rate: 0.7, onend: onDone });
      return;
    }
    const ch = letters[i];
    i++;
    speak(PHONEME[ch] ?? ch, { rate: 0.65, onend: () => window.setTimeout(next, 120) });
  };
  next();
}

// ---------- word card (Listen -> Say) ----------
interface SayCardProps {
  word: string;
  emoji: string;
  autoPlay?: boolean;
  tolerance: number;
  onResult: (ok: boolean) => void;
  onClose?: () => void;
  title?: string;
}

export function SayWordCard({ word, emoji, autoPlay = true, tolerance, onResult, onClose, title }: SayCardProps) {
  const [status, setStatus] = useState<"listen" | "say" | "listening" | "success" | "retry" | "quiet">("listen");
  // which scrambled tiles have been tapped, in the order they were tapped
  const [taps, setTaps] = useState<number[]>([]);
  const [partial, setPartial] = useState("");
  const [tries, setTries] = useState(0);
  const [micBlocked, setMicBlocked] = useState(false);
  const [sounding, setSounding] = useState(false);
  const handleRef = useRef<ListenHandle | null>(null);
  const sr = useMemo(() => speechSupported(), []) && !micBlocked;
  // after a few honest attempts, always offer a way through
  const showLetters = !sr || tries >= 3;
  const letters = useMemo(() => word.replace(/[^a-z]/gi, "").toUpperCase().split(""), [word]);
  const [scrambled] = useState(() =>
    letters.map((ch, i) => ({ ch, i })).sort(() => Math.random() - 0.5)
  );

  // ---- warm-up: tap the matching picture before the harder Listen -> Say challenge ----
  const [phase, setPhase] = useState<"match" | "learn">("match");
  const [matchWrong, setMatchWrong] = useState<string | null>(null);
  const options = useMemo(() => {
    const seen = new Set([emoji]);
    const decoys: string[] = [];
    for (const w of WORDS.slice().sort(() => Math.random() - 0.5)) {
      if (seen.has(w.emoji)) continue;
      seen.add(w.emoji);
      decoys.push(w.emoji);
      if (decoys.length === 2) break;
    }
    return [emoji, ...decoys].sort(() => Math.random() - 0.5);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [word, emoji]);

  const tapOption = (opt: string) => {
    if (opt === emoji) {
      sfx.ding();
      setMatchWrong(null);
      window.setTimeout(() => setPhase("learn"), 500);
    } else {
      sfx.wordFail();
      setMatchWrong(opt);
      window.setTimeout(() => setMatchWrong(null), 500);
    }
  };

  const soundOut = () => {
    if (sounding) return;
    stopSpeak();
    sfx.pop();
    setSounding(true);
    soundOutWord(word, () => setSounding(false));
  };

  const listen = () => {
    sfx.pop();
    speak(word, {
      onend: () => setStatus((s) => (s === "listen" || s === "retry" || s === "quiet" ? "say" : s)),
    });
  };

  useEffect(() => {
    if (phase !== "match") return undefined;
    const t = window.setTimeout(() => speak(word), 350);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase]);

  useEffect(() => {
    if (autoPlay && phase === "learn") {
      const t = window.setTimeout(listen, 350);
      return () => window.clearTimeout(t);
    }
    return undefined;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase]);

  useEffect(
    () => () => {
      handleRef.current?.stop();
      handleRef.current = null;
      stopSpeak();
    },
    []
  );

  const startListening = () => {
    // the mic and the speaker fight each other on iOS
    stopSpeak();
    setPartial("");
    setStatus("listening");
    sfx.pop();
    handleRef.current?.stop();
    handleRef.current = listenForSpeech({
      target: word,
      onPartial: setPartial,
      onDone: (heardText, reason) => {
        handleRef.current = null;
        if (reason === "denied" || reason === "unsupported") {
          setMicBlocked(true);
          setStatus("say");
          return;
        }
        if (reason === "silent") {
          // nothing was heard — never score that as a wrong answer
          setStatus("quiet");
          return;
        }
        if (speechMatches(heardText, word, tolerance)) {
          setStatus("success");
          sfx.ding();
          window.setTimeout(() => onResult(true), 900);
        } else {
          setTries((n) => n + 1);
          setStatus("retry");
          sfx.wordFail();
        }
      },
    });
  };

  const tapLetter = (idx: number) => {
    if (taps.includes(idx)) return;
    // Judge the letter, not which tile it came from. A third of the word list
    // repeats a letter — "door" puts two identical O tiles on screen — and
    // insisting on one particular O wiped the child's progress for a tap they
    // had no way of knowing was the wrong one.
    if (scrambled[idx].ch !== letters[taps.length]) {
      sfx.wordFail();
      setTaps([]);
      return;
    }
    sfx.pop();
    const nt = [...taps, idx];
    setTaps(nt);
    if (nt.length === letters.length) {
      setStatus("success");
      sfx.ding();
      window.setTimeout(() => onResult(true), 800);
    }
  };

  const words = word.split(" ");
  return (
    <div className="wc-panel p-5 w-full max-w-md anim-pop relative text-center">
      {onClose && (
        <button className="absolute top-2 right-2 wc-btn px-2 py-1.5" onClick={onClose} aria-label="Close">
          <IconX size={14} />
        </button>
      )}
      {title && <p className="font-display text-sm text-[#6ee7ff] pixel-shadow mb-1">{title}</p>}
      {phase === "match" ? (
        <>
          <div className="text-6xl leading-none anim-floaty">🔊</div>
          <p className="mt-3 font-extrabold text-white/85">Which picture is it?</p>
          <button className="wc-btn wc-btn-blue mt-2 px-3 py-1.5 text-xs" onClick={() => speak(word)}>
            <IconSpeaker size={14} /> Hear it again
          </button>
          <div className="mt-4 flex items-center justify-center gap-3">
            {options.map((opt, i) => (
              <button
                key={i}
                onClick={() => tapOption(opt)}
                className="wc-btn w-20 h-20 text-4xl p-0! transition-transform active:scale-90"
                style={matchWrong === opt ? { outline: "3px solid #ff6a6a", outlineOffset: 2 } : undefined}
                aria-label="Picture option"
              >
                {opt}
              </button>
            ))}
          </div>
        </>
      ) : (
        <>
          <div className="text-6xl leading-none anim-floaty">{emoji}</div>
          <div className="mt-3 flex items-center justify-center gap-2 flex-wrap">
            {words.map((w, i) => (
              <span key={i} className="font-display text-3xl sm:text-4xl text-[#ffd83d] pixel-shadow uppercase tracking-wide">
                {w}
              </span>
            ))}
          </div>

          {status === "success" ? (
            <div className="mt-4 anim-pop">
              <p className="font-display text-2xl text-[#7dff8a] pixel-shadow">Great job!</p>
              <div className="flex justify-center gap-1 mt-2">
                {[0, 1, 2].map((i) => (
                  <IconStar key={i} size={26} className="text-[#ffd83d]" />
                ))}
              </div>
            </div>
          ) : (
            <>
              <button className="wc-btn wc-btn-blue w-full py-3 mt-4 text-lg" onClick={listen}>
                <IconSpeaker size={22} /> Listen
              </button>
              <button className="wc-btn w-full py-2 mt-2 text-sm" disabled={sounding} onClick={soundOut}>
                🔤 {sounding ? "Sounding it out…" : "Sound it out"}
              </button>
              <p className="mt-3 font-extrabold text-white/85">
                {status === "retry" ? (
                  <span className="text-[#ffb37a]">So close! Tap the mic and try again.</span>
                ) : status === "quiet" ? (
                  <span className="text-[#ffb37a]">I didn’t hear that — tap the mic and say it loud!</span>
                ) : status === "listening" ? (
                  <span className="text-[#7dff8a]">Listening… say “{word}”</span>
                ) : micBlocked ? (
                  <span className="text-[#ffb37a]">The microphone is off — tap the letters instead!</span>
                ) : (
                  <>Your turn! Say <span className="text-[#ffd83d]">“{word}”</span></>
                )}
              </p>
              {status === "listening" && partial && (
                <p className="mt-1 text-[11px] font-bold text-white/50 italic truncate">“{partial}”</p>
              )}
              {sr && (
                <button
                  className={`wc-btn wc-btn-green rounded-full w-20 h-20 mt-3 p-0! ${status === "listening" ? "anim-mic" : ""}`}
                  onClick={status === "listening" ? undefined : startListening}
                  aria-label="Say the word"
                >
                  <IconMic size={34} />
                </button>
              )}
              {showLetters && (
                <div className="mt-3">
                  <p className="text-xs font-bold text-white/60 mb-2">Or tap the letters in order:</p>
                  <div className="flex justify-center gap-1.5 flex-wrap">
                    {scrambled.map((l, i) => {
                      const orderUsed = taps.includes(i);
                      return (
                        <button
                          key={i}
                          onClick={() => tapLetter(i)}
                          className="wc-btn w-10 h-10 p-0! text-lg"
                          style={{ opacity: orderUsed ? 0.35 : 1 }}
                          disabled={orderUsed}
                        >
                          {l.ch}
                        </button>
                      );
                    })}
                  </div>
                  <button className="mt-3 text-[11px] font-bold text-white/50 underline" onClick={() => onResult(true)}>
                    Grown-up here? Tap if they said it
                  </button>
                </div>
              )}
              {sr && !showLetters && status === "say" && (
                <p className="mt-2 text-[11px] font-bold text-white/45">No microphone? Ask a grown-up to help.</p>
              )}
            </>
          )}
        </>
      )}
    </div>
  );
}

// ---------- sentence card with word highlighting ----------
export function SentenceCard({ sentence, tolerance, onResult }: { sentence: SentenceDef; tolerance: number; onResult: (ok: boolean) => void }) {
  const words = sentence.s.split(" ");
  const [highlight, setHighlight] = useState(-1);
  const [status, setStatus] = useState<"idle" | "reading" | "say" | "listening" | "success" | "retry" | "quiet">("idle");
  const [tries, setTries] = useState(0);
  const handleRef = useRef<ListenHandle | null>(null);
  const ivRef = useRef<number | null>(null);
  const sr = speechSupported();

  useEffect(
    () => () => {
      handleRef.current?.stop();
      handleRef.current = null;
      if (ivRef.current) window.clearInterval(ivRef.current);
      stopSpeak();
    },
    []
  );

  const read = () => {
    sfx.pop();
    setStatus("reading");
    setHighlight(0);
    let i = 0;
    ivRef.current = window.setInterval(() => {
      i++;
      if (i >= words.length) {
        if (ivRef.current) window.clearInterval(ivRef.current);
        setHighlight(-1);
        setStatus("say");
      } else setHighlight(i);
    }, 520);
    // a touch slower than the default word-card rate — a full sentence is a
    // bigger bite for a five-year-old to follow than a single word
    speak(sentence.s, {
      rate: 0.72,
      onend: () => {
        if (ivRef.current) window.clearInterval(ivRef.current);
        setHighlight(-1);
        setStatus((s) => (s === "reading" ? "say" : s));
      },
    });
  };

  const hearWord = (w: string) => {
    if (status === "reading") return;
    sfx.pop();
    speak(w, { rate: 0.72 });
  };

  const evaluate = (heardText: string) => {
    const h = norm(heardText);
    const hit = words.filter((w) => h.some((hw) => lev(hw, norm(w)[0] ?? "") <= 1)).length;
    const ok = hit >= Math.max(1, Math.ceil(words.length * 0.6)) || speechMatches(heardText, sentence.s, tolerance);
    if (ok) {
      setStatus("success");
      sfx.fanfare();
      window.setTimeout(() => onResult(true), 1000);
    } else {
      // no auto-replay loop: say so once and wait for a deliberate tap
      setTries((n) => n + 1);
      setStatus("retry");
      sfx.wordFail();
    }
  };

  const listen = () => {
    stopSpeak();
    setStatus("listening");
    sfx.pop();
    handleRef.current?.stop();
    handleRef.current = listenForSpeech({
      target: sentence.s,
      maxMs: 10000,
      onDone: (heardText, reason) => {
        handleRef.current = null;
        if (reason === "denied" || reason === "unsupported") {
          setStatus("say");
          return;
        }
        if (reason === "silent") {
          setStatus("quiet");
          return;
        }
        evaluate(heardText);
      },
    });
  };

  return (
    <div className="wc-panel p-4 w-full text-center" style={{ background: "rgba(20,26,46,0.95)" }}>
      <p className="font-display text-sm text-[#6ee7ff] pixel-shadow flex items-center justify-center gap-2">
        <IconSpeaker size={15} /> Sentence time!
      </p>
      <div className="mt-2 text-3xl">{sentence.emoji}</div>
      <p className="mt-2 font-display text-xl sm:text-2xl leading-relaxed">
        {words.map((w, i) => (
          <span
            key={i}
            onClick={() => hearWord(w)}
            className="inline-block mx-1 px-1 transition-all duration-150 cursor-pointer"
            style={{
              color: i === highlight ? "#10131a" : "#fff",
              background: i === highlight ? "#ffd83d" : "transparent",
              transform: i === highlight ? "scale(1.15)" : "scale(1)",
            }}
          >
            {w}
          </span>
        ))}
      </p>
      <p className="mt-1 text-[10px] font-bold text-white/40">Tap a word to hear just that one.</p>
      {status === "success" ? (
        <p className="mt-3 font-display text-xl text-[#7dff8a] pixel-shadow anim-pop">Amazing speaking!</p>
      ) : (
        <>
          {(status === "retry" || status === "quiet") && (
            <p className="mt-2 text-[12px] font-extrabold text-[#ffb37a]">
              {status === "quiet" ? "I didn’t hear that — tap “Say it” and speak up!" : "Good try! Tap “Say it” to go again."}
            </p>
          )}
          <div className="mt-3 flex items-center justify-center gap-2 flex-wrap">
            <button className="wc-btn wc-btn-blue px-3 py-2 text-sm" onClick={read}>
              <IconSpeaker size={16} /> {status === "reading" ? "Reading…" : "Hear it"}
            </button>
            {status !== "reading" && sr && (
              <button
                className={`wc-btn wc-btn-green px-3 py-2 text-sm ${status === "listening" ? "anim-mic" : ""}`}
                onClick={status === "listening" ? undefined : listen}
              >
                <IconMic size={16} /> {status === "listening" ? "Listening…" : "Say it"}
              </button>
            )}
            {status !== "reading" && (!sr || tries >= 3) && (
              <button className="wc-btn wc-btn-green px-3 py-2 text-sm" onClick={() => onResult(true)}>
                <IconCheck size={16} /> They said it!
              </button>
            )}
          </div>
        </>
      )}
    </div>
  );
}

// ---------- daily quest panel ----------
interface LearnPanelProps {
  engine: Engine | null;
  tolerance: number;
  onClose: () => void;
  onProgress: (done: number, total: number) => void;
  onAwardsUnlocked: (a: Achievement[]) => void;
  onWordSaid: (word: string, ok: boolean, isNewToday: boolean) => void;
  onSentenceSaid: () => void;
}

export default function LearnPanel({ engine, tolerance, onClose, onProgress, onAwardsUnlocked, onWordSaid, onSentenceSaid }: LearnPanelProps) {
  const [today, setToday] = useState<TodaySet>(() => getTodaySet());
  const [active, setActive] = useState<number | null>(null);
  const [celebrated, setCelebrated] = useState(false);

  const news = today.words.filter((d) => d.isNew);
  const reviews = today.words.filter((d) => !d.isNew);
  const done = news.filter((d) => d.done).length;
  const total = news.length;
  const allDone = done >= total && total > 0;

  useEffect(() => {
    onProgress(done, total);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [done, total]);

  useEffect(() => {
    if (allDone && !celebrated) {
      setCelebrated(true);
      sfx.fanfare();
      engine?.launchFireworks(3);
      void onAwardsUnlocked;
    }
  }, [allDone, celebrated, engine, onAwardsUnlocked]);

  const handleResult = (ok: boolean) => {
    if (active === null) return;
    const dw = today.words[active];
    onWordSaid(dw.word.w, ok, dw.isNew);
    if (ok) setActive(null);
    setToday(getTodaySet());
  };

  const activeWord: DailyWord | null = active !== null ? today.words[active] : null;

  return (
    <div className="absolute inset-0 flex items-center justify-center p-3" style={{ zIndex: 60, background: "rgba(6,8,16,0.7)" }}>
      {celebrated && <Confetti n={60} />}
      {activeWord ? (
        <SayWordCard
          word={activeWord.word.w}
          emoji={activeWord.word.emoji}
          tolerance={tolerance}
          title={activeWord.isNew ? "New word!" : "Remember this one?"}
          onResult={handleResult}
          onClose={() => setActive(null)}
        />
      ) : (
        <div className="wc-panel w-full max-w-lg p-4 sm:p-5 anim-pop max-h-[92vh] overflow-y-auto">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h2 className="font-display text-2xl text-[#ffd83d] pixel-shadow">Daily Word Quest</h2>
              <p className="text-xs font-bold text-white/60 mt-0.5">Listen, then say each word out loud!</p>
            </div>
            <button className="wc-btn px-2.5 py-2" onClick={onClose} aria-label="Back to game">
              <IconX size={15} />
            </button>
          </div>

          {/* progress stars */}
          <div className="mt-3 flex items-center gap-1.5">
            {news.map((d, i) => (
              <span key={i} className={d.done ? "" : "opacity-30"}>
                <IconStar size={26} className={d.done ? "text-[#ffd83d]" : "text-white"} />
              </span>
            ))}
            <span className="ml-2 font-display text-sm text-white/80 pixel-shadow">{done}/{total}</span>
          </div>

          {/* today's words */}
          <div className="mt-3 grid grid-cols-2 sm:grid-cols-3 gap-2">
            {news.map((d) => {
              const idx = today.words.indexOf(d);
              return (
                <button
                  key={d.word.w}
                  onClick={() => {
                    sfx.click();
                    setActive(idx);
                  }}
                  className="wc-panel p-2.5 text-center transition-transform hover:scale-[1.04] active:scale-95"
                  style={{ background: d.done ? "rgba(46,90,26,0.9)" : "rgba(30,34,48,0.9)" }}
                >
                  <div className="text-3xl">{d.word.emoji}</div>
                  <div className="font-display text-sm mt-1 pixel-shadow uppercase">{d.word.w}</div>
                  <div className="mt-1 flex justify-center">
                    {d.done ? <IconCheck size={16} className="text-[#7dff8a]" /> : <IconSpeaker size={16} className="text-[#6ee7ff]" />}
                  </div>
                </button>
              );
            })}
          </div>

          {/* review words (spaced repetition) */}
          {reviews.length > 0 && (
            <div className="mt-4">
              <p className="font-display text-sm text-[#6ee7ff] pixel-shadow">Memory Boosters</p>
              <div className="mt-1.5 flex gap-2 flex-wrap">
                {reviews.map((d) => (
                  <button
                    key={d.word.w}
                    onClick={() => {
                      sfx.click();
                      setActive(today.words.indexOf(d));
                    }}
                    className="wc-btn px-3 py-2 text-xs"
                  >
                    <span className="text-base">{d.word.emoji}</span> {d.word.w}
                    {d.done && <IconCheck size={13} className="text-[#7dff8a]" />}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* sentence mode unlocks after the 5 words */}
          <div className="mt-4">
            {allDone ? (
              today.sentenceDone ? (
                <div className="wc-panel p-3 text-center" style={{ background: "rgba(46,90,26,0.9)" }}>
                  <p className="font-display text-lg text-[#ffd83d] pixel-shadow">Quest complete! You are a word star!</p>
                  <p className="text-xs font-bold text-white/70 mt-1">Keep exploring — word chests are hiding out there.</p>
                </div>
              ) : (
                <SentenceCard
                  sentence={today.sentence}
                  tolerance={tolerance}
                  onResult={(ok) => {
                    if (ok) {
                      onSentenceSaid();
                      setToday(getTodaySet());
                    }
                  }}
                />
              )
            ) : (
              <div className="wc-panel p-3 text-center opacity-80" style={{ background: "rgba(20,22,32,0.9)" }}>
                <p className="text-xs font-bold text-white/60">
                  Finish your {total} words to unlock the bonus sentence!
                </p>
              </div>
            )}
          </div>

          {celebrated && (
            <div className="mt-3 text-center anim-pop">
              <p className="font-display text-lg text-[#ffd83d] pixel-shadow flex items-center justify-center gap-2">
                <IconTrophy size={20} /> 5 words today — amazing!
              </p>
              <p className="text-xs font-bold text-white/65 mt-1">Check your Awards for shiny new prizes!</p>
            </div>
          )}
        </div>
      )}
      <div className="hidden">
        <IconChest size={1} />
      </div>
    </div>
  );
}

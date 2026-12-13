import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import type { Engine } from "../game/engine";
import {
  getTodaySet, recordWord, recordSentence, WORDS, type DailyWord, type SentenceDef, type TodaySet, type Achievement, loadStats,
} from "../game/words";
import { speak, stopSpeak, sfx, music } from "../game/audio";
import { IconMic, IconSpeaker, IconX, IconStar, IconCheck, IconTrophy, IconLock, IconSparkle } from "./icons";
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
  // The background music must be silent while the microphone is open, or the
  // recogniser hears the music box instead of the child.
  music.setListening(true);
  let open = true;
  const release = () => {
    if (!open) return;
    open = false;
    music.setListening(false);
  };
  const handle = listenRaw({
    ...opts,
    onDone: (heard, reason) => {
      release();
      opts.onDone(heard, reason);
    },
  });
  return {
    ...handle,
    stop: () => {
      release();
      handle.stop();
    },
  };
}

function listenRaw(opts: {
  onPartial?: (text: string) => void;
  onDone: (heard: string, reason: ListenReason) => void;
  maxMs?: number;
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
function soundOutWord(word: string, onDone: () => void, onLetter?: (i: number) => void): void {
  const letters = word.replace(/[^a-z]/gi, "").toLowerCase().split("");
  let i = 0;
  const next = () => {
    if (i >= letters.length) {
      onLetter?.(-1);
      speak(word, { rate: 0.7, onend: onDone });
      return;
    }
    const ch = letters[i];
    onLetter?.(i);
    i++;
    speak(PHONEME[ch] ?? ch, { rate: 0.65, onend: () => window.setTimeout(next, 120) });
  };
  next();
}

// five-colour cycles; the actual colours live in hud.css so each skin has its own
const LETTER_COLORS = [0, 1, 2, 3, 4].map((i) => `var(--lp-letter-${i})`);
const BURST_COLORS = [0, 1, 2, 3, 4].map((i) => `var(--cc-burst-${i})`);

/** A ring of stars and sparkles that pops out from the centre of its (relative) parent. */
export function Burst({ n = 10 }: { n?: number }) {
  return (
    <span className="cc-burst" aria-hidden="true">
      {Array.from({ length: n }).map((_, i) => (
        <i
          key={i}
          style={
            {
              "--a": `${(360 / n) * i + (i % 2) * 9}deg`,
              "--d": `${78 + (i % 3) * 26}px`,
              "--dl": `${(i % 4) * 0.035}s`,
              color: BURST_COLORS[i % BURST_COLORS.length],
            } as CSSProperties
          }
        >
          {i % 2 ? <IconSparkle size={20} /> : <IconStar size={22} />}
        </i>
      ))}
    </span>
  );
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
  const [quiets, setQuiets] = useState(0);
  const [micBlocked, setMicBlocked] = useState(false);
  const [sounding, setSounding] = useState(false);
  const handleRef = useRef<ListenHandle | null>(null);
  const sr = useMemo(() => speechSupported(), []) && !micBlocked;
  // after a few honest attempts, always offer a way through
  const showLetters = !sr || tries >= 3 || quiets >= 2;
  const letters = useMemo(() => word.replace(/[^a-z]/gi, "").toUpperCase().split(""), [word]);
  const [scrambled] = useState(() =>
    letters.map((ch, i) => ({ ch, i })).sort(() => Math.random() - 0.5)
  );

  // ---- warm-up: tap the matching picture before the harder Listen -> Say challenge ----
  const [phase, setPhase] = useState<"match" | "learn">("match");
  const [matchWrong, setMatchWrong] = useState<string | null>(null);
  // purely cosmetic: the right tile glows before the card moves on, a miss
  // earns a kind word, and `wobble` replays the gentle "try again" shimmy
  const [matchRight, setMatchRight] = useState(false);
  const [misses, setMisses] = useState(0);
  const [wobble, setWobble] = useState(0);
  const [hot, setHot] = useState(-1);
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
      setMatchRight(true);
      window.setTimeout(() => setPhase("learn"), 500);
    } else {
      sfx.wordFail();
      setMisses((n) => n + 1);
      setMatchWrong(opt);
      window.setTimeout(() => setMatchWrong(null), 500);
    }
  };

  const soundOut = () => {
    if (sounding) return;
    stopSpeak();
    sfx.pop();
    setSounding(true);
    soundOutWord(
      word,
      () => {
        setSounding(false);
        setHot(-1);
      },
      setHot
    );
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
          // nothing was heard — never score that as a wrong answer, but a
          // mic that keeps hearing nothing must still lead to the letter tiles
          setQuiets((n) => n + 1);
          setStatus("quiet");
          return;
        }
        if (speechMatches(heardText, word, tolerance)) {
          setStatus("success");
          sfx.ding();
          window.setTimeout(() => onResult(true), 900);
        } else {
          setTries((n) => n + 1);
          setWobble((n) => n + 1);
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
      setWobble((n) => n + 1);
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
  const won = status === "success";
  // running index over letters only, so the bounce-in order and the
  // sound-it-out highlight line up across spaces and punctuation
  let letterIdx = -1;
  return (
    <div className="wc-panel lp-card p-4 sm:p-5 w-full max-w-md anim-pop relative text-center">
      {onClose && (
        <button className="wc-btn wc-btn-soft cc-round cc-close" onClick={onClose} aria-label="Close">
          <IconX size={18} />
        </button>
      )}
      <header className="lp-head">
        {title && <p className={`cc-ribbon ${phase === "match" ? "cc-ribbon-blue" : ""}`}>{title}</p>}
        <ol className="lp-steps" aria-hidden="true">
          <li className={phase === "match" ? "is-on" : "is-done"} />
          <li className={phase === "match" ? "" : won ? "is-done" : "is-on"} />
          <li className={won ? "is-done" : ""} />
        </ol>
      </header>
      {phase === "match" ? (
        <section className="lp-match">
          <p className="cc-title lp-q">Which picture is it?</p>
          <button className="wc-btn wc-btn-blue lp-hear anim-soft-pulse" onClick={() => speak(word)}>
            <IconSpeaker size={22} /> Hear it again
          </button>
          <section className="lp-pics">
            {options.map((opt, i) => (
              <button
                key={i}
                onClick={() => tapOption(opt)}
                className={`lp-pic ${matchWrong === opt ? "is-wrong" : ""} ${matchRight && opt === emoji ? "is-right" : ""}`}
                style={{ "--i": i } as CSSProperties}
                aria-label="Picture option"
              >
                {opt}
                {matchRight && opt === emoji && <Burst n={8} />}
              </button>
            ))}
          </section>
          <p className="lp-note">
            {matchRight ? (
              <b className="cc-good">Yes! You found it!</b>
            ) : misses > 0 ? (
              <b className="cc-warm">Good try! Listen and pick again.</b>
            ) : (
              "Listen, then tap the picture."
            )}
          </p>
        </section>
      ) : (
        <section className="lp-learn">
          <section className="lp-left">
            <div key={`${won}-${wobble}`} className={`lp-hero ${won ? "is-win" : ""} ${!won && wobble > 0 ? "anim-wobble" : ""}`}>
              <b>{emoji}</b>
              {won && <Burst n={12} />}
            </div>
            <p className="lp-wordline">
              {words.map((w, i) => (
                <span key={i} className="lp-word">
                  {w.split("").map((ch, ci) => {
                    const isLetter = /[a-z]/i.test(ch);
                    if (isLetter) letterIdx++;
                    const li = letterIdx;
                    return (
                      <span
                        key={ci}
                        className={isLetter && hot === li ? "is-hot" : ""}
                        style={{ "--i": li, "--lc": LETTER_COLORS[Math.max(0, li) % LETTER_COLORS.length] } as CSSProperties}
                      >
                        {ch}
                      </span>
                    );
                  })}
                </span>
              ))}
            </p>
          </section>

          {won ? (
            <section className="lp-right lp-won anim-pop">
              <p className="lp-cheer">Great job!</p>
              <p className="lp-win-stars">
                {[0, 1, 2].map((i) => (
                  <b key={i} style={{ "--i": i } as CSSProperties}>
                    <IconStar size={i === 1 ? 46 : 38} />
                  </b>
                ))}
              </p>
            </section>
          ) : (
            <section className="lp-right">
              <p className="lp-hearrow">
                <button className="wc-btn wc-btn-blue lp-listen" onClick={listen}>
                  <IconSpeaker size={24} /> Listen
                </button>
                <button className="wc-btn wc-btn-sun lp-sound" disabled={sounding} onClick={soundOut}>
                  <b className="lp-abc">abc</b> {sounding ? "Sounding it out…" : "Sound it out"}
                </button>
              </p>
              <p key={status} className="lp-prompt anim-fade-up">
                {status === "retry" ? (
                  <b className="cc-warm">So close! Tap the mic and try again.</b>
                ) : status === "quiet" ? (
                  <b className="cc-warm">I didn’t hear that — tap the mic and say it loud!</b>
                ) : status === "listening" ? (
                  <b className="cc-good">
                    <i className="lp-bars" aria-hidden="true"><i /><i /><i /><i /></i>
                    Listening… say “{word}”
                  </b>
                ) : micBlocked ? (
                  <b className="cc-warm">The microphone is off — tap the letters instead!</b>
                ) : (
                  <>Your turn! Say <em>“{word}”</em></>
                )}
              </p>
              {status === "listening" && partial && <p className="lp-heard">“{partial}”</p>}
              {sr && (
                <div className={`lp-mic-wrap ${status === "listening" ? "is-live" : status !== "listen" ? "is-ready" : ""}`}>
                  <button
                    className={`wc-btn wc-btn-green lp-mic ${status === "listening" ? "is-live" : status === "say" ? "anim-wiggle" : ""}`}
                    onClick={status === "listening" ? undefined : startListening}
                    aria-label="Say the word"
                  >
                    <IconMic size={42} />
                  </button>
                </div>
              )}
              {showLetters && (
                <section className="lp-letters">
                  <p className="cc-sub lp-or">Or tap the letters in order:</p>
                  <p key={`s${wobble}`} className={`lp-slots ${wobble > 0 && taps.length === 0 ? "anim-wobble" : ""}`} aria-hidden="true">
                    {letters.map((ch, i) => (
                      <span key={i} className={i < taps.length ? "is-full" : i === taps.length ? "is-next" : ""}>
                        {i < taps.length ? ch : ""}
                      </span>
                    ))}
                  </p>
                  <p className="lp-tiles">
                    {scrambled.map((l, i) => {
                      const orderUsed = taps.includes(i);
                      return (
                        <button
                          key={i}
                          onClick={() => tapLetter(i)}
                          className="lp-tile"
                          style={{ "--i": i } as CSSProperties}
                          disabled={orderUsed}
                        >
                          {l.ch}
                        </button>
                      );
                    })}
                  </p>
                  <button className="lp-link" onClick={() => onResult(true)}>
                    Grown-up here? Tap if they said it
                  </button>
                </section>
              )}
              {sr && !showLetters && status === "say" && (
                <p className="lp-fine">No microphone? Ask a grown-up to help.</p>
              )}
            </section>
          )}
        </section>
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
  const [quiets, setQuiets] = useState(0);
  const handleRef = useRef<ListenHandle | null>(null);
  const ivRef = useRef<number | null>(null);
  const sr = speechSupported();
  const rootRef = useRef<HTMLDivElement>(null);

  // on a phone the bonus sentence unlocks below the fold — bring it into view
  useEffect(() => {
    const t = window.setTimeout(() => rootRef.current?.scrollIntoView?.({ block: "nearest", behavior: "smooth" }), 450);
    return () => window.clearTimeout(t);
  }, []);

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
          setQuiets((n) => n + 1);
          setStatus("quiet");
          return;
        }
        evaluate(heardText);
      },
    });
  };

  return (
    <div ref={rootRef} className="cc-inset cc-inset-blue p-4 w-full text-center">
      <p className="cc-ribbon cc-ribbon-blue">
        <IconSpeaker size={16} /> Sentence time!
      </p>
      <div className={`mt-2 text-5xl leading-none ${status === "success" ? "anim-pop" : ""}`}>{sentence.emoji}</div>
      <p className="lp-sentence mt-2">
        {words.map((w, i) => (
          <span key={i} onClick={() => hearWord(w)} className={i === highlight ? "is-hot" : ""}>
            {w}
          </span>
        ))}
      </p>
      <p className="mt-1 text-[12px] cc-sub">Tap a word to hear just that one.</p>
      {status === "success" ? (
        <p className="mt-3 lp-cheer anim-pop">Amazing speaking!</p>
      ) : (
        <>
          {(status === "retry" || status === "quiet") && (
            <p key={status + tries} className="mt-2 text-[14px] font-extrabold cc-warm anim-fade-up">
              {status === "quiet" ? "I didn’t hear that — tap “Say it” and speak up!" : "Good try! Tap “Say it” to go again."}
            </p>
          )}
          <div className="mt-3 flex items-center justify-center gap-2.5 flex-wrap">
            <button className="wc-btn wc-btn-blue lp-sbtn" onClick={read}>
              <IconSpeaker size={20} /> {status === "reading" ? "Reading…" : "Hear it"}
            </button>
            {status !== "reading" && sr && (
              <button
                className={`wc-btn lp-sbtn ${status === "listening" ? "wc-btn-pink anim-mic" : "wc-btn-green"} ${status === "say" ? "anim-soft-pulse" : ""}`}
                onClick={status === "listening" ? undefined : listen}
              >
                <IconMic size={20} /> {status === "listening" ? "Listening…" : "Say it"}
              </button>
            )}
            {status !== "reading" && (!sr || tries >= 3 || quiets >= 2) && (
              <button className="wc-btn wc-btn-sun lp-sbtn" onClick={() => onResult(true)}>
                <IconCheck size={20} /> They said it!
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
      sfx.allDone();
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

  const nextIdx = news.findIndex((d) => !d.done);
  return (
    <div className="cc-veil absolute inset-0 flex items-center justify-center p-2 sm:p-3" style={{ zIndex: 60 }}>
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
        <div className={`wc-panel lp-quest w-full max-w-xl p-4 sm:p-5 anim-pop relative ${allDone ? "is-alldone" : ""}`}>
          <button className="wc-btn wc-btn-soft cc-round cc-close" onClick={onClose} aria-label="Back to game">
            <IconX size={18} />
          </button>
          <div className="pr-12">
            <h2 className="cc-title text-[26px] sm:text-3xl">Daily Word Quest</h2>
            <p className="text-sm cc-sub mt-0.5">Listen, then say each word out loud!</p>
          </div>

          {/* progress stars */}
          <div className="mt-3 flex items-center gap-2.5">
            <div className="flex items-center gap-0.5">
              {news.map((d, i) => (
                <span key={i} className={`lp-qstar ${d.done ? "is-on" : ""}`}>
                  <IconStar size={28} />
                </span>
              ))}
            </div>
            <div className="lp-track flex-1">
              <i style={{ width: `${total ? (done / total) * 100 : 0}%`, opacity: done ? 1 : 0 }} />
            </div>
            <span className="cc-title text-lg">{done}/{total}</span>
          </div>

          {/* today's words */}
          <div className="lp-wordgrid mt-4">
            {news.map((d, i) => {
              const idx = today.words.indexOf(d);
              return (
                <button
                  key={d.word.w}
                  onClick={() => {
                    sfx.click();
                    setActive(idx);
                  }}
                  className={`lp-wordtile ${d.done ? "is-done" : ""}`}
                  style={{ "--i": i } as CSSProperties}
                >
                  <div className={`lp-emoji ${i === nextIdx ? "anim-wiggle" : ""}`}>{d.word.emoji}</div>
                  <div className="lp-name">{d.word.w}</div>
                  <i className={`lp-tick ${d.done ? "" : "is-todo"}`}>
                    {d.done ? <IconCheck size={16} /> : <IconSpeaker size={15} />}
                  </i>
                </button>
              );
            })}
          </div>

          {/* review words (spaced repetition) */}
          {reviews.length > 0 && (
            <div className="mt-4">
              <p className="cc-title text-base">Memory Boosters</p>
              <div className="mt-2 flex gap-2 flex-wrap">
                {reviews.map((d) => (
                  <button
                    key={d.word.w}
                    onClick={() => {
                      sfx.click();
                      setActive(today.words.indexOf(d));
                    }}
                    className={`wc-btn lp-review ${d.done ? "wc-btn-green" : "wc-btn-soft"}`}
                  >
                    <span className="text-xl leading-none">{d.word.emoji}</span> {d.word.w}
                    {d.done && <IconCheck size={15} />}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* sentence mode unlocks after the 5 words */}
          <div className="mt-4">
            {allDone ? (
              today.sentenceDone ? (
                <div className="cc-inset cc-inset-mint p-3.5 text-center">
                  <p className="cc-title text-xl flex items-center justify-center gap-2">
                    <IconStar size={22} className="cc-star" /> Quest complete! You are a word star!
                  </p>
                  <p className="text-sm cc-sub mt-1">Keep exploring — word chests are hiding out there.</p>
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
              <div className="cc-inset cc-inset-dashed px-3.5 py-3 flex items-center justify-center gap-2.5">
                <span className="lp-lock">
                  <IconLock size={16} />
                </span>
                <p className="text-sm cc-sub text-left">
                  Finish your {total} words to unlock the bonus sentence!
                </p>
              </div>
            )}
          </div>

          {celebrated && (
            <div className="mt-3 text-center anim-pop">
              <p className="cc-title text-xl flex items-center justify-center gap-2">
                <IconTrophy size={24} /> 5 words today — amazing!
              </p>
              <p className="text-sm cc-sub mt-1">Check your Awards for shiny new prizes!</p>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

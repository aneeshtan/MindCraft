import { useEffect, useState, type CSSProperties } from "react";
import { WORDS } from "../game/words";
import { speak, sfx } from "../game/audio";
import { IconX, IconStar, IconCheck, IconSpeaker } from "./icons";
import { Confetti } from "./Screens";

const ROUNDS = 5;

function wordOf(w: string) {
  return WORDS.find((x) => x.w === w)!;
}

interface GameShellProps {
  title: string;
  color: string;
  onClose: () => void;
  onComplete: (won: boolean) => void;
  children: (opts: { round: number; correct: number; finish: (wasCorrect: boolean) => void }) => React.ReactNode;
}

function GameShell({ title, color, onClose, onComplete, children }: GameShellProps) {
  const [round, setRound] = useState(0);
  const [correct, setCorrect] = useState(0);
  const [done, setDone] = useState(false);

  if (done) {
    const won = correct >= 3;
    return (
      <div className="cc-veil absolute inset-0 flex items-center justify-center p-3 sm:p-4" style={{ zIndex: 66 }}>
        {won && <Confetti />}
        <div className="wc-panel mg-panel p-6 w-full max-w-sm anim-pop text-center relative">
          <button className="wc-btn wc-btn-soft cc-round cc-close" onClick={onClose} aria-label="Close">
            <IconX size={18} />
          </button>
          <h2 className="cc-title mg-title text-4xl" style={{ "--mg-c": color } as CSSProperties}>
            {won ? "Great Job!" : "Nice Try!"}
          </h2>
          <div className="mg-final-stars mt-4">
            {Array.from({ length: ROUNDS }).map((_, i) => (
              <span key={i} className={i < correct ? "is-on" : ""} style={{ "--i": i } as CSSProperties}>
                <IconStar size={40} />
              </span>
            ))}
          </div>
          <p className="mt-3 text-base cc-sub">
            You got {correct} out of {ROUNDS} right!
          </p>
          <button
            className="wc-btn wc-btn-green w-full mt-4 mg-cta"
            onClick={() => {
              sfx.click();
              onComplete(won);
              onClose();
            }}
          >
            Awesome!
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="cc-veil absolute inset-0 flex items-center justify-center p-3 sm:p-4" style={{ zIndex: 66 }}>
      <div className="wc-panel mg-panel p-4 sm:p-5 w-full max-w-md anim-pop relative">
        <button className="wc-btn wc-btn-soft cc-round cc-close" onClick={onClose} aria-label="Close">
          <IconX size={18} />
        </button>
        <div className="pr-12">
          <h2 className="cc-title mg-title text-2xl sm:text-[28px]" style={{ "--mg-c": color } as CSSProperties}>
            {title}
          </h2>
          <div className="mt-1.5 flex items-center gap-2.5">
            <span className="mg-dots" aria-hidden="true">
              {Array.from({ length: ROUNDS }).map((_, i) => (
                <i key={i} className={i < round ? "is-done" : i === round ? "is-now" : ""} />
              ))}
            </span>
            <span className="text-[12px] cc-sub">
              Round {round + 1}/{ROUNDS}
            </span>
          </div>
        </div>
        {children({
          round,
          correct,
          finish: (wasCorrect) => {
            if (wasCorrect) setCorrect((c) => c + 1);
            if (round + 1 >= ROUNDS) setDone(true);
            else setRound((r) => r + 1);
          },
        })}
      </div>
    </div>
  );
}

const NUMBER_NAMES = ["one", "two", "three", "four", "five", "six", "seven", "eight"];
const COUNT_EMOJI = ["🐑", "🐔", "🐷", "🍎", "🌟", "🌸", "🐟", "🐶"];
const ANSWER_TINT = ["wc-btn-blue", "wc-btn-pink", "wc-btn-sun"];

/** right → green hop, a wrong pick → soft wobble, everything else steps back */
function answerClass(i: number, picked: boolean, show: boolean, wrong: boolean): string {
  if (show) return "wc-btn-green is-right";
  if (wrong) return `${ANSWER_TINT[i % 3]} is-wrong`;
  return `${ANSWER_TINT[i % 3]} ${picked ? "is-dim" : ""}`;
}

/** A kind line after each answer, so a miss still teaches the right one. */
function Feedback({ picked, right, answer, ask }: { picked: boolean; right: boolean; answer: string; ask: string }) {
  return (
    <p key={picked ? "f" : "q"} className={`mg-ask ${picked ? "anim-pop" : ""} ${picked ? (right ? "cc-good" : "cc-warm") : ""}`}>
      {picked ? (right ? `Yes! It’s ${answer}!` : `Good try! It’s ${answer}.`) : ask}
    </p>
  );
}

interface MinigameProps {
  onWordPracticed: (word: string, ok: boolean) => void;
  onComplete: (won: boolean) => void;
  onClose: () => void;
  maxLevel: number;
}

interface CountRound {
  n: number;
  emoji: string;
  options: number[];
}

function makeCountRound(cap: number): CountRound {
  const n = 1 + Math.floor(Math.random() * cap);
  const emoji = COUNT_EMOJI[Math.floor(Math.random() * COUNT_EMOJI.length)];
  const opts = new Set<number>([n]);
  while (opts.size < 3) {
    const d = Math.max(1, Math.min(cap, n + Math.floor(Math.random() * 5) - 2));
    opts.add(d);
  }
  return { n, emoji, options: Array.from(opts).sort(() => Math.random() - 0.5) };
}

export function CountingGame({ onWordPracticed, onComplete, onClose, maxLevel }: MinigameProps) {
  const cap = Math.max(3, Math.min(NUMBER_NAMES.length, maxLevel >= 3 ? 8 : maxLevel >= 2 ? 6 : 4));
  const [round, setRound] = useState<CountRound>(() => makeCountRound(cap));
  const [picked, setPicked] = useState<number | null>(null);

  return (
    <GameShell title="Counting Meadow" color="#27a874" onClose={onClose} onComplete={onComplete}>
      {({ round: r, finish }) => (
        <>
          <Feedback picked={picked !== null} right={picked === round.n} answer={NUMBER_NAMES[round.n - 1]} ask="How many do you see?" />
          <div key={r} className="cc-inset cc-inset-mint mg-stage mt-2">
            {Array.from({ length: round.n }).map((_, i) => (
              <span key={i} className="mg-item" style={{ "--i": i } as CSSProperties}>{round.emoji}</span>
            ))}
          </div>
          <div className="mt-3 grid grid-cols-3 gap-2.5 sm:gap-3">
            {round.options.map((opt, i) => {
              const w = wordOf(NUMBER_NAMES[opt - 1]);
              const isRight = opt === round.n;
              const show = picked !== null && isRight;
              const wrong = picked === opt && !isRight;
              return (
                <button
                  key={opt}
                  disabled={picked !== null}
                  onClick={() => {
                    setPicked(opt);
                    sfx.click();
                    onWordPracticed(w.w, isRight);
                    if (isRight) sfx.ding();
                    else sfx.wordFail();
                    window.setTimeout(() => {
                      setRound(makeCountRound(cap));
                      setPicked(null);
                      finish(isRight);
                    }, 900);
                  }}
                  className={`wc-btn mg-answer ${answerClass(i, picked !== null, show, wrong)}`}
                >
                  {opt}
                  <small>{w.w}</small>
                </button>
              );
            })}
          </div>
        </>
      )}
    </GameShell>
  );
}

interface AddRound {
  a: number;
  b: number;
  emoji: string;
  options: number[];
}

function makeAddRound(cap: number): AddRound {
  const a = 1 + Math.floor(Math.random() * cap);
  const b = 1 + Math.floor(Math.random() * cap);
  const sum = a + b;
  const emoji = COUNT_EMOJI[Math.floor(Math.random() * COUNT_EMOJI.length)];
  const opts = new Set<number>([sum]);
  while (opts.size < 3) {
    const d = Math.max(2, Math.min(cap * 2, sum + Math.floor(Math.random() * 5) - 2));
    opts.add(d);
  }
  return { a, b, emoji, options: Array.from(opts).sort(() => Math.random() - 0.5) };
}

export function AdditionGame({ onWordPracticed, onComplete, onClose, maxLevel }: MinigameProps) {
  const cap = Math.max(2, Math.min(4, maxLevel >= 2 ? 4 : 3)); // keeps sums small (max 8) for little kids
  const [round, setRound] = useState<AddRound>(() => makeAddRound(cap));
  const [picked, setPicked] = useState<number | null>(null);

  return (
    <GameShell title="Addition Adventure" color="#f0569b" onClose={onClose} onComplete={onComplete}>
      {({ round: r, finish }) => {
        const sum = round.a + round.b;
        return (
          <>
            <Feedback picked={picked !== null} right={picked === sum} answer={NUMBER_NAMES[sum - 1]} ask="How many in total?" />
            <div key={r} className="cc-inset cc-inset-lemon mg-stage mt-2">
              <div className="mg-group">
                {Array.from({ length: round.a }).map((_, i) => (
                  <span key={i} className="mg-item" style={{ "--i": i } as CSSProperties}>{round.emoji}</span>
                ))}
              </div>
              <span className="mg-plus">+</span>
              <div className="mg-group">
                {Array.from({ length: round.b }).map((_, i) => (
                  <span key={i} className="mg-item" style={{ "--i": i + round.a + 1 } as CSSProperties}>{round.emoji}</span>
                ))}
              </div>
            </div>
            <div className="mt-3 grid grid-cols-3 gap-2.5 sm:gap-3">
              {round.options.map((opt, i) => {
                const w = wordOf(NUMBER_NAMES[opt - 1]);
                const isRight = opt === sum;
                const show = picked !== null && isRight;
                const wrong = picked === opt && !isRight;
                return (
                  <button
                    key={opt}
                    disabled={picked !== null}
                    onClick={() => {
                      setPicked(opt);
                      sfx.click();
                      onWordPracticed(w.w, isRight);
                      if (isRight) sfx.ding();
                      else sfx.wordFail();
                      window.setTimeout(() => {
                        setRound(makeAddRound(cap));
                        setPicked(null);
                        finish(isRight);
                      }, 900);
                    }}
                    className={`wc-btn mg-answer ${answerClass(i, picked !== null, show, wrong)}`}
                  >
                    {opt}
                    <small>{w.w}</small>
                  </button>
                );
              })}
            </div>
          </>
        );
      }}
    </GameShell>
  );
}

const COLOR_NAMES =["red", "blue", "green", "yellow", "orange", "purple", "pink", "brown", "black", "white"];
// true to their names first (this is a colour lesson), candy-bright second
const COLOR_HEX: Record<string, string> = {
  red: "#f0434f", blue: "#3f8ff0", green: "#3cc06c", yellow: "#ffd938", orange: "#ff9838",
  purple: "#9a5fe6", pink: "#ff8fc7", brown: "#9a6a44", black: "#2c2836", white: "#ffffff",
};

interface ColorRound {
  target: string;
  options: string[];
}

function makeColorRound(): ColorRound {
  const target = COLOR_NAMES[Math.floor(Math.random() * COLOR_NAMES.length)];
  const opts = new Set<string>([target]);
  while (opts.size < 4) opts.add(COLOR_NAMES[Math.floor(Math.random() * COLOR_NAMES.length)]);
  return { target, options: Array.from(opts).sort(() => Math.random() - 0.5) };
}

export function ColorSortGame({ onWordPracticed, onComplete, onClose }: MinigameProps) {
  const [round, setRound] = useState<ColorRound>(() => makeColorRound());
  const [picked, setPicked] = useState<string | null>(null);

  useEffect(() => {
    speak(round.target);
  }, [round]);

  return (
    <GameShell title="Color Sort" color="#3b96e0" onClose={onClose} onComplete={onComplete}>
      {({ finish }) => (
        <>
          <div className="mg-colorhead">
            <Feedback picked={picked !== null} right={picked === round.target} answer={round.target} ask="Which color did you hear?" />
            <button className="wc-btn wc-btn-blue mg-hear" onClick={() => speak(round.target)}>
              <IconSpeaker size={20} /> Hear it again
            </button>
          </div>
          <div className="mt-3 grid grid-cols-2 gap-2.5 sm:gap-3">
            {round.options.map((c) => {
              const isRight = c === round.target;
              const show = picked !== null && isRight;
              const wrong = picked === c && !isRight;
              return (
                <button
                  key={c}
                  disabled={picked !== null}
                  onClick={() => {
                    setPicked(c);
                    sfx.click();
                    onWordPracticed(c, isRight);
                    if (isRight) sfx.ding();
                    else sfx.wordFail();
                    window.setTimeout(() => {
                      setRound(makeColorRound());
                      setPicked(null);
                      finish(isRight);
                    }, 900);
                  }}
                  className={`wc-btn mg-answer mg-color ${show ? "wc-btn-green is-right" : wrong ? "wc-btn-soft is-wrong" : `wc-btn-soft ${picked !== null ? "is-dim" : ""}`}`}
                >
                  <span className="mg-swatch" style={{ background: COLOR_HEX[c] }} />
                  <small>
                    {show && <IconCheck size={15} />} {c}
                  </small>
                </button>
              );
            })}
          </div>
        </>
      )}
    </GameShell>
  );
}

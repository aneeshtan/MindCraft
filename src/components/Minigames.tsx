import { useEffect, useState } from "react";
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
      <div className="absolute inset-0 flex items-center justify-center p-4" style={{ zIndex: 66, background: "rgba(6,8,16,0.78)" }}>
        {won && <Confetti />}
        <div className="wc-panel p-6 w-full max-w-sm anim-pop text-center relative">
          <button className="absolute top-2.5 right-2.5 wc-btn px-2.5 py-2" onClick={onClose} aria-label="Close">
            <IconX size={15} />
          </button>
          <h2 className="font-display text-2xl pixel-shadow" style={{ color }}>
            {won ? "Great Job!" : "Nice Try!"}
          </h2>
          <div className="mt-3 flex items-center justify-center gap-1">
            {Array.from({ length: ROUNDS }).map((_, i) => (
              <IconStar key={i} size={26} className={i < correct ? "text-[#ffd83d]" : "text-white/25"} />
            ))}
          </div>
          <p className="mt-2 text-sm font-bold text-white/70">
            You got {correct} out of {ROUNDS} right!
          </p>
          <button
            className="wc-btn wc-btn-green w-full py-3 mt-4"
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
    <div className="absolute inset-0 flex items-center justify-center p-4" style={{ zIndex: 66, background: "rgba(6,8,16,0.78)" }}>
      <div className="wc-panel p-5 w-full max-w-md anim-pop relative">
        <button className="absolute top-2.5 right-2.5 wc-btn px-2.5 py-2" onClick={onClose} aria-label="Close">
          <IconX size={15} />
        </button>
        <div className="flex items-center justify-between pr-10">
          <h2 className="font-display text-xl pixel-shadow" style={{ color }}>
            {title}
          </h2>
          <span className="text-[11px] font-black text-white/60">
            Round {round + 1}/{ROUNDS}
          </span>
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
    <GameShell title="Counting Meadow" color="#7dff8a" onClose={onClose} onComplete={onComplete}>
      {({ finish }) => (
        <>
          <p className="mt-1 text-[13px] font-bold text-white/60">How many do you see?</p>
          <div className="mt-3 wc-panel p-3 flex flex-wrap justify-center gap-1.5 min-h-[64px]" style={{ background: "rgba(26,28,40,0.9)" }}>
            {Array.from({ length: round.n }).map((_, i) => (
              <span key={i} className="text-3xl leading-none">{round.emoji}</span>
            ))}
          </div>
          <div className="mt-3 grid grid-cols-3 gap-2">
            {round.options.map((opt) => {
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
                  className={`wc-btn py-4 text-2xl font-display flex flex-col items-center gap-1 ${show ? "wc-btn-green" : wrong ? "wc-btn-red" : ""}`}
                >
                  {opt}
                  <span className="text-[11px] font-bold">{w.w}</span>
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
    <GameShell title="Addition Adventure" color="#ff8ab0" onClose={onClose} onComplete={onComplete}>
      {({ finish }) => {
        const sum = round.a + round.b;
        return (
          <>
            <p className="mt-1 text-[13px] font-bold text-white/60">How many in total?</p>
            <div
              className="mt-3 wc-panel p-3 flex items-center justify-center gap-3 flex-wrap min-h-[64px]"
              style={{ background: "rgba(26,28,40,0.9)" }}
            >
              <div className="flex gap-1">
                {Array.from({ length: round.a }).map((_, i) => (
                  <span key={i} className="text-3xl leading-none">{round.emoji}</span>
                ))}
              </div>
              <span className="font-display text-2xl text-white/70">+</span>
              <div className="flex gap-1">
                {Array.from({ length: round.b }).map((_, i) => (
                  <span key={i} className="text-3xl leading-none">{round.emoji}</span>
                ))}
              </div>
            </div>
            <div className="mt-3 grid grid-cols-3 gap-2">
              {round.options.map((opt) => {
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
                    className={`wc-btn py-4 text-2xl font-display flex flex-col items-center gap-1 ${show ? "wc-btn-green" : wrong ? "wc-btn-red" : ""}`}
                  >
                    {opt}
                    <span className="text-[11px] font-bold">{w.w}</span>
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
const COLOR_HEX: Record<string, string> = {
  red: "#e04343", blue: "#3f6fd1", green: "#4c9128", yellow: "#f4c53d", orange: "#e8912a",
  purple: "#9554c9", pink: "#f0a5c0", brown: "#8a5f3c", black: "#2b2b2b", white: "#f2f2f2",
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
    <GameShell title="Color Sort" color="#6ee7ff" onClose={onClose} onComplete={onComplete}>
      {({ finish }) => (
        <>
          <button className="mt-1 wc-btn px-3 py-2 text-sm flex items-center gap-1.5" onClick={() => speak(round.target)}>
            <IconSpeaker size={16} /> Hear it again
          </button>
          <div className="mt-3 grid grid-cols-2 gap-2.5">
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
                  className={`wc-btn py-6 flex flex-col items-center gap-2 ${show ? "wc-btn-green" : wrong ? "wc-btn-red" : ""}`}
                >
                  <span className="w-10 h-10 border-2 border-black/40" style={{ background: COLOR_HEX[c] }} />
                  <span className="text-[12px] font-black flex items-center gap-1">
                    {show && <IconCheck size={13} />} {c}
                  </span>
                </button>
              );
            })}
          </div>
        </>
      )}
    </GameShell>
  );
}

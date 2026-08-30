import { useState } from "react";
import { checkParentPin, hasParentPin, setParentPin } from "../game/parentPin";
import { sfx } from "../game/audio";

interface ParentPinGateProps {
  /** heading shown once a PIN already exists and this is a plain unlock */
  title: string;
  /** helper copy shown under the title during a plain unlock */
  reason: string;
  /** skip straight to create+confirm even if a PIN already exists — used for "change PIN" */
  forceCreate?: boolean;
  onUnlock: () => void;
  onCancel?: () => void;
}

const KEYS = ["1", "2", "3", "4", "5", "6", "7", "8", "9"];

/** A question a grown-up answers at a glance and a five-year-old cannot. */
function makeChallenge(): { q: string; a: string } {
  const a = 6 + Math.floor(Math.random() * 4); // 6..9
  const b = 6 + Math.floor(Math.random() * 4);
  return { q: `${a} × ${b}`, a: String(a * b) };
}

export function ParentPinGate({ title, reason, forceCreate, onUnlock, onCancel }: ParentPinGateProps) {
  // Setting the first PIN is the one moment this gate protects nothing, so a
  // child who reaches it could otherwise invent a PIN, walk past the daily
  // limit and lock the grown-up out of their own dashboard. A quick sum stands
  // in front of that. "Change PIN" (forceCreate) is already behind the
  // dashboard's own PIN, so it does not need asking twice.
  const [mode, setMode] = useState<"grownup" | "enter" | "create" | "confirm">(() =>
    forceCreate ? "create" : hasParentPin() ? "enter" : "grownup"
  );
  const [challenge, setChallenge] = useState(makeChallenge);
  const [answer, setAnswer] = useState("");
  const [digits, setDigits] = useState("");
  const [pending, setPending] = useState("");
  const [error, setError] = useState("");

  const submit = (pin: string) => {
    if (mode === "enter") {
      if (checkParentPin(pin)) {
        sfx.ding();
        onUnlock();
      } else {
        sfx.wordFail();
        setError("Wrong PIN — try again.");
        setDigits("");
      }
      return;
    }
    if (mode === "create") {
      setPending(pin);
      setDigits("");
      setMode("confirm");
      return;
    }
    // confirm
    if (pin === pending) {
      setParentPin(pin);
      sfx.ding();
      onUnlock();
    } else {
      setError("PINs didn't match — start again.");
      setPending("");
      setDigits("");
      setMode("create");
    }
  };

  const press = (d: string) => {
    if (mode === "grownup") {
      if (answer.length >= 3) return;
      setError("");
      setAnswer(answer + d);
      return;
    }
    if (digits.length >= 4) return;
    setError("");
    const next = digits + d;
    setDigits(next);
    // brief pause so the 4th dot is visible before the pad reacts
    if (next.length === 4) window.setTimeout(() => submit(next), 120);
  };

  const backspace = () => {
    setError("");
    if (mode === "grownup") {
      setAnswer((a) => a.slice(0, -1));
      return;
    }
    setDigits((d) => d.slice(0, -1));
  };

  const submitChallenge = () => {
    if (answer === challenge.a) {
      sfx.ding();
      setAnswer("");
      setError("");
      setMode("create");
    } else {
      sfx.wordFail();
      setChallenge(makeChallenge());
      setAnswer("");
      setError("Not quite — ask a grown-up to help.");
    }
  };

  const heading =
    mode === "grownup" ? "Grown-ups only" : mode === "enter" ? title : mode === "create" ? "Set a Parent PIN" : "Confirm Parent PIN";
  const helper =
    mode === "grownup"
      ? `Answer this to set up the Parent PIN: what is ${challenge.q}?`
      : mode === "enter"
        ? reason
        : mode === "create"
          ? "Choose 4 digits only you know."
          : "Enter the same 4 digits again.";

  return (
    <div className="text-center">
      <h2 className="font-display text-2xl text-[#ffd83d] pixel-shadow">{heading}</h2>
      <p className="text-xs font-bold text-white/60 mt-1">{helper}</p>
      {mode === "grownup" ? (
        <div className="mt-4 font-display text-3xl text-[#ffd83d] pixel-shadow h-9">{answer || "?"}</div>
      ) : (
        <div className="flex justify-center gap-3 mt-4">
          {[0, 1, 2, 3].map((i) => (
            <div
              key={i}
              className="w-4 h-4 rounded-full border-2 border-white/50"
              style={{ background: i < digits.length ? "#ffd83d" : "transparent" }}
            />
          ))}
        </div>
      )}
      {error && <p className="mt-2 text-[11px] font-bold text-[#ff9a9a]">{error}</p>}
      <div className="grid grid-cols-3 gap-2 mt-4 max-w-[220px] mx-auto">
        {KEYS.map((d) => (
          <button key={d} className="wc-btn py-3 text-base" onClick={() => press(d)}>
            {d}
          </button>
        ))}
        <div />
        <button className="wc-btn py-3 text-base" onClick={() => press("0")}>
          0
        </button>
        <button className="wc-btn py-3 text-base" onClick={backspace} aria-label="Delete">
          ⌫
        </button>
      </div>
      {mode === "grownup" && (
        <button
          className="wc-btn wc-btn-green mt-3 px-5 py-2.5 text-sm"
          disabled={!answer}
          onClick={submitChallenge}
        >
          OK
        </button>
      )}
      {onCancel && (
        <button className="wc-btn mt-4 px-4 py-2 text-sm" onClick={onCancel}>
          Back
        </button>
      )}
    </div>
  );
}

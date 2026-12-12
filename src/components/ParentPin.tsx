import { useState } from "react";
import { checkParentPin, hasParentPin, setParentPin } from "../game/parentPin";
import { sfx } from "../game/audio";
import { IconBackspace, IconLock } from "./icons";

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
    <div className="pin-gate text-center">
      <div className="pin-info">
      <span className="pin-lock">
        <IconLock size={20} />
      </span>
      <h2 className="cc-title text-2xl sm:text-[28px] mt-2">{heading}</h2>
      <p className="text-[13px] cc-sub mt-1 max-w-[280px] mx-auto leading-snug">{helper}</p>
      {mode === "grownup" ? (
        <div className="mt-3">
          <span className="pin-answer">{answer || "?"}</span>
        </div>
      ) : (
        <div className="pin-dots mt-4">
          {[0, 1, 2, 3].map((i) => (
            <i key={i} className={i < digits.length ? "is-on" : ""} />
          ))}
        </div>
      )}
      <p key={error} className={`pin-error mt-2 ${error ? "anim-wobble" : ""}`}>{error || "\u00a0"}</p>
      </div>
      <div className="pin-pad">
        {KEYS.map((d) => (
          <button key={d} className="wc-btn wc-btn-soft pin-key" onClick={() => press(d)}>
            {d}
          </button>
        ))}
        <div />
        <button className="wc-btn wc-btn-soft pin-key" onClick={() => press("0")}>
          0
        </button>
        <button className="wc-btn wc-btn-soft pin-key" onClick={backspace} aria-label="Delete">
          <IconBackspace size={22} />
        </button>
      </div>
      <div className="pin-actions">
        {onCancel && (
          <button className="wc-btn wc-btn-soft pin-action" onClick={onCancel}>
            Back
          </button>
        )}
        {mode === "grownup" && (
          <button className="wc-btn wc-btn-green pin-action" disabled={!answer} onClick={submitChallenge}>
            OK
          </button>
        )}
      </div>
    </div>
  );
}

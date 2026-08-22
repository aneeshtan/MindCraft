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

export function ParentPinGate({ title, reason, forceCreate, onUnlock, onCancel }: ParentPinGateProps) {
  const [mode, setMode] = useState<"enter" | "create" | "confirm">(() => (forceCreate || !hasParentPin() ? "create" : "enter"));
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
    if (digits.length >= 4) return;
    setError("");
    const next = digits + d;
    setDigits(next);
    // brief pause so the 4th dot is visible before the pad reacts
    if (next.length === 4) window.setTimeout(() => submit(next), 120);
  };

  const backspace = () => {
    setError("");
    setDigits((d) => d.slice(0, -1));
  };

  const heading = mode === "enter" ? title : mode === "create" ? "Set a Parent PIN" : "Confirm Parent PIN";
  const helper = mode === "enter" ? reason : mode === "create" ? "Choose 4 digits only you know." : "Enter the same 4 digits again.";

  return (
    <div className="text-center">
      <h2 className="font-display text-2xl text-[#ffd83d] pixel-shadow">{heading}</h2>
      <p className="text-xs font-bold text-white/60 mt-1">{helper}</p>
      <div className="flex justify-center gap-3 mt-4">
        {[0, 1, 2, 3].map((i) => (
          <div
            key={i}
            className="w-4 h-4 rounded-full border-2 border-white/50"
            style={{ background: i < digits.length ? "#ffd83d" : "transparent" }}
          />
        ))}
      </div>
      {error && <p className="mt-2 text-[11px] font-bold text-[#ff9a9a]">{error}</p>}
      <div className="grid grid-cols-3 gap-2 mt-4 max-w-[220px] mx-auto">
        {KEYS.map((d) => (
          <button key={d} className="mc-btn py-3 text-base" onClick={() => press(d)}>
            {d}
          </button>
        ))}
        <div />
        <button className="mc-btn py-3 text-base" onClick={() => press("0")}>
          0
        </button>
        <button className="mc-btn py-3 text-base" onClick={backspace} aria-label="Delete">
          ⌫
        </button>
      </div>
      {onCancel && (
        <button className="mc-btn mt-4 px-4 py-2 text-sm" onClick={onCancel}>
          Back
        </button>
      )}
    </div>
  );
}

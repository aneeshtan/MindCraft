import { useEffect, useState } from "react";
import { sfx } from "../game/audio";
import { isDark } from "../game/theme";
import { IconHand, PixelArt, type PxArt } from "./icons";

const STEPS = [
  {
    title: "Move",
    text: "Slide the pink ball to walk around",
    target: "[data-joystick]",
  },
  {
    title: "Look",
    text: "Drag anywhere to look around",
    target: null,
  },
  {
    title: "Look & say!",
    text: "Names pop up on trees, flowers and animals. Tap Say it, or bring your friend a flower!",
    target: 'button[aria-label="Daily words"]',
  },
] as const;

/** Puff, the cotton-candy guide: a fluffy pink cloud on a paper cone. */
function Puff({ size = 76 }: { size?: number }) {
  return (
    <svg className="ob-puff" width={size} height={size} viewBox="0 0 80 80" aria-hidden="true">
      <path d="M31 50h18l-6.500 24a2.600 2.600 0 0 1-5 0z" fill="#fff3d6" stroke="#f3c98a" strokeWidth="2.500" strokeLinejoin="round" />
      <path d="M34.500 58l9.500-3M36.500 65l6-2" stroke="#f3c98a" strokeWidth="2" strokeLinecap="round" />
      <g fill="#ffb3d9" stroke="#ff8fc7" strokeWidth="2.500">
        <circle cx="22" cy="36" r="13" />
        <circle cx="58" cy="36" r="13" />
        <circle cx="31" cy="22" r="13" />
        <circle cx="50" cy="21" r="14" />
        <circle cx="40" cy="42" r="14" />
      </g>
      <g fill="#ffb3d9">
        <circle cx="22" cy="36" r="11.500" />
        <circle cx="58" cy="36" r="11.500" />
        <circle cx="31" cy="22" r="11.500" />
        <circle cx="50" cy="21" r="12.500" />
        <circle cx="40" cy="42" r="12.500" />
        <circle cx="40" cy="31" r="14" />
      </g>
      <path d="M24 17a10 10 0 0 1 9-5M46 9.500a11 11 0 0 1 8 1.500" stroke="#fff" strokeWidth="3" strokeLinecap="round" fill="none" opacity="0.85" />
      <ellipse cx="32.500" cy="33" rx="3" ry="3.800" fill="#5a3e7a" />
      <ellipse cx="47.500" cy="33" rx="3" ry="3.800" fill="#5a3e7a" />
      <circle cx="33.600" cy="31.600" r="1.200" fill="#fff" />
      <circle cx="48.600" cy="31.600" r="1.200" fill="#fff" />
      <path d="M35.500 40.500q4.500 4.500 9 0" stroke="#5a3e7a" strokeWidth="2.400" strokeLinecap="round" fill="none" />
      <circle cx="26.500" cy="39.500" r="3.200" fill="#ff7fbd" opacity="0.55" />
      <circle cx="53.500" cy="39.500" r="3.200" fill="#ff7fbd" opacity="0.55" />
    </svg>
  );
}

/** Dark Blocks guide: a goofy, friendly green zombie head with a big toothy grin. */
const ZOMBIE: PxArt = {
  cell: 1.5,
  rows: [
    "................",
    "..dddddddddddd..",
    ".dddddddddddddd.",
    ".dGddGGdddGdGdd.",
    ".GGGGGGGGGGGGGG.",
    ".GpGGGGGGGGGGGG.",
    ".GKKKGGGGGGKKKG.",
    ".GKWKGGGGGGKWKG.",
    ".GKKKGGggGGKKKG.",
    ".GGGGGGggGGGGGG.",
    ".GGMMMMMMMMMMGG.",
    ".GGGMWMMMMWMGGG.",
    ".GGGGMMMMMMGGpG.",
    ".gGGGGGGGGGGGGg.",
    "..gggggggggggg..",
    "................",
  ],
  fills: { G: "#6cc04a", g: "#4f9a36", d: "#2f6a24", p: "#93e06c", K: "#161a15", W: "#ffffff", M: "#234a1b" },
  outline: "#0b0d0a",
};

interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Where the real control is on screen right now, so the coach mark can point at it. */
function useTargetBox(selector: string | null): Box | null {
  const [box, setBox] = useState<Box | null>(null);
  useEffect(() => {
    if (!selector) {
      setBox(null);
      return undefined;
    }
    const measure = () => {
      const r = document.querySelector(selector)?.getBoundingClientRect();
      setBox(r && r.width > 0 ? { x: r.left, y: r.top, w: r.width, h: r.height } : null);
    };
    measure();
    const t = window.setTimeout(measure, 300);
    window.addEventListener("resize", measure);
    return () => {
      window.clearTimeout(t);
      window.removeEventListener("resize", measure);
    };
  }, [selector]);
  return box;
}

export default function OnboardHints({ onDone }: { onDone: () => void }) {
  const [step, setStep] = useState(0);
  const s = STEPS[step];
  const last = step === STEPS.length - 1;
  const box = useTargetBox(s.target);
  const pad = 7;
  const dark = isDark();
  // the joystick knob is only pink in Candy World
  const text = dark && step === 0 ? "Slide the grey stick to walk around" : s.text;
  return (
    <div className="absolute inset-0 pointer-events-none" style={{ zIndex: 27 }}>
      {/* a glowing ring around the thing being talked about, and a hand showing the gesture */}
      {box && (
        <div
          key={`r${step}`}
          className="ob-ring"
          style={{ left: box.x - pad, top: box.y - pad, width: box.w + pad * 2, height: box.h + pad * 2 }}
        />
      )}
      {box && step === 0 && (
        <span className="ob-hand is-slide" style={{ left: box.x + box.w * 0.5 - 6, top: box.y + box.h * 0.5 - 2 }}>
          <IconHand size={52} />
        </span>
      )}
      {step === 1 && (
        <>
          <span className="ob-trail" style={{ right: "calc(22% - 45px)", top: "36%" }} />
          <span className="ob-hand is-drag" style={{ right: "22%", top: "36%" }}>
            <IconHand size={52} />
          </span>
        </>
      )}
      {box && step === 2 && (
        <span className="ob-hand is-tap" style={{ left: box.x + box.w * 0.5 - 20, top: box.y + box.h + 2 }}>
          <IconHand size={52} />
        </span>
      )}

      <div className="ob-wrap pointer-events-auto">
        <div key={step} className="anim-bubble wc-panel ob-bubble">
          <span className="cc-ribbon ob-step">
            {step + 1} / {STEPS.length}
          </span>
          {dark ? <PixelArt art={ZOMBIE} size={64} className="ob-puff ob-buddy" /> : <Puff />}
          <div className="min-w-0 flex-1">
            <h3 className="cc-title text-2xl">{s.title}</h3>
            <p className="mt-0.5 text-[15px] font-extrabold text-cc-ink-soft leading-snug">{text}</p>
            <div className="mt-2 flex items-center justify-between gap-3">
              <span className="ob-dots" aria-hidden="true">
                {STEPS.map((_, i) => (
                  <i key={i} className={i <= step ? "is-on" : ""} />
                ))}
              </span>
              <button
                className={`wc-btn ob-next ${last ? "wc-btn-green" : "wc-btn-pink"}`}
                onClick={() => {
                  sfx.pop();
                  if (last) onDone();
                  else setStep(step + 1);
                }}
              >
                {last ? "Let's go!" : "Next"}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

import { useState } from "react";
import { sfx } from "../game/audio";
import { IconArrowUp, IconRotate, IconStar, IconFriends } from "./icons";

const STEPS = [
  {
    Icon: IconArrowUp,
    color: "#6ee7ff",
    title: "Move",
    text: "Slide the big stick to walk around",
  },
  {
    Icon: IconRotate,
    color: "#7dff8a",
    title: "Look",
    text: "Drag anywhere to look around. The English name pops up!",
  },
  {
    Icon: IconFriends,
    color: "#ffe9a8",
    title: "Help a friend",
    text: "The village friend asks for a flower, wood, then a ladder. Bring it!",
  },
  {
    Icon: IconStar,
    color: "#ffd83d",
    title: "Say words!",
    text: "Look at something, then tap SAY IT — or tap the green book",
  },
];

export default function OnboardHints({ onDone }: { onDone: () => void }) {
  const [step, setStep] = useState(0);
  const s = STEPS[step];
  const last = step === STEPS.length - 1;
  return (
    <div className="absolute left-1/2 -translate-x-1/2 bottom-36 w-[min(92vw,340px)]" style={{ zIndex: 27 }}>
      <div key={step} className="anim-bubble mc-panel p-4 text-center relative" style={{ borderColor: s.color }}>
        <span
          className="absolute -top-3 left-1/2 -translate-x-1/2 mc-panel px-2 py-0.5 font-display text-[11px] pixel-shadow"
          style={{ color: s.color, background: "#14161f" }}
        >
          {step + 1} / {STEPS.length}
        </span>
        <div className="flex justify-center">
          <span className="anim-floaty inline-flex">
            <s.Icon size={40} className="shrink-0" style={{ color: s.color }} />
          </span>
        </div>
        <h3 className="mt-1 font-display text-2xl pixel-shadow" style={{ color: s.color }}>
          {s.title}
        </h3>
        <p className="mt-1 text-sm font-bold text-white/85 leading-snug">{s.text}</p>
        <div className="mt-3 flex items-center justify-center gap-1.5">
          {STEPS.map((_, i) => (
            <span
              key={i}
              className="w-2.5 h-2.5 border border-black"
              style={{ background: i <= step ? s.color : "rgba(255,255,255,0.18)" }}
            />
          ))}
        </div>
        <button
          className="mc-btn mc-btn-green w-full mt-3 py-2.5 text-lg"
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
  );
}

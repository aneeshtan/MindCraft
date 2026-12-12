import { useRef, useState } from "react";
import type { Engine } from "../game/engine";
import { IconArrowUp, IconPick, IconHand } from "./icons";

interface Props {
  engine: Engine | null;
}

const ARROWS = [
  { r: 0, t: "translateY(calc(var(--tc-joy) * -0.36))" },
  { r: 90, t: "translateX(calc(var(--tc-joy) * 0.36))" },
  { r: 180, t: "translateY(calc(var(--tc-joy) * 0.36))" },
  { r: 270, t: "translateX(calc(var(--tc-joy) * -0.36))" },
];

export default function TouchControls({ engine }: Props) {
  const [knob, setKnob] = useState({ x: 0, y: 0, active: false });
  const [down, setDown] = useState<Record<string, boolean>>({});
  const baseRef = useRef<HTMLDivElement>(null);
  const joyId = useRef<number | null>(null);
  const lookId = useRef<number | null>(null);
  const lookLast = useRef({ x: 0, y: 0 });

  const joyAt = (e: React.PointerEvent) => {
    if (!baseRef.current) return;
    const r = baseRef.current.getBoundingClientRect();
    const cx = r.left + r.width / 2;
    const cy = r.top + r.height / 2;
    let dx = e.clientX - cx;
    let dy = e.clientY - cy;
    const max = r.width / 2 - 14;
    const len = Math.hypot(dx, dy);
    if (len > max) {
      dx = (dx / len) * max;
      dy = (dy / len) * max;
    }
    setKnob({ x: dx, y: dy, active: true });
    engine?.setMove(dx / max, -dy / max);
  };

  const joyStart = (e: React.PointerEvent) => {
    if (joyId.current !== null) return;
    joyId.current = e.pointerId;
    (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
    setKnob({ x: 0, y: 0, active: true });
  };

  const joyMove = (e: React.PointerEvent) => {
    if (e.pointerId !== joyId.current) return;
    joyAt(e);
  };

  const joyEnd = (e: React.PointerEvent) => {
    if (e.pointerId !== joyId.current) return;
    joyId.current = null;
    setKnob({ x: 0, y: 0, active: false });
    engine?.setMove(0, 0);
  };

  const lookStart = (e: React.PointerEvent) => {
    if (lookId.current !== null) return;
    lookId.current = e.pointerId;
    lookLast.current = { x: e.clientX, y: e.clientY };
  };
  const lookMove = (e: React.PointerEvent) => {
    if (e.pointerId !== lookId.current) return;
    const dx = e.clientX - lookLast.current.x;
    const dy = e.clientY - lookLast.current.y;
    lookLast.current = { x: e.clientX, y: e.clientY };
    engine?.addLook(dx, dy);
  };
  const lookEnd = (e: React.PointerEvent) => {
    if (e.pointerId === lookId.current) lookId.current = null;
  };

  // squish feedback: :active is unreliable on iOS once pointer capture is in play
  const press = (k: string, on: boolean) => setDown((d) => (!!d[k] === on ? d : { ...d, [k]: on }));
  const release = (k: string) => ({
    onPointerUp: () => press(k, false),
    onPointerCancel: () => press(k, false),
    onPointerLeave: () => press(k, false),
  });

  return (
    // Sits BELOW the HUD (z-20) on purpose: the look area covers the whole screen,
    // so the HUD's own buttons (craft, words, hotbar) must receive taps first.
    <div className="tc-root absolute inset-0 pointer-events-none" style={{ zIndex: 15, touchAction: "none" }}>
      {/* look area — full screen, behind every other control */}
      <div
        className="absolute inset-0 pointer-events-auto"
        onPointerDown={lookStart}
        onPointerMove={lookMove}
        onPointerUp={lookEnd}
        onPointerCancel={lookEnd}
      />

      {/* joystick */}
      <div
        ref={baseRef}
        data-joystick=""
        className={`tc-joy ${knob.active ? "is-active" : ""}`}
        onPointerDown={joyStart}
        onPointerMove={joyMove}
        onPointerUp={joyEnd}
        onPointerCancel={joyEnd}
      >
        {ARROWS.map((a) => (
          <span key={a.r} className="tc-joy-arrow" style={{ transform: `${a.t} rotate(${a.r}deg)` }}>
            <svg viewBox="0 0 14 14" width="14" height="14" aria-hidden="true">
              <path d="M2.500 9.500L7 4.500l4.500 5" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </span>
        ))}
        <div
          className="tc-knob"
          style={{ transform: `translate(calc(-50% + ${knob.x}px), calc(-50% + ${knob.y}px))` }}
        />
      </div>

      {/* action buttons: jump in the corner under the thumb, break and use fanned around it */}
      <div className="tc-actions">
        <button
          className={`tc-btn tc-break ${down.b ? "is-down" : ""}`}
          onPointerDown={(e) => {
            e.preventDefault();
            press("b", true);
            engine?.breakBlock();
          }}
          {...release("b")}
          aria-label="Break"
        >
          <IconPick size={34} mono />
        </button>
        <button
          className={`tc-btn tc-use ${down.u ? "is-down" : ""}`}
          onPointerDown={(e) => {
            e.preventDefault();
            press("u", true);
            engine?.useAction();
          }}
          {...release("u")}
          aria-label="Use or place"
        >
          <IconHand size={34} />
        </button>
        <button
          className={`tc-btn tc-jump ${down.j ? "is-down" : ""}`}
          onPointerDown={(e) => {
            e.preventDefault();
            (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
            press("j", true);
            engine?.jump();
            // held state is separate from the hop above — it's what lets
            // climbing a ladder work by holding this button down, the same
            // way holding Space does on a keyboard
            engine?.setClimb(true);
          }}
          onPointerUp={() => {
            press("j", false);
            engine?.setClimb(false);
          }}
          onPointerCancel={() => {
            press("j", false);
            engine?.setClimb(false);
          }}
          aria-label="Jump"
        >
          <IconArrowUp size={42} />
        </button>
      </div>
    </div>
  );
}

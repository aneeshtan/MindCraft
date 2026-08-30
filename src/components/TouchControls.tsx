import { useRef, useState } from "react";
import type { Engine } from "../game/engine";
import { IconArrowUp, IconPick, IconHand } from "./icons";

interface Props {
  engine: Engine | null;
}

export default function TouchControls({ engine }: Props) {
  const [knob, setKnob] = useState({ x: 0, y: 0, active: false });
  const baseRef = useRef<HTMLDivElement>(null);
  const joyId = useRef<number | null>(null);
  const lookId = useRef<number | null>(null);
  const lookLast = useRef({ x: 0, y: 0 });

  const joyStart = (e: React.PointerEvent) => {
    if (joyId.current !== null) return;
    joyId.current = e.pointerId;
    (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
    setKnob({ x: 0, y: 0, active: true });
  };

  const joyMove = (e: React.PointerEvent) => {
    if (e.pointerId !== joyId.current || !baseRef.current) return;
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

  return (
    // Sits BELOW the HUD (z-20) on purpose: the look area covers the whole screen,
    // so the HUD's own buttons (craft, words, hotbar) must receive taps first.
    <div className="absolute inset-0 pointer-events-none" style={{ zIndex: 15, touchAction: "none" }}>
      {/* look area — full screen, behind every other control */}
      <div
        className="absolute inset-0 pointer-events-auto"
        onPointerDown={lookStart}
        onPointerMove={lookMove}
        onPointerUp={lookEnd}
        onPointerCancel={lookEnd}
      />

      {/* joystick */}
      <div className="pointer-events-auto absolute left-5 bottom-20">
        <div
          ref={baseRef}
          className="w-32 h-32 rounded-full border-4 border-white/35 bg-white/10 relative"
          onPointerDown={joyStart}
          onPointerMove={joyMove}
          onPointerUp={joyEnd}
          onPointerCancel={joyEnd}
        >
          <div
            className="absolute w-14 h-14 rounded-full bg-white/60 border-2 border-white/80"
            style={{
              left: "50%",
              top: "50%",
              transform: `translate(calc(-50% + ${knob.x}px), calc(-50% + ${knob.y}px))`,
              boxShadow: knob.active ? "0 0 18px rgba(255,255,255,0.5)" : "none",
            }}
          />
          <span className="absolute -top-7 left-1/2 -translate-x-1/2 text-[10px] font-black tracking-widest text-white/60 pixel-shadow">
            MOVE
          </span>
        </div>
      </div>

      {/* action buttons */}
      <div className="pointer-events-auto absolute right-4 bottom-24 flex items-end gap-3">
        <button
          className="w-16 h-16 rounded-full wc-btn wc-btn-red p-0!"
          onPointerDown={(e) => {
            e.preventDefault();
            engine?.breakBlock();
          }}
          aria-label="Break"
        >
          <IconPick size={28} />
        </button>
        <button
          className="w-16 h-16 rounded-full wc-btn wc-btn-green p-0!"
          onPointerDown={(e) => {
            e.preventDefault();
            engine?.useAction();
          }}
          aria-label="Use or place"
        >
          <IconHand size={28} />
        </button>
        <button
          className="w-20 h-20 rounded-full wc-btn wc-btn-blue p-0!"
          onPointerDown={(e) => {
            e.preventDefault();
            (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
            engine?.jump();
            // held state is separate from the hop above — it's what lets
            // climbing a ladder work by holding this button down, the same
            // way holding Space does on a keyboard
            engine?.setClimb(true);
          }}
          onPointerUp={() => engine?.setClimb(false)}
          onPointerCancel={() => engine?.setClimb(false)}
          aria-label="Jump"
        >
          <IconArrowUp size={34} />
        </button>
      </div>
    </div>
  );
}

import { useEffect, useId, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import type { DeathStats } from "../game/engine";
import {
  ACHIEVEMENTS, WORDS, masteryOf, playSecToday, todayKey, type Stats, type Settings, type VocabWord,
} from "../game/words";
import { RECIPES, TRADES, BLOCK_NAME, type Recipe, type Trade } from "../game/blocks";
import { getBlockIcon } from "../game/textures";
import { speak, sfx } from "../game/audio";
import { THEMES, getTheme, isDark, setTheme, type ThemeId } from "../game/theme";
import { ParentPinGate } from "./ParentPin";
import { SayWordCard } from "./LearnPanel";
import {
  ACH_ICON, IconBook, IconCheck, IconChest, IconClock, IconFriends, IconGamepad, IconGear, IconHammer, IconHeart,
  IconInstall, IconLeaf, IconMic, IconPause, IconPlay, IconRotate, IconShield, IconSound, IconSpeaker, IconStar,
  IconTrophy, IconX,
} from "./icons";

// ---------------- LOCAL ICONS & SHAPES ----------------
// (kept here rather than in icons.tsx, which belongs to the in-game HUD)
const svgBase = {
  viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 2.6,
  strokeLinecap: "round" as const, strokeLinejoin: "round" as const, "aria-hidden": true,
};
function IconQuestion({ size = 18 }: { size?: number }) {
  return (
    <svg width={size} height={size} {...svgBase} strokeWidth={3}>
      <path d="M8.2 8.6a3.9 3.9 0 1 1 5.9 3.3c-1.3.8-2.1 1.5-2.1 3.1" />
      <circle cx="12" cy="19.2" r="0.6" fill="currentColor" />
    </svg>
  );
}
function IconNewWorld({ size = 18 }: { size?: number }) {
  return (
    <svg width={size} height={size} {...svgBase}>
      <circle cx="10.5" cy="13.5" r="7" />
      <path d="M4 12c2.5 1.4 4.5-.6 6 .8s1 3.7 3.2 4.2M9 6.8c.8 1.7 2.9 1.5 3.9 3" />
      <path d="M19 2.5v5M16.5 5h5" strokeWidth={2.8} />
    </svg>
  );
}
function IconBang({ size = 18 }: { size?: number }) {
  return (
    <svg width={size} height={size} {...svgBase} strokeWidth={3.4}>
      <path d="M12 5v8" />
      <circle cx="12" cy="18.6" r="0.7" fill="currentColor" />
    </svg>
  );
}
function IconArrow({ size = 18 }: { size?: number }) {
  return (
    <svg width={size} height={size} {...svgBase} strokeWidth={3}>
      <path d="M4 12h15M13.5 6l6 6-6 6" />
    </svg>
  );
}
function IconLock({ size = 18 }: { size?: number }) {
  return (
    <svg width={size} height={size} {...svgBase}>
      <rect x="5" y="10.5" width="14" height="10" rx="3.5" fill="currentColor" fillOpacity={0.25} />
      <path d="M8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5" />
    </svg>
  );
}
/** A soft candy heart — deliberately not IconHeart, whose exact colours are the HUD's health hearts. */
function CandyHeart({ size = 18, color = "#ff8fc7", style }: { size?: number; color?: string; style?: CSSProperties }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" style={style}>
      <path
        d="M12 20.5s-7.6-4.6-9.3-9.4C1.5 7.3 3.7 4 7 4c2.2 0 3.9 1.3 5 2.8C13.1 5.3 14.8 4 17 4c3.3 0 5.5 3.3 4.3 7.1-1.7 4.8-9.3 9.4-9.3 9.4z"
        fill={color}
        stroke="#fff"
        strokeWidth={2}
        strokeLinejoin="round"
      />
    </svg>
  );
}

// ---------------- PUFF, THE COTTON-CANDY MASCOT ----------------
export type PuffMood = "happy" | "wow" | "oops" | "sleepy";

/**
 * Puff is a little cloud of pink cotton candy on a paper cone. Pure SVG + CSS:
 * blinks, bobs, follows your finger with its eyes and boings when tapped.
 */
type MascotProps = { size?: number; mood?: PuffMood; bob?: boolean };

/** The mascot's eyes follow the finger: writes --px/--py on the svg. */
function useEyeFollow(mood: PuffMood, reach: number) {
  const ref = useRef<SVGSVGElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || mood !== "happy") return;
    const move = (e: PointerEvent) => {
      const r = el.getBoundingClientRect();
      const dx = e.clientX - (r.left + r.width / 2);
      const dy = e.clientY - (r.top + r.height * 0.45);
      const d = Math.hypot(dx, dy) || 1;
      const k = Math.min(1, d / 160) * reach;
      el.style.setProperty("--px", `${((dx / d) * k).toFixed(2)}px`);
      el.style.setProperty("--py", `${((dy / d) * k).toFixed(2)}px`);
    };
    window.addEventListener("pointermove", move, { passive: true });
    return () => window.removeEventListener("pointermove", move);
  }, [mood, reach]);
  return ref;
}

/**
 * The game's mascot. In Candy World that is Puff; in Dark Blocks it is Zed,
 * a goofy green block-head zombie. Same sizes and moods, so every screen can
 * just ask for "the mascot".
 */
export function Puff(props: MascotProps) {
  return isDark() ? <Zed {...props} /> : <CandyPuff {...props} />;
}

const ZU = 6; // one Zed pixel, in viewBox units
const zp = (c: number, r: number, w = 1, h = 1) => ({ x: 18 + c * ZU, y: 12 + r * ZU, width: w * ZU, height: h * ZU });

/** Zed: a friendly pixel zombie head on little shoulders. Original art, drawn square by square. */
function Zed({ size = 120, mood = "happy", bob = true }: MascotProps) {
  const ref = useEyeFollow(mood, 3);
  const dk = "#16300f";
  const ex = (c: number, r: number) => (
    <>
      <rect {...zp(c, r)} /><rect {...zp(c + 2, r)} /><rect {...zp(c + 1, r + 1)} /><rect {...zp(c, r + 2)} /><rect {...zp(c + 2, r + 2)} />
    </>
  );
  return (
    <svg
      ref={ref}
      width={size}
      height={size * 1.1}
      viewBox="0 0 120 132"
      className={bob ? "anim-bob" : undefined}
      style={{ overflow: "visible" }}
      shapeRendering="crispEdges"
      aria-hidden="true"
    >
      <rect x="30" y="127" width="60" height="4" fill="rgba(0,0,0,0.4)" />
      {/* shoulders in a teal shirt */}
      <rect x="27" y="96" width="66" height="33" fill="#0b1a20" />
      <rect x="30" y="99" width="60" height="27" fill="#2b8a9a" />
      <rect x="30" y="99" width="60" height="6" fill="#3aa9bb" />
      <rect x="78" y="105" width="12" height="21" fill="#237382" />
      <rect x="48" y="99" width="24" height="9" fill="#58a83c" />
      {/* head */}
      <rect x="15" y="9" width="90" height="90" fill={dk} />
      <rect {...zp(0, 0, 14, 14)} fill="#6cc24a" />
      <rect {...zp(12, 1, 2, 13)} fill="#58a83c" />
      <rect {...zp(0, 12, 14, 2)} fill="#58a83c" />
      <rect {...zp(1, 2, 2, 1)} fill="#8be063" />
      <rect {...zp(1, 3, 1, 1)} fill="#8be063" />
      <rect {...zp(10, 3, 2, 2)} fill="#4d9a35" />
      <rect {...zp(2, 10, 1, 1)} fill="#4d9a35" />
      <rect {...zp(11, 10, 1, 1)} fill="#4d9a35" />
      {/* mossy hair */}
      <g fill="#2f6b22">
        <rect {...zp(0, 0, 14, 1)} />
        <rect {...zp(0, 1, 1, 2)} />
        <rect {...zp(3, 1, 2, 1)} />
        <rect {...zp(7, 1, 1, 1)} />
        <rect {...zp(10, 1, 4, 1)} />
        <rect {...zp(13, 2, 1, 1)} />
      </g>
      {/* eyes: one sits a little higher, which is what makes him goofy */}
      {mood === "sleepy" ? (
        <g fill={dk}>
          <rect {...zp(2, 6, 3, 1)} />
          <rect {...zp(9, 7, 3, 1)} />
        </g>
      ) : mood === "oops" ? (
        <g fill={dk}>
          {ex(2, 4)}
          {ex(9, 5)}
        </g>
      ) : (
        <g className="puff-eyes">
          <rect {...zp(2, 4, 3, 3)} fill="#fff" />
          <rect {...zp(9, 5, 3, 3)} fill="#fff" />
          <g className="puff-pupils">
            {mood === "wow" ? (
              <>
                <rect {...zp(2.5, 4.5, 2, 2)} fill="#14141b" />
                <rect {...zp(9.5, 5.5, 2, 2)} fill="#14141b" />
              </>
            ) : (
              <>
                <rect x={18 + 2.75 * ZU} y={12 + 4.75 * ZU} width={9} height={9} fill="#14141b" />
                <rect x={18 + 9.75 * ZU} y={12 + 5.75 * ZU} width={9} height={9} fill="#14141b" />
              </>
            )}
          </g>
        </g>
      )}
      {/* mouth */}
      {mood === "wow" ? (
        <rect {...zp(6, 9, 2, 3)} fill={dk} />
      ) : mood === "oops" ? (
        <g fill={dk}>
          <rect {...zp(4, 10, 2, 1)} />
          <rect {...zp(6, 9, 2, 1)} />
          <rect {...zp(8, 10, 2, 1)} />
        </g>
      ) : mood === "sleepy" ? (
        <rect {...zp(6, 10, 2, 1)} fill={dk} />
      ) : (
        <>
          <g fill={dk}>
            <rect {...zp(3, 9, 1, 1)} />
            <rect {...zp(10, 9, 1, 1)} />
            <rect {...zp(4, 10, 6, 2)} />
          </g>
          <rect {...zp(5, 10)} fill="#fff" />
          <rect {...zp(8, 11)} fill="#fff" />
        </>
      )}
      {mood === "oops" && (
        // a plaster on the bonked corner: all better soon
        <g>
          <rect {...zp(8, 1, 5, 2)} fill="#f3e2b8" />
          <rect {...zp(10, 1, 1, 2)} fill="#dcc48e" />
        </g>
      )}
      {mood === "sleepy" && (
        <g fill="#ffd83d" fontFamily="var(--font-display)" className="anim-floaty">
          <text x="100" y="18" fontSize="16">z</text>
          <text x="111" y="5" fontSize="12">z</text>
        </g>
      )}
    </svg>
  );
}

function CandyPuff({ size = 120, mood = "happy", bob = true }: MascotProps) {
  const uid = useId().replace(/:/g, "");
  const ref = useEyeFollow(mood, 2.4);
  const ink = "#5a3e7a";
  return (
    <svg
      ref={ref}
      width={size}
      height={size * 1.1}
      viewBox="0 0 120 132"
      className={bob ? "anim-bob" : undefined}
      style={{ overflow: "visible" }}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={`${uid}f`} x1="0" y1="8" x2="0" y2="98" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#ffe0f0" />
          <stop offset="0.55" stopColor="#ffb3d9" />
          <stop offset="1" stopColor="#ff8fc7" />
        </linearGradient>
        <linearGradient id={`${uid}c`} x1="0" y1="86" x2="0" y2="130" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#fffaf0" />
          <stop offset="1" stopColor="#ffe6c4" />
        </linearGradient>
        <clipPath id={`${uid}k`}>
          <path d="M42 86h36L63 127q-3 5-6 0z" />
        </clipPath>
      </defs>
      {/* soft ground shadow */}
      <ellipse cx="60" cy="129" rx="22" ry="3.5" fill="rgba(120,80,170,0.22)" />
      {/* paper cone with candy stripes */}
      <path d="M42 86h36L63 127q-3 5-6 0z" fill={`url(#${uid}c)`} />
      <g clipPath={`url(#${uid}k)`} stroke="#c9b3ff" strokeWidth="5" opacity="0.9">
        <path d="M38 98l44-10M40 111l44-10M44 124l40-9" />
      </g>
      {/* fluff */}
      <g fill={`url(#${uid}f)`}>
        <circle cx="60" cy="58" r="35" />
        <circle cx="31" cy="64" r="20" />
        <circle cx="89" cy="64" r="20" />
        <circle cx="40" cy="38" r="21" />
        <circle cx="79" cy="36" r="22" />
        <circle cx="60" cy="27" r="19" />
        <circle cx="46" cy="82" r="15" />
        <circle cx="75" cy="82" r="15" />
      </g>
      {/* sugar highlights */}
      <g fill="#fff" opacity="0.55">
        <ellipse cx="42" cy="28" rx="11" ry="6" transform="rotate(-28 42 28)" />
        <circle cx="26" cy="54" r="4" />
        <circle cx="86" cy="26" r="3" />
      </g>
      <path d="M72 20q10 2 14 11" stroke="#fff" strokeWidth="3" strokeLinecap="round" fill="none" opacity="0.6" />
      {/* cheeks */}
      <ellipse cx="36" cy="69" rx="7.5" ry="5" fill="#ff6fae" opacity="0.5" />
      <ellipse cx="84" cy="69" rx="7.5" ry="5" fill="#ff6fae" opacity="0.5" />
      {/* eyes */}
      {mood === "sleepy" ? (
        <g stroke={ink} strokeWidth="3.2" strokeLinecap="round" fill="none">
          <path d="M41 59q6 5 12 0M67 59q6 5 12 0" />
        </g>
      ) : mood === "oops" ? (
        <g stroke={ink} strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" fill="none">
          <path d="M42 54l9 5-9 5M78 54l-9 5 9 5" />
        </g>
      ) : (
        <g className="puff-eyes">
          <g className="puff-pupils">
            <circle cx="47" cy="58" r={mood === "wow" ? 7.5 : 6.5} fill={ink} />
            <circle cx="73" cy="58" r={mood === "wow" ? 7.5 : 6.5} fill={ink} />
            <circle cx="44.8" cy="55.6" r="2.3" fill="#fff" />
            <circle cx="70.8" cy="55.6" r="2.3" fill="#fff" />
            <circle cx="49" cy="60.5" r="1.1" fill="#fff" opacity="0.8" />
            <circle cx="75" cy="60.5" r="1.1" fill="#fff" opacity="0.8" />
          </g>
        </g>
      )}
      {/* mouth */}
      {mood === "wow" ? (
        <ellipse cx="60" cy="71" rx="5.5" ry="6.5" fill="#c8327e" />
      ) : mood === "oops" ? (
        <path d="M52 72q4-5 8 0t8 0" stroke={ink} strokeWidth="3" strokeLinecap="round" fill="none" />
      ) : mood === "sleepy" ? (
        <circle cx="60" cy="71" r="3" fill="#c8327e" />
      ) : (
        <path d="M52 67q8 10 16 0" stroke={ink} strokeWidth="3.2" strokeLinecap="round" fill="none" />
      )}
      {mood === "oops" && (
        // a tiny plaster: all better soon
        <g transform="rotate(-24 34 34)">
          <rect x="22" y="30" width="24" height="9" rx="4.5" fill="#fff6dd" stroke="#f3c9a6" strokeWidth="1.5" />
          <circle cx="31" cy="34.5" r="1" fill="#f3c9a6" />
          <circle cx="37" cy="34.5" r="1" fill="#f3c9a6" />
        </g>
      )}
      {mood === "sleepy" && (
        <g fill="#9b7bf0" fontFamily="var(--font-display)" className="anim-floaty">
          <text x="92" y="22" fontSize="15">z</text>
          <text x="102" y="10" fontSize="11">z</text>
        </g>
      )}
    </svg>
  );
}

const BOOP_LINES = ["Hee hee!", "That tickles!", "Boop!", "Let's play!", "Yay, hi!", "So fluffy!"];
const BOOP_LINES_DARK = ["Grrr… hi!", "Bonk!", "Braaains? Nah, blocks!", "Hey, that tickles!", "Rawr! Just kidding.", "Let's dig!"];

/** Puff as a tappable friend: boings, throws hearts, says something new. */
function PuffButton({ size, onLine }: { size: number; onLine: (line: string) => void }) {
  const [boop, setBoop] = useState(0);
  const [wow, setWow] = useState(false);
  const dark = isDark();
  const lines = dark ? BOOP_LINES_DARK : BOOP_LINES;
  useEffect(() => {
    if (!boop) return;
    setWow(true);
    const id = window.setTimeout(() => setWow(false), 900);
    return () => window.clearTimeout(id);
  }, [boop]);
  return (
    <button
      type="button"
      aria-label={dark ? "Say hi to Zed" : "Say hi to Puff"}
      className="relative shrink-0 cursor-pointer rounded-full"
      style={{ width: size, height: size * 1.1 }}
      onClick={() => {
        sfx.pop();
        setBoop((b) => b + 1);
        onLine(lines[boop % lines.length]);
      }}
    >
      <span key={boop} className={`block ${boop ? "anim-boing" : ""}`}>
        <Puff size={size} mood={wow ? "wow" : "happy"} />
      </span>
      {boop > 0 &&
        [0, 1, 2, 3, 4, 5].map((i) => {
          const ang = -Math.PI / 2 + (i - 2.5) * 0.5;
          const dist = size * 0.75;
          return (
            <span
              key={`${boop}-${i}`}
              className="burst-heart"
              style={{
                "--dx": `${Math.cos(ang) * dist}px`,
                "--dy": `${Math.sin(ang) * dist}px`,
                "--dr": `${(i - 2.5) * 14}deg`,
                animationDelay: `${i * 0.04}s`,
              } as CSSProperties}
            >
              {dark ? (
                <i className="burst-px" style={{ width: 8 + (i % 3) * 4, height: 8 + (i % 3) * 4, background: ["#7dff8a", "#ffd83d", "#f2f2f2"][i % 3] }} />
              ) : (
                <CandyHeart size={14 + (i % 3) * 5} color={["#ff8fc7", "#ffc857", "#9b7bf0"][i % 3]} />
              )}
            </span>
          );
        })}
    </button>
  );
}

// ---------------- DIALOG SHELL ----------------
type Tone = "pink" | "blue" | "mint" | "sun" | "lav" | "peach";
const TONES: Record<Tone, [string, string, string]> = {
  pink: ["#ffc2e2", "#ff8fc7", "#e866a8"],
  blue: ["#a9deff", "#6cbdf7", "#4497dc"],
  mint: ["#a6f2cf", "#5fdca6", "#36b884"],
  sun: ["#ffe9a3", "#ffc857", "#e79f2c"],
  lav: ["#d9c8ff", "#b79cf7", "#8f6fe0"],
  peach: ["#ffdcc8", "#ffb48f", "#ea8a5e"],
};
const toneVars = (t: Tone): CSSProperties =>
  ({ "--b1": TONES[t][0], "--b2": TONES[t][1], "--b3": TONES[t][2], "--btn-top": TONES[t][0], "--btn-bot": TONES[t][1], "--btn-edge": TONES[t][2] }) as CSSProperties;

export function Badge({ tone = "pink", children, className = "" }: { tone?: Tone; children: ReactNode; className?: string }) {
  return (
    <span className={`wc-badge ${className}`} data-tone={tone} style={toneVars(tone)}>
      {children}
    </span>
  );
}

/** The soft lavender/pink veil behind every dialog. */
export function Veil({
  z, veil = "", children, className = "",
}: { z: number; veil?: "" | "pink" | "calm" | "solid"; children: ReactNode; className?: string }) {
  return (
    <div className={`wc-veil ${veil ? `wc-veil-${veil}` : ""} ${className}`} style={{ zIndex: z }}>
      {children}
    </div>
  );
}

export function CloseButton({ onClose, className = "" }: { onClose: () => void; className?: string }) {
  return (
    <button className={`wc-close ${className}`} onClick={onClose} aria-label="Close">
      <IconX size={20} strokeWidth={3.4} />
    </button>
  );
}

/** A cream dialog with a fixed header (icon badge, title, round close button) and a scrolling body. */
export function Sheet({
  z = 65, veil = "", width = "max-w-lg", tone = "pink", icon, title, sub, onClose, children, over,
}: {
  z?: number;
  veil?: "" | "pink" | "calm" | "solid";
  width?: string;
  tone?: Tone;
  icon?: ReactNode;
  title: ReactNode;
  sub?: ReactNode;
  onClose?: () => void;
  children: ReactNode;
  /** rendered above the dialog, inside the veil (nested prompts) */
  over?: ReactNode;
}) {
  return (
    <Veil z={z} veil={veil}>
      <div className={`wc-panel wc-dialog ${width} anim-pop`}>
        <div className="wc-dialog-head">
          {icon && <Badge tone={tone}>{icon}</Badge>}
          <div className="min-w-0 flex-1">
            <h2 className="font-display text-[26px] short:text-xl leading-tight text-cc-ink">{title}</h2>
            {sub && <p className="text-sm font-bold text-cc-ink-mid leading-snug">{sub}</p>}
          </div>
          {onClose && <CloseButton onClose={onClose} />}
        </div>
        <div className="wc-dialog-body">{children}</div>
      </div>
      {over}
    </Veil>
  );
}

function Stat({ icon, children, tone }: { icon: ReactNode; children: ReactNode; tone: string }) {
  return (
    <span className="wc-chip px-3 py-1.5 text-sm">
      <span className={tone}>{icon}</span> {children}
    </span>
  );
}

// ---------------- TOASTS ----------------
export interface ToastData {
  id: number;
  title: string;
  desc: string;
  kind: "info" | "award" | "warn";
}

export function Toasts({ items }: { items: ToastData[] }) {
  return (
    <div
      className="absolute flex flex-col items-end gap-2 pointer-events-none"
      style={{
        zIndex: 80,
        top: "calc(max(env(safe-area-inset-top), 8px) + 3.2rem)",
        right: "max(env(safe-area-inset-right), 10px)",
      }}
      role="status"
      aria-live="polite"
    >
      {items.map((t) => (
        <div key={t.id} className={`anim-toast wc-toast wc-toast-${t.kind}`}>
          <Badge tone={t.kind === "award" ? "sun" : t.kind === "warn" ? "lav" : "blue"}>
            {t.kind === "award" ? <IconTrophy size={21} /> : t.kind === "warn" ? <IconBang size={21} /> : <IconStar size={21} />}
          </Badge>
          <div className="min-w-0">
            <p className="font-display text-base leading-tight text-cc-ink">{t.title}</p>
            {t.desc && <p className="text-[13.5px] font-bold text-cc-ink-mid leading-snug mt-0.5">{t.desc}</p>}
          </div>
        </div>
      ))}
    </div>
  );
}

const CONFETTI_COLORS = ["#ff9ecb", "#ffc857", "#9eecc4", "#8fd3ff", "#c9b3ff", "#ffc6a8", "#ff6fae"];

export function Confetti({ n = 50 }: { n?: number }) {
  const pieces = useMemo(
    () =>
      Array.from({ length: n }, (_, i) => ({
        left: Math.random() * 100,
        delay: Math.random() * 0.5,
        dur: 2.4 + Math.random() * 1.8,
        color: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
        rot: Math.random() * 360,
        round: i % 3 === 0,
      })),
    [n]
  );
  return (
    <div className="absolute inset-0 overflow-hidden pointer-events-none" style={{ zIndex: 85 }}>
      {pieces.map((p, i) => (
        <span
          key={i}
          className="confetti-piece"
          style={{
            left: `${p.left}%`,
            background: p.color,
            animationDelay: `${p.delay}s`,
            animationDuration: `${p.dur}s`,
            transform: `rotate(${p.rot}deg)`,
            ...(p.round ? { width: 12, height: 12, borderRadius: 999 } : null),
          }}
        />
      ))}
    </div>
  );
}

export function fmtTime(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${`${s}`.padStart(2, "0")}`;
}

/** true on a phone held sideways, where height is the scarce thing */
function useShort(): boolean {
  const q = "(max-height: 520px)";
  const [short, setShort] = useState(() => typeof window !== "undefined" && window.matchMedia(q).matches);
  useEffect(() => {
    const mq = window.matchMedia(q);
    const on = () => setShort(mq.matches);
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, []);
  return short;
}

// ---------------- THEME PICKER ----------------
/** A tiny picture of each look, so a child who cannot read yet can still choose. */
function ThemeSwatch({ id }: { id: ThemeId }) {
  if (id === "dark") {
    const stars: [number, number][] = [[10, 8], [30, 16], [52, 6], [70, 20], [96, 10], [112, 24], [22, 30], [84, 34]];
    return (
      <svg viewBox="0 0 128 80" className="theme-swatch" shapeRendering="crispEdges" aria-hidden="true">
        <rect width="128" height="80" fill="#121a33" />
        <rect y="40" width="128" height="16" fill="#1c2748" />
        {stars.map(([x, y], i) => (
          <rect key={i} x={x} y={y} width="2" height="2" fill="#fff" opacity={i % 3 ? 1 : 0.6} />
        ))}
        <rect x="96" y="28" width="14" height="14" fill="#f2f0d8" />
        <rect x="104" y="32" width="4" height="4" fill="#d6d3b4" />
        {/* grass blocks */}
        {[0, 16, 32, 48, 64, 80, 96, 112].map((x, i) => (
          <g key={x}>
            <rect x={x} y={i === 5 || i === 6 ? 48 : 56} width="16" height="6" fill="#5aa83a" />
            <rect x={x} y={i === 5 || i === 6 ? 54 : 62} width="16" height="26" fill="#7a5230" />
            <rect x={x + 4} y={i === 5 || i === 6 ? 60 : 68} width="4" height="4" fill="#63401f" />
            <rect x={x + 10} y={72} width="4" height="4" fill="#8f6540" />
            <rect x={x} y={i === 5 || i === 6 ? 48 : 56} width="4" height="2" fill="#76c751" />
          </g>
        ))}
        {/* a little green zombie peeking up */}
        <rect x="18" y="24" width="36" height="36" fill="#16300f" />
        <rect x="20" y="26" width="32" height="32" fill="#6cc24a" />
        <rect x="20" y="26" width="32" height="4" fill="#2f6b22" />
        <rect x="24" y="34" width="8" height="8" fill="#fff" />
        <rect x="40" y="36" width="8" height="8" fill="#fff" />
        <rect x="27" y="37" width="4" height="4" fill="#14141b" />
        <rect x="43" y="39" width="4" height="4" fill="#14141b" />
        <rect x="28" y="48" width="16" height="6" fill="#16300f" />
        <rect x="31" y="48" width="4" height="3" fill="#fff" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 128 80" className="theme-swatch" aria-hidden="true">
      <defs>
        <linearGradient id="tsw-sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#a9dcff" />
          <stop offset="0.6" stopColor="#d9c9ff" />
          <stop offset="1" stopColor="#ffc9e3" />
        </linearGradient>
      </defs>
      <rect width="128" height="80" fill="url(#tsw-sky)" />
      <g fill="#fff" opacity="0.9">
        <ellipse cx="96" cy="20" rx="16" ry="6" />
        <circle cx="90" cy="16" r="7" />
        <circle cx="101" cy="14" r="6" />
      </g>
      <circle cx="26" cy="92" r="40" fill="#9eecc4" />
      <circle cx="100" cy="100" r="44" fill="#ff9ecb" />
      <circle cx="66" cy="104" r="36" fill="#c9b3ff" />
      {/* a puff of cotton candy with a smile */}
      <path d="M36 50h16l-6.5 18q-1.5 3-3 0z" fill="#fff3dd" />
      <g fill="#ff9ecb">
        <circle cx="44" cy="38" r="14" />
        <circle cx="32" cy="42" r="9" />
        <circle cx="56" cy="42" r="9" />
        <circle cx="38" cy="28" r="9" />
        <circle cx="51" cy="28" r="9" />
      </g>
      <circle cx="39" cy="38" r="2.6" fill="#5a3e7a" />
      <circle cx="49" cy="38" r="2.6" fill="#5a3e7a" />
      <path d="M40.5 43q3.5 4 7 0" stroke="#5a3e7a" strokeWidth="1.8" strokeLinecap="round" fill="none" />
      <path d="M112 44l2 5 5 2-5 2-2 5-2-5-5-2 5-2z" fill="#fff" />
      <path d="M72 14l1.5 3.5 3.5 1.5-3.5 1.5-1.5 3.5-1.5-3.5-3.5-1.5 3.5-1.5z" fill="#fff3a6" />
    </svg>
  );
}

/** Half candy, half block: the picture on the "Look" button. */
function IconLook({ size = 22 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
      <path d="M12 2a10 10 0 0 0 0 20z" fill="#ff8fc7" stroke="#fff" strokeWidth="1.4" strokeLinejoin="round" />
      <circle cx="8" cy="10" r="1.5" fill="#fff" />
      <path d="M12 3h7a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-7z" fill="#22263a" stroke="#fff" strokeWidth="1.4" strokeLinejoin="round" />
      <rect x="14" y="8" width="5" height="5" fill="#6cc24a" />
      <rect x="15" y="15" width="3" height="2" fill="#ffd83d" />
      <path d="M12 2v20" stroke="#fff" strokeWidth="1.6" />
    </svg>
  );
}

/**
 * Switching a look restarts the game (see game/theme.ts). `before` runs first,
 * so a world in progress can be saved; then a full-screen card in the colours
 * of the look we are going to covers the reload.
 */
function useThemeSwitch(before?: () => void): [ThemeId | null, (id: ThemeId) => void] {
  const [to, setTo] = useState<ThemeId | null>(null);
  const pick = (id: ThemeId) => {
    if (to || id === getTheme()) return;
    sfx.click();
    before?.();
    setTo(id);
    setTheme(id);
  };
  return [to, pick];
}

function SwitchingVeil({ to }: { to: ThemeId }) {
  return (
    <div className="theme-switching" data-to={to} role="status" aria-live="polite">
      <div className="theme-switching-card anim-pop">
        <ThemeSwatch id={to} />
      </div>
      <p className="font-display text-3xl short:text-2xl">Switching…</p>
    </div>
  );
}

function ThemeSheet({ onClose, onBeforeSwitch }: { onClose: () => void; onBeforeSwitch?: () => void }) {
  const current = getTheme();
  const [to, pick] = useThemeSwitch(onBeforeSwitch);
  return (
    <>
      <Sheet z={62} width="max-w-xl" tone="lav" icon={<IconLook size={26} />} title="Pick your look" sub="Same world, same words. Just a new style!" onClose={onClose}>
        <div className="grid grid-cols-2 gap-3">
          {THEMES.map((t) => (
            <button
              key={t.id}
              className="theme-card"
              aria-pressed={t.id === current}
              aria-label={t.id === current ? `${t.name} (this is your look now)` : `Switch to ${t.name}`}
              disabled={!!to}
              onClick={() => (t.id === current ? onClose() : pick(t.id))}
            >
              <ThemeSwatch id={t.id} />
              <span className="theme-card-name font-display text-xl short:text-lg leading-tight">{t.name}</span>
              <span className="theme-card-blurb text-[13px] font-bold leading-snug short:hidden">{t.blurb}</span>
              {t.id === current && (
                <span className="theme-card-tick">
                  <IconCheck size={18} strokeWidth={4} />
                </span>
              )}
            </button>
          ))}
        </div>
      </Sheet>
      {to && <SwitchingVeil to={to} />}
    </>
  );
}

// ---------------- TITLE ----------------
interface TitleProps {
  hasSave: boolean;
  stats: Stats;
  wordsDone: number;
  wordsTotal: number;
  muted: boolean;
  canInstall: boolean;
  onPlay: () => void;
  onNewWorld: () => void;
  onMultiplayer: () => void;
  onWords: () => void;
  onAwards: () => void;
  onGames: () => void;
  onHelp: () => void;
  onParents: () => void;
  onInstall: () => void;
  onToggleMute: () => void;
  /** optional: open the collection of every word found so far */
  onCollection?: () => void;
  /** optional: runs just before the game restarts in another look */
  onBeforeThemeSwitch?: () => void;
}

const SPLASHES = [
  "Hi! I'm Puff!",
  "Say words, win treasure!",
  "Bunny buddies want to play!",
  "Sleepy zombies love naps!",
  "Caves full of words!",
  "Pet a fluffy sheep today!",
  "Tap me! I'm squishy!",
];
const SPLASHES_DARK = [
  "Grrr… hi! I'm Zed!",
  "Say words, win loot!",
  "Dig deep. Build tall!",
  "Zombies come out at night!",
  "Caves full of words!",
  "Build a base before dark!",
  "Tap me! I don't bite.",
];

const LOGO_COLORS = ["#ff6fae", "#ffb52e", "#36c48d", "#4aa8ee", "#9b7bf0", "#ff6fae", "#ffb52e", "#36c48d", "#4aa8ee"];
const LOGO_TILT = [-5, 4, -3, 5, -4, 3, -5, 4, -3];

const CLOUDS = [
  { top: "24%", dur: 80, delay: -14, s: 0.8 },
  { top: "33%", dur: 110, delay: -70, s: 0.5 },
  { top: "40%", dur: 95, delay: -44, s: 0.65 },
];
const SPARKLES = [
  { left: "7%", top: "30%", sz: 22, c: "#fff", d: 0 },
  { left: "21%", top: "47%", sz: 14, c: "#fff3a6", d: 1.1 },
  { left: "38%", top: "33%", sz: 18, c: "#fff", d: 0.6 },
  { left: "58%", top: "42%", sz: 24, c: "#fff3a6", d: 1.7 },
  { left: "74%", top: "28%", sz: 16, c: "#fff", d: 0.3 },
  { left: "90%", top: "38%", sz: 20, c: "#ffe0f0", d: 2.2 },
  { left: "47%", top: "56%", sz: 13, c: "#fff", d: 1.4 },
];
const FLOAT_HEARTS = [
  { left: "14%", dur: 11, delay: -2, size: 22, c: "#ff8fc7" },
  { left: "52%", dur: 13, delay: -7, size: 18, c: "#c9b3ff" },
  { left: "68%", dur: 10, delay: -4.5, size: 24, c: "#ffc857" },
];

function TitleDecor() {
  return (
    <div className="decor inset-0 overflow-hidden" aria-hidden="true">
      {CLOUDS.map((c, i) => (
        <div
          key={`c${i}`}
          className="decor puff-cloud"
          style={{ top: c.top, "--s": c.s, animationDuration: `${c.dur}s`, animationDelay: `${c.delay}s` } as CSSProperties}
        />
      ))}
      {SPARKLES.map((s, i) => (
        <span
          key={`s${i}`}
          className="decor sparkle"
          style={{ left: s.left, top: s.top, "--sz": `${s.sz}px`, "--c": s.c, animationDelay: `${s.d}s` } as CSSProperties}
        />
      ))}
      {FLOAT_HEARTS.map((h, i) => (
        <span
          key={`h${i}`}
          className="decor float-heart"
          style={{ left: h.left, animationDuration: `${h.dur}s`, animationDelay: `${h.delay}s` }}
        >
          <CandyHeart size={h.size} color={h.c} />
        </span>
      ))}
    </div>
  );
}

function RoundBtn({ tone, icon, label, onClick }: { tone: Tone; icon: ReactNode; label: ReactNode; onClick: () => void }) {
  return (
    <button className="wc-round" data-tone={tone} style={toneVars(tone)} onClick={onClick}>
      <span className="disc">{icon}</span>
      <span>{label}</span>
    </button>
  );
}

export function TitleScreen(p: TitleProps) {
  const short = useShort();
  const [confirmNew, setConfirmNew] = useState(false);
  const [askFriends, setAskFriends] = useState(false);
  const [showLook, setShowLook] = useState(false);
  // until the picker has been opened once, its button hops to say "try me"
  const [lookSeen, setLookSeen] = useState(() => {
    try {
      return localStorage.getItem("wc_look_seen") === "1";
    } catch {
      return true;
    }
  });
  const dark = isDark();
  const splashes = dark ? SPLASHES_DARK : SPLASHES;
  const [line, setLine] = useState(splashes[0]);
  const idx = useRef(0);
  const quiet = useRef(0);
  useEffect(() => {
    const id = window.setInterval(() => {
      // let a tap reaction stay on screen for a moment before chatting on
      if (Date.now() < quiet.current) return;
      idx.current = (idx.current + 1) % splashes.length;
      setLine(splashes[idx.current]);
    }, 3600);
    return () => window.clearInterval(id);
  }, [splashes]);
  const allDone = p.wordsTotal > 0 && p.wordsDone >= p.wordsTotal;
  const starSize = short ? 24 : 32;
  const ic = short ? 24 : 30;

  return (
    <div className="title-root" style={{ zIndex: 40 }}>
      <TitleDecor />

      <div className="title-top">
        <h1 className="title-logo" aria-label="Wordcraft">
          {"WORDCRAFT".split("").map((ch, i) => (
            <span key={i} className="l-wave" style={{ "--i": i } as CSSProperties} aria-hidden="true">
              <span className="l-ink" style={{ "--c": LOGO_COLORS[i], "--r": `${LOGO_TILT[i]}deg` } as CSSProperties}>
                {ch}
              </span>
            </span>
          ))}
        </h1>
        <p className="title-tag wc-chip anim-fade-up" style={{ animationDelay: "0.5s" }}>
          EXPLORE • BUILD • SPEAK • SHINE
        </p>

        <div className="title-utils anim-fade-up" style={{ animationDelay: "0.3s" }}>
          {p.canInstall && (
            <button className="wc-btn wc-btn-blue h-11 px-4 text-sm" onClick={p.onInstall}>
              <IconInstall size={17} /> Install
            </button>
          )}
          <button className="wc-btn wc-btn-soft h-11 px-4 text-sm" onClick={p.onParents}>
            <IconGear size={17} /> Parents
          </button>
          <button
            className={`wc-btn wc-btn-soft title-look h-11 text-sm ${lookSeen ? "" : "anim-hint is-new"}`}
            onClick={() => {
              sfx.click();
              setShowLook(true);
              if (!lookSeen) {
                setLookSeen(true);
                try {
                  localStorage.setItem("wc_look_seen", "1");
                } catch {
                  /* noop */
                }
              }
            }}
            aria-label="Change the look"
          >
            <IconLook size={24} /> <span className="title-look-label">Look</span>
          </button>
          <button
            className="wc-btn wc-btn-soft w-11 h-11"
            style={{ padding: 0 }}
            onClick={p.onToggleMute}
            aria-label="Toggle sound"
            aria-pressed={!p.muted}
          >
            <IconSound size={20} muted={p.muted} />
          </button>
        </div>
      </div>

      <div className="title-bottom">
        {/* left: the one big button, then everything else as candy */}
        <div className="title-left anim-fade-up" style={{ animationDelay: "0.12s" }}>
          <button className="wc-btn wc-btn-green title-start" onClick={p.onPlay}>
            <span className="play-dot">
              <IconPlay size={short ? 20 : 28} />
            </span>
            {p.hasSave ? "Continue World" : "Start Adventure"}
          </button>
          <div className="wc-panel title-tray">
            <RoundBtn tone="pink" icon={<IconBook size={ic} />} label="My Words" onClick={p.onWords} />
            <RoundBtn
              tone="blue"
              icon={<IconFriends size={ic} />}
              label="Play with a Friend"
              onClick={() => {
                sfx.click();
                setAskFriends(true);
              }}
            />
            <RoundBtn tone="mint" icon={<IconGamepad size={ic} />} label="Play & Learn Games" onClick={p.onGames} />
            <RoundBtn tone="sun" icon={<IconTrophy size={ic} />} label="Awards" onClick={p.onAwards} />
            <RoundBtn
              tone="lav"
              icon={<IconNewWorld size={ic} />}
              label="New World"
              onClick={() => {
                sfx.click();
                if (p.hasSave) setConfirmNew(true);
                else p.onNewWorld();
              }}
            />
            <RoundBtn tone="peach" icon={<IconQuestion size={ic} />} label="How to Play" onClick={p.onHelp} />
          </div>
        </div>

        {/* right: Puff, today's quest, a few numbers to be proud of */}
        <div className="title-right anim-fade-up" style={{ animationDelay: "0.22s" }}>
          <div className="title-mascot">
            <span
              key={line}
              className="wc-bubble tail-r anim-bubble px-3.5 py-2 short:px-3 short:py-1.5 text-base short:text-[13px] mb-6 short:mb-4 text-center"
              style={{ maxWidth: short ? 150 : 190 }}
            >
              {line}
            </span>
            <PuffButton
              size={short ? 68 : 136}
              onLine={(l) => {
                quiet.current = Date.now() + 2600;
                setLine(l);
              }}
            />
          </div>

          <div className={`wc-panel title-quest ${allDone ? "done" : ""}`}>
            {allDone && (
              <>
                <span className="decor sparkle" style={{ right: 14, top: -12, "--sz": "26px", "--c": "#ffc857" } as CSSProperties} />
                <span className="decor sparkle" style={{ left: -10, bottom: 10, "--sz": "20px", "--c": "#ff8fc7", animationDelay: "0.9s" } as CSSProperties} />
                <span className="decor sparkle" style={{ right: 70, bottom: -10, "--sz": "16px", "--c": "#8fd3ff", animationDelay: "1.6s" } as CSSProperties} />
              </>
            )}
            <p className="font-display text-lg short:text-[15px] leading-tight text-cc-ink">Today's Word Adventure</p>
            <div className="mt-1.5 short:mt-1 flex items-center gap-1">
              {Array.from({ length: Math.max(1, p.wordsTotal) }).map((_, i) => (
                <IconStar
                  key={i}
                  size={starSize}
                  className={i < p.wordsDone ? "wc-star-on anim-star" : "wc-star-off"}
                  style={{ animationDelay: `${0.5 + i * 0.09}s` }}
                />
              ))}
              <span className="ml-auto font-display text-xl short:text-base text-cc-pink-ink">
                {p.wordsDone}/{p.wordsTotal}
              </span>
            </div>
            <p className={`text-sm short:text-[12.5px] mt-1.5 short:mt-0.5 leading-snug ${allDone ? "font-black text-cc-mint-ink flex items-center gap-1.5" : "font-bold text-cc-ink-mid"}`}>
              {allDone && <IconCheck size={16} strokeWidth={3.5} />}
              {allDone ? "All done! Amazing!" : "Find words in the world or tap My Words."}
            </p>
          </div>

          <div className="flex gap-1.5 justify-end">
            {p.onCollection && p.stats.learned.length > 0 ? (
              <button className="wc-chip menu-lift px-2.5 short:px-2 py-1 text-[13px] short:text-xs whitespace-nowrap cursor-pointer" onClick={p.onCollection} aria-label="See my word collection">
                <IconLeaf size={15} className="text-cc-mint-ink" /> {p.stats.learned.length} words
              </button>
            ) : (
              <span className="wc-chip px-2.5 short:px-2 py-1 text-[13px] short:text-xs whitespace-nowrap">
                <IconLeaf size={15} className="text-cc-mint-ink" /> {p.stats.learned.length} words
              </span>
            )}
            <span className="wc-chip px-2.5 short:px-2 py-1 text-[13px] short:text-xs whitespace-nowrap">
              <IconTrophy size={15} className="text-cc-sun-ink" /> {p.stats.unlocked.length} awards
            </span>
            <span className="wc-chip px-2.5 short:px-2 py-1 text-[13px] short:text-xs whitespace-nowrap title-chip-days">
              <IconClock size={15} className="text-cc-blue-ink" /> {p.stats.days.length} days
            </span>
          </div>
          <p className="title-note short:hidden self-end rounded-full bg-white/70 px-3 py-1 text-xs font-extrabold text-cc-ink-mid">
            Offline • No ads • No chat • Just blocks and words
          </p>
        </div>
      </div>

      {showLook && <ThemeSheet onClose={() => { sfx.click(); setShowLook(false); }} onBeforeSwitch={p.onBeforeThemeSwitch} />}

      {askFriends && (
        <Veil z={80} veil="calm">
          <div className="wc-panel wc-dialog max-w-sm anim-pop" role="dialog" aria-label="Grown-ups Only">
            <div className="wc-dialog-body wc-pin-host" style={{ paddingTop: "1.25rem" }}>
              <ParentPinGate
                title="Grown-ups Only"
                reason="Enter your Parent PIN to play with a friend."
                onUnlock={() => {
                  setAskFriends(false);
                  p.onMultiplayer();
                }}
                onCancel={() => setAskFriends(false)}
              />
            </div>
          </div>
        </Veil>
      )}

      {confirmNew && (
        <Veil z={60}>
          <div className="wc-panel wc-dialog max-w-sm anim-pop" role="alertdialog" aria-label="Make a brand-new world?">
            <div className="wc-dialog-body text-center" style={{ paddingTop: "1.25rem" }}>
              <div className="flex justify-center short:hidden">
                <Puff size={84} mood="wow" />
              </div>
              <h2 className="font-display text-2xl text-cc-ink mt-2 leading-tight">Make a brand-new world?</h2>
              <p className="text-[15px] font-bold text-cc-ink-mid mt-1.5 leading-snug">
                Your old world will float away. Your words and awards stay safe!
              </p>
              <div className="mt-4 flex flex-col gap-2.5">
                <button
                  className="wc-btn wc-btn-pink min-h-[52px] text-lg"
                  onClick={() => {
                    sfx.click();
                    setConfirmNew(false);
                    p.onNewWorld();
                  }}
                >
                  <IconNewWorld size={22} /> Yes, new world!
                </button>
                <button
                  className="wc-btn wc-btn-soft min-h-[48px] text-base"
                  onClick={() => {
                    sfx.click();
                    setConfirmNew(false);
                  }}
                >
                  Keep my world
                </button>
              </div>
            </div>
          </div>
        </Veil>
      )}
    </div>
  );
}

// ---------------- PAUSE ----------------
interface PauseProps {
  roomCode: string | null;
  friends: number;
  onLeaveRoom: () => void;
  onResume: () => void;
  onWords: () => void;
  onAwards: () => void;
  onCraft: () => void;
  onGames: () => void;
  onHelp: () => void;
  onQuit: () => void;
  muted: boolean;
  onToggleMute: () => void;
}

export function PauseScreen(p: PauseProps) {
  const tile = "wc-btn min-h-[54px] short:min-h-[46px] text-[17px] short:text-sm leading-tight px-3";
  return (
    <Sheet
      z={50}
      width="max-w-lg short:max-w-2xl"
      tone="lav"
      icon={<IconPause size={22} />}
      title="Game Paused"
      sub={p.roomCode ? "Friends keep playing while you are here." : "Your world saves all by itself."}
    >
      {p.roomCode && (
        <div className="wc-card wc-card-blue mb-3 px-3.5 py-2.5 flex items-center gap-3">
          <Badge tone="blue" className="!w-10 !h-10">
            <IconFriends size={20} />
          </Badge>
          <div className="min-w-0 flex-1">
            <p className="font-display text-base text-cc-ink leading-tight">
              World <span className="text-cc-pink-ink tracking-wider">{p.roomCode}</span>
            </p>
            <p className="text-sm font-bold text-cc-ink-mid leading-snug">
              {p.friends === 0 ? "Read the code out loud to invite someone" : `${p.friends} friend${p.friends === 1 ? "" : "s"} with you`}
            </p>
          </div>
          <button className="wc-btn wc-btn-soft min-h-[44px] px-4 text-sm shrink-0" onClick={p.onLeaveRoom}>
            Leave
          </button>
        </div>
      )}
      <button className="wc-btn wc-btn-green w-full min-h-[64px] short:min-h-[52px] text-2xl short:text-xl" onClick={p.onResume}>
        <IconPlay size={24} /> Keep Playing
      </button>
      <div className="mt-3 grid auto-rows-fr grid-cols-2 short:grid-cols-3 gap-2.5 short:gap-2">
        <button className={`${tile} wc-btn-pink`} onClick={p.onWords}>
          <IconBook size={19} /> Word Quest
        </button>
        <button className={`${tile} wc-btn-sun`} onClick={p.onAwards}>
          <IconTrophy size={19} /> Awards
        </button>
        <button className={`${tile} wc-btn-blue`} onClick={p.onCraft}>
          <IconHammer size={19} /> Craft
        </button>
        <button className={`${tile} wc-btn-green`} onClick={p.onGames}>
          <IconGamepad size={19} /> Play &amp; Learn Games
        </button>
        <button className={`${tile}`} onClick={p.onHelp}>
          <IconQuestion size={19} /> How to Play
        </button>
        <button className={`${tile} wc-btn-soft`} onClick={p.onToggleMute}>
          <IconSound size={19} muted={p.muted} /> {p.muted ? "Sound Off" : "Sound On"}
        </button>
      </div>
      <button className="wc-btn wc-btn-soft w-full mt-3 min-h-[48px] text-base" onClick={p.onQuit}>
        Save & Menu
      </button>
    </Sheet>
  );
}

// ---------------- DEATH ----------------
export function DeathScreen({ stats, onRespawn, onQuit }: { stats: DeathStats; onRespawn: () => void; onQuit: () => void }) {
  const dark = isDark();
  const rows: [string, string, string][] = [
    ["Blocks mined", `${stats.blocksMined}`, "wc-card-blue"],
    [dark ? "Zombies bonked" : "Silly zombies poofed", `${stats.mobsDefeated}`, "wc-card-mint"],
    ["Word chests opened", `${stats.chestsOpened}`, "wc-card-sun"],
    ["Time exploring", fmtTime(stats.timePlayed), "wc-card-pink"],
  ];
  return (
    <Veil z={70} veil="pink">
      <div className="wc-panel wc-dialog max-w-md short:max-w-2xl anim-pop">
        <div className="wc-dialog-body text-center" style={{ paddingTop: "1.1rem" }}>
          <div className="flex items-center justify-center gap-3 short:gap-4 flex-col short:flex-row">
            <div className="relative shrink-0">
              <Puff size={96} mood="oops" />
              {!dark && (
                <>
                  <CandyHeart size={20} style={{ position: "absolute", left: -14, top: 8 }} />
                  <CandyHeart size={14} color="#c9b3ff" style={{ position: "absolute", right: -10, top: 30 }} />
                </>
              )}
            </div>
            <div>
              <h2 className="font-display text-3xl short:text-2xl text-cc-pink-ink leading-tight">{dark ? "Bonk! Oh no, you poofed!" : "Oh no, you poofed!"}</h2>
              <p className="text-base font-bold text-cc-ink mt-1">No worries — every explorer respawns!</p>
            </div>
          </div>
          <p className="mt-3 font-display text-sm text-cc-lav-ink tracking-wide">LOOK WHAT YOU DID</p>
          <div className="mt-1.5 grid grid-cols-2 short:grid-cols-4 gap-2 text-left">
            {rows.map(([k, v, tone]) => (
              <div key={k} className={`wc-card ${tone} px-3 py-2`}>
                <p className="font-display text-2xl short:text-xl text-cc-ink leading-none">{v}</p>
                <p className="text-[13px] font-extrabold text-cc-ink-mid leading-tight mt-1">{k}</p>
              </div>
            ))}
          </div>
          <div className="mt-4 flex flex-col short:flex-row gap-2.5">
            <button className="wc-btn wc-btn-green short:flex-[2] min-h-[60px] short:min-h-[52px] text-2xl short:text-xl" onClick={onRespawn}>
              <IconHeart size={24} /> Respawn
            </button>
            <button className="wc-btn wc-btn-soft short:flex-1 min-h-[48px] text-base" onClick={onQuit}>
              Back to Menu
            </button>
          </div>
        </div>
      </div>
    </Veil>
  );
}

// ---------------- HELP ----------------
export function HelpScreen({ touch, onClose }: { touch: boolean; onClose: () => void }) {
  const Section = ({ title, tone, icon, children }: { title: string; tone: Tone; icon: ReactNode; children: ReactNode }) => (
    <div className="wc-card px-3.5 py-3 flex gap-3 items-start">
      <Badge tone={tone} className="!w-10 !h-10 mt-0.5">
        {icon}
      </Badge>
      <div className="min-w-0">
        <p className="font-display text-lg text-cc-ink leading-tight">{title}</p>
        <div className="text-[15px] font-bold text-cc-ink-mid leading-relaxed mt-0.5">{children}</div>
      </div>
    </div>
  );
  return (
    <Sheet width="max-w-2xl" tone="peach" icon={<IconQuestion size={24} />} title="How to Play" onClose={onClose}>
      <div className="flex flex-col gap-2.5">
        <Section title="Move & Look" tone="blue" icon={<IconArrow size={20} />}>
          {touch ? (
            <p>The left joystick walks. Drag anywhere on the right to look around.</p>
          ) : (
            <p>W A S D to walk, mouse to look. Click the world once to grab the mouse.</p>
          )}
        </Section>
        <Section title="Break, Build, Jump" tone="mint" icon={<IconHammer size={20} />}>
          {touch ? (
            <p>The pickaxe button breaks blocks and picks flowers. The hand button places blocks (or opens chests, gives gifts and pets bunnies!). The arrow button jumps.</p>
          ) : (
            <p>Left-click breaks (and picks flowers), right-click places or uses, Space jumps, 1-9 picks a block, F says the word you see.</p>
          )}
        </Section>
        <Section title="Word Adventure" tone="pink" icon={<IconMic size={20} />}>
          <p>
            Every day there are <b className="text-cc-pink-ink">5 new words</b>. Look at a tree, water or animal and its
            English name pops up while you keep playing. Tap <b className="text-cc-mint-ink">Say it</b>
            {touch ? "" : " (or press F)"} to say it out loud and earn a star! Your friend may ask you for a flower, wood
            or a ladder, too. Press {touch ? "the book button" : "E"} any time.
          </p>
        </Section>
        <Section title="Word Chests" tone="sun" icon={<IconChest size={20} />}>
          <p>Glowing chests hide in the world and in villages. Open one, say the word, and win building treasure!</p>
        </Section>
        <Section title="Night Time" tone="lav" icon={<IconStar size={20} />}>
          <p>
            When the sun sets, silly sleepy zombies wake up. They are more funny than scary — and in Friendly Mode they
            cannot hurt you at all. Cozy tip: build a little house!
          </p>
        </Section>
        <Section title="Playing with a Friend" tone="blue" icon={<IconFriends size={20} />}>
          <p>
            A grown-up taps <b className="text-cc-blue-ink">Play with a Friend</b> and enters the Parent PIN. Whoever goes first taps{" "}
            <b className="text-cc-mint-ink">Open My World</b> and reads out the four letters; everyone else taps that
            world in the list. You will see each other's names floating above your heads — tap a name on the left edge
            to walk straight to them. Say a word and your friends get the fireworks too!
          </p>
        </Section>
        <div className="wc-card wc-card-ghost px-3.5 py-3 flex gap-3 items-start">
          <Badge tone="lav" className="!w-10 !h-10 mt-0.5">
            <IconShield size={20} />
          </Badge>
          <div className="min-w-0">
            <p className="font-display text-lg text-cc-ink leading-tight">For Grown-ups</p>
            <p className="text-sm font-bold text-cc-ink-mid leading-relaxed mt-0.5">
              The microphone is only used when your child taps the big mic button to practice a word. Speech is
              processed on the device; nothing is recorded, stored, or sent anywhere. Words, stars and awards stay on
              this device, even when playing together — a shared world shares blocks and a made-up name, nothing else.
              There is no chat and nothing to type but a four-letter world code.
            </p>
          </div>
        </div>
      </div>
    </Sheet>
  );
}

// ---------------- STICKER BOOK ----------------
const STICKER_CATEGORIES: { name: string; words: string[] }[] = [
  { name: "Animals", words: ["dog", "cat", "fish", "bird", "cow", "duck", "frog", "bee", "bear", "horse", "mouse", "bunny", "pig", "sheep", "chicken"] },
  { name: "Nature", words: ["tree", "sun", "moon", "water", "rock", "flower", "sand", "grass", "star", "sky", "cloud", "rain", "snow", "wood", "leaf", "dirt", "cave"] },
  { name: "Food", words: ["apple", "cake", "milk", "egg", "bread", "banana", "corn", "soup"] },
  { name: "Home & Things", words: ["house", "bed", "door", "cup", "book", "ball", "hat", "shoe", "sock", "key", "chair", "spoon", "clock", "box", "lamp"] },
  { name: "Getting Around", words: ["car", "bus", "boat", "train", "plane"] },
  { name: "Colors", words: ["red", "blue", "green", "yellow", "orange", "purple", "pink", "brown", "black", "white"] },
  { name: "Numbers", words: ["one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten"] },
  { name: "Shapes", words: ["circle", "square", "triangle", "heart"] },
];

function ProgressBar({ value, total }: { value: number; total: number }) {
  const pct = total > 0 ? Math.round((value / total) * 100) : 0;
  return (
    <div className="wc-track h-4 rounded-full bg-[#efe4ff] overflow-hidden" role="progressbar" aria-valuenow={value} aria-valuemin={0} aria-valuemax={total}>
      <div className="h-full rounded-full wc-rainbow-bar transition-[width] duration-700" style={{ width: `${Math.max(pct, value > 0 ? 6 : 0)}%` }} />
    </div>
  );
}

function StickerBook({ stats }: { stats: Stats }) {
  const total = STICKER_CATEGORIES.reduce((n, c) => n + c.words.length, 0);
  const found = STICKER_CATEGORIES.reduce((n, c) => n + c.words.filter((w) => stats.learned.includes(w)).length, 0);
  return (
    <div className="mt-3">
      <div className="wc-card wc-card-pink px-4 py-3">
        <div className="flex items-center gap-2">
          <IconStar size={20} className="text-cc-sun" />
          <span className="font-display text-lg text-cc-ink">{found}/{total} stickers found</span>
        </div>
        <div className="mt-2">
          <ProgressBar value={found} total={total} />
        </div>
        {found === 0 && (
          <p className="mt-2 text-sm font-bold text-cc-ink-mid">Say a word out loud and its sticker pops in here!</p>
        )}
      </div>
      {STICKER_CATEGORIES.map((cat) => {
        const catFound = cat.words.filter((w) => stats.learned.includes(w)).length;
        const full = catFound === cat.words.length;
        return (
          <div key={cat.name} className="mt-4">
            <p className="font-display text-lg text-cc-ink flex items-center gap-2">
              {cat.name}
              <span className={`wc-chip wc-chip-flat px-2.5 py-0.5 text-[13px] ${full ? "text-cc-mint-ink" : "text-cc-ink-mid"}`}>
                {full && <IconCheck size={13} />} {catFound}/{cat.words.length}
              </span>
            </p>
            <div className="mt-2 grid grid-cols-4 sm:grid-cols-6 md:grid-cols-8 gap-2">
              {cat.words.map((w) => {
                const word = WORDS.find((x) => x.w === w);
                const got = stats.learned.includes(w);
                return (
                  <div
                    key={w}
                    className={`wc-card aspect-square flex flex-col items-center justify-center gap-0.5 p-1 ${got ? "wc-card-sun" : "wc-card-ghost"}`}
                    style={got ? { transform: `rotate(${((w.length * 7 + w.charCodeAt(0)) % 7) - 3}deg)` } : undefined}
                  >
                    {got ? (
                      <>
                        <div className="text-3xl leading-none">{word?.emoji}</div>
                        <div className="font-display text-[13px] text-cc-ink truncate w-full text-center">{w}</div>
                      </>
                    ) : (
                      <div className="wc-unknown font-display text-2xl text-[#cdb9f3]" aria-label="Not found yet">?</div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        );
      })}
    </div>
  );
}

// ---------------- AWARDS ----------------
export function AwardsScreen({ stats, onClose }: { stats: Stats; onClose: () => void }) {
  const [tab, setTab] = useState<"awards" | "stickers">("awards");
  const got = ACHIEVEMENTS.filter((a) => stats.unlocked.includes(a.id)).length;
  const all = got === ACHIEVEMENTS.length;
  return (
    <Sheet
      width="max-w-3xl"
      tone="sun"
      icon={<IconTrophy size={24} />}
      title="Awards"
      sub={got === 0 ? "Say words and explore to win your first badge!" : all ? "You won every badge! Superstar!" : `${got} of ${ACHIEVEMENTS.length} badges won. Keep going!`}
      onClose={onClose}
    >
      {all && <Confetti n={40} />}
      <div className="flex gap-2 flex-wrap">
        <Stat icon={<IconLeaf size={16} />} tone="text-cc-mint-ink">{stats.learned.length} words learned</Stat>
        <Stat icon={<IconMic size={16} />} tone="text-cc-blue-ink">{stats.spoken} spoken</Stat>
        <Stat icon={<IconSpeaker size={16} />} tone="text-cc-pink-ink">{stats.sentences} sentences</Stat>
        <Stat icon={<IconClock size={16} />} tone="text-cc-sun-ink">{stats.days.length} days</Stat>
      </div>
      <div className="mt-3 wc-seg">
        <button aria-pressed={tab === "awards"} onClick={() => { sfx.click(); setTab("awards"); }}>
          <IconTrophy size={16} /> Badges
        </button>
        <button aria-pressed={tab === "stickers"} onClick={() => { sfx.click(); setTab("stickers"); }}>
          <IconStar size={16} /> Sticker Book
        </button>
      </div>
      {tab === "stickers" ? <StickerBook stats={stats} /> : (
        <>
          <div className="mt-3">
            <ProgressBar value={got} total={ACHIEVEMENTS.length} />
          </div>
          <div className="mt-3 grid sm:grid-cols-2 gap-2.5">
            {ACHIEVEMENTS.map((a) => {
              const has = stats.unlocked.includes(a.id);
              const Ic = ACH_ICON[a.icon] ?? ACH_ICON.star;
              return (
                <div key={a.id} className={`wc-card p-3 flex items-center gap-3 ${has ? "wc-card-sun" : "wc-card-ghost"}`}>
                  <div className="relative shrink-0">
                    <div className={`wc-medal ${has ? "on" : ""} w-14 h-14 rounded-full grid place-items-center border-[3px] border-white`}>
                      <Ic size={28} />
                    </div>
                    {has ? (
                      <span className="wc-medal-mark on absolute -right-1 -bottom-1 w-6 h-6 rounded-full grid place-items-center text-white border-2 border-white">
                        <IconCheck size={13} strokeWidth={4} />
                      </span>
                    ) : (
                      <span className="wc-medal-mark absolute -right-1 -bottom-1 w-6 h-6 rounded-full grid place-items-center text-white border-2 border-white">
                        <IconLock size={13} />
                      </span>
                    )}
                  </div>
                  <div className="min-w-0">
                    <p className="font-display text-[17px] leading-tight text-cc-ink">{a.name}</p>
                    <p className="text-sm font-bold text-cc-ink-mid leading-snug">{a.desc}</p>
                    <p className={`text-[13px] font-black mt-0.5 ${has ? "text-cc-sun-ink" : "text-cc-lav-ink"}`}>
                      Prize: {a.rewardName}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        </>
      )}
    </Sheet>
  );
}

/** A friendly "nothing here yet" with Puff cheering you on. */
function EmptyState({ children, mood = "happy" }: { children: ReactNode; mood?: PuffMood }) {
  return (
    <div className="wc-card wc-card-ghost mt-3 px-4 py-6 flex flex-col items-center text-center gap-2">
      <Puff size={84} mood={mood} />
      <p className="text-base font-extrabold text-cc-ink max-w-xs leading-snug">{children}</p>
    </div>
  );
}

// ---------------- MY WORDS ----------------
export function MyWordsScreen({
  stats,
  tolerance,
  onClose,
  onRecord,
}: {
  stats: Stats;
  tolerance: number;
  onClose: () => void;
  onRecord: (word: string, ok: boolean) => void;
}) {
  const [tab, setTab] = useState<"all" | "learning" | "mastered">("all");
  const [active, setActive] = useState<VocabWord | null>(null);
  const engaged = WORDS.filter((w) => stats.learned.includes(w.w) || stats.profile[w.w]);
  const list = engaged.filter((w) => {
    const m = masteryOf(stats.profile[w.w]);
    if (tab === "learning") return m >= 1 && m < 3;
    if (tab === "mastered") return m === 3;
    return true;
  });
  const mastered = engaged.filter((w) => masteryOf(stats.profile[w.w]) === 3).length;
  const trickiest = engaged.length
    ? engaged.slice().sort((a, b) => masteryOf(stats.profile[a.w]) - masteryOf(stats.profile[b.w]))[0]
    : null;

  if (active) {
    return (
      <Veil z={65}>
        <SayWordCard
          word={active.w}
          emoji={active.emoji}
          tolerance={tolerance}
          title="Practice word"
          onResult={(ok) => {
            onRecord(active.w, ok);
            setActive(null);
          }}
          onClose={() => setActive(null)}
        />
      </Veil>
    );
  }

  const TABS: ["all" | "learning" | "mastered", string][] = [["all", "All"], ["learning", "Learning"], ["mastered", "Mastered"]];
  return (
    <Sheet
      width="max-w-2xl"
      tone="mint"
      icon={<IconLeaf size={24} />}
      title="My Words"
      sub={`${engaged.length} words collected • ${mastered} mastered`}
      onClose={onClose}
    >
      <div className="flex gap-2 items-center flex-wrap">
        <div className="wc-seg">
          {TABS.map(([t, label]) => (
            <button key={t} aria-pressed={tab === t} onClick={() => { sfx.click(); setTab(t); }}>
              {label}
            </button>
          ))}
        </div>
        {trickiest && (
          <button className="wc-btn wc-btn-green min-h-[44px] px-4 text-sm ml-auto" onClick={() => { sfx.click(); setActive(trickiest); }}>
            <IconMic size={16} /> Practice a tricky one
          </button>
        )}
      </div>
      {list.length === 0 ? (
        <EmptyState>
          {engaged.length === 0
            ? "No words here yet — go say some words in your Word Quest!"
            : tab === "mastered"
              ? "No mastered words yet. Keep practicing to fill all 3 stars!"
              : "Nothing in this pile right now. Great work!"}
        </EmptyState>
      ) : (
        <div className="mt-3 grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2.5">
          {list.map((w) => {
            const m = masteryOf(stats.profile[w.w]);
            return (
              <button
                key={w.w}
                className={`wc-card menu-lift px-2 pt-2.5 pb-2 text-center cursor-pointer ${m === 3 ? "wc-card-sun" : ""}`}
                onClick={() => {
                  sfx.click();
                  setActive(w);
                }}
              >
                <div className="text-4xl leading-none">{w.emoji}</div>
                <div className="font-display text-lg text-cc-ink mt-1 leading-tight">{w.w}</div>
                <div className="flex justify-center gap-0.5 mt-1" aria-label={`${m} of 3 stars`}>
                  {[0, 1, 2].map((i) => (
                    <IconStar key={i} size={17} className={i < m ? "wc-star-on" : "wc-star-off"} />
                  ))}
                </div>
                <div className="mt-1.5 flex justify-center">
                  <span
                    className="wc-dot-blue w-11 h-9 rounded-full grid place-items-center text-white"
                    onClick={(e) => {
                      e.stopPropagation();
                      sfx.pop();
                      speak(w.w);
                    }}
                  >
                    <IconSpeaker size={18} />
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      )}
    </Sheet>
  );
}

// ---------------- CRAFTING ----------------
const WORD_CRAFTS = WORDS.filter((w) => w.craftBlock !== undefined);

function BlockTile({ id, size = 48 }: { id: number; size?: number }) {
  return (
    <span className="wc-slot shrink-0" style={{ width: size, height: size }}>
      <img src={getBlockIcon(id)} alt="" style={{ width: size * 0.68, height: size * 0.68 }} />
    </span>
  );
}

export function CraftPanel({
  inv, tolerance, profile, onClose, onCraft, onWordCraft,
}: {
  inv: Record<number, number>;
  tolerance: number;
  profile: Stats["profile"];
  onClose: () => void;
  onCraft: (r: Recipe) => boolean;
  onWordCraft: (w: VocabWord) => void;
}) {
  const [saying, setSaying] = useState<VocabWord | null>(null);
  return (
    <Sheet
      width="max-w-3xl"
      tone="blue"
      icon={<IconHammer size={24} />}
      title="Make Things"
      sub="Mine blocks in the world to collect what you need!"
      onClose={onClose}
      over={
        saying && (
          <Veil z={66} className="!absolute">
            <div className="w-full max-w-md">
              <SayWordCard
                word={saying.w}
                emoji={saying.emoji}
                tolerance={tolerance}
                title="Say it to craft it!"
                onResult={(ok) => {
                  if (ok) onWordCraft(saying);
                  setSaying(null);
                }}
                onClose={() => {
                  sfx.click();
                  setSaying(null);
                }}
              />
            </div>
          </Veil>
        )
      }
    >
      <div className="grid md:grid-cols-2 gap-2.5">
        {RECIPES.map((r) => {
          const can = r.needs.every(([id, n]) => (inv[id] ?? 0) >= n);
          return (
            <div key={r.name} className={`wc-card p-2.5 flex items-center gap-3 ${can ? "wc-card-mint" : ""}`}>
              <BlockTile id={r.icon} />
              <div className="flex-1 min-w-0">
                <p className="font-display text-[17px] text-cc-ink leading-tight">
                  {r.name} <span className="text-cc-pink-ink text-sm">×{r.gives[1]}</span>
                </p>
                <div className="mt-1 flex flex-col gap-0.5">
                  {r.needs.map(([id, n]) => {
                    const have = inv[id] ?? 0;
                    return (
                      <div key={id} className="flex items-center gap-1.5">
                        <img src={getBlockIcon(id)} alt="" className="w-5 h-5" />
                        <span className={`text-sm font-extrabold ${have >= n ? "text-cc-mint-ink" : "text-cc-ink-mid"}`}>
                          {n} {BLOCK_NAME[id]} ({have} have)
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
              <button
                className={`wc-btn ${can ? "wc-btn-green" : "wc-btn-soft"} min-h-[48px] px-4 text-base shrink-0`}
                disabled={!can}
                onClick={() => onCraft(r)}
              >
                Make
              </button>
            </div>
          );
        })}
      </div>

      <div className="mt-5 flex items-center gap-2.5">
        <Badge tone="pink" className="!w-10 !h-10">
          <IconMic size={20} />
        </Badge>
        <div>
          <h3 className="font-display text-xl text-cc-ink leading-tight">Say It, Craft It!</h3>
          <p className="text-sm font-bold text-cc-ink-mid leading-snug">
            Say a word out loud to make its block appear! Mastered words work with just a tap.
          </p>
        </div>
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        {WORD_CRAFTS.map((w) => {
          const mastered = masteryOf(profile[w.w]) === 3;
          return (
            <button
              key={w.w}
              className={`wc-btn ${mastered ? "wc-btn-sun" : "wc-btn-soft"} min-h-[46px] px-3.5 text-base`}
              style={{ gap: "0.4rem" }}
              onClick={() => {
                if (mastered) {
                  sfx.ding();
                  onWordCraft(w);
                } else {
                  sfx.click();
                  setSaying(w);
                }
              }}
            >
              <span className="text-xl leading-none" style={{ textShadow: "none" }}>{w.emoji}</span> {w.w}
              {mastered && <IconStar size={15} className="text-white" />}
            </button>
          );
        })}
      </div>
    </Sheet>
  );
}

// ---------------- TRADER SHOP ----------------
export function TradePanel({
  inv, onClose, onTrade,
}: {
  inv: Record<number, number>;
  onClose: () => void;
  onTrade: (t: Trade) => boolean;
}) {
  return (
    <Sheet
      width="max-w-xl"
      tone="peach"
      icon={<IconFriends size={24} />}
      title="Trader's Shop"
      sub="Farm and craft treats to swap for rare treasures!"
      onClose={onClose}
    >
      <div className="flex flex-col gap-2.5">
        {TRADES.map((t) => {
          const [giveId, giveN] = t.give;
          const [getId, getN] = t.get;
          const have = inv[giveId] ?? 0;
          const can = have >= giveN;
          return (
            <div key={t.name} className={`wc-card p-2.5 flex items-center gap-2.5 ${can ? "wc-card-mint" : ""}`}>
              <div className="flex items-center gap-1.5 shrink-0">
                <BlockTile id={giveId} size={46} />
                <span className="text-cc-pink-ink"><IconArrow size={20} /></span>
                <BlockTile id={getId} size={46} />
              </div>
              <div className="flex-1 min-w-0">
                <p className="font-display text-[17px] text-cc-ink leading-tight">{t.name}</p>
                <p className={`text-sm font-extrabold leading-snug ${can ? "text-cc-mint-ink" : "text-cc-ink-mid"}`}>
                  Give {giveN} {BLOCK_NAME[giveId]} ({have} have)
                </p>
                <p className="text-sm font-extrabold text-cc-sun-ink leading-snug">
                  Get {getN} {BLOCK_NAME[getId]}
                </p>
              </div>
              <button
                className={`wc-btn ${can ? "wc-btn-green" : "wc-btn-soft"} min-h-[48px] px-4 text-base shrink-0`}
                disabled={!can}
                onClick={() => onTrade(t)}
              >
                Trade
              </button>
            </div>
          );
        })}
      </div>
    </Sheet>
  );
}

// ---------------- PARENT DASHBOARD ----------------
function Toggle({ on, onClick, label }: { on: boolean; onClick: () => void; label: string }) {
  return <button onClick={onClick} className="wc-switch" aria-pressed={on} aria-label={label} />;
}

function Sel<T extends string | number>({ value, options, onChange }: { value: T; options: [T, string][]; onChange: (v: T) => void }) {
  return (
    <div className="wc-seg">
      {options.map(([v, label]) => (
        <button key={String(v)} onClick={() => onChange(v)} aria-pressed={v === value}>
          {label}
        </button>
      ))}
    </div>
  );
}

function Setting({ icon, title, hint, children, row = false }: { icon?: ReactNode; title: string; hint?: string; children: ReactNode; row?: boolean }) {
  return (
    <div className={`wc-card p-3 ${row ? "flex items-center justify-between gap-3" : ""}`}>
      <div className="min-w-0">
        <p className="text-[15px] font-black text-cc-ink flex items-center gap-1.5">{icon}{title}</p>
        {hint && <p className="text-[13px] font-bold text-cc-ink-mid leading-snug">{hint}</p>}
      </div>
      {row ? children : <div className="mt-2">{children}</div>}
    </div>
  );
}

export function ParentDashboard({
  stats,
  muted,
  onToggleMute,
  onClose,
  onChange,
  onReset,
  onBeforeThemeSwitch,
}: {
  stats: Stats;
  muted: boolean;
  onToggleMute: () => void;
  onClose: () => void;
  onChange: (s: Settings) => void;
  onReset: () => void;
  /** optional: runs just before the game restarts in another look */
  onBeforeThemeSwitch?: () => void;
}) {
  const [switchingTo, pickTheme] = useThemeSwitch(onBeforeThemeSwitch);
  const [unlocked, setUnlocked] = useState(false);
  const [changingPin, setChangingPin] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);

  const key = todayKey();
  const practicedToday = Object.values(stats.profile).filter((p) => p.last === key).length;
  let flagsDone = 0;
  try {
    const raw = localStorage.getItem(`wc_day_${key}`);
    if (raw) flagsDone = Object.values((JSON.parse(raw) as { flags: Record<string, boolean> }).flags).filter(Boolean).length;
  } catch {
    flagsDone = 0;
  }
  const s = stats.settings;
  const set = (patch: Partial<Settings>) => onChange({ ...s, ...patch });
  const learning = stats.learned.filter((w) => masteryOf(stats.profile[w]) < 3).length;
  const mastered = stats.learned.length - learning;

  if (!unlocked) {
    return (
      <Veil z={75} veil="calm">
        <div className="wc-panel wc-dialog max-w-sm anim-pop">
          <div className="wc-dialog-body wc-pin-host" style={{ paddingTop: "1.25rem" }}>
            <ParentPinGate
              title="Grown-ups Only"
              reason="Enter your Parent PIN to open Parent Dashboard."
              onUnlock={() => setUnlocked(true)}
              onCancel={onClose}
            />
          </div>
        </div>
      </Veil>
    );
  }

  const today: [string, string, string][] = [
    ["Words practiced", `${practicedToday}`, "wc-card-pink"],
    ["Quest words done", `${flagsDone}/5`, "wc-card-sun"],
    ["Sentences said", `${stats.sentences}`, "wc-card-mint"],
    ["Play time today", fmtTime(playSecToday(stats)), "wc-card-blue"],
  ];

  return (
    <Sheet
      z={75}
      veil="calm"
      width="max-w-3xl"
      tone="lav"
      icon={<IconGear size={24} />}
      title="Parent Dashboard"
      sub="Today at a glance, and the settings that shape play."
      onClose={onClose}
      over={
        switchingTo ? (
          <SwitchingVeil to={switchingTo} />
        ) : changingPin && (
          <Veil z={76} veil="calm">
            <div className="wc-panel wc-dialog max-w-sm anim-pop">
              <div className="wc-dialog-body wc-pin-host" style={{ paddingTop: "1.25rem" }}>
                <ParentPinGate
                  title="Change Parent PIN"
                  reason=""
                  forceCreate
                  onUnlock={() => setChangingPin(false)}
                  onCancel={() => setChangingPin(false)}
                />
              </div>
            </div>
          </Veil>
        )
      }
    >
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
        {today.map(([k, v, tone]) => (
          <div key={k} className={`wc-card ${tone} px-3 py-2.5`}>
            <p className="font-display text-2xl text-cc-ink leading-none">{v}</p>
            <p className="text-[13px] font-extrabold text-cc-ink-mid mt-1 leading-tight">{k}</p>
          </div>
        ))}
      </div>

      <div className="mt-3 wc-card p-3">
        <p className="font-display text-lg text-cc-ink leading-tight">Vocabulary</p>
        <p className="text-sm font-bold text-cc-ink-mid mt-0.5">
          Learning: <b className="text-cc-sun-ink">{learning}</b> • Mastered: <b className="text-cc-mint-ink">{mastered}</b> • Needs
          practice: <b className="text-cc-pink-ink">{stats.learned.filter((w) => masteryOf(stats.profile[w]) <= 1).length}</b>
        </p>
        <div className="mt-2 flex gap-1.5 flex-wrap max-h-32 overflow-y-auto">
          {stats.learned.map((w) => {
            const vw = WORDS.find((x) => x.w === w);
            const m = masteryOf(stats.profile[w]);
            return (
              <button
                key={w}
                className={`wc-chip wc-chip-flat wc-chip-word ${m === 3 ? "gold" : ""} min-h-[40px] px-3 text-sm cursor-pointer`}
                aria-label={`Hear ${w}, ${m} of 3 stars`}
                onClick={() => {
                  sfx.pop();
                  speak(w);
                }}
              >
                {vw?.emoji} {w} <span className="text-cc-sun-ink">{"★".repeat(m)}</span>
              </button>
            );
          })}
          {stats.learned.length === 0 && (
            <span className="text-sm font-bold text-cc-ink-mid">No words learned yet — they will appear here after the first Word Quest.</span>
          )}
        </div>
      </div>

      <div className="mt-3 grid sm:grid-cols-2 gap-2.5">
        <Setting row icon={<IconShield size={17} className="text-cc-mint-ink" />} title="Friendly Mode" hint="Creatures cannot hurt the player">
          <Toggle on={s.friendly} onClick={() => set({ friendly: !s.friendly })} label="Friendly Mode" />
        </Setting>
        <Setting row title="Night zombies" hint="Silly, sleepy visitors after sunset">
          <Toggle on={s.zombies} onClick={() => set({ zombies: !s.zombies })} label="Night zombies" />
        </Setting>
        <Setting icon={<IconClock size={16} className="text-cc-blue-ink" />} title="Day length">
          <Sel value={s.dayLen} options={[[10, "10 min"], [20, "20 min"], [30, "30 min"]]} onChange={(v) => set({ dayLen: v })} />
        </Setting>
        <Setting title="Word difficulty">
          <Sel value={s.difficulty} options={[[0, "Auto"], [1, "1"], [2, "2"], [3, "3"]]} onChange={(v) => set({ difficulty: v })} />
        </Setting>
        <Setting title="Daily play limit">
          <Sel value={s.playLimit} options={[[0, "Off"], [15, "15m"], [30, "30m"], [45, "45m"], [60, "1h"]]} onChange={(v) => set({ playLimit: v })} />
        </Setting>
        <Setting icon={<IconMic size={16} className="text-cc-mint-ink" />} title="Speech tolerance">
          <Sel value={s.tolerance} options={[[0, "Generous"], [1, "Normal"], [2, "Strict"]]} onChange={(v) => set({ tolerance: v })} />
        </Setting>
        <Setting title="Graphics (older iPads)">
          <Sel value={s.quality} options={[[0, "Low"], [1, "Med"], [2, "High"]]} onChange={(v) => set({ quality: v })} />
        </Setting>
        <Setting row icon={<IconSound size={16} muted={muted} className="text-cc-lav-ink" />} title="Sound" hint="Music-free effects & voices">
          <Toggle on={!muted} onClick={onToggleMute} label="Sound" />
        </Setting>
        <Setting icon={<IconLook size={18} />} title="Look" hint="Only the style changes. The game restarts to switch.">
          <Sel value={getTheme()} options={THEMES.map((t): [ThemeId, string] => [t.id, t.name])} onChange={pickTheme} />
        </Setting>
      </div>

      <div className="mt-2.5">
        <Setting row title="Parent PIN" hint="Guards this dashboard, Play with a Friend, and the daily play limit">
          <button
            className="wc-btn wc-btn-soft min-h-[44px] px-4 text-sm shrink-0"
            onClick={() => {
              sfx.click();
              setChangingPin(true);
            }}
          >
            Change PIN
          </button>
        </Setting>
      </div>

      <div className="mt-2.5 wc-card wc-card-pink p-3 flex items-center justify-between gap-3 flex-wrap">
        <div className="min-w-0">
          <p className="text-[15px] font-black text-cc-pink-ink">Start over</p>
          <p className="text-[13px] font-bold text-cc-ink-mid leading-snug">Erases learned words, stars and awards. The world stays.</p>
        </div>
        <button
          className={`wc-btn ${confirmReset ? "wc-btn-red" : "wc-btn-soft"} min-h-[44px] px-4 text-sm`}
          onClick={() => {
            sfx.click();
            if (confirmReset) {
              onReset();
              setConfirmReset(false);
            } else setConfirmReset(true);
          }}
          onBlur={() => setConfirmReset(false)}
        >
          {confirmReset ? "Tap again to erase learning progress" : "Reset learning progress"}
        </button>
      </div>

      <p className="mt-3 text-[13px] font-bold text-cc-ink-mid leading-relaxed">
        Privacy: progress, words, and awards stay on this device. The microphone is used only while practicing a word,
        and speech is recognized on this device — nothing is recorded or uploaded. There are no ads, chat, accounts, or
        purchases. Play with a Friend is behind the Parent PIN. If a grown-up opens it, a made-up name and the blocks
        you build go to your family's game server, never a real name.
      </p>
    </Sheet>
  );
}

// ---------------- OVERLAYS ----------------
export function PortraitOverlay() {
  return (
    <Veil z={100} veil="solid" className="flex-col gap-3 text-center">
      <Puff size={110} />
      <IconRotate size={56} className="text-cc-pink-deep anim-wiggle" />
      <p className="font-display text-3xl text-cc-ink">Turn your screen sideways</p>
      <p className="text-base font-bold text-cc-ink-mid">Wordcraft plays best in landscape.</p>
    </Veil>
  );
}

export function LimitOverlay({ onUnlocked }: { onUnlocked: () => void }) {
  return (
    <Veil z={95} veil="calm">
      <div className="wc-panel wc-dialog max-w-sm short:max-w-2xl text-center anim-pop">
        <div className="wc-dialog-body short:flex short:items-center short:gap-5" style={{ paddingTop: "1.25rem" }}>
          <div className="short:flex-1">
            <div className="flex justify-center">
              <Puff size={84} mood="sleepy" />
            </div>
            <div className="flex justify-center gap-1 mt-1">
              {[0, 1, 2, 3, 4].map((i) => (
                <IconStar key={i} size={26} className="text-cc-sun anim-floaty" style={{ animationDelay: `${i * 0.15}s` }} />
              ))}
            </div>
            <h2 className="font-display text-2xl text-cc-ink mt-2 leading-tight">All played out for today!</h2>
            <p className="text-[15px] font-bold text-cc-ink-mid mt-1.5 leading-snug">
              Your explorer did great today. The blocks will be right here tomorrow — and so will 5 brand-new words!
            </p>
          </div>
          <div className="mt-4 pt-4 short:mt-0 short:pt-0 border-t-2 short:border-t-0 border-dashed border-cc-line short:flex-1 wc-pin-host">
            <ParentPinGate title="Continue playing?" reason="Enter your Parent PIN to let play continue today." onUnlock={onUnlocked} />
          </div>
        </div>
      </div>
    </Veil>
  );
}

export function ChestRewardToast({ label }: { label: string }) {
  return (
    <div className="absolute inset-x-0 top-20 flex justify-center pointer-events-none" style={{ zIndex: 82 }}>
      <div className="anim-pop wc-toast wc-toast-award" style={{ width: "auto" }}>
        <Badge tone="sun">
          <IconChest size={21} />
        </Badge>
        <span className="font-display text-base text-cc-ink pr-1">Chest treasure: {label}!</span>
      </div>
    </div>
  );
}

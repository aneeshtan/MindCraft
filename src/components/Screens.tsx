import { useEffect, useMemo, useState } from "react";
import type { DeathStats } from "../game/engine";
import {
  ACHIEVEMENTS, WORDS, masteryOf, playSecToday, todayKey, type Stats, type Settings, type VocabWord,
} from "../game/words";
import { RECIPES, TRADES, BLOCK_NAME, type Recipe, type Trade } from "../game/blocks";
import { getBlockIcon } from "../game/textures";
import { speak, sfx } from "../game/audio";
import { ParentPinGate } from "./ParentPin";
import { SayWordCard } from "./LearnPanel";
import {
  ACH_ICON, IconBook, IconCheck, IconChest, IconClock, IconFriends, IconGamepad, IconGear, IconHammer, IconHeart,
  IconInstall, IconLeaf, IconMic, IconPlay, IconRotate, IconShield, IconSound, IconSpeaker, IconStar, IconTrophy,
  IconX,
} from "./icons";

export interface ToastData {
  id: number;
  title: string;
  desc: string;
  kind: "info" | "award" | "warn";
}

export function Toasts({ items }: { items: ToastData[] }) {
  return (
    <div className="absolute top-14 right-2 sm:right-3 flex flex-col gap-2 pointer-events-none" style={{ zIndex: 80 }}>
      {items.map((t) => (
        <div
          key={t.id}
          className="anim-toast wc-panel px-3.5 py-2.5 w-64"
          style={{
            background: t.kind === "award" ? "rgba(74,60,10,0.94)" : t.kind === "warn" ? "rgba(90,26,26,0.94)" : "rgba(16,18,26,0.94)",
            borderColor: t.kind === "award" ? "#ffd83d" : "#000",
          }}
        >
          <p className="font-display text-[15px] leading-tight pixel-shadow flex items-center gap-2">
            {t.kind === "award" ? <IconTrophy size={17} className="text-[#ffd83d] shrink-0" /> : <IconStar size={17} className="text-[#6ee7ff] shrink-0" />}
            {t.title}
          </p>
          <p className="text-[12px] font-bold text-white/70 mt-0.5 leading-snug">{t.desc}</p>
        </div>
      ))}
    </div>
  );
}

const CONFETTI_COLORS = ["#ffd83d", "#7dff8a", "#6ee7ff", "#ff8ab0", "#b892ff", "#ffb347"];

export function Confetti({ n = 50 }: { n?: number }) {
  const pieces = useMemo(
    () =>
      Array.from({ length: n }, (_, i) => ({
        left: Math.random() * 100,
        delay: Math.random() * 0.5,
        dur: 2.2 + Math.random() * 1.6,
        color: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
        rot: Math.random() * 360,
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
}

const SPLASHES = [
  "Say words, win treasure!",
  "Now with bunny buddies!",
  "Zombies hate mornings!",
  "100% homework-free!",
  "Caves full of words!",
  "Pet a sheep today!",
];

const CLOUDS = [
  { top: "8%", dur: 55, delay: -8, s: 1 },
  { top: "16%", dur: 75, delay: -32, s: 0.7 },
  { top: "26%", dur: 64, delay: -50, s: 1.25 },
];

function PixelCloud({ s }: { s: number }) {
  return (
    <svg width={130 * s} height={44 * s} viewBox="0 0 26 9" shapeRendering="crispEdges" style={{ opacity: 0.85 }}>
      <path d="M2 6h2V4h2V2h3v1h2V1h4v2h2v1h3v1h2v3H2z" fill="#ffffff" />
      <path d="M2 6h22v2H2z" fill="#dfe9f2" />
    </svg>
  );
}

function GrassCubeMascot() {
  const side = "linear-gradient(180deg,#6faf4a 0 30%,#5c9a3c 30% 34%,#8a5f3c 34%)";
  const face = (transform: string, bg: string, eyes = false) => (
    <div className="cube-face border-[3px] border-black/25" style={{ transform, background: bg }}>
      {eyes && (
        <>
          <span className="absolute left-[18%] top-[46%] w-[20%] h-[20%] bg-white border-2 border-black/60">
            <span className="absolute right-0.5 bottom-0.5 w-1/2 h-1/2 bg-[#17331a]" />
          </span>
          <span className="absolute right-[18%] top-[46%] w-[20%] h-[20%] bg-white border-2 border-black/60">
            <span className="absolute left-0.5 bottom-0.5 w-1/2 h-1/2 bg-[#17331a]" />
          </span>
          <span className="absolute left-1/2 top-[72%] w-[26%] h-[8%] -translate-x-1/2 bg-[#5c9a3c]" />
        </>
      )}
    </div>
  );
  return (
    <div className="anim-bob">
      <div className="cube3d anim-cube" style={{ width: 92, height: 92 }}>
        {face("translateZ(46px)", side, true)}
        {face("rotateY(180deg) translateZ(46px)", side, true)}
        {face("rotateY(90deg) translateZ(46px)", side)}
        {face("rotateY(-90deg) translateZ(46px)", side)}
        {face("rotateX(90deg) translateZ(46px)", "repeating-linear-gradient(45deg,#6faf4a 0 8px,#82c258 8px 16px)")}
        {face("rotateX(-90deg) translateZ(46px)", "#6f4a2c")}
      </div>
    </div>
  );
}

export function TitleScreen(p: TitleProps) {
  const [confirmNew, setConfirmNew] = useState(false);
  const [splash, setSplash] = useState(0);
  useEffect(() => {
    const id = window.setInterval(() => setSplash((s) => (s + 1) % SPLASHES.length), 3200);
    return () => window.clearInterval(id);
  }, []);
  const tilt = [-4, 3, -2, 4, -3, 2, -4, 3, -2];
  return (
    <div className="absolute inset-0 flex flex-col justify-between p-4 sm:p-7 safe-t safe-b overflow-hidden" style={{ zIndex: 40, background: "linear-gradient(180deg, rgba(8,10,20,0.22), rgba(8,10,20,0.74) 84%)" }}>
      {/* drifting clouds */}
      {CLOUDS.map((c, i) => (
        <div key={i} className="title-cloud" style={{ top: c.top, left: 0, animationDuration: `${c.dur}s`, animationDelay: `${c.delay}s` }}>
          <PixelCloud s={c.s} />
        </div>
      ))}

      <div className="flex items-start justify-between gap-4">
        <div className="anim-fade-up">
          <div className="relative inline-block">
            <h1 className="font-display text-5xl sm:text-7xl logo-outline leading-none logo-letters" aria-label="Wordcraft">
              {"WORDCRAFT".split("").map((ch, i) => (
                <span key={i} style={{ transform: `rotate(${tilt[i % tilt.length]}deg)` }}>{ch}</span>
              ))}
            </h1>
            <span
              key={splash}
              className="anim-pop absolute -right-6 sm:-right-12 -top-2 sm:-top-3 font-display text-[11px] sm:text-sm text-white bg-[#e8342c] border-2 border-black px-2 py-1 pixel-shadow whitespace-nowrap"
              style={{ transform: "rotate(-8deg)" }}
            >
              {SPLASHES[splash]}
            </span>
          </div>
          <p className="mt-2 font-display text-[12px] sm:text-sm tracking-[0.3em] text-[#ffe9a8] pixel-shadow">
            EXPLORE • BUILD • SPEAK • SHINE
          </p>
        </div>

        {/* mascot */}
        <div className="hidden md:flex flex-col items-center anim-fade-up" style={{ animationDelay: "0.2s" }}>
          <div className="relative">
            <GrassCubeMascot />
            <span className="absolute -left-16 top-0 wc-panel speech-tail px-2.5 py-1 font-display text-[12px] text-[#7dff8a] pixel-shadow anim-bubble">
              Hi!
            </span>
          </div>
        </div>
      </div>

      <div className="flex flex-col sm:flex-row items-stretch sm:items-end justify-between gap-4">
        {/* left: main menu */}
        <div className="flex flex-col gap-2 max-w-xs anim-fade-up" style={{ animationDelay: "0.08s" }}>
          <button className="wc-btn wc-btn-green menu-lift py-4 text-xl sm:text-2xl" onClick={p.onPlay}>
            <IconPlay size={24} /> {p.hasSave ? "Continue World" : "Start Adventure"}
          </button>
          <button
            className={`wc-btn menu-lift py-2.5 text-sm ${confirmNew ? "wc-btn-red" : ""}`}
            onClick={() => {
              sfx.click();
              if (confirmNew) {
                setConfirmNew(false);
                p.onNewWorld();
              } else setConfirmNew(true);
            }}
            onBlur={() => setConfirmNew(false)}
          >
            {confirmNew ? "Tap again to start a NEW world" : "New World"}
          </button>
          <button className="wc-btn menu-lift py-3 text-base" style={{ borderColor: "#6ee7ff" }} onClick={p.onMultiplayer}>
            <IconFriends size={19} /> Play with a Friend
          </button>
          <div className="flex gap-2">
            <button className="wc-btn wc-btn-blue menu-lift flex-1 py-2.5 text-sm" onClick={p.onWords}>
              <IconBook size={17} /> My Words
            </button>
            <button className="wc-btn menu-lift flex-1 py-2.5 text-sm" onClick={p.onAwards}>
              <IconTrophy size={17} /> Awards
            </button>
          </div>
          <button className="wc-btn menu-lift py-2.5 text-sm" style={{ borderColor: "#7dff8a" }} onClick={p.onGames}>
            <IconGamepad size={17} /> Play &amp; Learn Games
          </button>
          <button className="wc-btn menu-lift py-2.5 text-sm" onClick={p.onHelp}>
            How to Play
          </button>
        </div>

        {/* right: today + grown-ups */}
        <div className="flex flex-col gap-2 items-stretch sm:items-end anim-fade-up" style={{ animationDelay: "0.16s" }}>
          <div className="wc-panel px-4 py-3 w-full sm:w-72" style={{ background: "rgba(12,14,22,0.88)" }}>
            <p className="font-display text-sm text-[#ffd83d] pixel-shadow flex items-center gap-2">
              <IconStar size={15} /> Today's Word Adventure
            </p>
            <div className="mt-1.5 flex items-center gap-1">
              {Array.from({ length: Math.max(1, p.wordsTotal) }).map((_, i) => (
                <IconStar key={i} size={20} className={i < p.wordsDone ? "text-[#ffd83d]" : "text-white/25"} />
              ))}
              <span className="ml-1 font-display text-sm text-white/85 pixel-shadow">{p.wordsDone}/{p.wordsTotal}</span>
            </div>
            <p className="text-[11px] font-bold text-white/55 mt-1">
              {p.wordsDone >= p.wordsTotal && p.wordsTotal > 0 ? "All done! Amazing!" : "Find words in the world or tap My Words."}
            </p>
          </div>
          <div className="wc-panel px-3 py-2 flex items-center gap-3 text-[11px] font-extrabold text-white/75" style={{ background: "rgba(12,14,22,0.88)" }}>
            <span className="flex items-center gap-1"><IconLeaf size={14} className="text-[#7dff8a]" /> {p.stats.learned.length} words</span>
            <span className="flex items-center gap-1"><IconTrophy size={14} className="text-[#ffd83d]" /> {p.stats.unlocked.length} awards</span>
            <span className="flex items-center gap-1"><IconClock size={14} className="text-[#6ee7ff]" /> {p.stats.days.length} days</span>
          </div>
          <div className="flex gap-2">
            <button className="wc-btn px-3 py-2 text-[11px]" onClick={p.onParents}>
              <IconGear size={14} /> Parents
            </button>
            {p.canInstall && (
              <button className="wc-btn wc-btn-blue px-3 py-2 text-[11px]" onClick={p.onInstall}>
                <IconInstall size={14} /> Install
              </button>
            )}
            <button className="wc-btn px-3 py-2" onClick={p.onToggleMute} aria-label="Toggle sound">
              <IconSound size={15} muted={p.muted} />
            </button>
          </div>
          <p className="text-[10px] font-bold text-white/40 hidden sm:block">Offline • No ads • No chat • Just blocks and words</p>
        </div>
      </div>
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
  return (
    <div className="absolute inset-0 flex items-center justify-center p-4" style={{ zIndex: 50, background: "rgba(6,8,16,0.72)" }}>
      <div className="wc-panel p-6 w-full max-w-sm anim-pop">
        <h2 className="font-display text-3xl text-[#ffd83d] pixel-shadow">Game Paused</h2>
        <p className="text-[11px] font-bold text-white/50 mt-1">
          {p.roomCode ? "Friends keep playing while you are here." : "Your world saves automatically."}
        </p>
        {p.roomCode && (
          <div className="wc-panel mt-3 px-3 py-2.5 flex items-center gap-2" style={{ background: "rgba(12,14,22,0.9)", borderColor: "#6ee7ff" }}>
            <IconFriends size={18} className="text-[#6ee7ff]" />
            <div className="min-w-0 flex-1">
              <p className="font-display text-[13px] text-white pixel-shadow">
                World <span className="text-[#ffd83d]">{p.roomCode}</span>
              </p>
              <p className="text-[11px] font-bold text-white/50">
                {p.friends === 0 ? "Read the code out loud to invite someone" : `${p.friends} friend${p.friends === 1 ? "" : "s"} with you`}
              </p>
            </div>
            <button className="wc-btn px-2.5 py-2 text-[11px] shrink-0" onClick={p.onLeaveRoom}>
              Leave
            </button>
          </div>
        )}
        <div className="mt-4 flex flex-col gap-2">
          <button className="wc-btn wc-btn-green py-3 text-lg" onClick={p.onResume}>
            <IconPlay size={20} /> Keep Playing
          </button>
          <button className="wc-btn wc-btn-blue py-2.5" onClick={p.onWords}>
            <IconBook size={18} /> Word Quest
          </button>
          <div className="flex gap-2">
            <button className="wc-btn flex-1 py-2.5 text-sm" onClick={p.onAwards}>
              <IconTrophy size={16} /> Awards
            </button>
            <button className="wc-btn flex-1 py-2.5 text-sm" onClick={p.onCraft}>
              <IconHammer size={16} /> Craft
            </button>
          </div>
          <button className="wc-btn py-2.5 text-sm" style={{ borderColor: "#7dff8a" }} onClick={p.onGames}>
            <IconGamepad size={16} /> Play &amp; Learn Games
          </button>
          <button className="wc-btn py-2.5 text-sm" onClick={p.onHelp}>
            How to Play
          </button>
          <div className="flex gap-2">
            <button className="wc-btn flex-1 py-2.5 text-sm" onClick={p.onToggleMute}>
              <IconSound size={16} muted={p.muted} /> {p.muted ? "Sound Off" : "Sound On"}
            </button>
            <button className="wc-btn wc-btn-red flex-1 py-2.5 text-sm" onClick={p.onQuit}>
              Save & Menu
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

// ---------------- DEATH ----------------
export function DeathScreen({ stats, onRespawn, onQuit }: { stats: DeathStats; onRespawn: () => void; onQuit: () => void }) {
  const rows = [
    ["Blocks mined", `${stats.blocksMined}`],
    ["Silly zombies poofed", `${stats.mobsDefeated}`],
    ["Word chests opened", `${stats.chestsOpened}`],
    ["Time exploring", fmtTime(stats.timePlayed)],
  ];
  return (
    <div className="absolute inset-0 flex items-center justify-center p-4" style={{ zIndex: 70, background: "rgba(60,8,8,0.55)" }}>
      <div className="wc-panel p-6 w-full max-w-sm anim-pop text-center">
        <h2 className="font-display text-3xl text-[#ff8a8a] pixel-shadow">Oh no, you poofed!</h2>
        <p className="text-sm font-bold text-white/75 mt-1">No worries — every explorer respawns!</p>
        <div className="mt-4 grid grid-cols-2 gap-2 text-left">
          {rows.map(([k, v]) => (
            <div key={k} className="wc-panel px-3 py-2" style={{ background: "rgba(26,28,38,0.9)" }}>
              <p className="text-[10px] font-black text-white/50 uppercase tracking-wider">{k}</p>
              <p className="font-display text-lg text-[#ffd83d] pixel-shadow">{v}</p>
            </div>
          ))}
        </div>
        <div className="mt-5 flex flex-col gap-2">
          <button className="wc-btn wc-btn-green py-3 text-lg" onClick={onRespawn}>
            <IconHeart size={20} /> Respawn
          </button>
          <button className="wc-btn py-2.5 text-sm" onClick={onQuit}>
            Back to Menu
          </button>
        </div>
      </div>
    </div>
  );
}

// ---------------- HELP ----------------
export function HelpScreen({ touch, onClose }: { touch: boolean; onClose: () => void }) {
  const Section = ({ title, children }: { title: string; children: React.ReactNode }) => (
    <div>
      <p className="font-display text-sm text-[#6ee7ff] pixel-shadow mt-3 first:mt-0">{title}</p>
      <div className="text-[13px] font-bold text-white/80 leading-relaxed">{children}</div>
    </div>
  );
  return (
    <div className="absolute inset-0 flex items-center justify-center p-4" style={{ zIndex: 65, background: "rgba(6,8,16,0.75)" }}>
      <div className="wc-panel p-5 w-full max-w-lg anim-pop max-h-[92vh] overflow-y-auto">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-2xl text-[#ffd83d] pixel-shadow">How to Play</h2>
          <button className="wc-btn px-2.5 py-2" onClick={onClose} aria-label="Close">
            <IconX size={15} />
          </button>
        </div>
        <Section title={touch ? "Move & Look" : "Move & Look"}>
          {touch ? (
            <p>Left joystick walks. Drag anywhere on the right to look around.</p>
          ) : (
            <p>W A S D to walk, mouse to look. Click the world once to grab the mouse.</p>
          )}
        </Section>
        <Section title="Break, Build, Jump">
          {touch ? (
            <p>Red pickaxe breaks blocks. Green hand places blocks (or opens chests and pets bunnies!). Blue button jumps.</p>
          ) : (
            <p>Left-click breaks, right-click places or uses, Space jumps, 1-9 picks a block.</p>
          )}
        </Section>
        <Section title="Word Adventure">
          <p>
            Every day there are <b className="text-[#ffd83d]">5 new words</b>. Walk near a tree, water or flower and a word
            card pops up — listen, then <b className="text-[#7dff8a]">say it out loud</b> to earn a star! Press{" "}
            {touch ? "the book button" : "E"} any time.
          </p>
        </Section>
        <Section title="Word Chests">
          <p>Golden glowing chests hide in the world and in villages. Open one, say the word, and win building treasure!</p>
        </Section>
        <Section title="Night Time">
          <p>
            When the sun sets, silly zombies wake up. They are more funny than scary — and in Friendly Mode they cannot
            hurt you at all. Sleep-safe tip: build a little house!
          </p>
        </Section>
        <Section title="Playing with a Friend">
          <p>
            Tap <b className="text-[#6ee7ff]">Play with a Friend</b> on the title screen. Whoever goes first taps{" "}
            <b className="text-[#7dff8a]">Open My World</b> and reads out the four letters; everyone else taps that
            world in the list. You will see each other's names floating above your heads — tap a name on the left edge
            to walk straight to them. Say a word and your friends get the fireworks too!
          </p>
        </Section>
        <Section title="For Grown-ups">
          <p className="text-white/60">
            The microphone is only used when your child taps the big mic button to practice a word. Speech is processed
            on the device; nothing is recorded, stored, or sent anywhere. Words, stars and awards stay on this iPad,
            even when playing together — a shared world shares blocks and a made-up name, nothing else. There is no
            chat and nothing to type but a four-letter world code.
          </p>
        </Section>
      </div>
    </div>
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

function StickerBook({ stats }: { stats: Stats }) {
  const total = STICKER_CATEGORIES.reduce((n, c) => n + c.words.length, 0);
  const found = STICKER_CATEGORIES.reduce((n, c) => n + c.words.filter((w) => stats.learned.includes(w)).length, 0);
  return (
    <div className="mt-3">
      <div className="wc-panel px-3 py-2 flex items-center gap-2" style={{ background: "rgba(26,28,40,0.9)" }}>
        <IconStar size={16} className="text-[#ffd83d]" />
        <span className="font-display text-sm pixel-shadow">{found}/{total} stickers found</span>
      </div>
      {STICKER_CATEGORIES.map((cat) => {
        const catFound = cat.words.filter((w) => stats.learned.includes(w)).length;
        return (
          <div key={cat.name} className="mt-4">
            <p className="font-display text-sm text-[#6ee7ff] pixel-shadow flex items-baseline gap-2">
              {cat.name} <span className="text-[11px] text-white/50 font-bold">{catFound}/{cat.words.length}</span>
            </p>
            <div className="mt-2 grid grid-cols-4 sm:grid-cols-6 gap-2">
              {cat.words.map((w) => {
                const word = WORDS.find((x) => x.w === w);
                const got = stats.learned.includes(w);
                return (
                  <div
                    key={w}
                    className="wc-panel aspect-square flex flex-col items-center justify-center gap-0.5 p-1"
                    style={{ background: got ? "rgba(74,60,10,0.85)" : "rgba(20,22,30,0.85)", opacity: got ? 1 : 0.6 }}
                  >
                    <div className="text-2xl">{got ? word?.emoji : "❔"}</div>
                    {got && <div className="text-[9px] font-black uppercase pixel-shadow truncate w-full text-center">{w}</div>}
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
  return (
    <div className="absolute inset-0 flex items-center justify-center p-4" style={{ zIndex: 65, background: "rgba(6,8,16,0.75)" }}>
      <div className="wc-panel p-5 w-full max-w-2xl anim-pop max-h-[92vh] overflow-y-auto">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-2xl text-[#ffd83d] pixel-shadow flex items-center gap-2">
            <IconTrophy size={24} /> Awards
          </h2>
          <button className="wc-btn px-2.5 py-2" onClick={onClose} aria-label="Close">
            <IconX size={15} />
          </button>
        </div>
        <div className="mt-2 flex gap-3 text-[11px] font-extrabold text-white/70 flex-wrap">
          <span className="flex items-center gap-1"><IconLeaf size={14} className="text-[#7dff8a]" /> {stats.learned.length} words learned</span>
          <span className="flex items-center gap-1"><IconMic size={14} className="text-[#6ee7ff]" /> {stats.spoken} spoken</span>
          <span className="flex items-center gap-1"><IconSpeaker size={14} className="text-[#ff8ab0]" /> {stats.sentences} sentences</span>
          <span className="flex items-center gap-1"><IconClock size={14} className="text-[#ffd83d]" /> {stats.days.length} days</span>
        </div>
        <div className="mt-3 flex gap-2">
          <button onClick={() => { sfx.click(); setTab("awards"); }} className={`wc-btn px-3 py-1.5 text-xs ${tab === "awards" ? "wc-btn-blue" : ""}`}>
            <IconTrophy size={14} /> Badges
          </button>
          <button onClick={() => { sfx.click(); setTab("stickers"); }} className={`wc-btn px-3 py-1.5 text-xs ${tab === "stickers" ? "wc-btn-blue" : ""}`}>
            <IconStar size={14} /> Sticker Book
          </button>
        </div>
        {tab === "stickers" ? <StickerBook stats={stats} /> : (
        <div className="mt-4 grid sm:grid-cols-2 gap-2.5">
          {ACHIEVEMENTS.map((a) => {
            const got = stats.unlocked.includes(a.id);
            const Ic = ACH_ICON[a.icon] ?? ACH_ICON.star;
            return (
              <div
                key={a.id}
                className="wc-panel p-3 flex items-center gap-3"
                style={{
                  background: got ? "rgba(74,60,10,0.85)" : "rgba(24,26,36,0.85)",
                  borderColor: got ? "#ffd83d" : "#000",
                  opacity: got ? 1 : 0.75,
                }}
              >
                <div
                  className="w-11 h-11 shrink-0 flex items-center justify-center border-2 border-black"
                  style={{ background: got ? "#ffd83d" : "#3a3d4a", color: got ? "#5a4300" : "#8b8fa0" }}
                >
                  <Ic size={24} />
                </div>
                <div className="min-w-0">
                  <p className="font-display text-[15px] leading-tight pixel-shadow flex items-center gap-1.5">
                    {a.name}
                    {got && <IconCheck size={14} className="text-[#7dff8a]" />}
                  </p>
                  <p className="text-[11px] font-bold text-white/60">{a.desc}</p>
                  <p className="text-[10px] font-black tracking-wide mt-0.5" style={{ color: got ? "#ffd83d" : "#8b8fa0" }}>
                    PRIZE: {a.rewardName.toUpperCase()}
                  </p>
                </div>
              </div>
            );
          })}
        </div>
        )}
      </div>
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

  return (
    <div className="absolute inset-0 flex items-center justify-center p-4" style={{ zIndex: 65, background: "rgba(6,8,16,0.75)" }}>
      {active ? (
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
      ) : (
        <div className="wc-panel p-5 w-full max-w-xl anim-pop max-h-[92vh] overflow-y-auto">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-2xl text-[#ffd83d] pixel-shadow flex items-center gap-2">
              <IconLeaf size={22} className="text-[#7dff8a]" /> My Words
            </h2>
            <button className="wc-btn px-2.5 py-2" onClick={onClose} aria-label="Close">
              <IconX size={15} />
            </button>
          </div>
          <p className="text-[11px] font-bold text-white/55 mt-1">
            {engaged.length} words collected • {mastered} mastered
          </p>
          <div className="mt-3 flex gap-2 items-center flex-wrap">
            {(["all", "learning", "mastered"] as const).map((t) => (
              <button key={t} onClick={() => { sfx.click(); setTab(t); }} className={`wc-btn px-3 py-1.5 text-xs capitalize ${tab === t ? "wc-btn-blue" : ""}`}>
                {t}
              </button>
            ))}
            {trickiest && (
              <button className="wc-btn wc-btn-green px-3 py-1.5 text-xs ml-auto" onClick={() => { sfx.click(); setActive(trickiest); }}>
                <IconMic size={13} /> Practice a tricky one
              </button>
            )}
          </div>
          {list.length === 0 ? (
            <p className="mt-6 text-center text-sm font-bold text-white/60">
              No words here yet — go say some words in your Word Quest!
            </p>
          ) : (
            <div className="mt-3 grid grid-cols-2 sm:grid-cols-3 gap-2">
              {list.map((w) => {
                const m = masteryOf(stats.profile[w.w]);
                return (
                  <button
                    key={w.w}
                    className="wc-panel p-2.5 text-center hover:scale-[1.03] transition-transform"
                    style={{ background: m === 3 ? "rgba(74,60,10,0.8)" : "rgba(26,28,40,0.9)" }}
                    onClick={() => {
                      sfx.click();
                      setActive(w);
                    }}
                  >
                    <div className="text-2xl">{w.emoji}</div>
                    <div className="font-display text-[13px] uppercase pixel-shadow mt-0.5">{w.w}</div>
                    <div className="flex justify-center gap-0.5 mt-1">
                      {[0, 1, 2].map((i) => (
                        <IconStar key={i} size={13} className={i < m ? "text-[#ffd83d]" : "text-white/20"} />
                      ))}
                    </div>
                    <div className="mt-1 flex justify-center">
                      <span
                        className="text-[#6ee7ff]"
                        onClick={(e) => {
                          e.stopPropagation();
                          sfx.pop();
                          speak(w.w);
                        }}
                      >
                        <IconSpeaker size={16} />
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

// ---------------- CRAFTING ----------------
const WORD_CRAFTS = WORDS.filter((w) => w.craftBlock !== undefined);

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
    <div className="absolute inset-0 flex items-center justify-center p-4" style={{ zIndex: 65, background: "rgba(6,8,16,0.75)" }}>
      <div className="wc-panel p-5 w-full max-w-md anim-pop max-h-[92vh] overflow-y-auto">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-2xl text-[#ffd83d] pixel-shadow flex items-center gap-2">
            <IconHammer size={22} /> Make Things
          </h2>
          <button className="wc-btn px-2.5 py-2" onClick={onClose} aria-label="Close">
            <IconX size={15} />
          </button>
        </div>
        <div className="mt-4 flex flex-col gap-2.5">
          {RECIPES.map((r) => {
            const can = r.needs.every(([id, n]) => (inv[id] ?? 0) >= n);
            return (
              <div key={r.name} className="wc-panel p-3 flex items-center gap-3" style={{ background: "rgba(26,28,40,0.9)" }}>
                <img src={getBlockIcon(r.icon)} alt="" className="w-10 h-10" />
                <div className="flex-1 min-w-0">
                  <p className="font-display text-[15px] pixel-shadow">{r.name}</p>
                  <div className="mt-1 flex items-center gap-3 flex-wrap">
                    {r.needs.map(([id, n]) => (
                      <div key={id} className="flex items-center gap-1.5">
                        <div className="flex gap-0.5" aria-hidden="true">
                          {Array.from({ length: n }).map((_, i) => (
                            <img key={i} src={getBlockIcon(id)} alt="" className="w-4 h-4" />
                          ))}
                        </div>
                        <span className="text-[11px] font-bold text-white/60">
                          {BLOCK_NAME[id]} ({inv[id] ?? 0} have)
                        </span>
                      </div>
                    ))}
                    <span className="text-[11px] font-bold text-[#ffd83d]">→ {r.gives[1]}x</span>
                  </div>
                </div>
                <button
                  className={`wc-btn ${can ? "wc-btn-green" : ""} px-3 py-2 text-sm`}
                  disabled={!can}
                  onClick={() => onCraft(r)}
                >
                  Make
                </button>
              </div>
            );
          })}
        </div>
        <p className="mt-3 text-[11px] font-bold text-white/50">Mine blocks in the world to collect ingredients!</p>

        <h3 className="mt-5 font-display text-lg text-[#6ee7ff] pixel-shadow flex items-center gap-2">
          <IconMic size={17} /> Say It, Craft It!
        </h3>
        <p className="text-[11px] font-bold text-white/50">
          Say a word out loud to make its block appear! Once you have mastered a word, just tap it.
        </p>
        <div className="mt-2.5 flex flex-wrap gap-2">
          {WORD_CRAFTS.map((w) => {
            const mastered = masteryOf(profile[w.w]) === 3;
            return (
              <button
                key={w.w}
                className="wc-btn px-2.5 py-2 text-sm flex items-center gap-1.5"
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
                <span className="text-lg leading-none">{w.emoji}</span> {w.w}
                {mastered && <IconStar size={13} className="text-[#ffd83d]" />}
              </button>
            );
          })}
        </div>
      </div>

      {saying && (
        <div className="absolute inset-0 flex items-center justify-center p-4" style={{ zIndex: 66, background: "rgba(6,8,16,0.7)" }}>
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
        </div>
      )}
    </div>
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
    <div className="absolute inset-0 flex items-center justify-center p-4" style={{ zIndex: 65, background: "rgba(6,8,16,0.75)" }}>
      <div className="wc-panel p-5 w-full max-w-md anim-pop max-h-[92vh] overflow-y-auto">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-2xl text-[#ffd83d] pixel-shadow flex items-center gap-2">
            <IconFriends size={22} /> Trader's Shop
          </h2>
          <button className="wc-btn px-2.5 py-2" onClick={onClose} aria-label="Close">
            <IconX size={15} />
          </button>
        </div>
        <p className="mt-1 text-[11px] font-bold text-white/50">Farm and craft treats to trade for rare treasures!</p>
        <div className="mt-4 flex flex-col gap-2.5">
          {TRADES.map((t) => {
            const [giveId, giveN] = t.give;
            const [getId, getN] = t.get;
            const can = (inv[giveId] ?? 0) >= giveN;
            return (
              <div key={t.name} className="wc-panel p-3 flex items-center gap-3" style={{ background: "rgba(26,28,40,0.9)" }}>
                <img src={getBlockIcon(giveId)} alt="" className="w-10 h-10" />
                <div className="flex-1 min-w-0">
                  <p className="font-display text-[15px] pixel-shadow">{t.name}</p>
                  <div className="mt-1 flex items-center gap-2 flex-wrap text-[11px] font-bold text-white/60">
                    <span>{giveN}x {BLOCK_NAME[giveId]} ({inv[giveId] ?? 0} have)</span>
                    <span className="text-[#ffd83d]">→ {getN}x {BLOCK_NAME[getId]}</span>
                  </div>
                </div>
                <img src={getBlockIcon(getId)} alt="" className="w-10 h-10" />
                <button
                  className={`wc-btn ${can ? "wc-btn-green" : ""} px-3 py-2 text-sm`}
                  disabled={!can}
                  onClick={() => onTrade(t)}
                >
                  Trade
                </button>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

// ---------------- PARENT DASHBOARD ----------------
function Toggle({ on, onClick }: { on: boolean; onClick: () => void }) {
  return (
    <button
      onClick={onClick}
      className="w-14 h-7 border-2 border-black relative shrink-0"
      style={{ background: on ? "#4e8f2a" : "#5a5d6a" }}
      aria-pressed={on}
    >
      <span
        className="absolute top-0.5 w-5 h-5 bg-white border-2 border-black transition-all"
        style={{ left: on ? 30 : 2 }}
      />
    </button>
  );
}

function Sel<T extends string | number>({ value, options, onChange }: { value: T; options: [T, string][]; onChange: (v: T) => void }) {
  return (
    <div className="flex gap-1 flex-wrap">
      {options.map(([v, label]) => (
        <button key={String(v)} onClick={() => onChange(v)} className={`wc-btn px-2.5 py-1 text-[11px] ${v === value ? "wc-btn-blue" : ""}`}>
          {label}
        </button>
      ))}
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
}: {
  stats: Stats;
  muted: boolean;
  onToggleMute: () => void;
  onClose: () => void;
  onChange: (s: Settings) => void;
  onReset: () => void;
}) {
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
      <div className="absolute inset-0 flex items-center justify-center p-4" style={{ zIndex: 75, background: "rgba(6,8,16,0.82)" }}>
        <div className="wc-panel p-6 w-full max-w-sm anim-pop">
          <ParentPinGate
            title="Grown-ups Only"
            reason="Enter your Parent PIN to open Parent Dashboard."
            onUnlock={() => setUnlocked(true)}
            onCancel={onClose}
          />
        </div>
      </div>
    );
  }

  return (
    <div className="absolute inset-0 flex items-center justify-center p-4" style={{ zIndex: 75, background: "rgba(6,8,16,0.82)" }}>
      <div className="wc-panel p-5 w-full max-w-2xl anim-pop max-h-[92vh] overflow-y-auto">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-2xl text-[#ffd83d] pixel-shadow flex items-center gap-2">
            <IconGear size={22} /> Parent Dashboard
          </h2>
          <button className="wc-btn px-2.5 py-2" onClick={onClose} aria-label="Close">
            <IconX size={15} />
          </button>
        </div>

        <div className="mt-3 grid grid-cols-2 sm:grid-cols-4 gap-2">
          {[
            ["Words practiced", `${practicedToday}`],
            ["Quest words done", `${flagsDone}/5`],
            ["Sentences said", `${stats.sentences}`],
            ["Play time today", fmtTime(playSecToday(stats))],
          ].map(([k, v]) => (
            <div key={k} className="wc-panel px-3 py-2" style={{ background: "rgba(26,28,38,0.9)" }}>
              <p className="text-[9px] font-black text-white/50 uppercase tracking-wider">{k}</p>
              <p className="font-display text-lg text-[#ffd83d] pixel-shadow">{v}</p>
            </div>
          ))}
        </div>

        <div className="mt-3 wc-panel p-3" style={{ background: "rgba(26,28,38,0.9)" }}>
          <p className="font-display text-sm text-[#6ee7ff] pixel-shadow">Vocabulary</p>
          <p className="text-[12px] font-bold text-white/75 mt-1">
            Learning: <b className="text-[#ffb347]">{learning}</b> • Mastered: <b className="text-[#7dff8a]">{mastered}</b> • Needs
            practice: <b className="text-[#ff8ab0]">{stats.learned.filter((w) => masteryOf(stats.profile[w]) <= 1).length}</b>
          </p>
          <div className="mt-2 flex gap-1.5 flex-wrap max-h-24 overflow-y-auto">
            {stats.learned.map((w) => {
              const vw = WORDS.find((x) => x.w === w);
              const m = masteryOf(stats.profile[w]);
              return (
                <button
                  key={w}
                  className="wc-btn px-2 py-1 text-[11px]"
                  style={{ opacity: 0.55 + m * 0.15 }}
                  onClick={() => {
                    sfx.pop();
                    speak(w);
                  }}
                >
                  {vw?.emoji} {w} {"★".repeat(m)}
                </button>
              );
            })}
            {stats.learned.length === 0 && <span className="text-[12px] font-bold text-white/50">No words learned yet.</span>}
          </div>
        </div>

        <div className="mt-3 grid sm:grid-cols-2 gap-2.5">
          <div className="wc-panel p-3 flex items-center justify-between gap-2" style={{ background: "rgba(26,28,38,0.9)" }}>
            <div>
              <p className="text-[12px] font-black flex items-center gap-1.5"><IconShield size={15} className="text-[#6ee7a0]" /> Friendly Mode</p>
              <p className="text-[10px] font-bold text-white/50">Creatures cannot hurt the player</p>
            </div>
            <Toggle on={s.friendly} onClick={() => set({ friendly: !s.friendly })} />
          </div>
          <div className="wc-panel p-3 flex items-center justify-between gap-2" style={{ background: "rgba(26,28,38,0.9)" }}>
            <div>
              <p className="text-[12px] font-black">Night zombies</p>
              <p className="text-[10px] font-bold text-white/50">Silly visitors after sunset</p>
            </div>
            <Toggle on={s.zombies} onClick={() => set({ zombies: !s.zombies })} />
          </div>
          <div className="wc-panel p-3" style={{ background: "rgba(26,28,38,0.9)" }}>
            <p className="text-[12px] font-black flex items-center gap-1.5"><IconClock size={14} className="text-[#6ee7ff]" /> Day length</p>
            <div className="mt-1.5">
              <Sel value={s.dayLen} options={[[10, "10 min"], [20, "20 min"], [30, "30 min"]]} onChange={(v) => set({ dayLen: v })} />
            </div>
          </div>
          <div className="wc-panel p-3" style={{ background: "rgba(26,28,38,0.9)" }}>
            <p className="text-[12px] font-black">Word difficulty</p>
            <div className="mt-1.5">
              <Sel value={s.difficulty} options={[[0, "Auto"], [1, "1"], [2, "2"], [3, "3"]]} onChange={(v) => set({ difficulty: v })} />
            </div>
          </div>
          <div className="wc-panel p-3" style={{ background: "rgba(26,28,38,0.9)" }}>
            <p className="text-[12px] font-black">Daily play limit</p>
            <div className="mt-1.5">
              <Sel value={s.playLimit} options={[[0, "Off"], [15, "15m"], [30, "30m"], [45, "45m"], [60, "1h"]]} onChange={(v) => set({ playLimit: v })} />
            </div>
          </div>
          <div className="wc-panel p-3" style={{ background: "rgba(26,28,38,0.9)" }}>
            <p className="text-[12px] font-black flex items-center gap-1.5"><IconMic size={14} className="text-[#7dff8a]" /> Speech tolerance</p>
            <div className="mt-1.5">
              <Sel value={s.tolerance} options={[[0, "Generous"], [1, "Normal"], [2, "Strict"]]} onChange={(v) => set({ tolerance: v })} />
            </div>
          </div>
          <div className="wc-panel p-3" style={{ background: "rgba(26,28,38,0.9)" }}>
            <p className="text-[12px] font-black">Graphics (older iPads)</p>
            <div className="mt-1.5">
              <Sel value={s.quality} options={[[0, "Low"], [1, "Med"], [2, "High"]]} onChange={(v) => set({ quality: v })} />
            </div>
          </div>
          <div className="wc-panel p-3 flex items-center justify-between gap-2" style={{ background: "rgba(26,28,38,0.9)" }}>
            <div>
              <p className="text-[12px] font-black flex items-center gap-1.5"><IconSound size={14} muted={muted} /> Sound</p>
              <p className="text-[10px] font-bold text-white/50">Music-free effects & voices</p>
            </div>
            <Toggle on={!muted} onClick={onToggleMute} />
          </div>
        </div>

        <div className="mt-3 wc-panel p-3 flex items-center justify-between gap-2" style={{ background: "rgba(26,28,38,0.9)" }}>
          <div>
            <p className="text-[12px] font-black">Parent PIN</p>
            <p className="text-[10px] font-bold text-white/50">Guards this dashboard and continuing past the daily limit</p>
          </div>
          <button
            className="wc-btn px-3 py-1.5 text-[11px]"
            onClick={() => {
              sfx.click();
              setChangingPin(true);
            }}
          >
            Change PIN
          </button>
        </div>

        <div className="mt-3 wc-panel p-3" style={{ background: "rgba(60,20,20,0.55)" }}>
          <p className="text-[12px] font-black text-[#ff9a9a]">Danger zone</p>
          <div className="mt-1.5 flex items-center gap-2">
            <button
              className={`wc-btn ${confirmReset ? "wc-btn-red" : ""} px-3 py-1.5 text-[11px]`}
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
        </div>

        <p className="mt-3 text-[10px] font-bold text-white/45 leading-relaxed">
          Privacy: progress, words, and awards stay on this device. The microphone is used only while practicing a word,
          and speech is recognized on this iPad — nothing is recorded or uploaded. There are no ads, chat, accounts, or
          purchases. Play with a Friend sends a made-up name and the blocks you build to your family's game server, never
          a real name.
        </p>
      </div>

      {changingPin && (
        <div className="absolute inset-0 flex items-center justify-center p-4" style={{ zIndex: 76, background: "rgba(6,8,16,0.9)" }}>
          <div className="wc-panel p-6 w-full max-w-sm anim-pop">
            <ParentPinGate
              title="Change Parent PIN"
              reason=""
              forceCreate
              onUnlock={() => setChangingPin(false)}
              onCancel={() => setChangingPin(false)}
            />
          </div>
        </div>
      )}
    </div>
  );
}

// ---------------- OVERLAYS ----------------
export function PortraitOverlay() {
  return (
    <div className="absolute inset-0 flex flex-col items-center justify-center gap-4 p-8 text-center" style={{ zIndex: 100, background: "#10131a" }}>
      <IconRotate size={64} className="text-[#ffd83d] anim-hint" />
      <p className="font-display text-2xl text-white pixel-shadow">Turn your iPad sideways</p>
      <p className="text-sm font-bold text-white/60">Wordcraft plays best in landscape.</p>
    </div>
  );
}

export function LimitOverlay({ onUnlocked }: { onUnlocked: () => void }) {
  return (
    <div className="absolute inset-0 flex items-center justify-center p-6" style={{ zIndex: 95, background: "rgba(10,12,24,0.94)" }}>
      <div className="wc-panel p-6 w-full max-w-sm text-center anim-pop">
        <div className="flex justify-center gap-1">
          {[0, 1, 2, 3, 4].map((i) => (
            <IconStar key={i} size={30} className="text-[#ffd83d] anim-floaty" style={{ animationDelay: `${i * 0.15}s` }} />
          ))}
        </div>
        <h2 className="font-display text-2xl text-[#ffd83d] pixel-shadow mt-3">All played out for today!</h2>
        <p className="text-sm font-bold text-white/70 mt-2">
          Your explorer did great today. The blocks will be right here tomorrow — and so will 5 brand-new words!
        </p>
        <div className="mt-5">
          <ParentPinGate title="Continue playing?" reason="Enter your Parent PIN to let play continue today." onUnlock={onUnlocked} />
        </div>
      </div>
    </div>
  );
}

export function ChestRewardToast({ label }: { label: string }) {
  return (
    <div className="absolute inset-x-0 top-20 flex justify-center pointer-events-none" style={{ zIndex: 82 }}>
      <div className="anim-pop wc-panel px-4 py-2.5 flex items-center gap-2" style={{ borderColor: "#ffd83d", background: "rgba(74,60,10,0.95)" }}>
        <IconChest size={20} />
        <span className="font-display text-sm text-[#ffd83d] pixel-shadow">Chest treasure: {label}!</span>
      </div>
    </div>
  );
}

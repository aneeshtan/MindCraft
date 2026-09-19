import type { HudData } from "../game/engine";
import { BLOCK_NAME } from "../game/blocks";
import { getBlockIcon } from "../game/textures";
import { IconHeart, IconSun, IconMoon, IconPause, IconBook, IconTrophy, IconStar, IconRain, IconHammer, IconMic } from "./icons";

interface JobBanner {
  word: string;
  emoji: string;
  have: number;
  need: number;
}

interface Props {
  hud: HudData | null;
  hotbar: number[];
  icons: string[];
  wordsDone: number;
  wordsTotal: number;
  awardsCount: number;
  touch: boolean;
  job?: JobBanner | null;
  onSlot: (i: number) => void;
  onExtra: (id: number) => void;
  onLookSay: () => void;
  onWords: () => void;
  onAwards: () => void;
  onCraft: () => void;
  onPause: () => void;
}

export default function HUD({
  hud,
  hotbar,
  icons,
  wordsDone,
  wordsTotal,
  awardsCount,
  touch,
  job,
  onSlot,
  onExtra,
  onLookSay,
  onWords,
  onAwards,
  onCraft,
  onPause,
}: Props) {
  if (!hud) return null;
  const questDone = wordsDone >= wordsTotal;
  const heldId = hud.heldExtra ?? hotbar[hud.slot];
  return (
    <div className="absolute inset-0 pointer-events-none select-none" style={{ zIndex: 20 }}>
      {/* crosshair */}
      {!touch && (
        <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 mix-blend-difference">
          <div className="relative w-5 h-5">
            <div className="absolute left-1/2 top-0 h-full w-[2.5px] -translate-x-1/2 bg-white" />
            <div className="absolute top-1/2 left-0 w-full h-[2.5px] -translate-y-1/2 bg-white" />
          </div>
        </div>
      )}

      {/* look-at English name — reading practice without pausing the world */}
      {hud.look && (
        <div
          className={`absolute left-1/2 -translate-x-1/2 ${hud.look.today ? "pointer-events-auto" : ""}`}
          style={{ top: "54%" }}
        >
          {hud.look.today ? (
            <button
              type="button"
              onClick={onLookSay}
              className="mc-panel px-3 py-1.5 flex items-center gap-2 anim-hint"
              style={{ background: "rgba(46,90,26,0.94)", borderColor: "#ffd83d" }}
              aria-label={`Say ${hud.look.word}`}
            >
              <span className="text-lg leading-none" aria-hidden="true">{hud.look.emoji}</span>
              <span className="font-display text-[15px] sm:text-base pixel-shadow">{hud.look.word}</span>
              <span className="flex items-center gap-1 text-[10px] font-black text-[#ffd83d] tracking-wider">
                <IconMic size={12} /> SAY IT
              </span>
            </button>
          ) : (
            <div className="mc-panel px-3 py-1.5 flex items-center gap-2" style={{ background: "rgba(14,14,19,0.88)" }}>
              <span className="text-lg leading-none" aria-hidden="true">{hud.look.emoji}</span>
              <span className="font-display text-[15px] sm:text-base pixel-shadow">{hud.look.word}</span>
            </div>
          )}
        </div>
      )}

      {/* top-left: hearts, day, clock, weather */}
      <div className="absolute top-0 left-0 p-2 sm:p-3 safe-t flex flex-col gap-1.5 items-start">
        <div className="flex gap-[3px] drop-shadow-[2px_2px_0_rgba(0,0,0,0.6)]">
          {Array.from({ length: 10 }).map((_, i) => (
            <IconHeart key={i} size={touch ? 17 : 21} empty={i >= hud.hearts} />
          ))}
        </div>
        <div className="flex items-center gap-1.5 flex-wrap">
          <span className="mc-panel px-2.5 py-1 font-display text-[13px] sm:text-sm text-[#ffd83d] pixel-shadow">
            Day {hud.day}
          </span>
          <span
            className="mc-panel px-2 py-1 flex items-center gap-1.5 font-extrabold text-[12px] sm:text-sm"
            style={{ color: hud.night > 0.5 ? "#9fb4ff" : "#ffe9a8" }}
          >
            {hud.night > 0.5 ? <IconMoon size={15} /> : <IconSun size={15} />}
            {`${hud.hour}`.padStart(2, "0")}:00
          </span>
          {hud.raining && (
            <span className="mc-panel px-2 py-1 flex items-center gap-1 text-[12px] font-extrabold text-[#9fc4ff]">
              <IconRain size={15} /> Rain
            </span>
          )}
          {hud.phase === "sunset" && (
            <span className="mc-panel px-2 py-1 text-[11px] sm:text-xs font-extrabold text-[#ffb37a] pixel-shadow anim-hint">
              Night is coming…
            </span>
          )}
        </div>
      </div>

      {/* top-center: daily word quest + friend job */}
      <div className="absolute top-0 left-1/2 -translate-x-1/2 safe-t flex flex-col items-center gap-1">
        <div
          className={`mc-panel px-3.5 py-1.5 flex items-center gap-2 ${questDone ? "" : "anim-hint"}`}
          style={{
            background: questDone ? "rgba(46,90,26,0.92)" : "rgba(14,14,19,0.92)",
            borderColor: questDone ? "#ffd83d" : "#000",
          }}
        >
          <IconStar size={16} className={questDone ? "text-[#ffd83d]" : "text-white/70"} />
          <span className="font-display text-[13px] sm:text-[15px] pixel-shadow">
            Word Adventure <span className={questDone ? "text-[#ffd83d]" : "text-[#7dff8a]"}>{wordsDone}/{wordsTotal}</span>
          </span>
          {questDone && <span className="text-[10px] font-black text-[#ffd83d] tracking-wider">DONE!</span>}
        </div>
        {job && (
          <div
            className="mc-panel px-3 py-1 flex items-center gap-2"
            style={{
              background: job.have >= job.need ? "rgba(46,90,26,0.92)" : "rgba(14,14,19,0.92)",
              borderColor: job.have >= job.need ? "#7dff8a" : "#000",
            }}
          >
            <span className="text-base leading-none" aria-hidden="true">{job.emoji}</span>
            <span className="font-display text-[12px] sm:text-[13px] pixel-shadow">
              Friend wants {job.word}{" "}
              <span className={job.have >= job.need ? "text-[#7dff8a]" : "text-[#ffd83d]"}>
                {Math.min(job.have, job.need)}/{job.need}
              </span>
            </span>
          </div>
        )}
      </div>

      {/* top-right: words / craft / awards / pause */}
      <div className="absolute top-0 right-0 p-2 sm:p-3 safe-t flex items-center gap-1.5 sm:gap-2 pointer-events-auto">
        <button
          onClick={onWords}
          className={`mc-btn text-[12px] sm:text-sm px-2.5 sm:px-3 py-2 ${questDone ? "mc-btn-blue" : "mc-btn-green"}`}
          aria-label="Daily words"
        >
          <IconBook size={16} />
          {!touch && <span>{wordsDone}/{wordsTotal} words</span>}
        </button>
        <button onClick={onCraft} className="mc-btn px-2.5 py-2" aria-label="Crafting">
          <IconHammer size={16} />
        </button>
        <button onClick={onAwards} className="mc-btn px-2.5 py-2 text-[12px] sm:text-sm" aria-label="Awards">
          <IconTrophy size={16} />
          <span>{awardsCount}</span>
        </button>
        <button onClick={onPause} className="mc-btn px-2.5 py-2" aria-label="Pause">
          <IconPause size={16} />
        </button>
      </div>

      {/* selected block name + extra pockets */}
      <div className="absolute bottom-[112px] sm:bottom-[104px] left-1/2 -translate-x-1/2 flex flex-col items-center gap-1.5">
        <div className="flex items-center gap-2">
          <span className="font-display text-sm sm:text-base text-white/90 pixel-shadow">{BLOCK_NAME[heldId]}</span>
          <span className="text-[11px] font-black text-white/70 pixel-shadow">x{hud.inv[heldId] ?? 0}</span>
        </div>
        {hud.extras.length > 0 && (
          <div className="pointer-events-auto mc-panel p-1 flex gap-1" style={{ background: "rgba(10,10,14,0.72)" }}>
            {hud.extras.map((id) => (
              <button
                key={id}
                onClick={() => onExtra(id)}
                className={`mc-slot ${hud.heldExtra === id ? "sel" : ""}`}
                aria-label={BLOCK_NAME[id]}
                style={{ width: touch ? 32 : 36, height: touch ? 32 : 36 }}
              >
                <img src={getBlockIcon(id)} alt="" className="w-[80%] h-[80%]" draggable={false} />
                <span className="absolute bottom-0 right-0.5 text-[9px] font-black text-white pixel-shadow leading-none">
                  {hud.inv[id] ?? 0}
                </span>
              </button>
            ))}
          </div>
        )}
      </div>

      {/* hotbar with inventory counts */}
      <div className="absolute bottom-0 left-1/2 -translate-x-1/2 safe-b pointer-events-auto">
        <div className="mc-panel p-1.5 flex gap-1" style={{ background: "rgba(10,10,14,0.72)" }}>
          {hotbar.map((id, i) => (
            <button
              key={`${id}-${i}`}
              onClick={() => onSlot(i)}
              className={`mc-slot ${hud.heldExtra === null && i === hud.slot ? "sel" : ""}`}
              aria-label={BLOCK_NAME[id]}
              style={{ width: touch ? 38 : 46, height: touch ? 38 : 46 }}
            >
              <img src={icons[i]} alt="" className="w-[80%] h-[80%]" draggable={false} />
              <span className="absolute bottom-0 right-0.5 text-[10px] font-black text-white pixel-shadow leading-none">
                {hud.inv[id] ?? 0}
              </span>
              {!touch && (
                // keys 1-9 map to slots 0-8; the 10th slot is reached with 0
                <span className="absolute -top-0.5 left-0.5 text-[9px] font-black text-white/80 pixel-shadow">{i < 9 ? i + 1 : 0}</span>
              )}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

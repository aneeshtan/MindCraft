import type { HudData } from "../game/engine";
import { BLOCK_NAME } from "../game/blocks";
import { IconHeart, IconSun, IconMoon, IconPause, IconBook, IconTrophy, IconStar, IconRain, IconHammer } from "./icons";

interface ExtraChip {
  id: number;
  n: number;
  icon: string;
}

interface FriendJobChip {
  word: string;
  have: number;
  need: number;
}

interface Props {
  hud: HudData | null;
  hotbar: number[];
  icons: string[];
  extras: ExtraChip[];
  job: FriendJobChip | null;
  wordsDone: number;
  wordsTotal: number;
  awardsCount: number;
  touch: boolean;
  onSlot: (i: number) => void;
  onHold: (id: number) => void;
  onWords: () => void;
  onAwards: () => void;
  onCraft: () => void;
  onPause: () => void;
}

export default function HUD({
  hud, hotbar, icons, extras, job, wordsDone, wordsTotal, awardsCount, touch,
  onSlot, onHold, onWords, onAwards, onCraft, onPause,
}: Props) {
  if (!hud) return null;
  const questDone = wordsDone >= wordsTotal;
  const jobDone = job !== null && job.have >= job.need;
  const heldName = BLOCK_NAME[hud.held] ?? BLOCK_NAME[hotbar[hud.slot]];
  const heldCount = hud.inv[hud.held] ?? hud.inv[hotbar[hud.slot]] ?? 0;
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
            className={`mc-panel px-3 py-1 flex items-center gap-1.5 ${jobDone ? "" : "anim-hint"}`}
            style={{
              background: jobDone ? "rgba(46,90,26,0.92)" : "rgba(14,14,19,0.92)",
              borderColor: jobDone ? "#7dff8a" : "#000",
            }}
          >
            <span className="font-display text-[12px] sm:text-[13px] pixel-shadow text-[#ffe9a8]">
              Friend wants: <b className="text-white">{job.word}</b>
            </span>
            <span className={`text-[11px] font-black ${jobDone ? "text-[#7dff8a]" : "text-white/70"}`}>
              {Math.min(job.have, job.need)}/{job.need}
            </span>
            {jobDone && <span className="text-[10px] font-black text-[#7dff8a] tracking-wider">GIVE!</span>}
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

      {/* selected block name */}
      <div className={`absolute left-1/2 -translate-x-1/2 flex items-center gap-2 ${extras.length ? "bottom-[156px] sm:bottom-[148px]" : "bottom-[112px] sm:bottom-[104px]"}`}>
        <span className="font-display text-sm sm:text-base text-white/90 pixel-shadow">{heldName}</span>
        <span className="text-[11px] font-black text-white/70 pixel-shadow">x{heldCount}</span>
      </div>

      {/* off-hotbar extras (flowers, ores, extra drops) */}
      {extras.length > 0 && (
        <div className="absolute bottom-[52px] left-1/2 -translate-x-1/2 safe-b pointer-events-auto">
          <div className="mc-panel p-1 flex gap-1" style={{ background: "rgba(10,10,14,0.72)" }}>
            {extras.map((e) => (
              <button
                key={e.id}
                onClick={() => onHold(e.id)}
                className={`mc-slot ${hud.held === e.id ? "sel" : ""}`}
                aria-label={BLOCK_NAME[e.id]}
                style={{ width: touch ? 34 : 40, height: touch ? 34 : 40 }}
              >
                <img src={e.icon} alt="" className="w-[80%] h-[80%]" draggable={false} />
                <span className="absolute bottom-0 right-0.5 text-[10px] font-black text-white pixel-shadow leading-none">
                  {e.n}
                </span>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* hotbar with inventory counts */}
      <div className="absolute bottom-0 left-1/2 -translate-x-1/2 safe-b pointer-events-auto">
        <div className="mc-panel p-1.5 flex gap-1" style={{ background: "rgba(10,10,14,0.72)" }}>
          {hotbar.map((id, i) => {
            const holdingExtra = extras.some((e) => e.id === hud.held);
            return (
            <button
              key={`${id}-${i}`}
              onClick={() => onSlot(i)}
              className={`mc-slot ${i === hud.slot && !holdingExtra ? "sel" : ""}`}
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
            );
          })}
        </div>
      </div>
    </div>
  );
}

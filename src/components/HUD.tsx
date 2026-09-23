import type { HudData } from "../game/engine";
import { BLOCK_NAME } from "../game/blocks";
import { IconHeart, IconSun, IconMoon, IconPause, IconBook, IconTrophy, IconStar, IconRain, IconHammer, IconMic } from "./icons";

interface Props {
  hud: HudData | null;
  hotbar: number[];
  icons: string[];
  extraIcons: string[];
  wordsDone: number;
  wordsTotal: number;
  awardsCount: number;
  touch: boolean;
  todayWords: string[];
  jobAsk: string | null;
  onSlot: (i: number) => void;
  onHoldExtra: (id: number) => void;
  onWords: () => void;
  onAwards: () => void;
  onCraft: () => void;
  onPause: () => void;
  onSayLook: () => void;
}

export default function HUD({
  hud,
  hotbar,
  icons,
  extraIcons,
  wordsDone,
  wordsTotal,
  awardsCount,
  touch,
  todayWords,
  jobAsk,
  onSlot,
  onHoldExtra,
  onWords,
  onAwards,
  onCraft,
  onPause,
  onSayLook,
}: Props) {
  if (!hud) return null;
  const questDone = wordsDone >= wordsTotal;
  const slotPx = touch ? 44 : 46;
  const heldName = hud.held != null ? BLOCK_NAME[hud.held] : BLOCK_NAME[hotbar[hud.slot]];
  const heldCount = hud.held != null ? (hud.inv[hud.held] ?? 0) : (hud.inv[hotbar[hud.slot]] ?? 0);
  const canSay = !!(hud.look && todayWords.includes(hud.look.word));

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

      {/* look-at English name — always on, never pauses play */}
      {hud.look && (
        <div className="absolute left-1/2 -translate-x-1/2 top-[42%] sm:top-[46%] flex flex-col items-center gap-1.5">
          <span className="mc-panel px-3 py-1 font-display text-[15px] sm:text-lg text-white pixel-shadow" style={{ background: "rgba(14,14,19,0.82)" }}>
            You see <span className="text-[#ffd83d]">{hud.look.name}</span>
          </span>
          {canSay && (
            <button
              onClick={onSayLook}
              className="mc-btn mc-btn-green pointer-events-auto px-3 py-1.5 text-[13px] anim-hint"
              aria-label={`Say ${hud.look.word}`}
            >
              <IconMic size={14} />
              SAY IT{!touch && <span className="text-[10px] opacity-80">F</span>}
            </button>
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
        {jobAsk && (
          <span className="mc-panel px-2.5 py-1 font-display text-[12px] sm:text-[13px] text-[#ffe9a8] pixel-shadow" style={{ background: "rgba(14,14,19,0.9)" }}>
            Friend wants {jobAsk}
          </span>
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
      <div
        className={`absolute left-1/2 -translate-x-1/2 flex items-center gap-2 ${
          hud.extra.length > 0 ? "bottom-[168px] sm:bottom-[160px]" : "bottom-[112px] sm:bottom-[104px]"
        }`}
      >
        <span className="font-display text-sm sm:text-base text-white/90 pixel-shadow">{heldName}</span>
        <span className="text-[11px] font-black text-white/70 pixel-shadow">x{heldCount}</span>
      </div>

      {/* extra pockets for finds that are not on the hotbar */}
      {hud.extra.length > 0 && (
        <div className="absolute bottom-[58px] sm:bottom-[56px] left-1/2 -translate-x-1/2 pointer-events-auto">
          <div className="mc-panel p-1 flex gap-1" style={{ background: "rgba(10,10,14,0.72)" }}>
            {hud.extra.map((id, i) => (
              <button
                key={`${id}-${i}`}
                onClick={() => onHoldExtra(id)}
                className={`mc-slot ${hud.held === id ? "sel" : ""}`}
                aria-label={BLOCK_NAME[id]}
                style={{ width: slotPx, height: slotPx }}
              >
                <img src={extraIcons[i]} alt="" className="w-[80%] h-[80%]" draggable={false} />
                <span className="absolute bottom-0 right-0.5 text-[10px] font-black text-white pixel-shadow leading-none">
                  {hud.inv[id] ?? 0}
                </span>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* hotbar with inventory counts */}
      <div className="absolute bottom-0 left-1/2 -translate-x-1/2 safe-b pointer-events-auto">
        <div className="mc-panel p-1.5 flex gap-1" style={{ background: "rgba(10,10,14,0.72)" }}>
          {hotbar.map((id, i) => (
            <button
              key={`${id}-${i}`}
              onClick={() => onSlot(i)}
              className={`mc-slot ${i === hud.slot && hud.held == null ? "sel" : ""}`}
              aria-label={BLOCK_NAME[id]}
              style={{ width: slotPx, height: slotPx }}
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

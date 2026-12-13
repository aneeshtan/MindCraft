import { useEffect, useRef, useState } from "react";
import type { HudData } from "../game/engine";
import { BLOCK_NAME, FOOD_ITEMS } from "../game/blocks";
import {
  IconHeart, IconSun, IconMoon, IconPause, IconBook, IconTrophy, IconStar, IconRain, IconHammer, IconWheat,
  IconNeedle, IconSparkle, IconMic,
} from "./icons";

interface Props {
  hud: HudData | null;
  hotbar: number[];
  icons: string[];
  foodIcons: Record<number, string>;
  /** Icons for off-hotbar finds, by block id. */
  pocketIcon: (id: number) => string;
  wordsDone: number;
  wordsTotal: number;
  awardsCount: number;
  touch: boolean;
  onSlot: (i: number) => void;
  onWords: () => void;
  onAwards: () => void;
  onCraft: () => void;
  onPause: () => void;
  onEat: (id: number) => void;
  /** Today's words still to learn — a crosshair word on this list gets a SAY IT button. */
  todayWords: string[];
  /** What the friend is asking for, e.g. "flower". */
  jobAsk: string | null;
  onHoldExtra: (id: number) => void;
  onSayLook: () => void;
}

/** Ticks up every time `value` grows, so a one-shot sparkle can be keyed on it. */
function useGain(value: number): number {
  const prev = useRef(value);
  const [tick, setTick] = useState(0);
  useEffect(() => {
    if (value > prev.current) setTick((t) => t + 1);
    prev.current = value;
  }, [value]);
  return tick;
}

/** Item count pill, with a little sparkle whenever the pile gets bigger. */
function Count({ n }: { n: number }) {
  const gain = useGain(n);
  return (
    <>
      <span key={`c${gain}`} className={`hud-count ${gain > 0 ? "is-gain" : ""}`}>
        {n}
      </span>
      {gain > 0 && (
        <span key={`g${gain}`} className="hud-gain">
          <i><IconSparkle size={13} /></i>
          <i><IconSparkle size={10} /></i>
          <i><IconSparkle size={9} /></i>
        </span>
      )}
    </>
  );
}

export default function HUD({
  hud, hotbar, icons, foodIcons, pocketIcon, wordsDone, wordsTotal, awardsCount, touch, onSlot, onWords, onAwards, onCraft, onPause, onEat,
  todayWords, jobAsk, onHoldExtra, onSayLook,
}: Props) {
  if (!hud) return null;
  const questDone = wordsDone >= wordsTotal;
  const night = hud.night > 0.5;
  const pip = touch ? 19 : 23;
  const selId = hud.heldExtra ?? hotbar[hud.slot];
  const canSay = !!(hud.look && todayWords.includes(hud.look.word));
  const foods = FOOD_ITEMS.filter((id) => (hud.inv[id] ?? 0) > 0);
  return (
    <div className={`hud-root absolute inset-0 pointer-events-none select-none ${touch ? "is-touch" : ""}`} style={{ zIndex: 20 }}>
      {/* crosshair */}
      <div className="hud-reticle" />

      {/* what the crosshair is on, in English — never pauses play */}
      {hud.look && (
        <div className="hud-look">
          <span key={hud.look.name} className="wc-chip hud-look-name">
            {hud.look.name}
          </span>
          {canSay && (
            <button onClick={onSayLook} className="wc-btn wc-btn-green hud-say" aria-label={`Say ${hud.look.word}`}>
              <IconMic size={15} />
              Say it{!touch && <kbd>F</kbd>}
            </button>
          )}
        </div>
      )}

      {/* top-left: hearts, hunger, day, clock, weather */}
      <div className="hud-tl">
        <div className={`hud-pips ${hud.hearts <= 3 ? "is-low" : ""}`}>
          {Array.from({ length: 10 }).map((_, i) => (
            <span key={i} className={i < hud.hearts ? (i === hud.hearts - 1 ? "is-on is-last" : "is-on") : ""}>
              <IconHeart size={pip} empty={i >= hud.hearts} />
            </span>
          ))}
        </div>
        <div className="hud-pips">
          {Array.from({ length: 10 }).map((_, i) => (
            <span key={i}>
              <IconWheat size={pip - 3} empty={i >= hud.hunger} />
            </span>
          ))}
        </div>
        <div className="hud-chips">
          <span className="wc-chip hud-chip hud-chip-day">Day {hud.day}</span>
          <span className={`wc-chip hud-chip ${night ? "hud-chip-night" : ""}`}>
            {night ? <IconMoon size={17} /> : <IconSun size={17} />}
            {`${hud.hour}`.padStart(2, "0")}:00
          </span>
          {hud.raining && (
            <span className="wc-chip hud-chip hud-chip-rain">
              <IconRain size={17} /> Rain
            </span>
          )}
          {hud.phase === "sunset" && (
            <span className="wc-chip hud-chip hud-chip-warm anim-hint">Night is coming…</span>
          )}
          {hud.treasureBearing !== null && (
            <span className="wc-chip hud-chip hud-chip-treasure">
              <span className="hud-needle" style={{ transform: `rotate(${-hud.treasureBearing}rad)` }}>
                <IconNeedle size={13} />
              </span>
              Treasure {hud.treasureDist !== null ? `${Math.round(hud.treasureDist)}m` : ""}
            </span>
          )}
        </div>
      </div>

      {/* top-center: daily word quest banner */}
      <div className="hud-quest-wrap">
        <div className={`wc-chip hud-quest ${questDone ? "is-done" : ""}`}>
          <span className="hud-quest-badge">
            {questDone ? <IconStar size={15} /> : <IconBook size={15} />}
          </span>
          <span>
            Word Adventure <span className="hud-quest-count">{wordsDone}/{wordsTotal}</span>
          </span>
          <span className="hud-quest-stars">
            {Array.from({ length: wordsTotal }).map((_, i) => (
              <span key={i} className={`hud-quest-star ${i < wordsDone ? "is-on" : ""}`}>
                <IconStar size={15} />
              </span>
            ))}
          </span>
          {questDone && <span className="hud-quest-done">DONE!</span>}
        </div>
        {jobAsk && (
          <span key={jobAsk} className="wc-chip hud-job">
            Your friend wants: <b>{jobAsk}</b>
          </span>
        )}
      </div>

      {/* top-right: words / craft / awards / pause */}
      <div className="hud-tr">
        <button
          onClick={onWords}
          className={`wc-btn hud-btn ${questDone ? "wc-btn-blue" : "wc-btn-green"} ${touch ? "" : "has-label"}`}
          aria-label="Daily words"
        >
          <span className={`inline-flex ${questDone ? "" : "hud-nudge"}`}>
            <IconBook size={22} />
          </span>
          {!touch && <span>{wordsDone}/{wordsTotal} words</span>}
        </button>
        <button onClick={onCraft} className="wc-btn wc-btn-soft hud-btn" aria-label="Crafting">
          <IconHammer size={24} />
        </button>
        <button onClick={onAwards} className="wc-btn wc-btn-soft hud-btn" aria-label="Awards">
          <IconTrophy size={24} />
          <span className="hud-badge">{awardsCount}</span>
        </button>
        <button onClick={onPause} className="wc-btn wc-btn-soft hud-btn" aria-label="Pause">
          <IconPause size={20} />
        </button>
      </div>

      <div className="hud-bottom">
        <div className="hud-above">
          {/* selected block name */}
          <span key={selId} className="wc-chip hud-name">
            {BLOCK_NAME[selId]} <small>×{hud.inv[selId] ?? 0}</small>
          </span>
          {/* extra pockets: finds that are not on the hotbar (flowers, cobble, ores) */}
          {hud.extra.length > 0 && (
            <div className="hud-pockets">
              {hud.extra.map((id) => (
                <button
                  key={id}
                  onClick={() => onHoldExtra(id)}
                  className={`hud-pocket ${hud.heldExtra === id ? "sel" : ""}`}
                  aria-label={`Hold ${BLOCK_NAME[id]}`}
                >
                  <img src={pocketIcon(id)} alt="" draggable={false} />
                  <Count n={hud.inv[id] ?? 0} />
                </button>
              ))}
            </div>
          )}
          {/* food tray — only shown once the player is holding something edible */}
          {foods.length > 0 && (
            <div className="hud-food">
              {foods.map((id) => (
                <button key={id} onClick={() => onEat(id)} className="hud-food-btn" aria-label={`Eat ${BLOCK_NAME[id]}`}>
                  <img src={foodIcons[id]} alt="" draggable={false} />
                  <Count n={hud.inv[id] ?? 0} />
                </button>
              ))}
            </div>
          )}
        </div>

        {/* hotbar with inventory counts */}
        <div className="hud-hotbar-scroll">
          <div className="hud-hotbar">
            {hotbar.map((id, i) => {
              const n = hud.inv[id] ?? 0;
              return (
                <button
                  key={`${id}-${i}`}
                  onClick={() => onSlot(i)}
                  className={`wc-slot hud-slot ${i === hud.slot && hud.heldExtra == null ? "sel" : ""} ${n === 0 ? "is-empty" : ""}`}
                  aria-label={BLOCK_NAME[id]}
                >
                  <img src={icons[i]} alt="" draggable={false} />
                  <Count n={n} />
                  {!touch && (
                    // keys 1-9 -> slots 0-8, 0 -> slot 9, - -> slot 10
                    <span className="hud-key">{i < 9 ? i + 1 : i === 9 ? 0 : "-"}</span>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}

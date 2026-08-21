import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Engine, type HudData, type DeathStats } from "./game/engine";
import { B, hotbarFor, BLOCK_NAME, type Recipe } from "./game/blocks";
import { getBlockIcon } from "./game/textures";
import { initAudio, setMuted as setAudioMuted, isMuted, sfx } from "./game/audio";
import {
  getTodaySet, getStats, saveStats, findNewAchievements, recordWord, recordSentence, addChestOpened,
  resetProgress, WORDS, type Achievement, type Stats, type Settings, type VocabWord, type TodaySet,
} from "./game/words";
import HUD from "./components/HUD";
import TouchControls from "./components/TouchControls";
import LearnPanel, { SayWordCard } from "./components/LearnPanel";
import OnboardHints from "./components/OnboardHints";
import {
  TitleScreen, PauseScreen, DeathScreen, HelpScreen, AwardsScreen, MyWordsScreen, CraftPanel, ParentDashboard,
  Toasts, PortraitOverlay, LimitOverlay, type ToastData,
} from "./components/Screens";
import { IconX, IconInstall } from "./components/icons";
import { isNative } from "./native/platform";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
}

const CHEST_LOOT: [number, number][] = [
  [B.PLANK, 8],
  [B.GLASS, 6],
  [B.BRICK, 6],
  [B.LEAVES, 10],
  [B.COBBLE, 8],
];

export default function App() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const engineRef = useRef<Engine | null>(null);

  const [screen, setScreen] = useState<"title" | "game">("title");
  const [hud, setHud] = useState<HudData | null>(null);
  const [paused, setPaused] = useState(false);
  const [showLearn, setShowLearn] = useState(false);
  const [showAwards, setShowAwards] = useState(false);
  const [showHelp, setShowHelp] = useState(false);
  const [showCraft, setShowCraft] = useState(false);
  const [showParents, setShowParents] = useState(false);
  const [showMyWords, setShowMyWords] = useState(false);
  const [showInstall, setShowInstall] = useState(false);
  const [dead, setDead] = useState<DeathStats | null>(null);
  const [toasts, setToasts] = useState<ToastData[]>([]);
  const [dmgKey, setDmgKey] = useState(0);
  const [muted, setMutedState] = useState(isMuted());
  const [stats, setStats] = useState<Stats>(() => getStats());
  const [today, setToday] = useState<TodaySet>(() => getTodaySet());
  const [discovery, setDiscovery] = useState<{ word: VocabWord; isNew: boolean } | null>(null);
  const [chest, setChest] = useState<{ key: string; x: number; y: number; z: number; word: VocabWord; isNew: boolean } | null>(null);
  const [limitHit, setLimitHit] = useState(false);
  const [portrait, setPortrait] = useState(false);
  const [hasSave, setHasSave] = useState(false);
  const [installEvt, setInstallEvt] = useState<BeforeInstallPromptEvent | null>(null);
  const [villagerMsg, setVillagerMsg] = useState<{ id: number; text: string } | null>(null);
  const [hintsDone, setHintsDone] = useState(() => {
    try {
      return localStorage.getItem("wc_hint_done") === "1";
    } catch {
      return true;
    }
  });

  useEffect(() => {
    if (!villagerMsg) return;
    const id = window.setTimeout(() => setVillagerMsg(null), 5200);
    return () => window.clearTimeout(id);
  }, [villagerMsg]);

  const toastId = useRef(1);
  const ctx = useRef({ screen, dead, showLearn, showAwards, showHelp, showCraft, showParents, showMyWords, showInstall, paused, limitHit, discovery, chest, today });
  ctx.current = { screen, dead, showLearn, showAwards, showHelp, showCraft, showParents, showMyWords, showInstall, paused, limitHit, discovery, chest, today };

  const addToast = useCallback((title: string, desc: string, kind: ToastData["kind"]) => {
    const id = toastId.current++;
    setToasts((t) => [...t.slice(-3), { id, title, desc, kind }]);
    window.setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 4200);
  }, []);

  const anchorsOf = (t: TodaySet): string[] => [
    ...new Set(t.words.filter((d) => !d.done && d.word.anchor).map((d) => d.word.anchor as string)),
  ];

  const refreshToday = useCallback(() => {
    const t = getTodaySet();
    setToday(t);
    engineRef.current?.setTodayAnchors(anchorsOf(t));
  }, []);

  // ---------- award granting ----------
  const grant = useCallback(
    (newly: Achievement[], s: Stats) => {
      const next = { ...s, unlocked: [...s.unlocked], claimed: [...s.claimed] };
      newly.forEach((a) => {
        next.unlocked.push(a.id);
        if (!next.claimed.includes(a.reward)) next.claimed.push(a.reward);
      });
      saveStats(next);
      setStats(next);
      const eng = engineRef.current;
      eng?.applyUnlocks(next.claimed);
      eng?.launchFireworks(2);
      sfx.fanfare();
      newly.forEach((a) => addToast(a.name, `Prize unlocked: ${a.rewardName}!`, "award"));
    },
    [addToast]
  );

  const handleWordSaid = useCallback(
    (word: string, ok: boolean, isNewToday: boolean, sparkle = false) => {
      const s1 = recordWord(word, ok, isNewToday);
      const newly = findNewAchievements(s1);
      if (newly.length) grant(newly, s1);
      else setStats(s1);
      refreshToday();
      if (ok && sparkle && engineRef.current) {
        const p = engineRef.current.worldPos();
        engineRef.current.sparkleAt(p.x, p.y + 1.6, p.z);
      }
    },
    [grant, refreshToday]
  );

  const handleSentenceSaid = useCallback(() => {
    const s1 = recordSentence();
    const newly = findNewAchievements(s1);
    if (newly.length) grant(newly, s1);
    else setStats(s1);
    refreshToday();
    engineRef.current?.launchFireworks(1);
  }, [grant, refreshToday]);

  // actions reachable from engine callbacks (always fresh via ref)
  const actions = useRef({
    openLearn: () => undefined as void,
    openPause: () => undefined as void,
    anchor: (_a: string) => undefined as void,
    chest: (_k: string, _x: number, _y: number, _z: number) => undefined as void,
  });
  actions.current.openLearn = () => {
    initAudio();
    sfx.click();
    setShowLearn(true);
  };
  actions.current.openPause = () => {
    sfx.click();
    setPaused(true);
  };
  actions.current.anchor = (anchor: string) => {
    const c = ctx.current;
    if (c.screen !== "game" || c.dead || c.discovery || c.chest || c.showLearn || c.showAwards || c.showHelp || c.showCraft || c.showParents || c.showMyWords || c.paused || c.limitHit) return;
    const cand = c.today.words.find((d) => !d.done && d.word.anchor === anchor);
    if (cand) {
      sfx.pop();
      setDiscovery({ word: cand.word, isNew: cand.isNew });
    }
  };
  actions.current.chest = (key: string, x: number, y: number, z: number) => {
    const c = ctx.current;
    if (c.screen !== "game" || c.dead || c.chest || c.showLearn || c.paused || c.limitHit) return;
    const un = c.today.words.filter((d) => !d.done);
    const pick = un.find((d) => !d.word.anchor) ?? un[0] ?? { word: WORDS[Math.floor(Math.random() * WORDS.length)], isNew: false, done: false };
    sfx.pop();
    setChest({ key, x, y, z, word: pick.word, isNew: pick.isNew });
  };

  // ---------- engine lifecycle ----------
  useEffect(() => {
    if (!canvasRef.current || engineRef.current) return;
    const eng = new Engine(canvasRef.current, {
      onHud: (h) => setHud(h),
      onToast: addToast,
      onDeath: (d) => setDead(d),
      onNewDay: (day) => {
        refreshToday();
        setStats(getStats());
        addToast(`Day ${day}`, "A new day dawns — 5 new words are ready!", "info");
      },
      onDamage: () => setDmgKey((k) => k + 1),
      onLock: (locked) => {
        const c = ctx.current;
        if (!locked && c.screen === "game" && !c.dead && !c.paused && !c.showLearn && !c.showAwards && !c.showHelp && !c.showCraft && !c.showParents && !c.showMyWords && !c.discovery && !c.chest && !c.limitHit) {
          setPaused(true);
        }
      },
      onEKey: () => {
        const c = ctx.current;
        if (c.screen === "game" && !c.dead && !c.showLearn) actions.current.openLearn();
      },
      onPauseKey: () => {
        const c = ctx.current;
        if (c.screen === "game" && !c.dead) actions.current.openPause();
      },
      onAnchor: (a) => actions.current.anchor(a),
      onChest: (k, x, y, z) => actions.current.chest(k, x, y, z),
      onLimitReached: () => setLimitHit(true),
      onSunset: () => addToast("The sun is setting", "Silly zombies wake up soon — build a cozy house!", "warn"),
      onVillager: () => {
        const t = ctx.current.today;
        const done = t.words.filter((d) => d.done).length;
        const total = t.words.length;
        const lines = [
          `Hi! You said ${done} of ${total} words today!`,
          "Say a word and I'll make fireworks!",
          "Glowing chests hide word treasure!",
          "Zombies are scared of the sun. Silly, right?",
          "Build me a house! I love blocks!",
          "Find a tree and tell me what it is!",
        ];
        const pick = lines[(done + Math.floor(Date.now() / 60000)) % lines.length];
        setVillagerMsg((m) => ({ id: (m?.id ?? 0) + 1, text: pick }));
      },
    });
    engineRef.current = eng;
    eng.init();
    const s = getStats();
    eng.applySettings(s.settings);
    eng.applyUnlocks(s.claimed);
    eng.setTodayAnchors(anchorsOf(getTodaySet()));
    setHasSave(eng.hasSave());

    const bip = (e: Event) => {
      e.preventDefault();
      setInstallEvt(e as BeforeInstallPromptEvent);
    };
    window.addEventListener("beforeinstallprompt", bip);
    const mq = window.matchMedia("(orientation: portrait)");
    const onOr = () => setPortrait(mq.matches);
    onOr();
    mq.addEventListener?.("change", onOr);
    return () => {
      window.removeEventListener("beforeinstallprompt", bip);
      mq.removeEventListener?.("change", onOr);
      eng.dispose();
      engineRef.current = null;
    };
  }, [addToast, refreshToday]);

  // pause engine while overlays are open
  const overlayOpen =
    paused || showLearn || showAwards || showHelp || showCraft || showParents || showMyWords || showInstall || limitHit || !!dead || !!discovery || !!chest;
  useEffect(() => {
    engineRef.current?.setPaused(screen === "game" && overlayOpen);
  }, [screen, overlayOpen]);

  // ---------- flow handlers ----------
  const handlePlay = () => {
    initAudio();
    sfx.click();
    const eng = engineRef.current;
    if (!eng) return;
    setDead(null);
    setPaused(false);
    setScreen("game");
    eng.beginPlay();
    refreshToday();
    setHasSave(true);
    if (ctx.current.today.words.filter((d) => d.isNew && d.done).length === 0) {
      addToast("Word Adventure", "Say 5 words today — find them in the world!", "info");
    }
  };

  const handleNewWorld = () => {
    initAudio();
    const eng = engineRef.current;
    if (!eng) return;
    eng.newWorld((Date.now() % 2147483000) + 7);
    setDead(null);
    setPaused(false);
    setScreen("game");
    eng.beginPlay();
    refreshToday();
    setHasSave(true);
    addToast("New World", "A brand-new land to explore!", "info");
  };

  const handleResume = () => {
    sfx.click();
    setPaused(false);
    engineRef.current?.requestLock();
  };

  const handleQuit = () => {
    sfx.click();
    setPaused(false);
    setDead(null);
    setScreen("title");
    setStats(getStats());
    refreshToday();
    engineRef.current?.backToTitle();
    setHasSave(engineRef.current?.hasSave() ?? false);
  };

  const handleRespawn = () => {
    sfx.click();
    setDead(null);
    engineRef.current?.respawn();
    engineRef.current?.requestLock();
  };

  const toggleMute = () => {
    initAudio();
    const m = !muted;
    setMutedState(m);
    setAudioMuted(m);
    if (!m) sfx.click();
  };

  const handleSettings = (s2: Settings) => {
    const st = getStats();
    st.settings = s2;
    saveStats(st);
    setStats(st);
    engineRef.current?.applySettings(s2);
  };

  const handleReset = () => {
    resetProgress();
    setStats(getStats());
    refreshToday();
    engineRef.current?.applyUnlocks([]);
    addToast("Progress reset", "A fresh start for a new word hunter!", "info");
  };

  const handleInstall = async () => {
    sfx.click();
    if (installEvt) {
      await installEvt.prompt();
      setInstallEvt(null);
    } else {
      setShowInstall(true);
    }
  };

  const handleCraft = (r: Recipe): boolean => {
    const eng = engineRef.current;
    if (!eng) return false;
    const ok = eng.craft(r.needs, r.gives);
    if (ok) addToast(`Made ${BLOCK_NAME[r.gives[0]]}!`, `+${r.gives[1]} ${BLOCK_NAME[r.gives[0]]}`, "info");
    else sfx.wordFail();
    return ok;
  };

  // ---------- derived ----------
  const hotbar = useMemo(() => hotbarFor(stats.claimed), [stats.claimed]);
  const icons = useMemo(() => hotbar.map((id) => getBlockIcon(id)), [hotbar]);
  const news = today.words.filter((d) => d.isNew);
  const wordsDone = news.filter((d) => d.done).length;
  const wordsTotal = news.length;
  const touch = engineRef.current?.isTouch ?? (typeof window !== "undefined" && ("ontouchstart" in window || navigator.maxTouchPoints > 0));
  const inGame = screen === "game";

  return (
    <div className="fixed inset-0 overflow-hidden bg-[#10131a]">
      <canvas ref={canvasRef} className="absolute inset-0 w-full h-full" style={{ zIndex: 0 }} />

      {inGame && (
        <>
          <HUD
            hud={hud}
            hotbar={hotbar}
            icons={icons}
            wordsDone={wordsDone}
            wordsTotal={wordsTotal}
            awardsCount={stats.unlocked.length}
            touch={touch}
            onSlot={(i) => {
              sfx.click();
              engineRef.current?.selectSlot(i);
            }}
            onWords={() => actions.current.openLearn()}
            onAwards={() => {
              sfx.click();
              setStats(getStats());
              setShowAwards(true);
            }}
            onCraft={() => {
              sfx.click();
              setShowCraft(true);
            }}
            onPause={() => actions.current.openPause()}
          />
          {touch && !overlayOpen && <TouchControls engine={engineRef.current} />}

          {/* villager friend speech bubble */}
          {villagerMsg && !overlayOpen && (
            <div key={villagerMsg.id} className="absolute left-1/2 -translate-x-1/2 bottom-40 pointer-events-none" style={{ zIndex: 26 }}>
              <div className="anim-bubble flex items-end gap-2">
                {/* blocky villager face */}
                <div className="w-12 h-12 shrink-0 border-2 border-black relative" style={{ background: "#d8a878" }}>
                  <span className="absolute left-1.5 top-3 w-2 h-2.5 bg-[#2b4a8a]" />
                  <span className="absolute right-1.5 top-3 w-2 h-2.5 bg-[#2b4a8a]" />
                  <span className="absolute left-1 top-1.5 right-1 h-1 bg-[#4a3320]" />
                  <span className="absolute left-1/2 -translate-x-1/2 top-5 w-2.5 h-4 bg-[#c9955f]" />
                </div>
                <div className="mc-panel speech-tail px-3.5 py-2.5 max-w-[240px]" style={{ background: "rgba(16,18,26,0.95)" }}>
                  <p className="font-display text-[13px] text-[#ffe9a8] pixel-shadow leading-snug">{villagerMsg.text}</p>
                </div>
              </div>
            </div>
          )}

          {/* first-play onboarding */}
          {touch && !hintsDone && !overlayOpen && (
            <OnboardHints
              onDone={() => {
                setHintsDone(true);
                try {
                  localStorage.setItem("wc_hint_done", "1");
                } catch {
                  /* noop */
                }
              }}
            />
          )}
        </>
      )}

      {/* damage + low-health vignettes */}
      {inGame && dmgKey > 0 && (
        <div
          key={dmgKey}
          className="anim-dmg absolute inset-0 pointer-events-none"
          style={{ zIndex: 30, background: "radial-gradient(ellipse at center, transparent 40%, rgba(210,0,0,0.6) 100%)" }}
        />
      )}
      {inGame && hud && hud.hearts <= 3 && hud.hearts > 0 && (
        <div
          className="absolute inset-0 pointer-events-none"
          style={{ zIndex: 29, background: "radial-gradient(ellipse at center, transparent 55%, rgba(210,0,0,0.35) 100%)" }}
        />
      )}

      <Toasts items={toasts} />

      {/* in-world word discovery */}
      {discovery && (
        <div className="absolute inset-0 flex items-end sm:items-center justify-center p-4 pb-28 sm:pb-4 pointer-events-none" style={{ zIndex: 55 }}>
          <div className="pointer-events-auto w-full max-w-md">
            <div className="text-center mb-2">
              <span className="mc-panel px-3 py-1.5 font-display text-sm text-[#6ee7ff] pixel-shadow anim-pop inline-block">
                {discovery.isNew ? "New Word Discovered!" : "You found a word!"}
              </span>
            </div>
            <SayWordCard
              word={discovery.word.w}
              emoji={discovery.word.emoji}
              tolerance={stats.settings.tolerance}
              onResult={(ok) => {
                if (ok) handleWordSaid(discovery.word.w, true, discovery.isNew, true);
                setDiscovery(null);
              }}
              onClose={() => {
                sfx.click();
                setDiscovery(null);
                if (!touch) engineRef.current?.requestLock();
              }}
            />
          </div>
        </div>
      )}

      {/* word chest challenge */}
      {chest && (
        <div className="absolute inset-0 flex items-center justify-center p-4" style={{ zIndex: 58, background: "rgba(6,8,16,0.6)" }}>
          <div className="w-full max-w-md">
            <div className="text-center mb-2">
              <span className="mc-panel px-3 py-1.5 font-display text-sm text-[#ffd83d] pixel-shadow anim-pop inline-block" style={{ borderColor: "#ffd83d" }}>
                Word Chest! Say the word to open it
              </span>
            </div>
            <SayWordCard
              word={chest.word.w}
              emoji={chest.word.emoji}
              tolerance={stats.settings.tolerance}
              title="What is this?"
              onResult={(ok) => {
                if (ok) {
                  handleWordSaid(chest.word.w, true, chest.isNew, false);
                  engineRef.current?.openChestNow(chest.key, chest.x, chest.y, chest.z);
                  const s1 = addChestOpened();
                  const newly = findNewAchievements(s1);
                  if (newly.length) grant(newly, s1);
                  else setStats(s1);
                  const loot = CHEST_LOOT[Math.floor(Math.random() * CHEST_LOOT.length)];
                  engineRef.current?.craft([], loot);
                  addToast("Chest treasure!", `You found ${loot[1]} ${BLOCK_NAME[loot[0]]}!`, "award");
                }
                setChest(null);
                if (!touch) engineRef.current?.requestLock();
              }}
              onClose={() => {
                sfx.click();
                setChest(null);
                if (!touch) engineRef.current?.requestLock();
              }}
            />
          </div>
        </div>
      )}

      {screen === "title" && (
        <TitleScreen
          hasSave={hasSave}
          stats={stats}
          wordsDone={wordsDone}
          wordsTotal={wordsTotal}
          muted={muted}
          canInstall={!!installEvt && !isNative()}
          onPlay={handlePlay}
          onNewWorld={handleNewWorld}
          onWords={() => actions.current.openLearn()}
          onAwards={() => {
            sfx.click();
            setStats(getStats());
            setShowAwards(true);
          }}
          onHelp={() => {
            sfx.click();
            setShowHelp(true);
          }}
          onParents={() => {
            sfx.click();
            setStats(getStats());
            setShowParents(true);
          }}
          onInstall={handleInstall}
          onToggleMute={toggleMute}
        />
      )}

      {inGame && paused && !showLearn && !showAwards && !showHelp && !showCraft && !showParents && !showMyWords && !dead && (
        <PauseScreen
          onResume={handleResume}
          onWords={() => actions.current.openLearn()}
          onAwards={() => {
            sfx.click();
            setStats(getStats());
            setShowAwards(true);
          }}
          onCraft={() => {
            sfx.click();
            setShowCraft(true);
          }}
          onHelp={() => {
            sfx.click();
            setShowHelp(true);
          }}
          onQuit={handleQuit}
          muted={muted}
          onToggleMute={toggleMute}
        />
      )}

      {dead && <DeathScreen stats={dead} onRespawn={handleRespawn} onQuit={handleQuit} />}

      {showLearn && (
        <LearnPanel
          engine={engineRef.current}
          tolerance={stats.settings.tolerance}
          onClose={() => {
            sfx.click();
            setShowLearn(false);
            refreshToday();
            setStats(getStats());
            if (screen === "game" && !touch) engineRef.current?.requestLock();
          }}
          onProgress={() => undefined}
          onAwardsUnlocked={() => undefined}
          onWordSaid={(w, ok, isNew) => handleWordSaid(w, ok, isNew, true)}
          onSentenceSaid={handleSentenceSaid}
        />
      )}

      {showAwards && (
        <AwardsScreen
          stats={stats}
          onClose={() => {
            sfx.click();
            setShowAwards(false);
            if (screen === "game" && !touch) engineRef.current?.requestLock();
          }}
        />
      )}

      {showMyWords && (
        <MyWordsScreen
          stats={stats}
          tolerance={stats.settings.tolerance}
          onClose={() => {
            sfx.click();
            setShowMyWords(false);
            setStats(getStats());
          }}
          onRecord={(w, ok) => handleWordSaid(w, ok, false, false)}
        />
      )}

      {showCraft && hud && (
        <CraftPanel
          inv={hud.inv}
          onClose={() => {
            sfx.click();
            setShowCraft(false);
            if (screen === "game" && !touch) engineRef.current?.requestLock();
          }}
          onCraft={handleCraft}
        />
      )}

      {showHelp && <HelpScreen touch={touch} onClose={() => { sfx.click(); setShowHelp(false); if (screen === "game" && !touch) engineRef.current?.requestLock(); }} />}

      {showParents && (
        <ParentDashboard
          stats={stats}
          muted={muted}
          onToggleMute={toggleMute}
          onClose={() => {
            sfx.click();
            setShowParents(false);
          }}
          onChange={handleSettings}
          onReset={handleReset}
        />
      )}

      {limitHit && <LimitOverlay onClose={() => setLimitHit(false)} />}
      {portrait && touch && <PortraitOverlay />}

      {showInstall && (
        <div className="absolute inset-0 flex items-center justify-center p-4" style={{ zIndex: 90, background: "rgba(6,8,16,0.78)" }}>
          <div className="mc-panel w-full max-w-md p-6 anim-pop relative">
            <button onClick={() => setShowInstall(false)} className="absolute top-2.5 right-2.5 mc-btn px-2.5 py-2" aria-label="Close">
              <IconX size={15} />
            </button>
            <h2 className="font-display text-2xl text-[#ffd83d] pixel-shadow flex items-center gap-2">
              <IconInstall size={24} /> Install on this iPad
            </h2>
            <ol className="mt-4 space-y-3 text-sm font-bold text-white/85 list-decimal list-inside">
              <li>Open Wordcraft in <b className="text-[#6ee7ff]">Safari</b>.</li>
              <li>Tap the <b className="text-[#6ee7ff]">Share</b> button (square with an up arrow).</li>
              <li>Tap <b className="text-[#6ee7ff]">“Add to Home Screen”</b>.</li>
              <li>Tap <b className="text-[#6ee7ff]">Add</b> — it now opens full-screen like an app!</li>
            </ol>
            <p className="mt-3 text-xs font-bold text-white/55">After the first visit it even works offline.</p>
            <button className="mc-btn mc-btn-green w-full py-3 mt-4" onClick={() => { sfx.click(); setShowInstall(false); }}>
              Got it!
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

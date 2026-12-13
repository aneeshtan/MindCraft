import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Engine, type HudData, type DeathStats, type FriendInfo } from "./game/engine";
import { B, hotbarFor, BLOCK_NAME, FOOD_ITEMS, type Recipe, type Trade } from "./game/blocks";
import { getBlockIcon } from "./game/textures";
import { initAudio, setMuted as setAudioMuted, isMuted, sfx, speak, music } from "./game/audio";
import {
  getTodaySet, getStats, saveStats, findNewAchievements, recordWord, recordSentence, addChestOpened,
  addWoolSheared, addMinigameWin, markHorseTamed, addGift, difficultyFor, resetProgress, WORDS, type Achievement, type Stats,
  type Settings, type VocabWord, type TodaySet,
} from "./game/words";
import { activeJob, completeJob, type FriendJob } from "./game/jobs";
import HUD from "./components/HUD";
import TouchControls from "./components/TouchControls";
import LearnPanel, { SayWordCard } from "./components/LearnPanel";
import { CountingGame, ColorSortGame, AdditionGame } from "./components/Minigames";
import OnboardHints from "./components/OnboardHints";
import { MultiplayerScreen, FriendsBar } from "./components/Multiplayer";
import {
  NetClient, configuredServerUrl, defaultServerUrl, loadServerUrl, saveServerUrl, serverCandidates,
  normalizeServerUrl, type NetStatus, type RoomCard,
} from "./net/client";
import { loadIdentity, rerollIdentity, type Identity } from "./net/names";
import {
  TitleScreen, PauseScreen, DeathScreen, HelpScreen, AwardsScreen, MyWordsScreen, CraftPanel, TradePanel,
  ParentDashboard, Toasts, PortraitOverlay, LimitOverlay, type ToastData,
  Sheet, Veil,
} from "./components/Screens";
import { IconChest, IconGamepad, IconInstall, IconStar } from "./components/icons";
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

  // The music follows where the child is: a cosy theme on the menu, a bright
  // one by day, a dreamy one at night, a soft one in the rain.
  const musicMood =
    screen === "title" ? "title" : hud?.raining ? "rain" : (hud?.night ?? 0) > 0.5 ? "night" : "day";
  useEffect(() => {
    music.setMood(musicMood);
  }, [musicMood]);
  const [paused, setPaused] = useState(false);
  const [showLearn, setShowLearn] = useState(false);
  const [showAwards, setShowAwards] = useState(false);
  const [showHelp, setShowHelp] = useState(false);
  const [showCraft, setShowCraft] = useState(false);
  const [showTrade, setShowTrade] = useState(false);
  const [showParents, setShowParents] = useState(false);
  const [showMyWords, setShowMyWords] = useState(false);
  const [showGamesPicker, setShowGamesPicker] = useState(false);
  const [activeGame, setActiveGame] = useState<"counting" | "colors" | "addition" | null>(null);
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
  const [traderMsg, setTraderMsg] = useState<{ id: number; text: string } | null>(null);
  const [job, setJob] = useState<FriendJob | null>(() => activeJob(getTodaySet().words.map((d) => d.word.w)));

  // ---------- multiplayer ----------
  const netRef = useRef<NetClient | null>(null);
  if (!netRef.current) netRef.current = new NetClient();
  const [identity, setIdentity] = useState<Identity>(() => loadIdentity());
  const [showNet, setShowNet] = useState(false);
  const [netStatus, setNetStatus] = useState<NetStatus>("offline");
  const [netDetail, setNetDetail] = useState("");
  const [rooms, setRooms] = useState<RoomCard[]>([]);
  const [roomCode, setRoomCode] = useState<string | null>(null);
  const [roomFriends, setRoomFriends] = useState<FriendInfo[]>([]);
  const [serverUrl, setServerUrl] = useState(() => loadServerUrl() || configuredServerUrl() || defaultServerUrl());
  // true only while opening *our own* saved world, which is the one case where
  // the incoming room is already the world on screen
  const hostingRef = useRef(false);
  // the room currently on screen is this device's own world, so it can simply
  // be re-opened if the server ever forgets it
  const ownWorldRef = useRef(false);
  const roomRef = useRef<string | null>(null);
  roomRef.current = roomCode;
  const [hintsDone, setHintsDone] = useState(() => {
    try {
      return localStorage.getItem("wc_hint_done") === "1";
    } catch {
      return true;
    }
  });

  useEffect(() => {
    if (!traderMsg) return;
    const id = window.setTimeout(() => setTraderMsg(null), 5200);
    return () => window.clearTimeout(id);
  }, [traderMsg]);

  const toastId = useRef(1);
  const ctx = useRef({ screen, dead, showLearn, showAwards, showHelp, showCraft, showTrade, showParents, showMyWords, showInstall, paused, limitHit, discovery, chest, today });
  ctx.current = { screen, dead, showLearn, showAwards, showHelp, showCraft, showTrade, showParents, showMyWords, showInstall, paused, limitHit, discovery, chest, today };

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
    const next = activeJob(t.words.map((d) => d.word.w));
    setJob(next);
    engineRef.current?.setJobWant(next?.wantIds ?? []);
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
      sfx.award();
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
      if (ok && engineRef.current) {
        const p = engineRef.current.worldPos();
        if (sparkle) engineRef.current.sparkleAt(p.x, p.y + 1.6, p.z);
        // friends in the world get the fireworks too — saying words is the loud,
        // shared part of the game, not a private worksheet
        netRef.current?.sendCheer(word, p.x, p.y, p.z);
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
    sayLook: () => undefined as void,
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
    if (c.screen !== "game" || c.dead || c.discovery || c.chest || c.showLearn || c.showAwards || c.showHelp || c.showCraft || c.showTrade || c.showParents || c.showMyWords || c.paused || c.limitHit) return;
    const cand = c.today.words.find((d) => !d.done && d.word.anchor === anchor);
    if (cand) {
      // Name it and keep playing; the child taps "Say it" under the crosshair
      // (or opens the book) when they want to practise.
      sfx.pop();
      addToast(cand.isNew ? "New word nearby!" : "You found a word!", `Look — ${cand.word.w}!`, "info");
      speak(cand.word.w);
    }
  };
  /** Open the say-it card for the word in the crosshair, if it is one of today's. */
  actions.current.sayLook = () => {
    const c = ctx.current;
    if (c.screen !== "game" || c.dead || c.discovery || c.chest || c.showLearn || c.paused || c.limitHit) return;
    const look = engineRef.current?.peekLook();
    if (!look) return;
    const cand = c.today.words.find((d) => !d.done && d.word.w === look.word);
    if (!cand) return;
    sfx.pop();
    setDiscovery({ word: cand.word, isNew: cand.isNew });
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
        if (!locked && c.screen === "game" && !c.dead && !c.paused && !c.showLearn && !c.showAwards && !c.showHelp && !c.showCraft && !c.showTrade && !c.showParents && !c.showMyWords && !c.discovery && !c.chest && !c.limitHit) {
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
      onFarmGift: (kind) => {
        if (kind !== "wool") return;
        const s1 = addWoolSheared();
        const newly = findNewAchievements(s1);
        if (newly.length) grant(newly, s1);
        else setStats(s1);
      },
      onTrade: () => setShowTrade(true),
      onHorseTamed: () => {
        const s1 = markHorseTamed();
        const newly = findNewAchievements(s1);
        if (newly.length) grant(newly, s1);
        else setStats(s1);
      },
      onLocalBlock: (x, y, z, id) => netRef.current?.sendBlock(x, y, z, id),
      onLocalChest: (x, y, z) => netRef.current?.sendChest(x, y, z),
      onPose: (x, y, z, yaw, moving, dt) => netRef.current?.sendPose(x, y, z, yaw, moving, dt),
      onFirstPickup: (word, name) => {
        addToast(name, `That's ${/^[aeiou]/i.test(word) ? "an" : "a"} ${word}!`, "info");
        speak(word);
      },
      onSayLook: () => actions.current.sayLook(),
      onGift: (word) => {
        const t = ctx.current.today;
        const want = activeJob(t.words.map((d) => d.word.w));
        if (want) completeJob(want.id);
        const s1 = addGift();
        const newly = findNewAchievements(s1);
        if (newly.length) grant(newly, s1);
        else setStats(s1);
        // a gift that is one of today's words earns its star — learnt by using it
        const cand = t.words.find((d) => !d.done && d.word.w === word);
        if (cand) handleWordSaid(word, true, cand.isNew, true);
        const thanks = want?.thanks ?? "Thank you!";
        setTraderMsg((m) => ({ id: (m?.id ?? 0) + 1, text: thanks }));
        speak(thanks);
        refreshToday();
      },
      onTrader: () => {
        const t = ctx.current.today;
        const want = activeJob(t.words.map((d) => d.word.w));
        if (want) {
          setTraderMsg((m) => ({ id: (m?.id ?? 0) + 1, text: want.ask }));
          speak(want.ask);
          return;
        }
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
        setTraderMsg((m) => ({ id: (m?.id ?? 0) + 1, text: pick }));
        speak(pick);
      },
    });
    engineRef.current = eng;
    eng.init();
    const s = getStats();
    eng.applySettings(s.settings);
    eng.applyUnlocks(s.claimed);
    const startToday = getTodaySet();
    eng.setTodayAnchors(anchorsOf(startToday));
    const startJob = activeJob(startToday.words.map((d) => d.word.w));
    setJob(startJob);
    eng.setJobWant(startJob?.wantIds ?? []);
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

  // ---------- multiplayer wiring ----------
  useEffect(() => {
    const net = netRef.current;
    if (!net) return;
    net.handlers = {
      onStatus: (st, detail) => {
        setNetStatus(st);
        setNetDetail(detail ?? "");
        // show the address that actually answered, not the one we hoped for
        if (st === "online" && netRef.current?.url) setServerUrl(netRef.current.url);
      },
      onRooms: (r) => setRooms(r),
      onRejoinFailed: (why) => {
        const eng = engineRef.current;
        const net = netRef.current;
        if (ownWorldRef.current && eng && net) {
          // Our own world is still on this device — put it back up, new code.
          hostingRef.current = true;
          setRoomCode(null);
          const w = eng.netExportWorld();
          net.hostWorld({ seed: w.seed, day: w.day, dayFrac: w.dayFrac, edits: w.edits, opened: w.opened });
          addToast("Your world is back", "The server restarted, so here is a fresh code.", "info");
          return;
        }
        leaveRoomInternal();
        setNetDetail(why);
        setShowNet(true);
        addToast("That world closed", "Pick another world to play in.", "warn");
      },
      onRejected: (why) => {
        hostingRef.current = false;
        setNetDetail(why);
        setShowNet(true);
        sfx.wordFail();
      },
      onJoined: (info) => {
        const eng = engineRef.current;
        if (!eng) return;
        const ownWorld = hostingRef.current;
        hostingRef.current = false;
        if (roomRef.current !== info.code) ownWorldRef.current = ownWorld;
        if (roomRef.current === info.code && ctx.current.screen === "game") {
          // reconnected into the room we were already in
          eng.netResync(info.edits, info.opened, info.day, info.dayFrac);
        } else if (!ownWorld) {
          eng.netClearPeers();
          eng.netLoadWorld(info.seed, info.edits, info.opened, info.day, info.dayFrac, true);
        }
        info.players.forEach((pl) => eng.netAddPeer(pl));
        setRoomCode(info.code);
        setRoomFriends(eng.friendList());
        setShowNet(false);
        if (ctx.current.screen !== "game") {
          setDead(null);
          setPaused(false);
          setScreen("game");
          eng.beginPlay();
          refreshToday();
          setHasSave(eng.hasSave());
        }
        addToast(
          ownWorld ? `Your world is open — ${info.code}` : `You joined ${info.hostName || "a friend"}'s world`,
          ownWorld ? "Tell your friend the code and they can hop in!" : "Look for the name tags — that's them!",
          "award"
        );
        sfx.fanfare();
      },
      onPeerAdd: (pl) => {
        engineRef.current?.netAddPeer(pl);
        addToast(`${pl.name} joined!`, "Wave hello and build something together.", "award");
        sfx.fanfare();
      },
      onPeerGone: (id, name) => {
        engineRef.current?.netRemovePeer(id);
        setRoomFriends((f) => f.filter((x) => x.id !== id));
        addToast(`${name} left`, "They can come back any time.", "info");
      },
      onPoses: (rows) => engineRef.current?.netApplyPoses(rows),
      onBlock: (x, y, z, id) => engineRef.current?.netApplyBlock(x, y, z, id),
      onChest: (x, y, z, name) => {
        engineRef.current?.netApplyChest(x, y, z);
        addToast(`${name} opened a word chest!`, "Treasure for the whole world!", "award");
      },
      onCheer: (word, x, y, z, name) => {
        engineRef.current?.netCheerAt(x, y, z);
        addToast(`${name} said “${word}”!`, "Fireworks for them!", "award");
      },
      onTime: (day, dayFrac) => engineRef.current?.setTime(day, dayFrac),
      onHostChange: (_id, name) => addToast("World keeper", `${name} looks after this world now.`, "info"),
    };
    net.setIdentity(identity.name, identity.color);
    return () => {
      net.handlers = {};
    };
  }, [addToast, refreshToday, identity]);

  // hang up for good when the app goes away
  useEffect(() => () => netRef.current?.disconnect(), []);

  // friend compass: cheap poll, so 10Hz position updates never re-render React
  useEffect(() => {
    if (!roomCode || screen !== "game") return;
    const id = window.setInterval(() => setRoomFriends(engineRef.current?.friendList() ?? []), 400);
    return () => window.clearInterval(id);
  }, [roomCode, screen]);

  // the host owns the clock so nobody's night falls at a different time
  useEffect(() => {
    if (!roomCode) return;
    const id = window.setInterval(() => {
      const eng = engineRef.current;
      if (!eng) return;
      const t = eng.timeInfo();
      netRef.current?.sendTime(t.day, t.dayFrac);
    }, 12000);
    return () => window.clearInterval(id);
  }, [roomCode]);

  const openMultiplayer = () => {
    initAudio();
    sfx.click();
    setShowNet(true);
    const net = netRef.current;
    if (!net) return;
    if (net.status === "online") net.refreshRooms();
    else net.connectAuto(serverCandidates());
  };

  const handleNetConnect = (url: string) => {
    const clean = url.trim();
    setNetDetail("");
    if (!clean) {
      // blank means "forget my address and go back to the usual server"
      saveServerUrl("");
      setServerUrl(configuredServerUrl() || defaultServerUrl());
      netRef.current?.connectAuto(serverCandidates());
      return;
    }
    saveServerUrl(clean);
    setServerUrl(normalizeServerUrl(clean));
    netRef.current?.connect(clean);
  };

  const leaveRoomInternal = () => {
    ownWorldRef.current = false;
    netRef.current?.leaveRoom();
    engineRef.current?.netLeaveWorld();
    setRoomCode(null);
    setRoomFriends([]);
  };

  const handleHostWorld = () => {
    const eng = engineRef.current;
    const net = netRef.current;
    if (!eng || !net) return;
    // sharing our own world means being in it first
    if (roomRef.current) leaveRoomInternal();
    hostingRef.current = true;
    const w = eng.netExportWorld();
    net.hostWorld({ seed: w.seed, day: w.day, dayFrac: w.dayFrac, edits: w.edits, opened: w.opened });
  };

  const handleJoinRoom = (code: string) => {
    setNetDetail("");
    netRef.current?.joinRoom(code);
  };

  const handleLeaveRoom = () => {
    sfx.click();
    leaveRoomInternal();
    netRef.current?.refreshRooms();
    addToast("Back in your own world", "Everything you built here is still here.", "info");
  };

  const handleWarp = (id: number) => {
    if (!engineRef.current?.warpToFriend(id)) {
      addToast("No room to land", "Ask your friend to step somewhere open!", "info");
    }
  };

  // pause engine while overlays are open
  const overlayOpen =
    paused || showLearn || showAwards || showHelp || showCraft || showTrade || showParents || showMyWords ||
    showInstall || showNet || limitHit || !!dead || !!discovery || !!chest || showGamesPicker || !!activeGame;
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
    if (roomRef.current) leaveRoomInternal();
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
    // Refill first, then clear the death screen: the other order let the HUD
    // paint one frame of the empty heart row the player just died on.
    engineRef.current?.respawn();
    setDead(null);
    engineRef.current?.requestLock();
  };

  const toggleMute = () => {
    initAudio();
    const m = !muted;
    setMutedState(m);
    setAudioMuted(m);
    if (!m) sfx.click();
  };

  // Changing the look reloads the page. A world being played is saved first,
  // through the same path "Save & Menu" uses, so nothing built is lost.
  const saveBeforeThemeSwitch = () => {
    if (screen === "game") engineRef.current?.saveGame();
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

  const handleTrade = (t: Trade): boolean => {
    const eng = engineRef.current;
    if (!eng) return false;
    const ok = eng.craft([t.give], t.get);
    if (ok) addToast(`Traded!`, `+${t.get[1]} ${BLOCK_NAME[t.get[0]]}`, "info");
    else sfx.wordFail();
    return ok;
  };

  // ---------- derived ----------
  const hotbar = useMemo(() => hotbarFor(stats.claimed), [stats.claimed]);
  const icons = useMemo(() => hotbar.map((id) => getBlockIcon(id)), [hotbar]);
  const foodIcons = useMemo(
    () => Object.fromEntries(FOOD_ITEMS.map((id) => [id, getBlockIcon(id)])),
    []
  );
  const news = today.words.filter((d) => d.isNew);
  const wordsDone = news.filter((d) => d.done).length;
  const wordsTotal = news.length;
  const touch = engineRef.current?.isTouch ?? (typeof window !== "undefined" && ("ontouchstart" in window || navigator.maxTouchPoints > 0));
  const inGame = screen === "game";

  return (
    <div className="fixed inset-0 overflow-hidden" style={{ background: "var(--cc-boot)" }}>
      <canvas ref={canvasRef} className="absolute inset-0 w-full h-full" style={{ zIndex: 0 }} />

      {inGame && (
        <>
          <HUD
            hud={hud}
            hotbar={hotbar}
            icons={icons}
            foodIcons={foodIcons}
            pocketIcon={getBlockIcon}
            todayWords={today.words.filter((d) => !d.done).map((d) => d.word.w)}
            jobAsk={job?.word ?? null}
            onHoldExtra={(id) => {
              sfx.click();
              engineRef.current?.holdExtra(id);
            }}
            onSayLook={() => actions.current.sayLook()}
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
            onEat={(id) => {
              const ok = engineRef.current?.eat(id);
              if (ok) sfx.click();
            }}
          />
          {touch && !overlayOpen && <TouchControls engine={engineRef.current} />}
          {roomCode && !overlayOpen && <FriendsBar friends={roomFriends} code={roomCode} onWarp={handleWarp} />}

          {/* trader friend speech bubble */}
          {traderMsg && !overlayOpen && (
            <div key={traderMsg.id} className="absolute left-1/2 -translate-x-1/2 bottom-40 pointer-events-none" style={{ zIndex: 26 }}>
              <div className="anim-bubble flex items-end gap-2">
                {/* a round, friendly trader face */}
                <div className="wc-trader-face w-14 h-14 shrink-0 rounded-full relative border-[3px] border-white" aria-hidden="true">
                  <span className="wc-trader-hat absolute left-0 right-0 -top-1 h-5 rounded-t-full" />
                  <span className="absolute left-[13px] top-[24px] w-2 h-2.5 rounded-full bg-cc-ink" />
                  <span className="absolute right-[13px] top-[24px] w-2 h-2.5 rounded-full bg-cc-ink" />
                  <span className="absolute left-[7px] top-[32px] w-2.5 h-1.5 rounded-full bg-cc-pink-deep opacity-50" />
                  <span className="absolute right-[7px] top-[32px] w-2.5 h-1.5 rounded-full bg-cc-pink-deep opacity-50" />
                  <span className="absolute left-1/2 -translate-x-1/2 top-[33px] w-3.5 h-2 rounded-b-full border-b-[3px] border-cc-ink" />
                </div>
                <div className="wc-bubble px-4 py-2.5 max-w-[260px] mb-3">
                  <p className="text-base text-cc-ink leading-snug">{traderMsg.text}</p>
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
          className="anim-dmg wc-ouch absolute inset-0 pointer-events-none"
          style={{ zIndex: 30 }}
        />
      )}
      {inGame && hud && hud.hearts <= 3 && hud.hearts > 0 && (
        <div
          className="wc-low absolute inset-0 pointer-events-none"
          style={{ zIndex: 29 }}
        />
      )}

      <Toasts items={toasts} />

      {/* in-world word discovery */}
      {discovery && (
        <div className="absolute inset-0 flex items-end sm:items-center justify-center p-4 pb-28 sm:pb-4 pointer-events-none" style={{ zIndex: 55 }}>
          <div className="pointer-events-auto w-full max-w-md">
            <div className="text-center mb-2">
              <span className="wc-chip px-4 py-1.5 font-display text-base text-cc-blue-ink anim-pop" style={{ fontWeight: 400 }}>
                <IconStar size={17} className="text-cc-sun" />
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
        <Veil z={58}>
          <div className="w-full max-w-md">
            <div className="text-center mb-2">
              <span className="wc-chip wc-chip-chest px-4 py-1.5 font-display text-base text-cc-sun-ink anim-pop" style={{ fontWeight: 400 }}>
                <IconChest size={18} />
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
                  const loot: [number, number] = chest.word.craftBlock !== undefined
                    ? [chest.word.craftBlock, chest.word.craftCount ?? 3]
                    : CHEST_LOOT[Math.floor(Math.random() * CHEST_LOOT.length)];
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
        </Veil>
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
          onMultiplayer={openMultiplayer}
          onWords={() => actions.current.openLearn()}
          onAwards={() => {
            sfx.click();
            setStats(getStats());
            setShowAwards(true);
          }}
          onGames={() => {
            sfx.click();
            setShowGamesPicker(true);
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
          onBeforeThemeSwitch={saveBeforeThemeSwitch}
          onCollection={() => {
            sfx.click();
            setStats(getStats());
            setShowMyWords(true);
          }}
        />
      )}

      {inGame && paused && !showLearn && !showAwards && !showHelp && !showCraft && !showTrade && !showParents && !showMyWords &&
        !showGamesPicker && !activeGame && !dead && (
        <PauseScreen
          roomCode={roomCode}
          friends={roomFriends.length}
          onLeaveRoom={handleLeaveRoom}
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
          onGames={() => {
            sfx.click();
            setShowGamesPicker(true);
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
          tolerance={stats.settings.tolerance}
          profile={stats.profile}
          onClose={() => {
            sfx.click();
            setShowCraft(false);
            if (screen === "game" && !touch) engineRef.current?.requestLock();
          }}
          onCraft={handleCraft}
          onWordCraft={(w) => {
            if (w.craftBlock === undefined) return;
            handleWordSaid(w.w, true, false, false);
            const ok = engineRef.current?.craft([], [w.craftBlock, w.craftCount ?? 1]);
            if (ok) addToast(`Made ${BLOCK_NAME[w.craftBlock]}!`, `+${w.craftCount ?? 1} ${BLOCK_NAME[w.craftBlock]}`, "info");
          }}
        />
      )}

      {showTrade && hud && (
        <TradePanel
          inv={hud.inv}
          onClose={() => {
            sfx.click();
            setShowTrade(false);
            if (screen === "game" && !touch) engineRef.current?.requestLock();
          }}
          onTrade={handleTrade}
        />
      )}

      {showGamesPicker && (
        <Sheet
          width="max-w-md short:max-w-2xl"
          tone="mint"
          icon={<IconGamepad size={24} />}
          title="Play &amp; Learn"
          sub="Pick a game!"
          onClose={() => setShowGamesPicker(false)}
        >
          <div className="flex flex-col short:flex-row gap-3">
            {([
              ["counting", "🐑", "Counting Meadow", "Count the fluffy friends", "wc-btn-green"],
              ["colors", "🎨", "Color Sort", "Match every color", "wc-btn-blue"],
              ["addition", "➕", "Addition Adventure", "Add them all up", "wc-btn-pink"],
            ] as const).map(([id, emoji, name, hint, tone]) => (
              <button
                key={id}
                className={`wc-btn wc-game-btn ${tone} short:flex-1 short:flex-col min-h-[76px] px-4 text-xl short:text-base`}
                style={{ justifyContent: "flex-start", gap: "0.85rem" }}
                onClick={() => {
                  sfx.click();
                  setShowGamesPicker(false);
                  setActiveGame(id);
                }}
              >
                <span className="text-4xl leading-none" style={{ textShadow: "none" }}>{emoji}</span>
                <span className="flex flex-col items-start short:items-center text-left short:text-center leading-tight">
                  {name}
                  <span className="font-sans font-extrabold text-sm opacity-95">{hint}</span>
                </span>
              </button>
            ))}
          </div>
        </Sheet>
      )}

      {activeGame === "counting" && (
        <CountingGame
          maxLevel={difficultyFor(stats)}
          onWordPracticed={(w, ok) => handleWordSaid(w, ok, false, false)}
          onComplete={(won) => {
            if (!won) return;
            const s1 = addMinigameWin();
            const newly = findNewAchievements(s1);
            if (newly.length) grant(newly, s1);
            else setStats(s1);
          }}
          onClose={() => {
            setActiveGame(null);
            if (screen === "game" && !touch) engineRef.current?.requestLock();
          }}
        />
      )}

      {activeGame === "colors" && (
        <ColorSortGame
          maxLevel={difficultyFor(stats)}
          onWordPracticed={(w, ok) => handleWordSaid(w, ok, false, false)}
          onComplete={(won) => {
            if (!won) return;
            const s1 = addMinigameWin();
            const newly = findNewAchievements(s1);
            if (newly.length) grant(newly, s1);
            else setStats(s1);
          }}
          onClose={() => {
            setActiveGame(null);
            if (screen === "game" && !touch) engineRef.current?.requestLock();
          }}
        />
      )}

      {activeGame === "addition" && (
        <AdditionGame
          maxLevel={difficultyFor(stats)}
          onWordPracticed={(w, ok) => handleWordSaid(w, ok, false, false)}
          onComplete={(won) => {
            if (!won) return;
            const s1 = addMinigameWin();
            const newly = findNewAchievements(s1);
            if (newly.length) grant(newly, s1);
            else setStats(s1);
          }}
          onClose={() => {
            setActiveGame(null);
            if (screen === "game" && !touch) engineRef.current?.requestLock();
          }}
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
          onBeforeThemeSwitch={saveBeforeThemeSwitch}
        />
      )}

      {showNet && (
        <MultiplayerScreen
          identity={identity}
          status={netStatus}
          detail={netDetail}
          rooms={rooms}
          serverUrl={serverUrl}
          usualServer={configuredServerUrl()}
          customServer={!!loadServerUrl()}
          currentCode={roomCode}
          onReroll={() => setIdentity((cur) => rerollIdentity(cur))}
          onConnect={handleNetConnect}
          onRefresh={() => netRef.current?.refreshRooms()}
          onHost={handleHostWorld}
          onJoin={handleJoinRoom}
          onClose={() => {
            sfx.click();
            setShowNet(false);
            if (screen === "game" && !touch) engineRef.current?.requestLock();
          }}
        />
      )}

      {limitHit && <LimitOverlay onUnlocked={() => setLimitHit(false)} />}
      {portrait && touch && <PortraitOverlay />}

      {showInstall && (
        <Sheet z={90} width="max-w-md" tone="blue" icon={<IconInstall size={24} />} title="Install on this iPad" onClose={() => setShowInstall(false)}>
          <ol className="flex flex-col gap-2">
            {[
              <>Open Wordcraft in <b className="text-cc-blue-ink">Safari</b>.</>,
              <>Tap the <b className="text-cc-blue-ink">Share</b> button (square with an up arrow).</>,
              <>Tap <b className="text-cc-blue-ink">“Add to Home Screen”</b>.</>,
              <>Tap <b className="text-cc-blue-ink">Add</b> — it now opens full-screen like an app!</>,
            ].map((step, i) => (
              <li key={i} className="wc-card px-3 py-2.5 flex items-center gap-3 text-[15px] font-bold text-cc-ink">
                <span className="wc-dot-blue w-8 h-8 shrink-0 rounded-full grid place-items-center font-display text-white">
                  {i + 1}
                </span>
                <span>{step}</span>
              </li>
            ))}
          </ol>
          <p className="mt-3 text-sm font-bold text-cc-ink-mid">After the first visit it even works offline.</p>
          <button className="wc-btn wc-btn-green w-full min-h-[52px] text-lg mt-4" onClick={() => { sfx.click(); setShowInstall(false); }}>
            Got it!
          </button>
        </Sheet>
      )}
    </div>
  );
}

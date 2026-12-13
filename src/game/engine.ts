import * as THREE from "three";
import { World, SEA, H } from "./world";
import {
  B, SOLID, UNBREAKABLE, CLIMBABLE, DECOR, LEAF_BLOCKS, LOG_BLOCKS, hotbarFor, BLOCK_NAME, DROPS, HUNGER_VALUE,
} from "./blocks";
import { createMob, animateMob, pokeMob, cheerMob, poofAway, updateMobFx, type MobKind, type MobParts } from "./mobs";
import { createAvatar, animateAvatar, type Avatar } from "./avatar";
import { makeMobTextures, type MobTextures } from "./textures";
import { Sky } from "./sky";
import { isDark } from "./theme";
import {
  Particles, SugarRain, BlockCursor, HeldBlock, BlobShadows, Beacon, SHAPE, MODE, rgbOf, blockColor, type RGB,
} from "./fx";
import { sfx, speak } from "./audio";
import { addPlaySeconds, playSecToday, loadStats, type Settings, DEFAULT_SETTINGS } from "./words";
import { extraPocketIds, labelForBlock, labelForMob, labelForSky, rayStopsAt, type LookLabel, type RayMode } from "./look";

export interface HudData {
  hearts: number;
  hunger: number;
  treasureBearing: number | null;
  treasureDist: number | null;
  day: number;
  hour: number;
  slot: number;
  phase: "morning" | "day" | "sunset" | "night";
  night: number;
  raining: boolean;
  inv: Record<number, number>;
  x: number;
  z: number;
  yaw: number;
  /** English name of whatever is in the crosshair (block, creature, sky). */
  look: LookLabel | null;
  /** An off-hotbar find the child is holding instead of the hotbar slot. */
  heldExtra: number | null;
  /** Collected blocks that are not on the hotbar ("extra pockets"). */
  extra: number[];
}

export interface DeathStats {
  blocksMined: number;
  mobsDefeated: number;
  chestsOpened: number;
  timePlayed: number;
}

export interface EngineCallbacks {
  onHud: (h: HudData) => void;
  onToast: (title: string, desc: string, kind: "info" | "award" | "warn") => void;
  onDeath: (d: DeathStats) => void;
  onNewDay: (day: number) => void;
  onDamage: () => void;
  onLock: (locked: boolean) => void;
  onEKey: () => void;
  onPauseKey: () => void;
  onAnchor: (anchor: string) => void;
  onChest: (key: string, x: number, y: number, z: number) => void;
  onLimitReached: () => void;
  onSunset: () => void;
  onTrader?: () => void;
  /** First time this session the child picks up a named thing. */
  onFirstPickup?: (word: string, name: string) => void;
  /** F on a keyboard: practise the word in the crosshair. */
  onSayLook?: () => void;
  /** Handed the friend's wanted item to them. */
  onGift?: (word: string) => void;
  onFarmGift?: (kind: "wool" | "egg" | "milk") => void;
  onHorseTamed?: () => void;
  onTrade?: () => void;
  // multiplayer: fired for things this player did that friends need to see
  onLocalBlock?: (x: number, y: number, z: number, id: number) => void;
  onLocalChest?: (x: number, y: number, z: number) => void;
  onPose?: (x: number, y: number, z: number, yaw: number, moving: boolean, dt: number) => void;
}

/** A friend, as this client draws them: a body plus where it is heading. */
interface Remote {
  id: number;
  name: string;
  color: string;
  avatar: Avatar;
  pos: THREE.Vector3;
  target: THREE.Vector3;
  yaw: number;
  targetYaw: number;
  moving: boolean;
  walkT: number;
  swing: number;
}

/** What a friend looks like to the HUD: which way to walk, and how far. */
export interface FriendInfo {
  id: number;
  name: string;
  color: string;
  dist: number;
  /** radians, 0 = straight ahead, positive = to the right */
  bearing: number;
  y: number;
}

interface Mob {
  group: THREE.Group;
  kind: MobKind;
  vel: THREE.Vector3;
  hp: number;
  h: number;
  radius: number;
  parts: MobParts;
  timer: number;
  dir: number;
  moving: boolean;
  attackCd: number;
  groanT: number;
  burnT: number;
  /** seconds until this animal can give a resource again (shear/egg/milk); 0 = ready */
  giveT: number;
}

interface Rocket {
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  fuse: number;
  live: boolean;
}

// candy colours for sparkles, petals, butterflies and fireworks (raw sRGB)
const C_WHITE = rgbOf("#ffffff");
let C_CREAM = rgbOf("#fff8fc");
const C_LEMON = rgbOf("#fff3a6");
const C_SUN = rgbOf("#ffc857");
let C_PINK = rgbOf("#ff9ecb");
let C_HOT = rgbOf("#ff6fae");
const C_SKY = rgbOf("#8fd3ff");
const C_MINT = rgbOf("#9eecc4");
let C_LAV = rgbOf("#c9b3ff");
const C_PEACH = rgbOf("#ffc6a8");
const C_FIREFLY = rgbOf("#f4ff9a");
let PETALS: RGB[] = [C_PINK, C_CREAM, C_LAV, C_PEACH, C_HOT];
const FLUTTER: RGB[] = [C_HOT, rgbOf("#4aa8ee"), C_SUN, rgbOf("#9b7bf0"), rgbOf("#36b884")];
const FIREWORK: RGB[] = [C_HOT, C_SUN, rgbOf("#5cc4ff"), rgbOf("#a98bff"), rgbOf("#5fe6a8"), rgbOf("#ff8f6b"), rgbOf("#ffe45c")];
const pick = <T,>(a: T[]): T => a[Math.floor(Math.random() * a.length)];

/** Fresh worlds open on a rosy sunrise that brightens into morning within a minute. */
const FRESH_DAY_FRAC = 0.03;
/** The menu backdrop always shows this time of day, whatever the saved clock says. */
const TITLE_DAY_FRAC = 0.085;
/** Dark Blocks menu backdrop: dusk — the sun just gone, an orange horizon and the first stars. */
const TITLE_DAY_FRAC_DARK = 0.51;
// Dark Blocks effect colours
const D_DUST = rgbOf("#b3a892");
const D_MOTE = rgbOf("#e9e4d2");
const D_RAINDROP = rgbOf("#b9d2f5");
const D_ZOMBIE_DUST = rgbOf("#6fbf4a");
const D_LEAVES: RGB[] = [rgbOf("#4f9a3a"), rgbOf("#3c7d2e"), rgbOf("#7fae3c"), rgbOf("#b98a3a")];

/**
 * Swap the candy effect colours for the Dark Blocks ones. Called from the
 * Engine constructor (never at module load: the theme is not known yet then).
 */
function applyDarkPalette(): void {
  C_CREAM = D_DUST; // footstep and landing dust
  C_PINK = rgbOf("#ffd75e"); // gold, wherever candy used pink sparkles
  C_HOT = rgbOf("#ff4d4d"); // hearts are red
  C_LAV = rgbOf("#bcd7ff");
  PETALS = D_LEAVES;
}


const DAY_LEN_DEFAULT = 20;
const SAVE_KEY = "wc_world_v2";
/** Seconds of safety after respawning, so you are never eaten as you land. */
const RESPAWN_GRACE = 3;

const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

export class Engine {
  isTouch: boolean;
  private canvas: HTMLCanvasElement;
  private cb: EngineCallbacks;
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera: THREE.PerspectiveCamera;
  private world: World;
  private seed = 20260214;
  private tex: MobTextures;

  // player
  private pos = new THREE.Vector3(8, 40, 8);
  private vel = new THREE.Vector3();
  private yaw = 0.6;
  private pitch = -0.15;
  private onGround = false;
  private inWater = false;
  private onLadder = false;
  private climbHeld = false;
  private fallDist = 0;
  private jumpBuf = 0;
  private coyote = 0;
  private hearts = 10;
  private hunger = 10;
  private invuln = 0;
  private dead = false;
  private playing = false;
  private paused = false;
  private keys: Record<string, boolean> = {};
  private touchMove = { x: 0, y: 0 };
  private bobT = 0;

  // progression state
  private hotbar: number[] = hotbarFor([]);
  private slot = 0;
  /** Off-hotbar block being held (flower, cobble...), or null for the hotbar slot. */
  private heldExtra: number | null = null;
  private seenPickup = new Set<string>();
  private jobWant: number[] = [];
  private look: LookLabel | null = null;
  private lookT = 0;
  private inv: Record<number, number> = {};
  private unlocked: string[] = [];
  private settings: Settings = { ...DEFAULT_SETTINGS };

  // time
  private dayFrac = FRESH_DAY_FRAC;
  private day = 1;
  private prevElev = 1;
  private sessionSec = 0;
  private flushT = 0;
  private hudT = 0;
  private saveT = 0;
  private limitFired = false;

  // sky
  private sky!: Sky;
  private hemi!: THREE.HemisphereLight;
  private sunLight!: THREE.DirectionalLight;
  private fog: THREE.Fog;
  /** the clock the sky is drawn at — eases toward dayFrac so time never snaps */
  private viewFrac = TITLE_DAY_FRAC;
  private rainbowT = 0;
  private rainbowAmt = 0;
  /** Dark Blocks skin (read once in the constructor; switching themes reloads) */
  private dark = false;
  private titleFrac = TITLE_DAY_FRAC;

  // entities
  private mobs: Mob[] = [];
  private mobTex: MobTextures;
  private spawnT = 2;
  private pet: Mob | null = null;
  private horse: Mob | null = null;
  private riding = false;
  private beacon = new Beacon();
  private beaconOn = false;
  private beaconSparkT = 0;
  private chestScanT = 0;
  private treasureTarget: THREE.Vector3 | null = null;
  private treasureT = 0;
  private cropScanT = 0;
  private anchorScanT = 0;
  private anchorCd = new Map<string, number>();
  private todayAnchors = new Set<string>();

  // multiplayer
  private remotes = new Map<number, Remote>();
  private netGuest = false;
  private homeSeed = 0;
  private applyingRemote = false;

  // weather
  private raining = false;
  private rainT = 0;
  private rainNext = 40;
  private rain = new SugarRain();

  // effects
  private fx = new Particles();
  private cursor = new BlockCursor();
  private held = new HeldBlock();
  private shadows = new BlobShadows();
  private rockets: Rocket[] = [];
  private ambT = 0;
  private flyT = 0;
  private splashT = 0;
  private pointScale = 600;
  // camera feel
  private bobAmp = 0;
  private stepN = 0;
  private landDip = 0;
  private landVel = 0;
  private stepOff = 0;
  private eyeH = 1.62;
  private fovCur = 75;
  private titleCamY = 0;
  // aimed block (written by castRay, no allocation)
  private hitX = 0;
  private hitY = 0;
  private hitZ = 0;
  private hitN: [number, number, number] = [0, 0, 0];
  private chunkMeshKeys = new Set<string>();
  private sceneChunks = new Map<string, import("./world").ChunkMeshes>();
  private traderCd = 6;

  // session stats
  private blocksMined = 0;
  private mobsDefeated = 0;
  private chestsOpenedSession = 0;
  private disposed = false;

  private onKeyDown = (e: KeyboardEvent) => this.keyDown(e);
  private onKeyUp = (e: KeyboardEvent) => (this.keys[e.code] = false);
  private onMouseMove = (e: MouseEvent) => {
    if (document.pointerLockElement !== this.canvas) return;
    this.yaw -= e.movementX * 0.0026;
    this.pitch = Math.max(-1.55, Math.min(1.55, this.pitch - e.movementY * 0.0026));
  };
  private onMouseDown = (e: MouseEvent) => {
    if (!this.playing || this.dead) return;
    if (document.pointerLockElement !== this.canvas) {
      if (!this.isTouch) this.requestLock();
      return;
    }
    if (e.button === 0) this.breakBlock();
    if (e.button === 2) this.useAction();
  };
  private onCtx = (e: Event) => e.preventDefault();
  private onLockChange = () => this.cb.onLock(document.pointerLockElement === this.canvas);
  private onResize = () => {
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  };
  private onChunk = (key: string, meshes: import("./world").ChunkMeshes | null) => {
    // rebuilt or unloaded chunks both replace whatever is already in the
    // scene for this key, so always clear the old meshes first.
    const old = this.sceneChunks.get(key);
    if (old) {
      this.scene.remove(old.opaque);
      if (old.cutout) this.scene.remove(old.cutout);
      if (old.water) this.scene.remove(old.water);
      this.sceneChunks.delete(key);
    }
    if (!meshes) {
      this.chunkMeshKeys.delete(key);
      return;
    }
    this.chunkMeshKeys.add(key);
    this.sceneChunks.set(key, meshes);
    this.scene.add(meshes.opaque);
    if (meshes.cutout) this.scene.add(meshes.cutout);
    if (meshes.water) this.scene.add(meshes.water);
  };
  private onUnload = () => this.saveGame();

  constructor(canvas: HTMLCanvasElement, cb: EngineCallbacks) {
    this.canvas = canvas;
    this.cb = cb;
    this.isTouch = typeof window !== "undefined" && ("ontouchstart" in window || navigator.maxTouchPoints > 0);
    // MSAA smooths the block edges; the pixel-ratio cap (see applySettings)
    // keeps the fill cost in check on big iPad screens.
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.NoToneMapping; // keep pastels exactly as painted
    this.camera = new THREE.PerspectiveCamera(75, 1, 0.1, 520);
    this.camera.rotation.order = "YXZ";
    this.dark = isDark();
    if (this.dark) {
      applyDarkPalette();
      this.titleFrac = this.viewFrac = TITLE_DAY_FRAC_DARK;
    }
    this.fog = new THREE.Fog(this.dark ? 0xb7dbff : 0xffd2e6, 40, 90);
    this.scene.fog = this.fog;
    this.scene.background = this.fog.color;
    this.tex = makeMobTextures();
    this.mobTex = this.tex;
    this.world = new World(this.seed);
    for (let i = 0; i < 10; i++) {
      this.rockets.push({ pos: new THREE.Vector3(), vel: new THREE.Vector3(), fuse: 0, live: false });
    }
    // dev-server only: lets screenshot scripts poke the clock and the weather
    if (import.meta.env.DEV) (window as unknown as { __wcEngine?: Engine }).__wcEngine = this;
  }

  private pixelRatioFor(q: number): number {
    const dpr = window.devicePixelRatio || 1;
    return q === 0 ? Math.min(dpr, 1) : q === 1 ? Math.min(dpr, 1.5) : Math.min(dpr, 2);
  }

  // ---------------- lifecycle ----------------
  init(): void {
    const r = this.renderer;
    r.setPixelRatio(this.pixelRatioFor(this.settings.quality));
    r.setSize(window.innerWidth, window.innerHeight);

    this.hemi = new THREE.HemisphereLight(0xf1f8ff, 0xe6cdf6, 2.2);
    this.sunLight = new THREE.DirectionalLight(0xfff3dc, 1.5);
    this.scene.add(this.hemi, this.sunLight, this.sunLight.target);
    this.sky = new Sky(this.scene);
    this.scene.add(this.shadows.mesh, this.cursor.group, this.beacon.group, this.rain.points, this.fx.points);
    this.scene.add(this.camera);
    this.camera.add(this.held.group);


    window.addEventListener("keydown", this.onKeyDown);
    window.addEventListener("keyup", this.onKeyUp);
    window.addEventListener("mousemove", this.onMouseMove);
    this.canvas.addEventListener("mousedown", this.onMouseDown);
    this.canvas.addEventListener("contextmenu", this.onCtx);
    document.addEventListener("pointerlockchange", this.onLockChange);
    window.addEventListener("resize", this.onResize);
    window.addEventListener("beforeunload", this.onUnload);
    this.onResize();

    // Try loading the saved world, otherwise fresh start
    if (!this.loadSave()) this.resetPlayer();
    this.applyUnlocks(loadStats().claimed);
    this.giveStarterInv();

    let last = performance.now();
    const loop = (now: number) => {
      if (this.disposed) return;
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      this.update(dt);
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
  }

  dispose(): void {
    this.disposed = true;
    this.saveGame();
    window.removeEventListener("keydown", this.onKeyDown);
    window.removeEventListener("keyup", this.onKeyUp);
    window.removeEventListener("mousemove", this.onMouseMove);
    this.canvas.removeEventListener("mousedown", this.onMouseDown);
    this.canvas.removeEventListener("contextmenu", this.onCtx);
    document.removeEventListener("pointerlockchange", this.onLockChange);
    window.removeEventListener("resize", this.onResize);
    window.removeEventListener("beforeunload", this.onUnload);
    this.world.disposeAll();
    this.renderer.dispose();
  }

  private giveStarterInv(): void {
    if (Object.keys(this.inv).length === 0) {
      // Slot 0 is Grass, so it must be stocked — otherwise the very first
      // "place" tap only ever answers "No Grass left".
      this.inv = {
        [B.GRASS]: 20, [B.DIRT]: 20, [B.STONE]: 16, [B.SAND]: 12,
        [B.LOG]: 8, [B.PLANK]: 12, [B.LEAVES]: 8, [B.GLASS]: 6, [B.BRICK]: 6,
        [B.SEED]: 3,
      };
    }
  }

  // ---------------- public controls ----------------
  beginPlay(): void {
    this.playing = true;
    this.dead = false;
    this.sessionSec = 0;
    this.blocksMined = 0;
    this.mobsDefeated = 0;
    this.chestsOpenedSession = 0;
    this.limitFired = false;
    this.spawnTrader();
    this.requestLock();
  }

  backToTitle(): void {
    this.playing = false;
    this.saveGame();
    if (document.pointerLockElement === this.canvas) document.exitPointerLock();
  }

  respawn(): void {
    this.resetPlayer();
    this.dead = false;
    this.hearts = 10;
    this.hunger = 10;
    // Whatever poofed you must not still be standing on the spawn point. Clear
    // the zombies out and hand back a few seconds of safety, or one bad night
    // becomes a respawn loop the player cannot escape. They come back with the
    // next spawn tick, far enough away to run from.
    this.mobs = this.mobs.filter((m) => {
      if (m.kind !== "zombie") return true;
      this.scene.remove(m.group);
      return false;
    });
    this.invuln = RESPAWN_GRACE;
    this.hudT = 1; // push the refilled hearts on the next frame, not up to 250ms later
  }

  requestLock(): void {
    if (this.isTouch) return;
    try {
      const p = this.canvas.requestPointerLock() as unknown as Promise<void> | undefined;
      if (p && typeof p.catch === "function") p.catch(() => undefined);
    } catch {
      /* pointer lock unavailable */
    }
  }

  setPaused(p: boolean): void {
    if (this.paused === p) return;
    this.paused = p;
    if (p) this.saveGame();
  }

  selectSlot(i: number): void {
    this.slot = Math.max(0, Math.min(this.hotbar.length - 1, i));
    this.heldExtra = null;
  }

  /** Hold an off-hotbar find (flower, cobble, ore) so the next place uses it. */
  holdExtra(id: number): void {
    if ((this.inv[id] ?? 0) <= 0) return;
    this.heldExtra = id;
  }

  /** Blocks the friend is currently asking for; using one near them hands it over. */
  setJobWant(ids: number[]): void {
    this.jobWant = ids.slice();
  }

  /** What the crosshair is on right now (fresh, not the HUD's last copy). */
  peekLook(): LookLabel | null {
    return this.computeLook();
  }

  private placingId(): number {
    return this.heldExtra ?? this.hotbar[this.slot];
  }

  addLook(dx: number, dy: number): void {
    this.yaw -= dx * 0.0055;
    this.pitch = Math.max(-1.55, Math.min(1.55, this.pitch - dy * 0.0055));
  }

  setHotbarFromUnlocks(claimed: string[]): void {
    this.hotbar = hotbarFor(claimed);
  }

  applySettings(s: Settings): void {
    this.settings = { ...s };
    this.renderer.setPixelRatio(this.pixelRatioFor(s.quality));
  }

  applyUnlocks(claimed: string[]): void {
    this.unlocked = claimed.slice();
    this.hotbar = hotbarFor(claimed);
    if (claimed.includes("pet") && !this.pet && this.playing) this.spawnPet();
  }

  setTodayAnchors(anchors: string[]): void {
    this.todayAnchors = new Set(anchors);
  }

  worldPos(): { x: number; y: number; z: number } {
    return { x: this.pos.x, y: this.pos.y, z: this.pos.z };
  }

  jump(): void {
    if (this.dead) return;
    if (this.inWater) {
      this.vel.y = 5.2;
      return;
    }
    // buffered: a tap slightly before landing still jumps, so little
    // fingers never have to hit the exact frame.
    this.jumpBuf = 0.22;
  }

  /** Touch's jump button has no keyboard-style "held" state on its own — this gives it one, so climbing a ladder works the same way tapping-and-holding Space does. */
  setClimb(active: boolean): void {
    this.climbHeld = active;
  }

  setMove(x: number, y: number): void {
    this.touchMove.x = x;
    this.touchMove.y = y;
  }

  breakBlock(): void {
    if (this.dead || this.paused) return;
    this.held.swingNow();
    // Attacking a nearby, faced mob always takes priority over mining — this must not
    // depend on the swing also landing on a block, otherwise a zombie chased across open
    // ground (nothing within reach behind it) can never actually be hit back.
    if (this.pokeMobs()) return;
    const hit = this.raycast(6, "break");
    if (!hit) {
      // A tap that hits nothing — sky, open water, too far away — used to be
      // totally silent, which reads as "the game is broken" rather than "aim
      // closer". A kid staring across a river at the far bank hits this every
      // single time.
      this.cb.onToast("Nothing there!", "Get closer to a block, then try again.", "info");
      sfx.click();
      return;
    }
    const id = this.world.getBlockGen(hit.x, hit.y, hit.z);
    if (id === B.AIR || id === B.WATER) return;
    if (UNBREAKABLE.has(id)) {
      if (id === B.CHEST) {
        const key = `${hit.x},${hit.y},${hit.z}`;
        if (!this.world.opened.has(key)) this.cb.onChest(key, hit.x, hit.y, hit.z);
      } else {
        this.cb.onToast("Too tough!", "That block will not break.", "info");
      }
      return;
    }
    this.world.setBlock(hit.x, hit.y, hit.z, B.AIR);
    this.cb.onLocalBlock?.(hit.x, hit.y, hit.z, B.AIR);
    const drop = DROPS[id];
    const dropId = drop ? drop[0] : id;
    const dropN = drop ? drop[1] : 1;
    this.inv[dropId] = (this.inv[dropId] ?? 0) + dropN;
    if (id === B.WHEAT_2 && Math.random() < 0.5) this.inv[B.SEED] = (this.inv[B.SEED] ?? 0) + 1;
    if (LEAF_BLOCKS.has(id) && Math.random() < 0.15) this.inv[B.APPLE] = (this.inv[B.APPLE] ?? 0) + 1;
    this.blocksMined++;
    sfx.breakBlock();
    const picked = labelForBlock(dropId);
    if (picked && !this.seenPickup.has(picked.word)) {
      this.seenPickup.add(picked.word);
      this.cb.onFirstPickup?.(picked.word, picked.name);
    }
    this.blockBits(hit.x, hit.y, hit.z, id, 14, 3.4);
    this.fx.burst(hit.x + 0.5, hit.y + 0.6, hit.z + 0.5, C_WHITE, 3, 2.2, SHAPE.SPARKLE, 0.26);
    this.cursor.pop(hit.x, hit.y, hit.z, 1);
  }

  /** Attack whatever mob (if any) is close and faced. Returns true if it hit something,
   *  so the caller knows the swing landed on a mob rather than a block. */
  private pokeMobs(): boolean {
    const dir = this.lookDir();
    for (const m of this.mobs) {
      const d = m.group.position.clone().sub(this.pos).setY(0);
      if (d.length() > 3) continue;
      const look = dir.clone().setY(0).normalize();
      if (d.normalize().dot(look) > 0.55) {
        if (m.kind === "trader") {
          sfx.pop();
          this.traderCd = 0.5;
          return true;
        }
        m.hp -= 1;
        m.vel.add(look.multiplyScalar(4)).setY(3);
        sfx.hitMob();
        pokeMob(m.group);
        const blocky = m.group.userData.blocky === true; // Dark Blocks creature
        this.burst(m.group.position.x, m.group.position.y + m.h * 0.6, m.group.position.z, m.kind === "zombie" ? (blocky ? "#5faa4e" : "#b9f2d6") : blocky ? "#d6d2c8" : "#ffd3ea", 8, 2.6);
        if (m.hp <= 0) this.killMob(m, true);
        return true;
      }
    }
    return false;
  }

  useAction(): void {
    if (this.dead || this.paused) return;
    this.held.swingNow();
    if (this.tryGiftFriend()) return;
    const hit = this.raycast(6);
    if (hit) {
      const id = this.world.getBlockGen(hit.x, hit.y, hit.z);
      if (id === B.CHEST) {
        const key = `${hit.x},${hit.y},${hit.z}`;
        if (!this.world.opened.has(key)) this.cb.onChest(key, hit.x, hit.y, hit.z);
        return;
      }
    }
    // pet the bunny
    if (this.pet) {
      const d = this.pet.group.position.distanceTo(this.pos);
      if (d < 2.2) {
        sfx.heart();
        cheerMob(this.pet.group);
        this.fx.burst(this.pet.group.position.x, this.pet.group.position.y + 1, this.pet.group.position.z, C_HOT, 7, 2.2, SHAPE.HEART, 0.3);
        return;
      }
    }
    // shear / collect from a nearby farm animal (non-lethal — this never routes through pokeMobs).
    // Gated on both distance AND facing direction, exactly like pokeMobs() — otherwise any animal
    // that happens to wander within range hijacks every "use" tap, including placing blocks.
    const lookDir = this.lookDir().setY(0).normalize();
    for (const m of this.mobs) {
      if (m.kind !== "sheep" && m.kind !== "chicken" && m.kind !== "cow") continue;
      const toMob = m.group.position.clone().sub(this.pos).setY(0);
      if (toMob.length() >= 2.4) continue;
      if (toMob.normalize().dot(lookDir) <= 0.4) continue;
      const gift =
        m.kind === "sheep" ? ([B.WOOL, "wool", "Got some wool!", "#f2efe6", 45, () => sfx.baa()] as const)
        : m.kind === "chicken" ? ([B.EGG, "egg", "Found an egg!", "#f5f0dc", 30, () => sfx.cluck()] as const)
        : ([B.MILK, "milk", "Got some milk!", "#ffffff", 60, () => sfx.moo()] as const);
      const [itemId, kind, msg, color, cooldown, sound] = gift;
      if (m.giveT > 0) {
        this.cb.onToast("Not yet!", "This animal needs a little rest first.", "info");
        sfx.click();
        return;
      }
      m.giveT = cooldown;
      this.inv[itemId] = (this.inv[itemId] ?? 0) + 1;
      sound();
      this.burst(m.group.position.x, m.group.position.y + m.h * 0.6, m.group.position.z, color, 10, 2.4);
      this.cb.onToast(msg, "", "info");
      this.cb.onFarmGift?.(kind);
      return;
    }
    // dismount, or tame/mount a nearby horse
    if (this.riding) {
      this.riding = false;
      sfx.pop();
      this.cb.onToast("Hopped off!", "", "info");
      return;
    }
    for (const m of this.mobs) {
      if (m.kind !== "horse") continue;
      const toMob = m.group.position.clone().sub(this.pos).setY(0);
      if (toMob.length() >= 2.6) continue;
      if (toMob.normalize().dot(lookDir) <= 0.4) continue;
      if (m === this.horse) {
        this.riding = true;
        sfx.neigh();
        this.cb.onToast("Giddy up!", "Tap again to hop off.", "info");
        return;
      }
      if (this.horse) {
        this.cb.onToast("Already have a horse!", "Only one horse buddy at a time.", "info");
        return;
      }
      const wheat = this.inv[B.WHEAT] ?? 0;
      if (wheat <= 0) {
        this.cb.onToast("It's hungry!", "Feed it wheat to make it your friend.", "info");
        sfx.click();
        return;
      }
      this.inv[B.WHEAT] = wheat - 1;
      this.horse = m;
      sfx.heart();
      this.fx.burst(m.group.position.x, m.group.position.y + m.h * 0.8, m.group.position.z, C_HOT, 8, 2.6, SHAPE.HEART, 0.32);
      this.fx.burst(m.group.position.x, m.group.position.y + m.h * 0.6, m.group.position.z, C_LEMON, 8, 2.6, SHAPE.SPARKLE, 0.26);
      this.cb.onToast("You tamed a horse!", "Tap it again to hop on and ride!", "award");
      this.cb.onHorseTamed?.();
      return;
    }
    // talk to a nearby trader to trade
    for (const m of this.mobs) {
      if (m.kind !== "trader") continue;
      const toMob = m.group.position.clone().sub(this.pos).setY(0);
      if (toMob.length() >= 2.6) continue;
      if (toMob.normalize().dot(lookDir) <= 0.4) continue;
      sfx.pop();
      this.cb.onTrade?.();
      return;
    }
    // plant a seed on grass, dirt, or farmland — seeds are never placed as a
    // generic world block, so every path below returns rather than falling
    // through to placeBlock()
    if (this.heldExtra == null && this.hotbar[this.slot] === B.SEED) {
      const soil = hit ? this.world.getBlockGen(hit.x, hit.y, hit.z) : B.AIR;
      if (hit && hit.n && (soil === B.GRASS || soil === B.DIRT || soil === B.FARMLAND)) {
        const tx = hit.x + hit.n[0];
        const ty = hit.y + hit.n[1];
        const tz = hit.z + hit.n[2];
        const above = ty >= 1 && ty < H ? this.world.getBlockGen(tx, ty, tz) : -1;
        if (above === B.AIR || DECOR.has(above)) {
          const seeds = this.inv[B.SEED] ?? 0;
          if (seeds <= 0) {
            this.cb.onToast("No seeds left", "Harvest ripe wheat to get more.", "info");
            sfx.click();
            return;
          }
          this.inv[B.SEED] = seeds - 1;
          if (soil !== B.FARMLAND) {
            this.world.setBlock(hit.x, hit.y, hit.z, B.FARMLAND);
            this.cb.onLocalBlock?.(hit.x, hit.y, hit.z, B.FARMLAND);
          }
          this.world.setBlock(tx, ty, tz, B.WHEAT_0);
          this.cb.onLocalBlock?.(tx, ty, tz, B.WHEAT_0);
          sfx.place();
          this.fx.burst(tx + 0.5, ty + 0.3, tz + 0.5, C_MINT, 8, 2);
          this.fx.burst(tx + 0.5, ty + 0.4, tz + 0.5, C_LEMON, 3, 1.6, SHAPE.SPARKLE, 0.22);
          this.cb.onToast("Planted a seed!", "Come back later to see it grow.", "info");
          return;
        }
      }
      this.cb.onToast("Can't plant there", "Aim at grass or dirt with open sky above.", "info");
      sfx.click();
      return;
    }
    this.placeBlock();
  }

  /** Holding what the friend asked for, close to them: hand it over. */
  private tryGiftFriend(): boolean {
    if (!this.jobWant.length) return false;
    let id = this.placingId();
    // Anything wanted in the bag counts — a child should not have to find the right slot first.
    if (!this.jobWant.includes(id) || (this.inv[id] ?? 0) <= 0) {
      const other = this.jobWant.find((w) => (this.inv[w] ?? 0) > 0);
      if (other == null) return false;
      id = other;
    }
    let friend: Mob | null = null;
    for (const m of this.mobs) {
      if (m.kind === "trader" && m.group.position.distanceTo(this.pos) < 2.8) {
        friend = m;
        break;
      }
    }
    if (!friend) return false;
    this.inv[id] = (this.inv[id] ?? 0) - 1;
    if (this.heldExtra === id && (this.inv[id] ?? 0) <= 0) this.heldExtra = null;
    this.cb.onGift?.(labelForBlock(id)?.word ?? "gift");
    sfx.heart();
    cheerMob(friend.group);
    const fp = friend.group.position;
    this.fx.burst(fp.x, fp.y + 1.2, fp.z, C_HOT, 10, 2.6, SHAPE.HEART, 0.32);
    this.fx.burst(fp.x, fp.y + 1.2, fp.z, C_LEMON, 8, 2.6, SHAPE.SPARKLE, 0.26);
    return true;
  }

  placeBlock(): void {
    if (this.dead || this.paused) return;
    const hit = this.raycast(6);
    if (!hit || !hit.n) {
      this.cb.onToast("Nothing to build on!", "Aim at a block, then try again.", "info");
      sfx.click();
      return;
    }
    // ray started inside a solid block — there is no face to build against
    if (hit.n[0] === 0 && hit.n[1] === 0 && hit.n[2] === 0) return;
    const tx = hit.x + hit.n[0];
    const ty = hit.y + hit.n[1];
    const tz = hit.z + hit.n[2];
    if (ty < 1 || ty >= H) return;
    const cur = this.world.getBlockGen(tx, ty, tz);
    if (cur !== B.AIR && cur !== B.WATER && !DECOR.has(cur)) return;
    // don't place inside the player
    const px = Math.floor(this.pos.x);
    const pz = Math.floor(this.pos.z);
    const py0 = Math.floor(this.pos.y);
    const py1 = Math.floor(this.pos.y + 1.7);
    if (px === tx && pz === tz && (ty === py0 || ty === py1)) return;
    const id = this.placingId();
    // flowers and other little plants grow on top of solid ground, not on walls or in the air
    if (DECOR.has(id) && (hit.n[1] !== 1 || !SOLID[this.world.getBlockGen(hit.x, hit.y, hit.z)])) {
      this.cb.onToast("Plants go on the ground", "Aim at the top of a block.", "info");
      sfx.click();
      return;
    }
    const count = this.inv[id] ?? 0;
    if (count <= 0) {
      this.cb.onToast(`No ${BLOCK_NAME[id]} left`, "Mine some more to collect it!", "info");
      sfx.click();
      return;
    }
    this.world.setBlock(tx, ty, tz, id);
    this.cb.onLocalBlock?.(tx, ty, tz, id);
    this.inv[id] = count - 1;
    if (this.heldExtra === id && count - 1 <= 0) this.heldExtra = null;
    sfx.place();
    this.held.swingNow();
    this.blockBits(tx, ty, tz, id, 7, 2.2);
    this.cursor.pop(tx, ty, tz, 0);
  }

  /** Dark Blocks: a small puff of green dust — e.g. where a zombie climbs out of the ground. */
  spawnPuff(x: number, y: number, z: number, c: RGB = D_ZOMBIE_DUST, count = 9): void {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const r = 0.2 + Math.random() * 0.45;
      this.fx.emit(
        x + Math.cos(a) * r, y + 0.1 + Math.random() * 0.5, z + Math.sin(a) * r,
        Math.cos(a) * 0.7, 0.9 + Math.random() * 1.1, Math.sin(a) * 0.7,
        0.55 + Math.random() * 0.4, 0.13 + Math.random() * 0.08, c, SHAPE.SQUARE, MODE.POP, 2.5, 1.5, 0, 0, 0, 0.85
      );
    }
  }

  /** Round candy crumbs in the block's own colour. */
  private blockBits(x: number, y: number, z: number, id: number, count: number, speed: number): void {
    const c = blockColor(id, rgbOf("#c9b3ff"));
    if (this.dark) {
      // square pixel crumbs, in two shades of the block so they read as chips of it
      const shade: RGB = [c[0] * 0.72, c[1] * 0.72, c[2] * 0.72];
      const n = count >> 1;
      this.fx.burst(x + 0.5, y + 0.5, z + 0.5, c, count - n, speed, SHAPE.SQUARE, 0.17);
      this.fx.burst(x + 0.5, y + 0.5, z + 0.5, shade, n, speed, SHAPE.SQUARE, 0.14);
      return;
    }
    this.fx.burst(x + 0.5, y + 0.5, z + 0.5, c, count, speed, SHAPE.DOT, 0.24);
  }

  openChestNow(key: string, x: number, y: number, z: number): void {
    this.world.opened.add(key);
    this.world.setBlock(x, y, z, B.AIR);
    if (!this.applyingRemote) this.cb.onLocalChest?.(x, y, z);
    this.chestsOpenedSession++;
    sfx.chestOpen();
    // treasure! a fountain of stars, hearts and sparkles
    this.fx.emit(x + 0.5, y + 0.9, z + 0.5, 0, 0.4, 0, 0.5, 3.6, C_LEMON, SHAPE.GLOW, MODE.PUFF, 0, 0, 0.7);
    this.fx.burst(x + 0.5, y + 0.8, z + 0.5, C_SUN, 14, 5, SHAPE.STAR, 0.34);
    this.fx.burst(x + 0.5, y + 0.9, z + 0.5, C_HOT, 9, 4.2, SHAPE.HEART, 0.3);
    this.fx.burst(x + 0.5, y + 1.1, z + 0.5, C_WHITE, 12, 3.6, SHAPE.SPARKLE, 0.28);
    this.fx.burst(x + 0.5, y + 0.8, z + 0.5, C_LAV, 8, 3.2);
    this.launchFireworks(2);
    if (!this.applyingRemote) this.rollTreasureMap();
  }

  craft(needs: [number, number][], gives: [number, number]): boolean {
    for (const [id, n] of needs) if ((this.inv[id] ?? 0) < n) return false;
    for (const [id, n] of needs) this.inv[id] = (this.inv[id] ?? 0) - n;
    this.inv[gives[0]] = (this.inv[gives[0]] ?? 0) + gives[1];
    sfx.ding();
    this.fx.burst(this.pos.x, this.pos.y + 1.4, this.pos.z, C_LEMON, 8, 2.4, SHAPE.SPARKLE, 0.26);
    this.fx.burst(this.pos.x, this.pos.y + 1.4, this.pos.z, C_PINK, 5, 2, SHAPE.STAR, 0.24);
    return true;
  }

  sparkleAt(x: number, y: number, z: number): void {
    sfx.sparkle();
    this.fx.burst(x, y, z, C_LEMON, 12, 3.6, SHAPE.SPARKLE, 0.3);
    this.fx.burst(x, y, z, C_PINK, 6, 3, SHAPE.STAR, 0.26);
    this.fx.burst(x, y + 0.4, z, C_WHITE, 8, 2.4);
  }

  launchFireworks(n: number): void {
    for (let i = 0; i < n; i++) {
      this.spawnRocket(
        this.pos.x + (Math.random() - 0.5) * 10, this.pos.y + 1, this.pos.z + (Math.random() - 0.5) * 10,
        13 + Math.random() * 4, 0.9 + Math.random() * 0.4
      );
    }
    sfx.rocket();
  }

  private spawnRocket(x: number, y: number, z: number, vy: number, fuse: number): void {
    let rk = this.rockets[0];
    for (const r of this.rockets) {
      if (!r.live) {
        rk = r;
        break;
      }
      if (r.fuse < rk.fuse) rk = r;
    }
    rk.live = true;
    rk.pos.set(x, y, z);
    rk.vel.set((Math.random() - 0.5) * 2, vy, (Math.random() - 0.5) * 2);
    rk.fuse = fuse;
  }

  // ---------------- saves ----------------
  hasSave(): boolean {
    try {
      return localStorage.getItem(SAVE_KEY) !== null;
    } catch {
      return false;
    }
  }

  saveGame(): void {
    // A guest is building in somebody else's world; their own world must still
    // be waiting for them, untouched, when they go home.
    if (this.netGuest) return;
    if (!this.playing && !this.hasSave()) return;
    try {
      localStorage.setItem(
        SAVE_KEY,
        JSON.stringify({
          seed: this.seed,
          dayFrac: this.dayFrac,
          day: this.day,
          hearts: this.hearts,
          hunger: this.hunger,
          pos: [this.pos.x, this.pos.y, this.pos.z],
          yaw: this.yaw,
          pitch: this.pitch,
          inv: this.inv,
          slot: this.slot,
          mods: this.world.saveMods(),
        })
      );
    } catch {
      /* storage unavailable */
    }
  }

  loadSave(): boolean {
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      if (!raw) return false;
      const o = JSON.parse(raw);
      this.seed = o.seed;
      this.dayFrac = o.dayFrac;
      this.day = o.day;
      this.hearts = o.hearts ?? 10;
      this.hunger = o.hunger ?? 10;
      this.pos.set(o.pos[0], o.pos[1], o.pos[2]);
      this.yaw = o.yaw;
      this.pitch = o.pitch;
      this.inv = o.inv ?? {};
      this.slot = o.slot ?? 0;
      this.world = new World(this.seed);
      this.world.loadMods(o.mods);
      return true;
    } catch {
      return false;
    }
  }

  /** Drop every chunk mesh and creature so a different world can be built in place. */
  private clearWorldScene(): void {
    this.sceneChunks.forEach((m) => {
      this.scene.remove(m.opaque);
      if (m.cutout) this.scene.remove(m.cutout);
      if (m.water) this.scene.remove(m.water);
    });
    this.sceneChunks.clear();
    this.chunkMeshKeys.clear();
    this.mobs.forEach((m) => this.scene.remove(m.group));
    this.mobs = [];
    this.pet = null;
    this.horse = null;
    this.riding = false;
    this.treasureTarget = null;
    this.treasureT = 0;
    this.world.disposeAll();
  }

  newWorld(seed: number): void {
    this.clearWorldScene();
    this.seed = seed;
    this.world = new World(seed);
    this.dayFrac = FRESH_DAY_FRAC;
    this.day = 1;
    this.hearts = 10;
    this.hunger = 10;
    this.inv = {};
    this.giveStarterInv();
    this.slot = 0;
    this.heldExtra = null;
    this.resetPlayer();
    try {
      localStorage.removeItem(SAVE_KEY);
    } catch {
      /* noop */
    }
    void this.chunkMeshKeys;
  }

  private resetPlayer(): void {
    let bx = 8;
    let bz = 8;
    let found = false;
    // First choice: wake up on soft grass, among the flowers and candy trees,
    // rather than on a bare beach. Rings are walked outward so the spot stays
    // as close to the world's origin as it can be (and the same for everyone
    // who shares the seed).
    for (const [soil, reach] of [[B.GRASS, 72], [B.SNOW, 40]] as const) {
      meadow: for (let r = 0; r <= reach; r += 4) {
        for (let dx = -r; dx <= r; dx += 4) {
          for (let dz = -r; dz <= r; dz += 4) {
            if (Math.max(Math.abs(dx), Math.abs(dz)) !== r) continue;
            const x = 8 + dx;
            const z = 8 + dz;
            const sy = this.world.surfaceY(x, z);
            if (sy <= SEA + 1 || this.world.getBlockGen(x, sy, z) !== soil) continue;
            const above = this.world.getBlockGen(x, sy + 1, z);
            if (above !== B.AIR && !DECOR.has(above)) continue;
            if (this.world.getBlockGen(x, sy + 2, z) !== B.AIR) continue;
            bx = x;
            bz = z;
            found = true;
            break meadow;
          }
        }
      }
      if (found) break;
    }
    outer: for (let r = 0; !found && r < 12; r++) {
      for (let dx = -r; dx <= r; dx++) {
        for (let dz = -r; dz <= r; dz++) {
          const x = 8 + dx;
          const z = 8 + dz;
          const sy = this.world.surfaceY(x, z);
          if (sy > SEA && this.world.getBlockGen(x, sy + 1, z) === B.AIR) {
            bx = x;
            bz = z;
            break outer;
          }
        }
      }
    }
    const sy = this.world.surfaceY(bx, bz);
    this.pos.set(bx + 0.5, sy + 1.2, bz + 0.5);
    this.vel.set(0, 0, 0);
    this.hearts = 10;
    this.dead = false;
  }

  // ---------------- input ----------------
  private keyDown(e: KeyboardEvent): void {
    this.keys[e.code] = true;
    if (!this.playing) return;
    if (e.code === "Space") {
      e.preventDefault();
      this.jump();
    }
    if (e.code.startsWith("Digit")) {
      const n = parseInt(e.code.slice(5), 10);
      // keys 1-9 -> slots 0-8, 0 -> slot 9 (Ladder), - -> slot 10 (Seed)
      if (n >= 1 && n <= 9) this.selectSlot(n - 1);
      else if (n === 0) this.selectSlot(9);
    }
    if (e.code === "Minus") this.selectSlot(10);
    if (e.code === "KeyE") this.cb.onEKey();
    if (e.code === "KeyF") this.cb.onSayLook?.();
    if (e.code === "KeyP" || e.code === "Escape") {
      if (e.code === "KeyP") this.cb.onPauseKey();
    }
  }

  private lookDir(): THREE.Vector3 {
    return new THREE.Vector3(
      -Math.sin(this.yaw) * Math.cos(this.pitch),
      Math.sin(this.pitch),
      -Math.cos(this.yaw) * Math.cos(this.pitch)
    );
  }

  private raycast(maxDist: number, mode: RayMode = "place"): { x: number; y: number; z: number; n: [number, number, number] } | null {
    if (!this.castRay(maxDist, mode)) return null;
    return { x: this.hitX, y: this.hitY, z: this.hitZ, n: [this.hitN[0], this.hitN[1], this.hitN[2]] };
  }

  /** Voxel walk along the look direction; fills hitX/Y/Z + hitN. Allocation-free, so it can run every frame. */
  private castRay(maxDist: number, mode: RayMode = "place"): boolean {
    const ox = this.pos.x;
    const oy = this.pos.y + 1.62;
    const oz = this.pos.z;
    const cp = Math.cos(this.pitch);
    const dx = -Math.sin(this.yaw) * cp;
    const dy = Math.sin(this.pitch);
    const dz = -Math.cos(this.yaw) * cp;
    let x = Math.floor(ox);
    let y = Math.floor(oy);
    let z = Math.floor(oz);
    const stepX = dx > 0 ? 1 : -1;
    const stepY = dy > 0 ? 1 : -1;
    const stepZ = dz > 0 ? 1 : -1;
    const tDX = Math.abs(1 / dx);
    const tDY = Math.abs(1 / dy);
    const tDZ = Math.abs(1 / dz);
    let tMX = tDX === Infinity ? Infinity : (stepX > 0 ? x + 1 - ox : ox - x) * tDX;
    let tMY = tDY === Infinity ? Infinity : (stepY > 0 ? y + 1 - oy : oy - y) * tDY;
    let tMZ = tDZ === Infinity ? Infinity : (stepZ > 0 ? z + 1 - oz : oz - z) * tDZ;
    const n = this.hitN;
    n[0] = n[1] = n[2] = 0;
    let t = 0;
    while (t <= maxDist) {
      const id = this.world.getBlockGen(x, y, z);
      if (rayStopsAt(id, mode)) {
        this.hitX = x;
        this.hitY = y;
        this.hitZ = z;
        return true;
      }
      if (tMX < tMY && tMX < tMZ) {
        x += stepX;
        t = tMX;
        tMX += tDX;
        n[0] = -stepX;
        n[1] = 0;
        n[2] = 0;
      } else if (tMY < tMZ) {
        y += stepY;
        t = tMY;
        tMY += tDY;
        n[0] = 0;
        n[1] = -stepY;
        n[2] = 0;
      } else {
        z += stepZ;
        t = tMZ;
        tMZ += tDZ;
        n[0] = 0;
        n[1] = 0;
        n[2] = -stepZ;
      }
    }
    return false;
  }

  // ---------------- physics ----------------
  private solidAt(x: number, y: number, z: number): boolean {
    return SOLID[this.world.getBlockGen(Math.floor(x), Math.floor(y), Math.floor(z))] === true;
  }

  /** True when the full player box fits with its feet at (x, y, z). */
  private playerFits(x: number, y: number, z: number): boolean {
    const hw = 0.3 - 0.02;
    for (const yy of [y + 0.1, y + 0.9, y + 1.7]) {
      if (
        this.solidAt(x - hw, yy, z - hw) || this.solidAt(x + hw, yy, z - hw) ||
        this.solidAt(x - hw, yy, z + hw) || this.solidAt(x + hw, yy, z + hw)
      ) return false;
    }
    return true;
  }

  /**
   * Horizontal move with a real step-up: when a one-block ledge blocks the way,
   * retry the same move lifted by a block and keep it only if the player fits
   * there. Gravity then settles them onto the ledge.
   */
  private moveHorizontal(dx: number, dz: number): void {
    const sx = this.pos.x, sy = this.pos.y, sz = this.pos.z;
    const blockedX = this.collide("x", dx);
    const blockedZ = this.collide("z", dz);
    if (!blockedX && !blockedZ) return;
    if (!this.onGround) return;
    // how far the blocked slide actually got us
    const slideX = this.pos.x, slideZ = this.pos.z;
    const slideGain = Math.abs(slideX - sx) + Math.abs(slideZ - sz);

    const lift = 1.05;
    this.pos.set(sx, sy + lift, sz);
    if (this.playerFits(this.pos.x, this.pos.y, this.pos.z)) {
      this.collide("x", dx);
      this.collide("z", dz);
      const stepGain = Math.abs(this.pos.x - sx) + Math.abs(this.pos.z - sz);
      if (stepGain > slideGain + 1e-4 && this.playerFits(this.pos.x, this.pos.y, this.pos.z)) {
        if (this.vel.y < 0) this.vel.y = 0;
        this.fallDist = 0;
        return;
      }
    }
    this.pos.set(slideX, sy, slideZ);
  }

  private collide(axis: "x" | "y" | "z", delta: number): boolean {
    const hw = 0.3;
    const p = this.pos;
    if (axis === "y") {
      p.y += delta;
      if (delta <= 0) {
        if (this.solidAt(p.x - hw + 0.02, p.y, p.z - hw + 0.02) || this.solidAt(p.x + hw - 0.02, p.y, p.z - hw + 0.02) ||
          this.solidAt(p.x - hw + 0.02, p.y, p.z + hw - 0.02) || this.solidAt(p.x + hw - 0.02, p.y, p.z + hw - 0.02)) {
          p.y = Math.floor(p.y) + 1;
          return true;
        }
      } else {
        const top = p.y + 1.8;
        if (this.solidAt(p.x - hw + 0.02, top, p.z - hw + 0.02) || this.solidAt(p.x + hw - 0.02, top, p.z - hw + 0.02) ||
          this.solidAt(p.x - hw + 0.02, top, p.z + hw - 0.02) || this.solidAt(p.x + hw - 0.02, top, p.z + hw - 0.02)) {
          p.y = Math.floor(top) - 1.8 - 0.001;
          this.vel.y = 0;
          return true;
        }
      }
      return false;
    }
    const y0 = p.y + 0.1;
    const y1 = p.y + 0.9;
    const y2 = p.y + 1.7;
    if (axis === "x") {
      p.x += delta;
      const edge = delta > 0 ? p.x + hw : p.x - hw;
      for (const yy of [y0, y1, y2]) {
        if (this.solidAt(edge, yy, p.z - hw + 0.02) || this.solidAt(edge, yy, p.z + hw - 0.02)) {
          p.x = delta > 0 ? Math.floor(edge) - hw - 0.001 : Math.floor(edge) + 1 + hw + 0.001;
          return true;
        }
      }
    } else {
      p.z += delta;
      const edge = delta > 0 ? p.z + hw : p.z - hw;
      for (const yy of [y0, y1, y2]) {
        if (this.solidAt(p.x - hw + 0.02, yy, edge) || this.solidAt(p.x + hw - 0.02, yy, edge)) {
          p.z = delta > 0 ? Math.floor(edge) - hw - 0.001 : Math.floor(edge) + 1 + hw + 0.001;
          return true;
        }
      }
    }
    return false;
  }

  // ---------------- mobs ----------------
  private addMob(kind: MobKind, x: number, y: number, z: number): Mob {
    const group = createMob(kind, this.mobTex);
    group.position.set(x, y, z);
    this.scene.add(group);
    const ud = group.userData as { h: number; radius: number; parts: MobParts };
    const m: Mob = {
      group, kind, vel: new THREE.Vector3(), hp: kind === "zombie" ? 4 : 99, h: ud.h, radius: ud.radius,
      parts: ud.parts, timer: Math.random() * 3, dir: Math.random() * Math.PI * 2, moving: false,
      attackCd: 0, groanT: 3 + Math.random() * 5, burnT: 0, giveT: 0,
    };
    this.mobs.push(m);
    return m;
  }

  private spawnPet(): void {
    if (this.pet) return;
    const p = this.addMob("bunny", this.pos.x + 2, this.pos.y + 1, this.pos.z + 2);
    this.pet = p;
    cheerMob(p.group);
    this.cb.onToast("Bunny Buddy", "Your new friend hops along with you!", "award");
  }

  private spawnTrader(): void {
    if (this.mobs.some((m) => m.kind === "trader")) return;
    const a = Math.random() * Math.PI * 2;
    this.addMob("trader", this.pos.x + Math.cos(a) * 5, this.pos.y + 1, this.pos.z + Math.sin(a) * 5);
  }

  private killMob(m: Mob, byPlayer: boolean): void {
    const p = m.group.position;
    if (m.group.userData.blocky !== true) {
      this.burst(p.x, p.y + m.h * 0.5, p.z, m.kind === "zombie" ? "#b9f2d6" : "#ffd3ea", 12, 3.4);
      this.burst(p.x, p.y + m.h * 0.7, p.z, "#ffffff", 8, 2.2);
    }
    // candy: pops and shrinks into pastel puffs; Dark Blocks: crumbles into square dust
    poofAway(m.group, this.scene);
    this.mobs = this.mobs.filter((x) => x !== m);
    if (m.kind === "zombie") {
      sfx.zombieDie();
      if (byPlayer) this.mobsDefeated++;
    } else {
      sfx.pop();
    }
    if (this.pet === m) this.pet = null;
    if (this.horse === m) {
      this.horse = null;
      this.riding = false;
    }
  }

  private updateMobs(dt: number, dayT: number): void {
    const friendly = this.settings.friendly;
    const zombiesOn = this.settings.zombies;
    updateMobFx(this.scene, dt);

    this.spawnT -= dt;
    if (this.spawnT <= 0) {
      this.spawnT = 3;
      const night = dayT < 0.35;
      const zombies = this.mobs.filter((m) => m.kind === "zombie").length;
      const animals = this.mobs.filter((m) => m.kind !== "zombie" && m !== this.pet && m !== this.horse).length;
      if (night && zombiesOn && zombies < 4) this.spawnMobAt("zombie");
      if (!night && zombies === 0 && animals < 5 && Math.random() < 0.7) {
        const kinds: MobKind[] = ["sheep", "pig", "chicken", "cow", "horse"];
        this.spawnMobAt(kinds[Math.floor(Math.random() * kinds.length)]);
      }
    }

    for (const m of Array.from(this.mobs)) {
      const p = m.group.position;
      const distP = p.distanceTo(this.pos);
      if (distP > 48) {
        this.killMob(m, false);
        continue;
      }

      // daytime burning for zombies (they poof away, no scary bits)
      if (m.kind === "zombie" && dayT > 0.65) {
        m.burnT += dt;
        if (Math.random() < dt * 14) this.burst(p.x, p.y + m.h * 0.8, p.z, m.group.userData.blocky === true ? "#9aa09a" : "#fff3a6", 2, 1.6);
        if (m.burnT > 2.2) {
          this.killMob(m, false);
          continue;
        }
      } else m.burnT = 0;

      m.attackCd -= dt;
      m.timer -= dt;
      m.groanT -= dt;
      if (m.giveT > 0) m.giveT -= dt;

      if (m.kind === "zombie") {
        if (m.groanT <= 0) {
          m.groanT = 5 + Math.random() * 6;
          if (distP < 22) sfx.groan();
        }
        const chase = distP < 18;
        // Dark Blocks zombies groan and lurch the moment they notice you (purely cosmetic)
        const zud = m.group.userData as { blocky?: boolean; chasing?: boolean };
        if (zud.blocky) {
          if (chase && !zud.chasing) {
            sfx.groan();
            m.groanT = 5 + Math.random() * 6;
          }
          zud.chasing = chase;
        }
        const speed = friendly ? 1.5 : 2.3;
        if (chase) {
          const d = new THREE.Vector3(this.pos.x - p.x, 0, this.pos.z - p.z).normalize();
          m.vel.x = d.x * speed;
          m.vel.z = d.z * speed;
          m.dir = Math.atan2(d.x, d.z);
          m.moving = true;
          if (distP < 1.7 && m.attackCd <= 0) {
            m.attackCd = 1.4;
            if (!friendly) this.damagePlayer(1);
            else {
              sfx.pop(); // friendly boop — no harm
              this.burst(this.pos.x, this.pos.y + 1, this.pos.z, "#b8e8a0", 5, 1.6);
            }
          }
        } else if (m.timer <= 0) {
          m.timer = 2 + Math.random() * 3;
          m.dir = Math.random() * Math.PI * 2;
          m.moving = Math.random() < 0.6;
        }
        if (!chase && m.moving) {
          m.vel.x = Math.sin(m.dir) * 0.9;
          m.vel.z = Math.cos(m.dir) * 0.9;
        } else if (!chase) {
          m.vel.x = 0;
          m.vel.z = 0;
        }
      } else if (m.kind === "trader") {
        // gentle wanderer; stays near you and chats when you come close
        m.timer -= dt;
        if (m.timer <= 0) {
          m.timer = 2 + Math.random() * 3;
          m.dir = Math.random() * Math.PI * 2;
          m.moving = Math.random() > 0.3;
        }
        const sp = m.moving ? 0.9 : 0;
        m.vel.x = Math.cos(m.dir) * sp;
        m.vel.z = Math.sin(m.dir) * sp;
        const dd = Math.hypot(this.pos.x - p.x, this.pos.z - p.z);
        if (dd > 42) {
          p.set(this.pos.x + 4, this.pos.y + 1, this.pos.z + 4);
          m.vel.set(0, 0, 0);
        }
        this.traderCd -= dt;
        if (dd < 4.5 && this.traderCd <= 0) {
          this.traderCd = 18;
          this.cb.onTrader?.();
        }
      } else if (m.kind === "bunny") {
        // pet follows the player with cute hops
        const d = new THREE.Vector3(this.pos.x - p.x, 0, this.pos.z - p.z);
        const dist = d.length();
        if (dist > 6) {
          p.copy(this.pos).add(new THREE.Vector3(1.5, 0.5, 1.5));
          m.vel.set(0, 0, 0);
        } else if (dist > 2) {
          d.normalize();
          m.vel.x = d.x * 3.4;
          m.vel.z = d.z * 3.4;
          m.dir = Math.atan2(d.x, d.z);
          m.moving = true;
          if (m.timer <= 0) {
            m.timer = 0.55;
            m.vel.y = 4.6;
            sfx.hop();
          }
        } else {
          m.vel.x = 0;
          m.vel.z = 0;
          m.moving = false;
        }
      } else if (m.kind === "horse" && m === this.horse && this.riding) {
        // ridden: snapped directly under the player each frame, no independent physics
        const back = new THREE.Vector3(-Math.sin(this.yaw), 0, -Math.cos(this.yaw)).multiplyScalar(0.2);
        p.set(this.pos.x + back.x, this.pos.y, this.pos.z + back.z);
        m.vel.set(0, 0, 0);
        // model faces +Z and the camera looks down -Z: half a turn puts the pony's head in front of the rider
        animateMob(m.group, dt, false, this.yaw + Math.PI, this.pos.x, this.pos.y, this.pos.z, { riding: true });
        continue;
      } else if (m.kind === "horse" && m === this.horse) {
        // tamed but on foot: follows like the bunny, never despawns
        const d = new THREE.Vector3(this.pos.x - p.x, 0, this.pos.z - p.z);
        const dist = d.length();
        if (dist > 8) {
          p.copy(this.pos).add(new THREE.Vector3(2, 0.5, 2));
          m.vel.set(0, 0, 0);
        } else if (dist > 3) {
          d.normalize();
          m.vel.x = d.x * 3.8;
          m.vel.z = d.z * 3.8;
          m.dir = Math.atan2(d.x, d.z);
          m.moving = true;
        } else {
          m.vel.x = 0;
          m.vel.z = 0;
          m.moving = false;
        }
      } else {
        // farm animals (and wild, not-yet-tamed horses) wander and despawn at night
        if (m.timer <= 0) {
          m.timer = 2.5 + Math.random() * 4;
          m.dir = Math.random() * Math.PI * 2;
          m.moving = Math.random() < 0.55;
          if (distP < 16) {
            if (m.kind === "sheep") sfx.baa();
            else if (m.kind === "pig") sfx.oink();
            else if (m.kind === "cow") sfx.moo();
            else if (m.kind === "horse") sfx.neigh();
            else sfx.cluck();
          }
        }
        if (m.moving) {
          m.vel.x = Math.sin(m.dir) * 1.0;
          m.vel.z = Math.cos(m.dir) * 1.0;
        } else {
          m.vel.x = 0;
          m.vel.z = 0;
        }
        if (dayT < 0.25) {
          // animals go home at night
          this.killMob(m, false);
          continue;
        }
      }

      // physics
      m.vel.y -= 22 * dt;
      const nx = p.x + m.vel.x * dt;
      const nz = p.z + m.vel.z * dt;
      const r = m.radius * 0.8;
      const blockedX = this.mobSolid(nx + Math.sign(m.vel.x) * r, p.y + 0.3, p.z) || this.mobSolid(nx + Math.sign(m.vel.x) * r, p.y + m.h - 0.3, p.z);
      const blockedZ = this.mobSolid(p.x, p.y + 0.3, nz + Math.sign(m.vel.z) * r) || this.mobSolid(p.x, p.y + m.h - 0.3, nz + Math.sign(m.vel.z) * r);
      if (!blockedX) p.x = nx;
      if (!blockedZ) p.z = nz;
      if ((blockedX || blockedZ) && this.mobGrounded(p, m)) m.vel.y = Math.max(m.vel.y, 6.4); // hop over blocks
      p.y += m.vel.y * dt;
      if (this.mobSolid(p.x, p.y - 0.05, p.z) && m.vel.y <= 0) {
        p.y = Math.floor(p.y - 0.05) + 1;
        m.vel.y = 0;
      }
      if (p.y < -5) {
        this.killMob(m, false);
        continue;
      }

      // animate (walk cycle, breathing, blinking, head turns… all visual, see mobs.ts)
      animateMob(m.group, dt, m.moving, m.dir, this.pos.x, this.pos.y, this.pos.z, m === this.pet ? { pet: true } : undefined);
      void friendly;
    }
  }

  private mobSolid(x: number, y: number, z: number): boolean {
    return SOLID[this.world.getBlockGen(Math.floor(x), Math.floor(y), Math.floor(z))] === true;
  }

  private mobGrounded(p: THREE.Vector3, m: Mob): boolean {
    return this.mobSolid(p.x, p.y - 0.1, p.z);
  }

  private spawnMobAt(kind: MobKind): void {
    for (let i = 0; i < 8; i++) {
      const a = Math.random() * Math.PI * 2;
      const d = 12 + Math.random() * 10;
      const x = Math.floor(this.pos.x + Math.cos(a) * d);
      const z = Math.floor(this.pos.z + Math.sin(a) * d);
      const sy = this.world.surfaceY(x, z);
      if (sy <= SEA) continue;
      const below = this.world.getBlockGen(x, sy, z);
      if (kind === "zombie" || below === B.GRASS || below === B.SNOW) {
        this.addMob(kind, x + 0.5, sy + 1.1, z + 0.5);
        // Dark Blocks zombies climb out of the ground in a puff of green dust
        if (kind === "zombie" && isDark()) this.spawnPuff(x + 0.5, sy + 1, z + 0.5);
        return;
      }
    }
  }

  // ---------------- damage ----------------
  private damagePlayer(n: number): void {
    if (this.invuln > 0 || this.dead || this.settings.friendly) return;
    this.hearts = Math.max(0, this.hearts - n);
    this.invuln = 1.0;
    this.cb.onDamage();
    sfx.hurt();
    if (this.hearts <= 0) this.die();
  }

  private die(): void {
    this.dead = true;
    if (document.pointerLockElement === this.canvas) document.exitPointerLock();
    this.cb.onDeath({
      blocksMined: this.blocksMined,
      mobsDefeated: this.mobsDefeated,
      chestsOpened: this.chestsOpenedSession,
      timePlayed: Math.round(this.sessionSec),
    });
  }

  // ---------------- particles / fireworks ----------------
  private burst(x: number, y: number, z: number, color: string, count: number, speed: number): void {
    this.fx.burst(x, y, z, rgbOf(color), count, speed);
  }

  private updateParticles(dt: number): void {
    // fireworks rockets: a sparkly tail, then a round two-colour bloom
    for (const rk of this.rockets) {
      if (!rk.live) continue;
      rk.fuse -= dt;
      rk.vel.y -= 4 * dt;
      rk.pos.addScaledVector(rk.vel, dt);
      this.fx.emit(
        rk.pos.x, rk.pos.y, rk.pos.z, (Math.random() - 0.5) * 0.8, -1, (Math.random() - 0.5) * 0.8,
        0.45, 0.22, Math.random() < 0.5 ? C_LEMON : C_WHITE, SHAPE.SPARKLE, MODE.POP, 1, 0, 0.6, 0.6
      );
      if (rk.fuse > 0) continue;
      rk.live = false;
      const c1 = pick(FIREWORK);
      let c2 = pick(FIREWORK);
      if (c2 === c1) c2 = C_WHITE;
      const { x, y, z } = rk.pos;
      this.fx.emit(x, y, z, 0, 0, 0, 0.45, 7, c1, SHAPE.GLOW, MODE.PUFF, 0, 0, 0.8, 0, 0, 0.8);
      for (let i = 0; i < 44; i++) {
        // even points on a sphere so the bloom reads as round
        const u = (i + 0.5) / 44;
        const e = Math.acos(1 - 2 * u);
        const a = i * 2.39996 + Math.random() * 0.2;
        const ring = i % 3 === 0;
        const sp = ring ? 4.2 : 7.2 + Math.random() * 0.8;
        this.fx.emit(
          x, y, z, Math.sin(e) * Math.cos(a) * sp, Math.cos(e) * sp, Math.sin(e) * Math.sin(a) * sp,
          1.0 + Math.random() * 0.55, ring ? 0.46 : 0.4, ring ? c2 : c1,
          ring ? SHAPE.STAR : i % 3 === 1 ? SHAPE.SPARKLE : SHAPE.DOT, MODE.POP,
          2.6, 1.7, 0.35, 0.7, (Math.random() - 0.5) * 5
        );
      }
      sfx.crackle();
    }
    this.fx.update(dt, this.pointScale);
  }

  // ---------------- weather ----------------
  private updateWeather(dt: number): void {
    if (!this.raining) {
      this.rainNext -= dt;
      if (this.rainNext <= 0) {
        if (Math.random() < 0.35) {
          this.raining = true;
          this.rainT = 60 + Math.random() * 80;
          this.cb.onToast("Rain!", "Pitter patter... blocks love a shower.", "info");
        }
        this.rainNext = 90;
      }
    } else {
      this.rainT -= dt;
      if (this.rainT <= 0) {
        this.raining = false;
        this.rainNext = 120 + Math.random() * 120;
        // every shower leaves a rainbow behind (Dark Blocks: only now and then)
        if (!this.dark || Math.random() < 0.35) this.rainbowT = 55;
      }
    }
    if (this.raining) {
      // little sugar splashes where the sprinkles land
      this.splashT += dt * 16;
      while (this.splashT >= 1) {
        this.splashT -= 1;
        const x = this.pos.x + (Math.random() - 0.5) * 18;
        const z = this.pos.z + (Math.random() - 0.5) * 18;
        const y = this.groundBelow(x, this.pos.y + 6, z, 12);
        if (y === null) continue;
        if (this.dark) {
          // a tiny square splash where a drop lands
          this.fx.emit(
            x, y + 0.06, z, (Math.random() - 0.5) * 0.9, 1.4 + Math.random() * 0.8, (Math.random() - 0.5) * 0.9,
            0.28, 0.07, D_RAINDROP, SHAPE.SQUARE, MODE.POP, 9, 0, 0, 0, 0, 0.8
          );
          continue;
        }
        this.fx.emit(
          x, y + 0.08, z, (Math.random() - 0.5) * 0.8, 1.2 + Math.random(), (Math.random() - 0.5) * 0.8,
          0.4, 0.14, Math.random() < 0.5 ? C_WHITE : pick(PETALS), SHAPE.SPARKLE, MODE.POP, 6, 0, 0.3
        );
      }
    }
  }

  /** Top of the first solid block at or below y (loaded chunks only), or null. */
  private groundBelow(x: number, y: number, z: number, maxDrop: number): number | null {
    const bx = Math.floor(x);
    const bz = Math.floor(z);
    let by = Math.floor(y);
    for (let i = 0; i <= maxDrop && by >= 0; i++, by--) {
      if (SOLID[this.world.getBlock(bx, by, bz)] === true) return by + 1;
    }
    return null;
  }

  /**
   * Ambient bits drift slowly, so one born right at the lens would sit there
   * filling the screen as a giant blob. Keep a small bubble around the camera.
   */
  private nearCamera(x: number, z: number): boolean {
    const c = this.camera.position;
    return Math.hypot(x - c.x, z - c.z) < 3;
  }

  /** Drifting petals, pollen, bubbles and butterflies by day; fireflies at night. */
  private updateAmbient(dt: number, dayT: number, nightT: number): void {
    const fx = this.fx;
    if (!fx.hasRoom(260)) return;
    const q = this.settings.quality === 0 ? 0.55 : 1;
    const px = this.pos.x;
    const py = this.pos.y;
    const pz = this.pos.z;
    // scatter them around a spot a few steps ahead of the camera, so most of
    // them drift through the view instead of behind the player's back
    const me = this.camera.matrixWorld.elements;
    const fl = Math.hypot(me[8], me[10]) || 1;
    const ax = this.camera.position.x - (me[8] / fl) * 8;
    const az = this.camera.position.z - (me[10] / fl) * 8;
    if (this.dark) {
      // Dark Blocks: a few dust motes and the odd falling leaf by day, fireflies by night
      this.ambT += dt * q * (2.2 * dayT * (this.raining ? 0 : 1) + 7 * nightT * (this.raining ? 0.3 : 1));
      while (this.ambT >= 1) {
        this.ambT -= 1;
        const x = ax + (Math.random() - 0.5) * 24;
        const z = az + (Math.random() - 0.5) * 24;
        if (this.nearCamera(x, z)) continue;
        if (Math.random() < nightT) {
          fx.emit(
            x, py + 0.3 + Math.random() * 3.2, z, (Math.random() - 0.5) * 0.5, 0.1, (Math.random() - 0.5) * 0.5,
            3.5 + Math.random() * 3, 0.17 + Math.random() * 0.08, C_FIREFLY, SHAPE.GLOW, MODE.FLOAT, 0, 0.4, 0.75, 0.7
          );
        } else if (Math.random() < 0.7) {
          fx.emit(
            x, py + 0.4 + Math.random() * 5, z, 0.2, -0.03, 0.08, 5 + Math.random() * 3, 0.045 + Math.random() * 0.03,
            D_MOTE, SHAPE.SQUARE, MODE.FLOAT, 0, 0.3, 0, 0, 0, 0.55
          );
        } else {
          fx.emit(
            x, py + 3 + Math.random() * 5, z, 0.5, -0.4, 0.2, 6 + Math.random() * 3, 0.16 + Math.random() * 0.08,
            pick(D_LEAVES), SHAPE.LEAF, MODE.FLOAT, 0.12, 0.25, 0, 0, (Math.random() - 0.5) * 3, 0.95
          );
        }
      }
      return;
    }
    this.ambT += dt * q * (11 * dayT + 10 * nightT);
    while (this.ambT >= 1) {
      this.ambT -= 1;
      const x = ax + (Math.random() - 0.5) * 24;
      const z = az + (Math.random() - 0.5) * 24;
      if (this.nearCamera(x, z)) continue;
      if (Math.random() < nightT) {
        // fireflies: warm little lanterns bobbing near the ground
        fx.emit(
          x, py + 0.3 + Math.random() * 3.8, z, (Math.random() - 0.5) * 0.5, 0.1, (Math.random() - 0.5) * 0.5,
          3.5 + Math.random() * 3, 0.3 + Math.random() * 0.14, C_FIREFLY, SHAPE.GLOW, MODE.FLOAT, 0, 0.4, 0.75, 0.7
        );
        continue;
      }
      const y = py + 0.4 + Math.random() * 7.5;
      const r = Math.random();
      if (r < 0.42) {
        fx.emit(
          x, y, z, 0.25, -0.05, 0.1, 5 + Math.random() * 3, 0.11 + Math.random() * 0.07,
          Math.random() < 0.5 ? C_LEMON : C_WHITE, SHAPE.DOT, MODE.FLOAT, 0, 0.3, 0.2, 0, 0, 0.85
        );
      } else if (r < 0.78) {
        fx.emit(
          x, y + 1.5, z, 0.5, -0.35, 0.2, 6 + Math.random() * 3, 0.2 + Math.random() * 0.14,
          pick(PETALS), SHAPE.PETAL, MODE.FLOAT, 0.12, 0.25, 0, 0, (Math.random() - 0.5) * 3, 0.95
        );
      } else if (r < 0.92) {
        fx.emit(
          x, y, z, 0, 0.05, 0, 3 + Math.random() * 2, 0.24 + Math.random() * 0.14,
          Math.random() < 0.5 ? C_WHITE : C_LEMON, SHAPE.SPARKLE, MODE.FLOAT, 0, 0.4, 0.5, 0.85
        );
      } else {
        fx.emit(
          x, py + 0.3 + Math.random() * 2, z, 0, 0.45, 0, 5 + Math.random() * 3, 0.22 + Math.random() * 0.14,
          Math.random() < 0.5 ? C_SKY : C_PINK, SHAPE.BUBBLE, MODE.FLOAT, -0.05, 0.3, 0.15, 0, 0, 0.8
        );
      }
    }
    // butterflies keep the player company in daylight
    this.flyT += dt * q * 0.5 * dayT * (this.raining ? 0.2 : 1);
    while (this.flyT >= 1) {
      this.flyT -= 1;
      const a = Math.random() * Math.PI * 2;
      const d = 2 + Math.random() * 8;
      const x = ax + Math.cos(a) * d;
      const z = az + Math.sin(a) * d;
      const g = this.groundBelow(x, py + 5, z, 10);
      fx.emit(
        x, (g ?? py) + 0.8 + Math.random() * 1.6, z, 0, 0, 0, 9 + Math.random() * 5, 0.36 + Math.random() * 0.12,
        pick(FLUTTER), SHAPE.BUTTERFLY, MODE.FLUTTER
      );
    }
  }

  // ---------------- farming ----------------
  private updateCrops(dt: number): void {
    this.cropScanT -= dt;
    if (this.cropScanT > 0) return;
    this.cropScanT = 4;
    const px = Math.floor(this.pos.x);
    const pz = Math.floor(this.pos.z);
    for (let dx = -8; dx <= 8; dx++) {
      for (let dz = -8; dz <= 8; dz++) {
        for (let dy = -3; dy <= 3; dy++) {
          const x = px + dx;
          const y = Math.floor(this.pos.y) + dy;
          const z = pz + dz;
          const id = this.world.getBlock(x, y, z);
          if (id !== B.WHEAT_0 && id !== B.WHEAT_1) continue;
          if (Math.random() >= 0.35) continue;
          const next = id === B.WHEAT_0 ? B.WHEAT_1 : B.WHEAT_2;
          this.world.setBlock(x, y, z, next);
          this.cb.onLocalBlock?.(x, y, z, next);
        }
      }
    }
  }

  eat(blockId: number): boolean {
    const count = this.inv[blockId] ?? 0;
    const value = HUNGER_VALUE[blockId];
    if (count <= 0 || !value) return false;
    this.inv[blockId] = count - 1;
    this.hunger = Math.min(10, this.hunger + value);
    if (this.hearts > 0 && this.hearts < 10) this.hearts = Math.min(10, this.hearts + 1);
    sfx.munch();
    this.burst(this.pos.x, this.pos.y + 1.3, this.pos.z, "#ffe98a", 8, 2);
    this.cb.onToast("Yum!", "", "info");
    return true;
  }

  // ---------------- discovery scanner ----------------
  /** Name what the crosshair is on: a creature close to the aim line wins, then the block, then the sky. */
  private computeLook(): LookLabel | null {
    const dir = this.lookDir();
    let best: LookLabel | null = null;
    let bestDot = 0.9;
    const tmp = this.lookTmp;
    const consider = (kind: string, pos: THREE.Vector3, h: number) => {
      tmp.set(pos.x - this.pos.x, pos.y + h * 0.5 - (this.pos.y + 1.62), pos.z - this.pos.z);
      const dist = tmp.length();
      if (dist > 8 || dist < 0.2) return;
      const dot = tmp.divideScalar(dist).dot(dir);
      if (dot > bestDot) {
        const lab = labelForMob(kind);
        if (lab) {
          bestDot = dot;
          best = lab;
        }
      }
    };
    for (const m of this.mobs) consider(m.kind, m.group.position, m.h);
    if (this.pet) consider(this.pet.kind, this.pet.group.position, this.pet.h);
    if (best) return best;
    if (this.castRay(8, "look")) {
      const lab = labelForBlock(this.world.getBlockGen(this.hitX, this.hitY, this.hitZ));
      if (lab) return lab;
    }
    const elev = Math.sin(this.dayFrac * Math.PI * 2);
    return labelForSky(this.pitch, elev, this.raining);
  }
  private lookTmp = new THREE.Vector3();

  private updateDiscovery(dt: number): void {
    this.anchorScanT -= dt;
    if (this.anchorScanT > 0 || this.todayAnchors.size === 0) return;
    this.anchorScanT = 1.3;
    const found = new Set<string>();
    const px = Math.floor(this.pos.x);
    const py = Math.floor(this.pos.y);
    const pz = Math.floor(this.pos.z);
    let planks = 0;
    for (let dx = -3; dx <= 3; dx++)
      for (let dz = -3; dz <= 3; dz++)
        for (let dy = -2; dy <= 3; dy++) {
          const id = this.world.getBlock(px + dx, py + dy, pz + dz);
          if (LOG_BLOCKS.has(id) || LEAF_BLOCKS.has(id)) {
            found.add("tree");
            if (LOG_BLOCKS.has(id)) found.add("wood");
            else found.add("leaf");
          } else if (id === B.WATER) found.add("water");
          else if (id === B.FLOWER_R || id === B.FLOWER_Y || id === B.FLOWER_P || id === B.FLOWER_B || id === B.FLOWER_V) found.add("flower");
          else if (id === B.STONE || id === B.COBBLE) found.add("rock");
          else if (id === B.SAND) found.add("sand");
          else if (id === B.GRASS) found.add("grass");
          else if (id === B.DIRT) found.add("dirt");
          else if (id === B.SNOW) found.add("snow");
          else if (id === B.GLASS) found.add("glass");
          else if (id === B.LAMP) found.add("lamp");
          else if (id === B.GOLD || id === B.GOLDORE) found.add("gold");
          else if (id === B.DIAMOND || id === B.GEM || id === B.CRYSTAL) found.add("diamond");
          else if (id === B.CHEST) found.add("box");
          else if (id === B.LADDER) found.add("ladder");
          else if (id === B.BED) found.add("bed");
          else if (id === B.PLANK) planks++;
        }
    if (planks >= 4) found.add("house");
    if (this.raining) found.add("rain");
    if (this.pos.y < SEA - 6) found.add("cave");
    for (const m of this.mobs) {
      const d = m.group.position.distanceTo(this.pos);
      if (d >= 6) continue;
      if (m.kind === "sheep" || m.kind === "pig" || m.kind === "chicken" || m.kind === "cow" || m.kind === "horse")
        found.add(m.kind);
      else if (m.kind === "bunny") found.add("bunny");
      else if (m.kind === "zombie") found.add("zombie");
      else if (m.kind === "trader") found.add("friend");
    }
    const elev = Math.sin(this.dayFrac * Math.PI * 2);
    if (this.pitch > 0.55) {
      // looking up (positive pitch tilts the camera up)
      found.add("sky");
      found.add("cloud");
      if (elev > 0.25) found.add("sun");
      if (elev < -0.15) {
        found.add("moon");
        found.add("star");
        found.add("night");
      }
    }
    for (const a of found) {
      if (!this.todayAnchors.has(a)) continue;
      const cd = this.anchorCd.get(a) ?? -999;
      if (this.sessionSec - cd < 80) continue;
      this.anchorCd.set(a, this.sessionSec);
      this.cb.onAnchor(a);
    }
  }

  /** Nearest unopened chest within `range` blocks (XZ), searching only
   *  already-loaded chunks (world.getBlock never generates new ones). */
  private findNearestChest(range: number): THREE.Vector3 | null {
    let best: THREE.Vector3 | null = null;
    let bestD = Infinity;
    const px = Math.floor(this.pos.x);
    const py = Math.floor(this.pos.y);
    const pz = Math.floor(this.pos.z);
    for (let dx = -range; dx <= range; dx += 1)
      for (let dz = -range; dz <= range; dz += 1)
        for (let dy = -6; dy <= 6; dy += 1) {
          const x = px + dx;
          const y = py + dy;
          const z = pz + dz;
          if (this.world.getBlock(x, y, z) === B.CHEST) {
            const key = `${x},${y},${z}`;
            if (this.world.opened.has(key)) continue;
            const d = Math.hypot(dx, dy, dz);
            if (d < bestD) {
              bestD = d;
              best = new THREE.Vector3(x + 0.5, y + 1, z + 0.5);
            }
          }
        }
    return best;
  }

  /** After opening a chest, sometimes a map to another nearby chest falls out —
   *  drives the on-screen compass arrow until it expires or a chest is opened. */
  private rollTreasureMap(): void {
    if (Math.random() > 0.55) return;
    const target = this.findNearestChest(30);
    if (!target) return;
    this.treasureTarget = target;
    this.treasureT = 90;
    this.chestScanT = 0;
    sfx.chime();
    this.cb.onToast("A torn map falls out!", "It shows another chest nearby — follow the arrow!", "award");
  }

  private updateChestGlow(dt: number): void {
    this.chestScanT -= dt;
    if (this.treasureT > 0) this.treasureT = Math.max(0, this.treasureT - dt);
    if (this.chestScanT <= 0) {
      this.chestScanT = 2;
      const hunting = this.treasureT > 0;
      const best = this.findNearestChest(hunting ? 30 : 10);
      if (best) {
        this.beaconOn = best.distanceTo(this.pos) < 26;
        this.beacon.group.position.copy(best);
        if (hunting) this.treasureTarget = best;
      } else {
        this.beaconOn = false;
        if (hunting) this.treasureTarget = null;
      }
    }
    this.beacon.update(dt, this.beaconOn);
    if (this.beaconOn) {
      // a slow fountain of sparkles says "treasure here!"
      this.beaconSparkT += dt * 5;
      while (this.beaconSparkT >= 1) {
        this.beaconSparkT -= 1;
        const p = this.beacon.group.position;
        const a = Math.random() * Math.PI * 2;
        const r = 0.35 + Math.random() * 0.55;
        this.fx.emit(
          p.x + Math.cos(a) * r, p.y - 0.6 + Math.random() * 0.5, p.z + Math.sin(a) * r, 0, 0.9 + Math.random() * 0.7, 0,
          1.3 + Math.random() * 0.6, 0.2 + Math.random() * 0.1, Math.random() < 0.6 ? C_LEMON : C_PINK,
          Math.random() < 0.3 ? SHAPE.STAR : SHAPE.SPARKLE, MODE.FLOAT, 0, 0.3, 0.4, 0.6
        );
      }
    }
  }

  // ---------------- main update ----------------
  private update(dt: number): void {
    const titleMode = !this.playing;
    const elev = Math.sin(this.dayFrac * Math.PI * 2);
    const dayT = smooth(-0.15, 0.3, elev);
    const nightT = 1 - smooth(-0.35, -0.02, elev);

    if (this.playing && !this.paused && !this.dead) {
      // ---- day cycle ----
      const dayLen = Math.max(3, this.settings.dayLen || DAY_LEN_DEFAULT);
      this.dayFrac += dt / (dayLen * 60);
      if (this.dayFrac >= 1) {
        this.dayFrac -= 1;
        this.day++;
        this.cb.onNewDay(this.day);
        // some mornings simply start with a rainbow
        if (!this.dark && !this.raining && Math.random() < 0.4) this.rainbowT = 85;
      }
      if (this.prevElev > 0.06 && elev <= 0.06) {
        this.cb.onSunset();
        sfx.chime();
      }
      this.prevElev = elev;

      this.sessionSec += dt;
      this.flushT += dt;
      if (this.flushT >= 10) {
        addPlaySeconds(this.flushT);
        this.flushT = 0;
        const limit = this.settings.playLimit;
        if (limit > 0 && !this.limitFired) {
          const total = playSecToday(loadStats());
          if (total >= limit * 60) {
            this.limitFired = true;
            this.cb.onLimitReached();
          }
        }
      }

      // ---- player movement ----
      const k = this.keys;
      let mx = (k.KeyD || k.ArrowRight ? 1 : 0) - (k.KeyA || k.ArrowLeft ? 1 : 0) + this.touchMove.x;
      let mz = (k.KeyW || k.ArrowUp ? 1 : 0) - (k.KeyS || k.ArrowDown ? 1 : 0) + this.touchMove.y;
      const len = Math.hypot(mx, mz);
      if (len > 1) {
        mx /= len;
        mz /= len;
      }
      const sinY = Math.sin(this.yaw);
      const cosY = Math.cos(this.yaw);
      const wx = mx * cosY - mz * sinY;
      const wz = -mz * cosY - mx * sinY;
      const feetBlock = this.world.getBlockGen(Math.floor(this.pos.x), Math.floor(this.pos.y + 0.4), Math.floor(this.pos.z));
      const chestBlock = this.world.getBlockGen(Math.floor(this.pos.x), Math.floor(this.pos.y + 1.3), Math.floor(this.pos.z));
      this.inWater = feetBlock === B.WATER;
      // checked at two heights so climbing stays continuous along a tall ladder
      this.onLadder = CLIMBABLE.has(feetBlock) || CLIMBABLE.has(chestBlock);
      const speed = this.riding ? 7.6 : this.inWater ? 2.6 : 4.4;
      this.vel.x = wx * speed;
      this.vel.z = wz * speed;

      // jump buffer + coyote time
      this.coyote = this.onGround ? 0.12 : Math.max(0, this.coyote - dt);
      this.jumpBuf = Math.max(0, this.jumpBuf - dt);
      if (this.jumpBuf > 0 && !this.inWater && !this.onLadder && (this.onGround || this.coyote > 0)) {
        this.vel.y = 8.4;
        this.onGround = false;
        this.coyote = 0;
        this.jumpBuf = 0;
        this.fallDist = 0;
        sfx.hop();
      }

      if (this.onLadder) {
        // grab on: gravity stops entirely, hold jump to climb, let go to hang in
        // place — a five-year-old should never have to time a ladder grab.
        this.vel.y = this.keys.Space || this.climbHeld ? 3.4 : 0;
        this.fallDist = 0;
        this.jumpBuf = 0;
      } else if (this.inWater) {
        this.vel.y = Math.max(this.vel.y - 8 * dt, -3);
        if (this.keys.Space) this.vel.y = 4;
      } else {
        // terminal velocity keeps a long fall from outrunning collision
        this.vel.y = Math.max(this.vel.y - 24 * dt, -28);
      }

      const prevY = this.pos.y;
      // Substep so no single move exceeds ~0.4 blocks — otherwise a fast fall
      // steps clean over the floor and the player drops out of the world.
      const maxStep = 0.4;
      const travel = Math.max(
        Math.abs(this.vel.x * dt), Math.abs(this.vel.y * dt), Math.abs(this.vel.z * dt)
      );
      const steps = Math.max(1, Math.min(8, Math.ceil(travel / maxStep)));
      const sdt = dt / steps;
      let hitGround = false;
      for (let s = 0; s < steps; s++) {
        this.moveHorizontal(this.vel.x * sdt, this.vel.z * sdt);
        const falling = this.vel.y <= 0;
        // only a downward hit is ground; a ceiling bonk must not re-arm the jump
        if (this.collide("y", this.vel.y * sdt) && falling) {
          hitGround = true;
          break;
        }
      }
      if (hitGround) {
        const fell = this.fallDist;
        this.fallDist = 0;
        this.onGround = true;
        this.vel.y = 0;
        if (fell > 4.5 && !this.settings.friendly) {
          this.damagePlayer(Math.min(6, Math.floor(fell - 3.5)));
        }
        if (this.inWater && fell > 2) {
          sfx.splash();
          this.fx.burst(this.pos.x, this.pos.y + 0.4, this.pos.z, C_SKY, 10, 3.2);
          this.fx.burst(this.pos.x, this.pos.y + 0.5, this.pos.z, C_WHITE, 6, 2.6, SHAPE.BUBBLE, 0.26);
        } else if (fell > 0.7) {
          // soft landing: the camera dips and a ring of dust puffs out
          this.landVel -= Math.min(2.6, 0.5 + fell * 0.42);
          const n = Math.min(10, 4 + Math.floor(fell * 1.5));
          for (let i = 0; i < n; i++) {
            const a = (i / n) * Math.PI * 2 + Math.random() * 0.5;
            this.fx.emit(
              this.pos.x + Math.cos(a) * 0.25, this.pos.y + 0.08, this.pos.z + Math.sin(a) * 0.25,
              Math.cos(a) * 2.1, 0.5, Math.sin(a) * 2.1, 0.4 + Math.random() * 0.2, 0.3, C_CREAM,
              SHAPE.GLOW, MODE.PUFF, 0, 4, 0, 0, 0, 0.6
            );
          }
        }
      } else {
        this.onGround = false;
        if (this.vel.y < 0) this.fallDist += prevY - this.pos.y;
      }
      // (step-up is handled inside moveHorizontal, which verifies the player fits)
      if (this.pos.y < -8) this.resetPlayer();

      // walking bob + sparkle trail reward
      const walking = len > 0.1 && this.onGround;
      if (walking) {
        this.bobT += dt * (this.riding ? 11 : 9);
        if (this.unlocked.includes("trail") && Math.random() < dt * 12) {
          this.fx.emit(
            this.pos.x + (Math.random() - 0.5) * 0.5, this.pos.y + 0.15 + Math.random() * 0.4, this.pos.z + (Math.random() - 0.5) * 0.5,
            0, 0.5, 0, 0.8, 0.24, Math.random() < 0.5 ? C_LEMON : C_PINK, SHAPE.SPARKLE, MODE.POP, 0, 0, 0.4, 0.5
          );
        }
        // a little puff under each footfall
        const stepN = Math.floor(this.bobT / Math.PI);
        if (stepN !== this.stepN) {
          this.stepN = stepN;
          if (!this.inWater) {
            for (let i = 0; i < 2; i++) {
              this.fx.emit(
                this.pos.x + (Math.random() - 0.5) * 0.4, this.pos.y + 0.06, this.pos.z + (Math.random() - 0.5) * 0.4,
                -this.vel.x * 0.12 + (Math.random() - 0.5) * 0.5, 0.45, -this.vel.z * 0.12 + (Math.random() - 0.5) * 0.5,
                0.38, this.riding ? 0.34 : 0.22, C_CREAM, SHAPE.GLOW, MODE.PUFF, 0, 3, 0, 0, 0, 0.5
              );
            }
          }
        }
      }
      // a ledge step-up lifts the body instantly; let the eyes glide up after it
      const rise = this.pos.y - prevY;
      if (rise > 0.6 && rise < 1.3) this.stepOff -= rise;

      this.invuln = Math.max(0, this.invuln - dt);
      // Hunger drains very slowly (a full bar lasts roughly half an hour of
      // play) and only gates healing below — it never damages or ends play,
      // matching the game's no-fail-state design.
      if (this.hunger > 0 && Math.random() < dt * (1 / 210)) this.hunger -= 1;
      // gentle daytime regen — paused while hungry, so eating stays meaningful
      if (dayT > 0.7 && this.hunger > 0 && this.hearts > 0 && this.hearts < 10 && Math.random() < dt * 0.25) {
        this.hearts = Math.min(10, this.hearts + 1);
        sfx.heart();
      }

      this.updateMobs(dt, dayT);
      this.updateDiscovery(dt);
      this.updateChestGlow(dt);
      if (!this.netGuest) this.updateCrops(dt);
      this.updateWeather(dt);

      // autosave
      this.saveT += dt;
      if (this.saveT > 20) {
        this.saveT = 0;
        this.saveGame();
      }

      this.cb.onPose?.(this.pos.x, this.pos.y, this.pos.z, this.yaw, len > 0.1 && this.onGround, dt);

      // camera: gentle bob, springy landing dip, a wider view on horseback
      const kc = Math.min(1, dt * 10);
      this.bobAmp += ((walking ? 1 : 0) - this.bobAmp) * kc;
      this.eyeH += ((this.riding ? 2.45 : 1.62) - this.eyeH) * kc;
      this.stepOff *= Math.max(0, 1 - dt * 13);
      this.landVel += (-this.landDip * 150 - this.landVel * 15) * dt;
      this.landDip = Math.max(-0.4, Math.min(0.15, this.landDip + this.landVel * dt));
      this.camera.position.set(
        this.pos.x,
        this.pos.y + this.eyeH + Math.sin(this.bobT) * 0.05 * this.bobAmp + this.landDip + this.stepOff,
        this.pos.z
      );
      this.camera.rotation.set(this.pitch, this.yaw, 0);
      const fovT = this.riding ? (len > 0.1 ? 84 : 79) : 75;
      if (Math.abs(fovT - this.fovCur) > 0.02) {
        this.fovCur += (fovT - this.fovCur) * Math.min(1, dt * 4);
        this.camera.fov = this.fovCur;
        this.camera.updateProjectionMatrix();
      }
    } else if (titleMode) {
      // hero shot for the menu: a slow, low orbit looking across the land at
      // the morning sun, floating gently and never dipping into the hills
      const t = performance.now() * 0.00007;
      const cx = this.pos.x + Math.cos(t) * 25;
      const cz = this.pos.z + Math.sin(t) * 25;
      const want = Math.max(this.pos.y + 6.5, this.world.surfaceY(Math.floor(cx), Math.floor(cz)) + 5) + Math.sin(t * 2.3) * 1.2;
      this.titleCamY = this.titleCamY === 0 ? want : this.titleCamY + (want - this.titleCamY) * Math.min(1, dt * 1.5);
      this.camera.position.set(cx, this.titleCamY, cz);
      this.camera.lookAt(this.pos.x, this.pos.y + 4.5, this.pos.z);
      if (this.fovCur !== 62) {
        this.fovCur = 62;
        this.camera.fov = 62;
        this.camera.updateProjectionMatrix();
      }
      this.updateMobs(dt, 1);
      this.beacon.update(dt, false);
    }

    if (this.remotes.size) this.updateRemotes(dt);

    // ---- sky & light ----
    // The sky is drawn at viewFrac, which glides toward the real clock (or the
    // menu's fixed morning) so pressing Start is a quick, pretty time-lapse.
    const targetFrac = titleMode ? this.titleFrac : this.dayFrac;
    const dFrac = ((targetFrac - this.viewFrac + 1.5) % 1) - 0.5;
    this.viewFrac = Math.abs(dFrac) < 0.0015 ? targetFrac : (this.viewFrac + dFrac * Math.min(1, dt * 3.5) + 1) % 1;
    const rbTarget = titleMode ? (this.dark ? 0 : 0.85) : this.rainbowT > 0 ? 1 : 0;
    if (this.rainbowT > 0 && this.playing && !this.paused) this.rainbowT -= dt;
    this.rainbowAmt += (rbTarget - this.rainbowAmt) * Math.min(1, dt * 0.45);
    const bufH = this.renderer.domElement.height;
    this.pointScale = (bufH * 0.5) / Math.tan((this.camera.fov * Math.PI) / 360);
    const camP = this.camera.position;
    const sky = this.sky;
    sky.update(dt, this.camera, this.viewFrac, this.raining && !titleMode, this.rainbowAmt, bufH / 820);
    this.sunLight.position.copy(camP).addScaledVector(sky.lightDir, 60);
    this.sunLight.target.position.copy(camP);
    this.sunLight.color.copy(sky.lightColor);
    this.sunLight.intensity = sky.lightIntensity;
    this.hemi.color.copy(sky.hemiSky);
    this.hemi.groundColor.copy(sky.hemiGround);
    this.hemi.intensity = sky.hemiIntensity;
    // candy haze: the fog is exactly the horizon colour, so the land melts into the sky
    this.fog.color.copy(sky.fogColor);
    const radius = [3, 4, 6][this.settings.quality] ?? 4;
    this.fog.near = radius * 16 * 0.5;
    this.fog.far = radius * 16 * 0.98;

    // ---- world streaming ----
    this.world.stream(this.pos.x, this.pos.z, radius, this.onChunk);

    // ---- effects ----
    const live = this.playing && !this.dead;
    if (live && !this.paused) {
      const aimed = this.castRay(6, "break");
      this.cursor.aim(aimed, this.hitX, this.hitY, this.hitZ, dt);
    } else this.cursor.aim(false, 0, 0, 0, dt);
    // The held block is a mouse-and-keyboard nicety: on touch that corner
    // belongs to the big action buttons, so it would only hide behind them.
    this.held.update(
      dt, live && !this.isTouch, this.placingId() ?? B.GRASS, this.world.material.map, this.camera.aspect,
      this.camera.fov, this.bobT, window.innerHeight < 520
    );
    if (!this.paused) {
      this.rain.update(dt, this.raining && !titleMode, camP, this.pointScale);
      this.updateAmbient(dt, sky.dayT, sky.nightT);
    }
    this.updateShadows();
    this.updateParticles(dt);

    // ---- HUD ----
    this.hudT += dt;
    this.lookT -= dt;
    let lookChanged = false;
    if (this.lookT <= 0) {
      this.lookT = 0.12;
      const lk = this.playing && !this.paused && !this.dead ? this.computeLook() : null;
      lookChanged = (lk?.name ?? "") !== (this.look?.name ?? "");
      this.look = lk;
    }
    if (this.hudT > 0.25 || lookChanged) {
      this.hudT = 0;
      const hour = Math.floor((6 + this.dayFrac * 24) % 24);
      const phase: HudData["phase"] =
        elev < -0.02 ? "night" : elev > 0.3 ? "day" : this.prevElev > elev ? "sunset" : "morning";
      let treasureBearing: number | null = null;
      let treasureDist: number | null = null;
      if (this.treasureT > 0 && this.treasureTarget) {
        const fx = -Math.sin(this.yaw);
        const fz = -Math.cos(this.yaw);
        const dx = this.treasureTarget.x - this.pos.x;
        const dz = this.treasureTarget.z - this.pos.z;
        treasureDist = Math.hypot(dx, dz);
        treasureBearing = Math.atan2(fx * dz - fz * dx, fx * dx + fz * dz);
      }
      this.cb.onHud({
        hearts: this.hearts,
        hunger: this.hunger,
        treasureBearing,
        treasureDist,
        day: this.day,
        hour,
        slot: this.slot,
        phase,
        night: nightT,
        raining: this.raining,
        inv: { ...this.inv },
        x: this.pos.x,
        z: this.pos.z,
        yaw: this.yaw,
        look: this.look,
        heldExtra: this.heldExtra,
        extra: extraPocketIds(this.inv, this.hotbar),
      });
    }

    this.renderer.render(this.scene, this.camera);
  }

  /** Soft plum blobs under every creature and friend, so they sit on the ground. */
  private updateShadows(): void {
    const sh = this.shadows;
    sh.begin();
    for (const m of this.mobs) {
      const p = m.group.position;
      if (this.riding && m === this.horse) continue;
      const g = this.groundBelow(p.x, p.y + 0.4, p.z, 5);
      if (g === null) continue;
      const lift = Math.max(0, p.y - g);
      sh.add(p.x, g + 0.03, p.z, m.radius * 3.1 * Math.max(0.45, 1 - lift * 0.22));
    }
    for (const r of this.remotes.values()) {
      const g = this.groundBelow(r.pos.x, r.pos.y + 0.4, r.pos.z, 5);
      if (g === null) continue;
      sh.add(r.pos.x, g + 0.03, r.pos.z, 1.1 * Math.max(0.45, 1 - Math.max(0, r.pos.y - g) * 0.22));
    }
    sh.end();
  }

  // ---------------- multiplayer ----------------

  /** The clock, so the host can keep everyone on the same day. */
  timeInfo(): { day: number; dayFrac: number } {
    return { day: this.day, dayFrac: this.dayFrac };
  }

  /** Guests follow the host's clock rather than running one of their own. */
  setTime(day: number, dayFrac: number): void {
    if (Number.isFinite(day)) this.day = day;
    if (Number.isFinite(dayFrac)) this.dayFrac = dayFrac;
  }

  isNetGuest(): boolean {
    return this.netGuest;
  }

  /** Everything a friend needs to rebuild this exact world on their device. */
  netExportWorld(): { seed: number; day: number; dayFrac: number; edits: [number, number, number, number][]; opened: string[] } {
    return {
      seed: this.seed,
      day: this.day,
      dayFrac: this.dayFrac,
      edits: this.world.exportEdits(),
      opened: Array.from(this.world.opened),
    };
  }

  /**
   * Become a player in someone else's world: same seed, same block changes.
   * `guest` marks worlds that must never overwrite this device's own save.
   */
  netLoadWorld(
    seed: number,
    edits: [number, number, number, number][],
    opened: string[],
    day: number,
    dayFrac: number,
    guest: boolean
  ): void {
    if (guest && !this.netGuest) {
      this.saveGame(); // park the local world first
      this.homeSeed = this.seed;
    }
    this.clearWorldScene();
    this.netGuest = guest;
    this.seed = seed;
    this.world = new World(seed);
    this.world.applyEdits(edits);
    this.world.opened = new Set(opened);
    this.day = day;
    this.dayFrac = dayFrac;
    this.hearts = 10;
    this.dead = false;
    this.heldExtra = null;
    this.resetPlayer();
    this.giveStarterInv();
  }

  /**
   * Came back after a dropped connection: fold in whatever changed while we
   * were away, without yanking the player out of where they are standing.
   */
  netResync(edits: [number, number, number, number][], opened: string[], day: number, dayFrac: number): void {
    this.applyingRemote = true;
    for (const [x, y, z, id] of edits) {
      if (this.world.getBlockGen(x, y, z) !== id) this.world.setBlock(x, y, z, id);
    }
    this.applyingRemote = false;
    this.world.opened = new Set(opened);
    this.setTime(day, dayFrac);
  }

  /** Back to this device's own single-player world. */
  netLeaveWorld(): void {
    this.netClearPeers();
    if (!this.netGuest) return;
    this.netGuest = false;
    this.clearWorldScene();
    if (!this.loadSave()) {
      // Never played alone yet: go home to our own land, not the friend's.
      this.seed = this.homeSeed || this.seed;
      this.world = new World(this.seed);
      this.resetPlayer();
    }
  }

  netAddPeer(p: { id: number; name: string; color: string; x: number; y: number; z: number; yaw: number }): void {
    if (this.remotes.has(p.id)) this.netRemovePeer(p.id);
    const avatar = createAvatar(p.name, p.color);
    const pos = new THREE.Vector3(p.x, p.y, p.z);
    avatar.group.position.copy(pos);
    this.scene.add(avatar.group);
    this.remotes.set(p.id, {
      id: p.id,
      name: p.name,
      color: p.color,
      avatar,
      pos,
      target: pos.clone(),
      yaw: p.yaw,
      targetYaw: p.yaw,
      moving: false,
      walkT: 0,
      swing: 0,
    });
  }

  netRemovePeer(id: number): void {
    const r = this.remotes.get(id);
    if (!r) return;
    this.scene.remove(r.avatar.group);
    r.avatar.dispose();
    this.remotes.delete(id);
  }

  netClearPeers(): void {
    for (const id of Array.from(this.remotes.keys())) this.netRemovePeer(id);
  }

  /** One batched snapshot from the server: [id, x, y, z, yaw, moving]. */
  netApplyPoses(rows: [number, number, number, number, number, number][]): void {
    for (const [id, x, y, z, yaw, mv] of rows) {
      const r = this.remotes.get(id);
      if (!r) continue;
      r.target.set(x, y, z);
      r.targetYaw = yaw;
      r.moving = mv === 1;
      // A big jump (respawn, or a "go to friend" warp) should not be a long slide.
      if (r.pos.distanceToSquared(r.target) > 900) r.pos.copy(r.target);
    }
  }

  /** A block a friend broke or placed. Applied without echoing back to them. */
  netApplyBlock(x: number, y: number, z: number, id: number): void {
    this.applyingRemote = true;
    this.world.setBlock(x, y, z, id);
    this.applyingRemote = false;
    this.burst(x + 0.5, y + 0.5, z + 0.5, id === B.AIR ? "#cfd8e6" : "#ffe98a", 6, 2);
  }

  netApplyChest(x: number, y: number, z: number): void {
    this.applyingRemote = true;
    this.openChestNow(`${x},${y},${z}`, x, y, z);
    this.applyingRemote = false;
  }

  /** Fireworks over a friend who just said their word right. */
  netCheerAt(x: number, y: number, z: number): void {
    this.burst(x, y + 2, z, "#ffe98a", 20, 3.6);
    this.burst(x, y + 2.4, z, "#ffffff", 10, 2.6);
    this.spawnRocket(x, y + 1, z, 13, 0.85);
    sfx.sparkle();
  }

  /** Friends sorted nearest-first, with the direction to turn to face them. */
  friendList(): FriendInfo[] {
    const out: FriendInfo[] = [];
    // forward is (-sin yaw, -cos yaw); bearing is the turn needed to look at them
    const fx = -Math.sin(this.yaw);
    const fz = -Math.cos(this.yaw);
    for (const r of this.remotes.values()) {
      const dx = r.pos.x - this.pos.x;
      const dz = r.pos.z - this.pos.z;
      const dist = Math.hypot(dx, dz);
      const bearing = Math.atan2(fx * dz - fz * dx, fx * dx + fz * dz);
      out.push({ id: r.id, name: r.name, color: r.color, dist, bearing, y: r.pos.y });
    }
    return out.sort((a, b) => a.dist - b.dist);
  }

  /** Land next to a friend, on solid ground, facing them. */
  warpToFriend(id: number): boolean {
    const r = this.remotes.get(id);
    if (!r || this.dead) return false;
    const from = this.pos.clone();
    for (const [ox, oz] of [[1.5, 0], [-1.5, 0], [0, 1.5], [0, -1.5], [1.5, 1.5], [-1.5, -1.5], [0, 0]]) {
      const x = r.pos.x + ox;
      const z = r.pos.z + oz;
      const sy = this.world.surfaceY(x, z);
      const y = Math.max(sy + 1.05, r.pos.y);
      if (this.playerFits(x, y, z)) {
        this.pos.set(x, y, z);
        this.vel.set(0, 0, 0);
        this.fallDist = 0;
        this.yaw = Math.atan2(-(r.pos.x - x), -(r.pos.z - z));
        this.burst(from.x, from.y + 1, from.z, "#b8e8ff", 16, 3.2);
        this.burst(x, y + 1, z, "#b8e8ff", 16, 3.2);
        sfx.sparkle();
        return true;
      }
    }
    return false;
  }

  private updateRemotes(dt: number): void {
    const a = Math.min(1, dt * 12);
    for (const r of this.remotes.values()) {
      r.pos.lerp(r.target, a);
      let dy = r.targetYaw - r.yaw;
      while (dy > Math.PI) dy -= Math.PI * 2;
      while (dy < -Math.PI) dy += Math.PI * 2;
      r.yaw += dy * a;

      const g = r.avatar.group;
      g.position.copy(r.pos);
      // The face sits on the +Z side of the head, so add half a turn.
      r.avatar.parts.body.rotation.y = r.yaw + Math.PI;

      r.walkT += dt * 9;
      const want = r.moving ? Math.sin(r.walkT) * 0.72 : 0;
      r.swing += (want - r.swing) * Math.min(1, dt * 10);
      animateAvatar(r.avatar, dt, r.swing, r.moving);

      // Name tags shrink with distance in perspective; nudge them back up so a
      // friend across the valley is still readable.
      const d = this.camera.position.distanceTo(r.pos);
      const k = 1 + Math.min(2.2, d / 26);
      const tag = r.avatar.parts.tag;
      const base = tag.userData.baseScale as [number, number] | undefined;
      const bs = base ?? ([tag.scale.x, tag.scale.y] as [number, number]);
      if (!base) tag.userData.baseScale = bs;
      tag.scale.set(bs[0] * k, bs[1] * k, 1);
    }
  }
}

export { speak };

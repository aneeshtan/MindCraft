import * as THREE from "three";
import { World, SEA, H } from "./world";
import { B, SOLID, UNBREAKABLE, CLIMBABLE, hotbarFor, BLOCK_NAME } from "./blocks";
import {
  extrasFromInv,
  lookWordForBlock,
  lookWordForMob,
  rayHits,
  type LookWord,
} from "./look";
import { createMob, type MobKind, type MobParts } from "./mobs";
import { createAvatar, type Avatar } from "./avatar";
import {
  makeMobTextures, makeSquareSkyTexture, makeCloudTexture, makeParticleTexture, makeGlowTexture, type MobTextures,
} from "./textures";
import { sfx, speak } from "./audio";
import { addPlaySeconds, playSecToday, loadStats, type Settings, DEFAULT_SETTINGS } from "./words";

export interface LookHud {
  word: string;
  speak: string;
  emoji: string;
  anchor: string;
  today: boolean;
}

export interface HudData {
  hearts: number;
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
  look: LookHud | null;
  extras: number[];
  heldExtra: number | null;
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
  onLookSay: () => void;
  onChest: (key: string, x: number, y: number, z: number) => void;
  onLimitReached: () => void;
  onSunset: () => void;
  onVillager?: () => void;
  /** Fired after a block is successfully picked up, so the HUD can name it. */
  onPicked?: (id: number) => void;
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
}

interface Particle {
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  life: number;
  maxLife: number;
  color: THREE.Color;
  grav: number;
}

const BLOCK_PARTICLE_COLOR: Record<number, string> = {
  [B.GRASS]: "#5c9a3c", [B.DIRT]: "#8a5f3c", [B.STONE]: "#8a8a8a", [B.SAND]: "#d9cf9f",
  [B.LOG]: "#6b4f2a", [B.LEAVES]: "#3e7a1f", [B.PLANK]: "#b08a4f", [B.COBBLE]: "#7d7d7d",
  [B.GLASS]: "#cfeef4", [B.SNOW]: "#eef5fc", [B.BRICK]: "#96503f", [B.COAL]: "#3a3a40",
  [B.IRON]: "#c9987a", [B.GOLDORE]: "#e8c93f", [B.GEM]: "#d65fd6", [B.GOLD]: "#f4c53d",
  [B.FLOWER_R]: "#e04343", [B.FLOWER_Y]: "#ffd83d", [B.LAMP]: "#ffe98a", [B.CRYSTAL]: "#b06fe0",
  [B.DIAMOND]: "#5fd6d6", [B.CHEST]: "#9a6b33", [B.LADDER]: "#6b4f2a",
};

const DAY_LEN_DEFAULT = 20;
const SAVE_KEY = "wc_world_v2";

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
  /** Off-hotbar block currently held for placing (flowers, cobble, ores…). */
  private extraId: number | null = null;
  private inv: Record<number, number> = {};
  private heardPickup = new Set<number>();
  private unlocked: string[] = [];
  private settings: Settings = { ...DEFAULT_SETTINGS };

  // time
  private dayFrac = 0.03;
  private day = 1;
  private prevElev = 1;
  private sessionSec = 0;
  private flushT = 0;
  private hudT = 0;
  private saveT = 0;
  private limitFired = false;

  // sky
  private sun!: THREE.Sprite;
  private moon!: THREE.Sprite;
  private stars!: THREE.Points;
  private starMat!: THREE.PointsMaterial;
  private hemi!: THREE.HemisphereLight;
  private sunLight!: THREE.DirectionalLight;
  private clouds: THREE.Mesh[] = [];
  private fog: THREE.Fog;
  private skyDay = new THREE.Color("#79b8e8");
  private skyNight = new THREE.Color("#0a1026");
  private skyDusk = new THREE.Color("#f2925a");
  private skyCur = new THREE.Color();

  // entities
  private mobs: Mob[] = [];
  private mobTex: MobTextures;
  private spawnT = 2;
  private pet: Mob | null = null;
  private chestGlow: THREE.Sprite;
  private chestScanT = 0;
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
  private rain: THREE.Points | null = null;
  private rainGeo: THREE.BufferGeometry | null = null;

  // effects
  private particles: Particle[] = [];
  private pGeo: THREE.BufferGeometry;
  private pPoints: THREE.Points;
  private rockets: { pos: THREE.Vector3; vel: THREE.Vector3; fuse: number }[] = [];
  private chunkMeshKeys = new Set<string>();
  private sceneChunks = new Map<string, import("./world").ChunkMeshes>();
  private villagerCd = 6;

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
  private onUnload = () => this.saveGame();

  constructor(canvas: HTMLCanvasElement, cb: EngineCallbacks) {
    this.canvas = canvas;
    this.cb = cb;
    this.isTouch = typeof window !== "undefined" && ("ontouchstart" in window || navigator.maxTouchPoints > 0);
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: "high-performance" });
    this.camera = new THREE.PerspectiveCamera(75, 1, 0.1, 600);
    this.camera.rotation.order = "YXZ";
    this.fog = new THREE.Fog(this.skyDay.clone(), 40, 90);
    this.scene.fog = this.fog;
    this.tex = makeMobTextures();
    this.mobTex = this.tex;
    this.world = new World(this.seed);
    this.pGeo = new THREE.BufferGeometry();
    this.pGeo.setAttribute("position", new THREE.BufferAttribute(new Float32Array(600 * 3), 3));
    this.pGeo.setAttribute("color", new THREE.BufferAttribute(new Float32Array(600 * 3), 3));
    this.pPoints = new THREE.Points(
      this.pGeo,
      new THREE.PointsMaterial({ size: 0.22, map: makeParticleTexture(), vertexColors: true, transparent: true, depthWrite: false })
    );
    this.pPoints.frustumCulled = false;
    this.chestGlow = new THREE.Sprite(
      new THREE.SpriteMaterial({ map: makeGlowTexture("rgba(255,216,61,0.9)"), transparent: true, depthWrite: false })
    );
    this.chestGlow.scale.set(2.6, 2.6, 1);
    this.chestGlow.visible = false;
  }

  // ---------------- lifecycle ----------------
  init(): void {
    const r = this.renderer;
    r.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
    r.setSize(window.innerWidth, window.innerHeight);

    this.hemi = new THREE.HemisphereLight(0xcfe8ff, 0x6a7f5a, 1.0);
    this.sunLight = new THREE.DirectionalLight(0xfff2d8, 1.1);
    this.scene.add(this.hemi, this.sunLight, this.sunLight.target);

    this.sun = new THREE.Sprite(new THREE.SpriteMaterial({ map: makeSquareSkyTexture("#ffd83d", "#fff0a0"), fog: false }));
    this.sun.scale.set(26, 26, 1);
    this.moon = new THREE.Sprite(new THREE.SpriteMaterial({ map: makeSquareSkyTexture("#e8ecf2", "#c6ccd8"), fog: false }));
    this.moon.scale.set(19, 19, 1);
    this.scene.add(this.sun, this.moon);

    const starPos: number[] = [];
    for (let i = 0; i < 260; i++) {
      const a = Math.random() * Math.PI * 2;
      const e = Math.random() * Math.PI * 0.48 + 0.05;
      const R = 380;
      starPos.push(Math.cos(a) * Math.cos(e) * R, Math.sin(e) * R, Math.sin(a) * Math.cos(e) * R);
    }
    const sg = new THREE.BufferGeometry();
    sg.setAttribute("position", new THREE.Float32BufferAttribute(starPos, 3));
    this.starMat = new THREE.PointsMaterial({ color: 0xffffff, size: 1.7, sizeAttenuation: false, transparent: true, opacity: 0 });
    this.stars = new THREE.Points(sg, this.starMat);
    this.stars.frustumCulled = false;
    this.scene.add(this.stars);

    const cloudTex = makeCloudTexture();
    for (let i = 0; i < 5; i++) {
      const m = new THREE.Mesh(
        new THREE.PlaneGeometry(110, 110),
        new THREE.MeshBasicMaterial({ map: cloudTex, transparent: true, opacity: 0.5, depthWrite: false })
      );
      m.rotation.x = -Math.PI / 2;
      m.position.set((i - 2) * 60, 54, (i % 2) * 50 - 25);
      this.clouds.push(m);
      this.scene.add(m);
    }
    this.scene.add(this.pPoints);
    this.scene.add(this.chestGlow);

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
    this.spawnVillager();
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
    this.extraId = null;
  }

  /** Hold a collected block that is not on the 10-slot bar. */
  selectExtra(id: number): void {
    if ((this.inv[id] ?? 0) <= 0) return;
    this.extraId = id;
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
    const q = s.quality;
    this.renderer.setPixelRatio(q === 0 ? 1 : q === 1 ? Math.min(window.devicePixelRatio, 1.5) : Math.min(window.devicePixelRatio, 2));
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
    const hit = this.raycast(6);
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
    this.inv[id] = (this.inv[id] ?? 0) + 1;
    this.blocksMined++;
    sfx.breakBlock();
    this.speakPickup(id);
    this.burst(hit.x + 0.5, hit.y + 0.5, hit.z + 0.5, BLOCK_PARTICLE_COLOR[id] ?? "#888888", 14, 3.2);
    this.cb.onPicked?.(id);
    // attacking a mob with the same gesture
    this.pokeMobs();
  }

  private villagerInReach(): boolean {
    for (const m of this.mobs) {
      if (m.kind !== "villager") continue;
      const d = m.group.position.clone().sub(this.pos).setY(0);
      const dist = d.length();
      if (dist > 3.2) continue;
      if (dist < 1.8) return true;
      const look = this.lookDir().clone().setY(0);
      if (look.lengthSq() < 0.0001) return true;
      if (d.normalize().dot(look.normalize()) > 0.4) return true;
    }
    return false;
  }

  private pokeMobs(): void {
    const dir = this.lookDir();
    for (const m of this.mobs) {
      const d = m.group.position.clone().sub(this.pos).setY(0);
      if (d.length() > 3) continue;
      const look = dir.clone().setY(0).normalize();
      if (d.normalize().dot(look) > 0.55) {
        if (m.kind === "villager") {
          sfx.pop();
          this.villagerCd = 6;
          this.cb.onVillager?.();
          return;
        }
        m.hp -= 1;
        m.vel.add(look.multiplyScalar(4)).setY(3);
        sfx.hitMob();
        this.burst(m.group.position.x, m.group.position.y + m.h * 0.6, m.group.position.z, "#b8e8a0", 8, 2.6);
        if (m.hp <= 0) this.killMob(m, true);
        return;
      }
    }
  }

  useAction(): void {
    if (this.dead || this.paused) return;
    const hit = this.raycast(6);
    if (hit) {
      const id = this.world.getBlockGen(hit.x, hit.y, hit.z);
      if (id === B.CHEST) {
        const key = `${hit.x},${hit.y},${hit.z}`;
        if (!this.world.opened.has(key)) this.cb.onChest(key, hit.x, hit.y, hit.z);
        return;
      }
    }
    if (this.villagerInReach()) {
      sfx.pop();
      this.villagerCd = 6;
      this.cb.onVillager?.();
      return;
    }
    // pet the bunny
    if (this.pet) {
      const d = this.pet.group.position.distanceTo(this.pos);
      if (d < 2.2) {
        sfx.heart();
        this.burst(this.pet.group.position.x, this.pet.group.position.y + 1, this.pet.group.position.z, "#ff8ab0", 10, 2.2);
        return;
      }
    }
    this.placeBlock();
  }

  placeBlock(): void {
    if (this.dead || this.paused) return;
    const hit = this.raycast(6, "place");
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
    if (cur !== B.AIR && cur !== B.WATER && cur !== B.FLOWER_R && cur !== B.FLOWER_Y) return;
    // don't place inside the player
    const px = Math.floor(this.pos.x);
    const pz = Math.floor(this.pos.z);
    const py0 = Math.floor(this.pos.y);
    const py1 = Math.floor(this.pos.y + 1.7);
    if (px === tx && pz === tz && (ty === py0 || ty === py1)) return;
    const id = this.extraId ?? this.hotbar[this.slot];
    const count = this.inv[id] ?? 0;
    if (count <= 0) {
      this.cb.onToast(`No ${BLOCK_NAME[id]} left`, "Mine some more to collect it!", "info");
      sfx.click();
      return;
    }
    this.world.setBlock(tx, ty, tz, id);
    this.cb.onLocalBlock?.(tx, ty, tz, id);
    this.inv[id] = count - 1;
    if (this.extraId === id && (this.inv[id] ?? 0) <= 0) this.extraId = null;
    sfx.place();
    this.burst(tx + 0.5, ty + 0.5, tz + 0.5, BLOCK_PARTICLE_COLOR[id] ?? "#888888", 6, 2);
  }

  openChestNow(key: string, x: number, y: number, z: number): void {
    this.world.opened.add(key);
    this.world.setBlock(x, y, z, B.AIR);
    if (!this.applyingRemote) this.cb.onLocalChest?.(x, y, z);
    this.chestsOpenedSession++;
    sfx.chestOpen();
    this.burst(x + 0.5, y + 0.8, z + 0.5, "#ffd83d", 26, 4.5);
    this.burst(x + 0.5, y + 1.2, z + 0.5, "#ffffff", 12, 3);
    this.launchFireworks(2);
  }

  craft(needs: [number, number][], gives: [number, number]): boolean {
    for (const [id, n] of needs) if ((this.inv[id] ?? 0) < n) return false;
    for (const [id, n] of needs) this.inv[id] = (this.inv[id] ?? 0) - n;
    this.inv[gives[0]] = (this.inv[gives[0]] ?? 0) + gives[1];
    sfx.ding();
    this.burst(this.pos.x, this.pos.y + 1.4, this.pos.z, "#ffe98a", 10, 2.4);
    this.hudT = 1;
    return true;
  }

  inventory(): Record<number, number> {
    return { ...this.inv };
  }

  takeAny(ids: number[], n: number): boolean {
    let left = n;
    const have = ids.reduce((s, id) => s + (this.inv[id] ?? 0), 0);
    if (have < n) return false;
    for (const id of ids) {
      const got = this.inv[id] ?? 0;
      const take = Math.min(got, left);
      if (!take) continue;
      this.inv[id] = got - take;
      if (this.inv[id] <= 0) delete this.inv[id];
      left -= take;
      if (left <= 0) break;
    }
    if (this.extraId !== null && (this.inv[this.extraId] ?? 0) <= 0) this.extraId = null;
    this.hudT = 1;
    return true;
  }

  giveItem(id: number, n: number): void {
    if (n <= 0) return;
    this.inv[id] = (this.inv[id] ?? 0) + n;
    this.hudT = 1;
  }

  sparkleAt(x: number, y: number, z: number): void {
    sfx.sparkle();
    this.burst(x, y, z, "#ffe98a", 18, 3.6);
    this.burst(x, y + 0.4, z, "#ffffff", 8, 2.4);
  }

  launchFireworks(n: number): void {
    for (let i = 0; i < n; i++) {
      this.rockets.push({
        pos: new THREE.Vector3(this.pos.x + (Math.random() - 0.5) * 10, this.pos.y + 1, this.pos.z + (Math.random() - 0.5) * 10),
        vel: new THREE.Vector3((Math.random() - 0.5) * 2, 13 + Math.random() * 4, (Math.random() - 0.5) * 2),
        fuse: 0.9 + Math.random() * 0.4,
      });
    }
    sfx.rocket();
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
    this.world.disposeAll();
  }

  newWorld(seed: number): void {
    this.clearWorldScene();
    this.seed = seed;
    this.world = new World(seed);
    this.dayFrac = 0.03;
    this.day = 1;
    this.hearts = 10;
    this.inv = {};
    this.extraId = null;
    this.giveStarterInv();
    this.slot = 0;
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
    outer: for (let r = 0; r < 12; r++) {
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
      // keys 1-9 -> slots 0-8, and 0 reaches the 10th slot (Ladder)
      if (n >= 1 && n <= 9) this.selectSlot(n - 1);
      else if (n === 0) this.selectSlot(9);
    }
    if (e.code === "KeyE") this.cb.onEKey();
    if (e.code === "KeyF") this.cb.onLookSay();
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

  private raycast(
    maxDist: number,
    mode: "break" | "place" | "look" = "break"
  ): { x: number; y: number; z: number; n: [number, number, number]; id: number } | null {
    const o = this.pos.clone().add(new THREE.Vector3(0, 1.62, 0));
    const d = this.lookDir();
    let x = Math.floor(o.x);
    let y = Math.floor(o.y);
    let z = Math.floor(o.z);
    const stepX = d.x > 0 ? 1 : -1;
    const stepY = d.y > 0 ? 1 : -1;
    const stepZ = d.z > 0 ? 1 : -1;
    const tDX = Math.abs(1 / d.x);
    const tDY = Math.abs(1 / d.y);
    const tDZ = Math.abs(1 / d.z);
    let tMX = tDX === Infinity ? Infinity : (stepX > 0 ? x + 1 - o.x : o.x - x) * tDX;
    let tMY = tDY === Infinity ? Infinity : (stepY > 0 ? y + 1 - o.y : o.y - y) * tDY;
    let tMZ = tDZ === Infinity ? Infinity : (stepZ > 0 ? z + 1 - o.z : o.z - z) * tDZ;
    let n: [number, number, number] = [0, 0, 0];
    let t = 0;
    let water: { x: number; y: number; z: number; n: [number, number, number]; id: number } | null = null;
    while (t <= maxDist) {
      const id = this.world.getBlockGen(x, y, z);
      if (rayHits(id, mode)) return { x, y, z, n, id };
      if (mode === "look" && id === B.WATER && !water) water = { x, y, z, n, id };
      if (tMX < tMY && tMX < tMZ) {
        x += stepX;
        t = tMX;
        tMX += tDX;
        n = [-stepX, 0, 0];
      } else if (tMY < tMZ) {
        y += stepY;
        t = tMY;
        tMY += tDY;
        n = [0, -stepY, 0];
      } else {
        z += stepZ;
        t = tMZ;
        tMZ += tDZ;
        n = [0, 0, -stepZ];
      }
    }
    return mode === "look" ? water : null;
  }

  /** Name the thing under the crosshair — a creature if closer, otherwise a block. */
  private lookScan(): LookHud | null {
    const eye = new THREE.Vector3(this.pos.x, this.pos.y + 1.62, this.pos.z);
    const dir = this.lookDir();
    let bestMob: { word: LookWord; dist: number } | null = null;
    for (const m of this.mobs) {
      const to = m.group.position.clone().add(new THREE.Vector3(0, m.h * 0.5, 0)).sub(eye);
      const dist = to.length();
      if (dist > 7 || dist < 0.15) continue;
      if (to.normalize().dot(dir) < 0.78) continue;
      const word = lookWordForMob(m.kind);
      if (word && (!bestMob || dist < bestMob.dist)) bestMob = { word, dist };
    }
    const hit = this.raycast(6, "look");
    let blockDist = Infinity;
    let blockWord: LookWord | null = null;
    if (hit) {
      blockDist = Math.hypot(hit.x + 0.5 - eye.x, hit.y + 0.5 - eye.y, hit.z + 0.5 - eye.z);
      blockWord = lookWordForBlock(hit.id);
      if (!blockWord && BLOCK_NAME[hit.id]) {
        const name = BLOCK_NAME[hit.id];
        blockWord = { word: name, speak: name.split(" ")[0].toLowerCase(), emoji: "🧱", anchor: "" };
      }
    }
    const pick = bestMob && bestMob.dist + 0.4 < blockDist ? bestMob.word : blockWord;
    if (!pick) return null;
    return {
      word: pick.word,
      speak: pick.speak,
      emoji: pick.emoji,
      anchor: pick.anchor,
      today: !!pick.anchor && this.todayAnchors.has(pick.anchor),
    };
  }

  /** First time a child picks a named block this session, say its English word. */
  private speakPickup(id: number): void {
    if (this.heardPickup.has(id)) return;
    const look = lookWordForBlock(id);
    if (!look) return;
    this.heardPickup.add(id);
    speak(look.speak, { rate: 0.88 });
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
      attackCd: 0, groanT: 3 + Math.random() * 5, burnT: 0,
    };
    this.mobs.push(m);
    return m;
  }

  private spawnPet(): void {
    if (this.pet) return;
    const p = this.addMob("bunny", this.pos.x + 2, this.pos.y + 1, this.pos.z + 2);
    this.pet = p;
    this.cb.onToast("Bunny Buddy", "Your new friend hops along with you!", "award");
  }

  private spawnVillager(): void {
    if (this.mobs.some((m) => m.kind === "villager")) return;
    const a = Math.random() * Math.PI * 2;
    this.addMob("villager", this.pos.x + Math.cos(a) * 5, this.pos.y + 1, this.pos.z + Math.sin(a) * 5);
  }

  private killMob(m: Mob, byPlayer: boolean): void {
    const p = m.group.position;
    this.burst(p.x, p.y + m.h * 0.5, p.z, m.kind === "zombie" ? "#7ac96a" : "#f2f2f2", 16, 3.4);
    this.burst(p.x, p.y + m.h * 0.7, p.z, "#ffffff", 8, 2.2);
    this.scene.remove(m.group);
    this.mobs = this.mobs.filter((x) => x !== m);
    if (m.kind === "zombie") {
      sfx.zombieDie();
      if (byPlayer) this.mobsDefeated++;
    } else {
      sfx.pop();
    }
    if (this.pet === m) this.pet = null;
  }

  private updateMobs(dt: number, dayT: number): void {
    const friendly = this.settings.friendly;
    const zombiesOn = this.settings.zombies;

    this.spawnT -= dt;
    if (this.spawnT <= 0) {
      this.spawnT = 3;
      const night = dayT < 0.35;
      const zombies = this.mobs.filter((m) => m.kind === "zombie").length;
      const animals = this.mobs.filter((m) => m.kind !== "zombie" && m !== this.pet).length;
      if (night && zombiesOn && zombies < 4) this.spawnMobAt("zombie");
      if (!night && zombies === 0 && animals < 5 && Math.random() < 0.7) {
        const kinds: MobKind[] = ["sheep", "pig", "chicken"];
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
        if (Math.random() < dt * 14) this.burst(p.x, p.y + m.h * 0.8, p.z, "#ffb347", 2, 1.6);
        if (m.burnT > 2.2) {
          this.killMob(m, false);
          continue;
        }
      } else m.burnT = 0;

      m.attackCd -= dt;
      m.timer -= dt;
      m.groanT -= dt;

      if (m.kind === "zombie") {
        if (m.groanT <= 0) {
          m.groanT = 5 + Math.random() * 6;
          if (distP < 22) sfx.groan();
        }
        const chase = distP < 18;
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
      } else if (m.kind === "villager") {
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
        this.villagerCd -= dt;
        if (dd < 4.5 && this.villagerCd <= 0) {
          this.villagerCd = 14;
          this.cb.onVillager?.();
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
      } else {
        // farm animals wander
        if (m.timer <= 0) {
          m.timer = 2.5 + Math.random() * 4;
          m.dir = Math.random() * Math.PI * 2;
          m.moving = Math.random() < 0.55;
          if (distP < 16) {
            if (m.kind === "sheep") sfx.baa();
            else if (m.kind === "pig") sfx.oink();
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

      // animate limbs
      const swing = m.moving || m.kind === "zombie" ? Math.sin(performance.now() * 0.008 + p.x) * 0.55 : 0;
      if (m.parts.legL) m.parts.legL.rotation.x = swing;
      if (m.parts.legR) m.parts.legR.rotation.x = -swing;
      if (m.kind !== "zombie") {
        if (m.parts.armL) m.parts.armL.rotation.z = swing * 0.5;
        if (m.parts.armR) m.parts.armR.rotation.z = -swing * 0.5;
      }
      m.group.rotation.y = m.dir;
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
    const c = new THREE.Color(color);
    for (let i = 0; i < count; i++) {
      if (this.particles.length >= 580) this.particles.shift();
      this.particles.push({
        pos: new THREE.Vector3(x, y, z),
        vel: new THREE.Vector3((Math.random() - 0.5) * speed, Math.random() * speed * 0.9, (Math.random() - 0.5) * speed),
        life: 0.7 + Math.random() * 0.5,
        maxLife: 1.1,
        color: c,
        grav: 9,
      });
    }
  }

  private updateParticles(dt: number): void {
    for (const p of Array.from(this.particles)) {
      p.life -= dt;
      if (p.life <= 0) {
        this.particles = this.particles.filter((x) => x !== p);
        continue;
      }
      p.vel.y -= p.grav * dt;
      p.pos.addScaledVector(p.vel, dt);
    }
    const posAttr = this.pGeo.getAttribute("position") as THREE.BufferAttribute;
    const colAttr = this.pGeo.getAttribute("color") as THREE.BufferAttribute;
    for (let i = 0; i < 600; i++) {
      const p = this.particles[i];
      if (p) {
        posAttr.setXYZ(i, p.pos.x, p.pos.y, p.pos.z);
        const a = Math.min(1, p.life / 0.4);
        colAttr.setXYZ(i, p.color.r * a, p.color.g * a, p.color.b * a);
      } else {
        posAttr.setXYZ(i, 0, -1000, 0);
        colAttr.setXYZ(i, 0, 0, 0);
      }
    }
    posAttr.needsUpdate = true;
    colAttr.needsUpdate = true;

    // fireworks rockets
    for (const rk of Array.from(this.rockets)) {
      rk.fuse -= dt;
      rk.vel.y -= 4 * dt;
      rk.pos.addScaledVector(rk.vel, dt);
      if (rk.fuse <= 0) {
        const cols = ["#ff5a5a", "#ffd83d", "#6ee7ff", "#b892ff", "#7dff8a"];
        const c = cols[Math.floor(Math.random() * cols.length)];
        const cc = new THREE.Color(c);
        for (let i = 0; i < 36; i++) {
          if (this.particles.length >= 580) this.particles.shift();
          const a = Math.random() * Math.PI * 2;
          const e = (Math.random() - 0.5) * Math.PI;
          const sp = 5 + Math.random() * 4;
          this.particles.push({
            pos: rk.pos.clone(),
            vel: new THREE.Vector3(Math.cos(a) * Math.cos(e) * sp, Math.sin(e) * sp, Math.sin(a) * Math.cos(e) * sp),
            life: 0.9 + Math.random() * 0.5,
            maxLife: 1.3,
            color: cc,
            grav: 4,
          });
        }
        sfx.crackle();
        this.rockets = this.rockets.filter((x) => x !== rk);
      }
    }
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
      }
    }
    if (this.raining && !this.rain) {
      const n = 380;
      const arr = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) {
        arr[i * 3] = (Math.random() - 0.5) * 30;
        arr[i * 3 + 1] = Math.random() * 18;
        arr[i * 3 + 2] = (Math.random() - 0.5) * 30;
      }
      this.rainGeo = new THREE.BufferGeometry();
      this.rainGeo.setAttribute("position", new THREE.BufferAttribute(arr, 3));
      this.rain = new THREE.Points(
        this.rainGeo,
        new THREE.PointsMaterial({ color: 0xa8c8f0, size: 0.09, transparent: true, opacity: 0.75 })
      );
      this.rain.frustumCulled = false;
      this.scene.add(this.rain);
    }
    if (!this.raining && this.rain) {
      this.scene.remove(this.rain);
      this.rainGeo?.dispose();
      this.rain = null;
      this.rainGeo = null;
    }
    if (this.rain && this.rainGeo) {
      const attr = this.rainGeo.getAttribute("position") as THREE.BufferAttribute;
      for (let i = 0; i < attr.count; i++) {
        let y = attr.getY(i) - 26 * dt;
        if (y < -1) y = 17 + Math.random() * 2;
        attr.setY(i, y);
      }
      attr.needsUpdate = true;
      this.rain.position.set(this.pos.x, this.pos.y + 2, this.pos.z);
    }
  }

  // ---------------- discovery scanner ----------------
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
          if (id === B.LOG || id === B.LEAVES) {
            found.add("tree");
            if (id === B.LOG) found.add("wood");
            if (id === B.LEAVES) found.add("leaf");
          } else if (id === B.WATER) found.add("water");
          else if (id === B.FLOWER_R || id === B.FLOWER_Y) found.add("flower");
          else if (id === B.LADDER) found.add("ladder");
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
          else if (id === B.PLANK) planks++;
        }
    if (planks >= 4) found.add("house");
    if (this.raining) found.add("rain");
    if (this.pos.y < SEA - 6) found.add("cave");
    for (const m of this.mobs) {
      const d = m.group.position.distanceTo(this.pos);
      if (d >= 6) continue;
      if (m.kind === "sheep" || m.kind === "pig" || m.kind === "chicken") found.add(m.kind);
      else if (m.kind === "bunny") found.add("bunny");
      else if (m.kind === "zombie") found.add("zombie");
      else if (m.kind === "villager") found.add("friend");
    }
    const elev = Math.sin(this.dayFrac * Math.PI * 2);
    if (this.pitch < -0.55) {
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

  private updateChestGlow(dt: number): void {
    this.chestScanT -= dt;
    if (this.chestScanT <= 0) {
      this.chestScanT = 2;
      let best: THREE.Vector3 | null = null;
      let bestD = 26;
      const px = Math.floor(this.pos.x);
      const py = Math.floor(this.pos.y);
      const pz = Math.floor(this.pos.z);
      for (let dx = -10; dx <= 10; dx += 1)
        for (let dz = -10; dz <= 10; dz += 1)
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
      if (best) {
        this.chestGlow.visible = true;
        this.chestGlow.position.copy(best);
      } else {
        this.chestGlow.visible = false;
      }
    }
    if (this.chestGlow.visible) {
      const s = 2.3 + Math.sin(performance.now() * 0.004) * 0.5;
      this.chestGlow.scale.set(s, s, 1);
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
      const speed = this.inWater ? 2.6 : 4.4;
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
          this.burst(this.pos.x, this.pos.y + 0.4, this.pos.z, "#6b98e8", 12, 3);
        }
      } else {
        this.onGround = false;
        if (this.vel.y < 0) this.fallDist += prevY - this.pos.y;
      }
      // (step-up is handled inside moveHorizontal, which verifies the player fits)
      if (this.pos.y < -8) this.resetPlayer();

      // walking bob + sparkle trail reward
      if (len > 0.1 && this.onGround) {
        this.bobT += dt * 9;
        if (this.unlocked.includes("trail") && Math.random() < dt * 9) {
          this.burst(this.pos.x, this.pos.y + 0.3, this.pos.z, "#ffe98a", 1, 1.2);
        }
      }

      this.invuln = Math.max(0, this.invuln - dt);
      // gentle daytime regen
      if (dayT > 0.7 && this.hearts > 0 && this.hearts < 10 && Math.random() < dt * 0.25) {
        this.hearts = Math.min(10, this.hearts + 1);
        sfx.heart();
      }

      this.updateMobs(dt, dayT);
      this.updateDiscovery(dt);
      this.updateChestGlow(dt);
      this.updateWeather(dt);

      // autosave
      this.saveT += dt;
      if (this.saveT > 20) {
        this.saveT = 0;
        this.saveGame();
      }

      this.cb.onPose?.(this.pos.x, this.pos.y, this.pos.z, this.yaw, len > 0.1 && this.onGround, dt);

      // camera
      this.camera.position.set(this.pos.x, this.pos.y + 1.62 + Math.sin(this.bobT) * 0.05, this.pos.z);
      this.camera.rotation.y = this.yaw;
      this.camera.rotation.x = this.pitch;
    } else if (titleMode) {
      // cinematic orbit for the menu
      const t = performance.now() * 0.00012;
      const cx = this.pos.x + Math.cos(t) * 20;
      const cz = this.pos.z + Math.sin(t) * 20;
      const cy = this.pos.y + 9 + Math.sin(t * 1.7) * 2;
      this.camera.position.set(cx, cy, cz);
      this.camera.lookAt(this.pos.x, this.pos.y + 2, this.pos.z);
      this.updateMobs(dt, dayT);
    }

    if (this.remotes.size) this.updateRemotes(dt);

    // ---- sky & light ----
    const theta = this.dayFrac * Math.PI * 2;
    const sunDir = new THREE.Vector3(Math.cos(theta), Math.sin(theta), -0.35).normalize();
    const camP = this.camera.position;
    this.sun.position.copy(camP).addScaledVector(sunDir, 300);
    this.moon.position.copy(camP).addScaledVector(sunDir, -300);
    this.stars.position.copy(camP);
    this.starMat.opacity = nightT * 0.95;
    (this.sun.material as THREE.SpriteMaterial).opacity = 1 - nightT;
    (this.moon.material as THREE.SpriteMaterial).opacity = nightT;
    this.sunLight.position.copy(camP).addScaledVector(sunDir, 60);
    this.sunLight.target.position.copy(camP);
    this.sunLight.intensity = 0.15 + dayT * 1.05;
    this.hemi.intensity = 0.35 + dayT * 0.75;

    // sunset tint
    const duskAmt = smooth(0.02, 0.16, Math.abs(elev)) * (1 - smooth(0.16, 0.34, Math.abs(elev)));
    this.skyCur.copy(this.skyNight).lerp(this.skyDay, dayT).lerp(this.skyDusk, duskAmt * 0.55);
    if (this.raining) this.skyCur.lerp(new THREE.Color("#7a8698"), 0.45);
    this.scene.background = this.skyCur;
    this.fog.color.copy(this.skyCur);
    const radius = [3, 4, 6][this.settings.quality] ?? 4;
    this.fog.near = radius * 16 * 0.45;
    this.fog.far = radius * 16 * 0.98;
    this.camera.far = radius * 16 + 60;

    for (const c of this.clouds) {
      c.position.x += dt * 1.4;
      if (c.position.x > camP.x + 130) c.position.x -= 260;
      if (c.position.x < camP.x - 130) c.position.x += 260;
      if (c.position.z > camP.z + 130) c.position.z -= 260;
      if (c.position.z < camP.z - 130) c.position.z += 260;
      (c.material as THREE.MeshBasicMaterial).opacity = this.raining ? 0.8 : 0.5;
    }

    // ---- world streaming ----
    this.world.stream(this.pos.x, this.pos.z, radius, (key, meshes) => {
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
    });

    this.updateParticles(dt);

    // ---- HUD ----
    this.hudT += dt;
    if (this.hudT > 0.25) {
      this.hudT = 0;
      const hour = Math.floor((6 + this.dayFrac * 24) % 24);
      const phase: HudData["phase"] =
        elev < -0.02 ? "night" : elev > 0.3 ? "day" : this.prevElev > elev ? "sunset" : "morning";
      const extras = extrasFromInv(this.inv, this.hotbar);
      if (this.extraId !== null && !extras.includes(this.extraId)) this.extraId = null;
      this.cb.onHud({
        hearts: this.hearts,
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
        look: this.playing && !this.dead ? this.lookScan() : null,
        extras,
        heldExtra: this.extraId,
      });
    }

    this.renderer.render(this.scene, this.camera);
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
    this.rockets.push({
      pos: new THREE.Vector3(x, y + 1, z),
      vel: new THREE.Vector3((Math.random() - 0.5) * 2, 13, (Math.random() - 0.5) * 2),
      fuse: 0.85,
    });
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
      r.avatar.parts.legL.rotation.x = r.swing;
      r.avatar.parts.legR.rotation.x = -r.swing;
      r.avatar.parts.armL.rotation.x = -r.swing * 0.8;
      r.avatar.parts.armR.rotation.x = r.swing * 0.8;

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

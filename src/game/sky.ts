import * as THREE from "three";
import { isDark } from "./theme";

/**
 * Cotton-candy sky: a gradient dome with a soft round sun and a cream moon,
 * twinkling stars, drifting cotton-candy clouds, the odd shooting star and a
 * rainbow. Everything is procedural and lives in a handful of draw calls:
 * dome (1) + stars (1) + clouds (1, instanced) + rainbow (1) + shooting star (1).
 *
 * Colours in here are kept as raw sRGB triples and written to the framebuffer
 * unconverted, so gradients blend the way they look in a paint program. The
 * values handed back to three's lights / fog are converted properly.
 */

type RGB = readonly [number, number, number];

function hex(h: string): RGB {
  const n = parseInt(h.slice(1), 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

function mix3(out: Float32Array, a: RGB | Float32Array, b: RGB | Float32Array, t: number): void {
  out[0] = a[0] + (b[0] - a[0]) * t;
  out[1] = a[1] + (b[1] - a[1]) * t;
  out[2] = a[2] + (b[2] - a[2]) * t;
}

const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

// ---- palette keyframes: [night, dusk/dawn, day] -------------------------
const ZENITH: RGB[] = [hex("#352c86"), hex("#8f8df0"), hex("#63bdff")];
const MID: RGB[] = [hex("#5546ac"), hex("#f3a8d6"), hex("#a5dcff")];
const HORIZON: RGB[] = [hex("#8a70d2"), hex("#ffc3a0"), hex("#ffd2e6")];
const CLOUD_LIGHT: RGB[] = [hex("#bdb5f8"), hex("#fff0e2"), hex("#ffffff")];
const CLOUD_SHADE: RGB[] = [hex("#5a4cb4"), hex("#f59ac0"), hex("#e9d2ff")];
const HEMI_SKY: RGB[] = [hex("#a6a4ff"), hex("#ffe1ea"), hex("#f1f8ff")];
const HEMI_GROUND: RGB[] = [hex("#6f5fc4"), hex("#e8b6dc"), hex("#e6cdf6")];
const SUN_LIGHT: RGB[] = [hex("#c3ccff"), hex("#ffcfa6"), hex("#fff3dc")];
const RAIN_TINT: RGB = hex("#cdbff2");

// ========================================================================
// DARK BLOCKS — every tunable for the dark skin's sky and light lives here.
// Keyframes are [night, dusk/dawn, day], same as the candy ones above.
// ========================================================================
const D_ZENITH: RGB[] = [hex("#060a1c"), hex("#27357a"), hex("#3a7fe0")];
const D_MID: RGB[] = [hex("#0b1433"), hex("#d0605c"), hex("#72b0f4")];
/** the fog takes this colour: at night it stays a readable deep blue, never black */
const D_HORIZON: RGB[] = [hex("#17265a"), hex("#ff9a4a"), hex("#b7dbff")];
const D_CLOUD_LIGHT: RGB[] = [hex("#2c3963"), hex("#ffd8b4"), hex("#ffffff")];
const D_CLOUD_SHADE: RGB[] = [hex("#182146"), hex("#c9788c"), hex("#c9d6ea")];
const D_HEMI_SKY: RGB[] = [hex("#6d8cf0"), hex("#ffc9a6"), hex("#dfeaff")];
const D_HEMI_GROUND: RGB[] = [hex("#3a4a8c"), hex("#9a7468"), hex("#a9a596")];
/** [moonlight, low sun, noon sun] */
const D_SUN_LIGHT: RGB[] = [hex("#9fb6ff"), hex("#ffa869"), hex("#fff9ee")];
/** real rain: the sky and the clouds go grey */
const D_RAIN_SKY: RGB = hex("#7f8a98");
const D_RAIN_CLOUD: RGB = hex("#8a919c");
const D_SUN_CORE = hex("#fffbe0");
const D_SUN_WARM = hex("#ffd95e");
const D_MOON_COL = hex("#e9eef7");
/** Light levels (three's Lambert divides by PI: ~3.1 total is "full albedo"). */
const DARK_LIGHT = {
  hemiNight: 0.6, // sky light in deep night — the floor a child can still walk by
  hemiDay: 1.6, // sky light at noon
  sunMax: 1.45, // direct sun at noon
  moonMax: 0.22, // direct moonlight
  rainHemi: 0.3, // fraction of sky light a shower takes away (daytime)
  rainSun: 0.6, // fraction of direct sun a shower takes away
  twilight: 0.45, // how much of the day's sky light lingers while the sun is on the horizon
};
const D_STARS = 560;

const SUN_CORE = hex("#fff6c4");
const SUN_WARM = hex("#ffd27a");
const MOON_COL = hex("#fff7e0");

const DOME_VERT = /* glsl */ `
varying vec3 vDir;
void main() {
  vDir = position;
  vec4 p = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.0);
  gl_Position = p.xyww;
}`;

const DOME_FRAG = /* glsl */ `
precision highp float;
varying vec3 vDir;
uniform vec3 uZenith, uMid, uHorizon, uSunDir, uSunCore, uSunWarm, uMoonCol;
uniform float uSun, uMoon, uGlow, uTime;

void basis(vec3 n, out vec3 bx, out vec3 by) {
  vec3 up = abs(n.y) > 0.96 ? vec3(1.0, 0.0, 0.0) : vec3(0.0, 1.0, 0.0);
  bx = normalize(cross(up, n));
  by = cross(n, bx);
}

void main() {
  vec3 d = normalize(vDir);
  float h = max(d.y, 0.0);
  vec3 col = mix(uHorizon, uMid, smoothstep(0.0, 0.3, h));
  col = mix(col, uZenith, smoothstep(0.16, 0.9, h));

  float above = smoothstep(-0.05, 0.05, d.y);
  float sd = dot(d, uSunDir);

  // warm bloom hugging the horizon around a low sun (sunrise / sunset)
  float low = pow(max(sd, 0.0), 3.0) * (1.0 - smoothstep(0.0, 0.5, h));
  col = mix(col, uSunWarm, low * uGlow * 0.55);

  // ---- sun: soft halo with slow petal rays, then a creamy round disc ----
  // (chord length stands in for the angle: no acos, and the detailed part
  //  only runs on the few pixels near the sun or moon)
  float sunVis = uSun * above;
  float ang = sqrt(max(0.0, 2.0 - 2.0 * sd));
  float wide = max(0.0, 1.0 - ang * 1.25);
  col = mix(col, uSunWarm, wide * wide * wide * 0.3 * sunVis);
  if (ang < 0.26 && sunVis > 0.0) {
    vec3 bx, by;
    basis(uSunDir, bx, by);
    float a = atan(dot(d, by), dot(d, bx));
    float rays = 0.5 + 0.5 * cos(a * 12.0 + uTime * 0.2);
    float halo = 1.0 - smoothstep(0.06, 0.17 + 0.05 * rays, ang);
    float disc = 1.0 - smoothstep(0.066, 0.078, ang);
    col = mix(col, mix(uSunWarm, uSunCore, 0.55), halo * halo * 0.6 * sunVis);
    col = mix(col, uSunCore, disc * sunVis);
    // a soft blush so the sun feels friendly rather than harsh
    float rim = smoothstep(0.045, 0.074, ang) * disc;
    col = mix(col, uSunWarm, rim * 0.5 * sunVis);
  }

  // ---- moon: cream disc, lavender glow, three sleepy dimples ----
  float moonVis = uMoon * above;
  float mang = sqrt(max(0.0, 2.0 + 2.0 * sd));
  if (mang < 0.42 && moonVis > 0.0) {
    vec3 md = -uSunDir;
    vec3 mx, my;
    basis(md, mx, my);
    vec2 mp = vec2(dot(d, mx), dot(d, my)) / 0.058;
    float mglow = max(0.0, 1.0 - mang / 0.42);
    float mdisc = 1.0 - smoothstep(0.054, 0.064, mang);
    float dimple = smoothstep(0.30, 0.16, length(mp - vec2(0.30, 0.28)))
                 + smoothstep(0.22, 0.10, length(mp - vec2(-0.36, -0.10)))
                 + smoothstep(0.16, 0.07, length(mp - vec2(0.12, -0.46)));
    col = mix(col, uMoonCol, mglow * mglow * 0.4 * moonVis);
    col = mix(col, uMoonCol * (1.0 - 0.09 * dimple), mdisc * moonVis);
  }

  gl_FragColor = vec4(col, 1.0);
}`;

const STAR_VERT = /* glsl */ `
attribute vec4 aStar; // size, phase, twinkle speed, sparkle(0/1)
attribute vec3 aTint;
uniform float uTime, uPx, uAmt;
varying vec3 vTint;
varying float vA;
varying float vSpark;
void main() {
  vec3 dir = normalize(position);
  float tw = 0.62 + 0.38 * sin(uTime * aStar.z + aStar.y);
  vA = uAmt * tw * smoothstep(0.03, 0.3, dir.y);
  vTint = aTint;
  vSpark = aStar.w;
  vec4 p = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.0);
  gl_Position = p.xyww;
  gl_PointSize = aStar.x * uPx * (0.82 + 0.18 * tw);
}`;

const STAR_FRAG = /* glsl */ `
precision highp float;
varying vec3 vTint;
varying float vA;
varying float vSpark;
void main() {
  vec2 p = gl_PointCoord * 2.0 - 1.0;
  float r = length(p);
  float dot_ = smoothstep(0.55, 0.08, r);
  float glow = smoothstep(1.0, 0.0, r);
  // four-point sparkle for the big ones
  float cross_ = max(0.0, 1.0 - (abs(p.x * p.y) * 26.0 + r * 0.9));
  float core = smoothstep(0.34, 0.05, r);
  float a = mix(dot_ * 0.9 + glow * glow * 0.3, max(cross_, core) + glow * glow * 0.25, vSpark);
  gl_FragColor = vec4(vTint * a * vA, 1.0);
}`;

const CLOUD_VERT = /* glsl */ `
attribute vec3 aCloud;  // cloud centre
attribute vec4 aPuff;   // local offset xyz, puff size
attribute vec4 aLook;   // tint rgb, drift speed
uniform vec3 uCam;
uniform float uTime, uSpan;
varying vec2 vUv;
varying vec3 vTint;
varying float vFade;
varying float vHaze;
void main() {
  vUv = uv;
  vTint = aLook.rgb;
  vec2 c = aCloud.xz + vec2(uTime * aLook.a, uTime * aLook.a * 0.22);
  vec2 rel = mod(c - uCam.xz + uSpan * 0.5, uSpan) - uSpan * 0.5;
  float dist = length(rel);
  vFade = 1.0 - smoothstep(uSpan * 0.34, uSpan * 0.48, dist);
  vHaze = smoothstep(uSpan * 0.14, uSpan * 0.46, dist);
  // a slow breathing wobble keeps the puffs feeling soft and alive
  float bob = sin(uTime * 0.35 + aCloud.x * 0.13 + aPuff.x) * 0.6;
  vec3 centre = vec3(uCam.x + rel.x, aCloud.y + bob, uCam.z + rel.y) + aPuff.xyz;
  vec4 mv = viewMatrix * vec4(centre, 1.0);
  mv.xy += position.xy * aPuff.w;
  gl_Position = projectionMatrix * mv;
}`;

const CLOUD_FRAG = /* glsl */ `
precision highp float;
varying vec2 vUv;
varying vec3 vTint;
varying float vFade;
varying float vHaze;
uniform vec3 uLight, uShade, uHorizon;
uniform float uOpacity;
void main() {
  vec2 p = vUv * 2.0 - 1.0;
  float r = length(p);
  float a = smoothstep(1.0, 0.8, r);
  if (a * vFade < 0.01) discard;
  // puffy shading: bright where the puff faces up, candy-tinted underneath
  float lit = clamp(p.y * 0.7 + 0.5 + (1.0 - r) * 0.3, 0.0, 1.0);
  lit = smoothstep(0.1, 0.85, lit);
  vec3 shade = mix(uShade, vTint, 0.55);
  vec3 light = mix(uLight, uLight * (0.55 + 0.45 * vTint), 0.5);
  vec3 col = mix(shade, light, lit);
  col = mix(col, uHorizon, vHaze * 0.7);
  gl_FragColor = vec4(col, a * vFade * uOpacity);
}`;

// ---- Dark Blocks: a square pixel sun and a square pixel moon ----
const D_DOME_FRAG = /* glsl */ `
precision highp float;
varying vec3 vDir;
uniform vec3 uZenith, uMid, uHorizon, uSunDir, uSunCore, uSunWarm, uMoonCol;
uniform float uSun, uMoon, uGlow, uTime;

void basis(vec3 n, out vec3 bx, out vec3 by) {
  vec3 up = abs(n.y) > 0.96 ? vec3(1.0, 0.0, 0.0) : vec3(0.0, 1.0, 0.0);
  bx = normalize(cross(up, n));
  by = cross(n, bx);
}

void main() {
  vec3 d = normalize(vDir);
  float h = max(d.y, 0.0);
  vec3 col = mix(uHorizon, uMid, smoothstep(0.0, 0.34, h));
  col = mix(col, uZenith, smoothstep(0.14, 0.85, h));

  float above = step(-0.02, d.y);
  float sd = dot(d, uSunDir);

  // sunrise / sunset: a warm band along the horizon on the sun's side
  float low = pow(max(sd, 0.0), 2.5) * (1.0 - smoothstep(0.0, 0.42, h));
  col = mix(col, mix(uSunWarm, vec3(1.0, 0.42, 0.2), 0.45), low * uGlow * 0.6);

  // ---- sun: a flat 8x8-pixel square, pale core with a golden rim ----
  float sunVis = uSun * above;
  if (sd > 0.9 && sunVis > 0.0) {
    vec3 bx, by;
    basis(uSunDir, bx, by);
    vec2 sp = vec2(dot(d, bx), dot(d, by)) / 0.082;
    float m = max(abs(sp.x), abs(sp.y));
    if (m < 1.0) {
      vec2 cell = floor((sp * 0.5 + 0.5) * 8.0);
      float rim = (cell.x < 1.0 || cell.x > 6.0 || cell.y < 1.0 || cell.y > 6.0) ? 1.0 : 0.0;
      vec3 sc = mix(uSunCore, uSunWarm, rim);
      // sinks into the haze orange instead of staying white
      sc = mix(sc, vec3(1.0, 0.62, 0.25), uGlow * 0.55);
      col = mix(col, sc, sunVis);
    }
  }

  // ---- moon: the same square, cool grey-white with square craters ----
  float moonVis = uMoon * above;
  if (sd < -0.9 && moonVis > 0.0) {
    vec3 mx, my;
    basis(-uSunDir, mx, my);
    vec2 mp = vec2(dot(d, mx), dot(d, my)) / 0.066;
    float m = max(abs(mp.x), abs(mp.y));
    if (m < 1.0) {
      vec2 c = floor((mp * 0.5 + 0.5) * 8.0);
      float crater = 0.0;
      if (c.x >= 1.0 && c.x <= 2.0 && c.y >= 4.0 && c.y <= 5.0) crater = 1.0;
      if (c.x == 5.0 && c.y >= 5.0 && c.y <= 6.0) crater = 1.0;
      if (c.x >= 4.0 && c.x <= 5.0 && c.y == 2.0) crater = 1.0;
      if (c.x == 2.0 && c.y == 1.0) crater = 0.6;
      if (c.x == 6.0 && c.y == 3.0) crater = 0.6;
      float edge = (c.x < 1.0 || c.y < 1.0) ? 0.12 : 0.0;
      col = mix(col, uMoonCol * (1.0 - 0.24 * crater - edge), moonVis);
    }
  }

  gl_FragColor = vec4(col, 1.0);
}`;

const D_STAR_FRAG = /* glsl */ `
precision highp float;
varying vec3 vTint;
varying float vA;
varying float vSpark;
void main() {
  // one crisp square per star: no glow, no sparkle
  gl_FragColor = vec4(vTint * vA, 1.0);
}`;

// ---- Dark Blocks: clouds are flat-bottomed stacks of boxes ----
const D_CLOUD_VERT = /* glsl */ `
attribute vec3 aCloud;  // cloud centre
attribute vec3 aOff;    // box centre, relative to the cloud
attribute vec3 aBox;    // box size
uniform vec3 uCam;
uniform float uTime, uSpan, uSpeed;
varying float vFade;
varying float vHaze;
varying float vLit;
void main() {
  vec2 c = aCloud.xz + vec2(uTime * uSpeed, 0.0);
  vec2 rel = mod(c - uCam.xz + uSpan * 0.5, uSpan) - uSpan * 0.5;
  vec3 world = vec3(uCam.x + rel.x, aCloud.y, uCam.z + rel.y) + aOff + position * aBox;
  float dist = length(world.xz - uCam.xz);
  vFade = 1.0 - smoothstep(uSpan * 0.36, uSpan * 0.47, dist);
  vHaze = smoothstep(uSpan * 0.12, uSpan * 0.46, dist);
  // flat shading per face: bright top, dim underside, two tones of side
  vLit = normal.y > 0.5 ? 1.0 : normal.y < -0.5 ? 0.0 : abs(normal.x) > 0.5 ? 0.62 : 0.42;
  gl_Position = projectionMatrix * viewMatrix * vec4(world, 1.0);
}`;

const D_CLOUD_FRAG = /* glsl */ `
precision highp float;
varying float vFade;
varying float vHaze;
varying float vLit;
uniform vec3 uLight, uShade, uHorizon;
uniform float uOpacity;
void main() {
  if (vFade < 0.02) discard;
  vec3 col = mix(uShade, uLight, vLit);
  col = mix(col, uHorizon, vHaze * 0.6);
  gl_FragColor = vec4(col, vFade * uOpacity);
}`;

const RAINBOW_VERT = /* glsl */ `
varying float vR;
varying float vY;
uniform float uInner, uOuter;
void main() {
  vR = (length(position.xy) - uInner) / (uOuter - uInner);
  vY = position.y;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;

const RAINBOW_BANDS = `
  vec3 c0 = vec3(0.79, 0.70, 1.00); // lavender (inside)
  vec3 c1 = vec3(0.56, 0.83, 1.00); // sky
  vec3 c2 = vec3(0.62, 0.93, 0.77); // mint
  vec3 c3 = vec3(1.00, 0.95, 0.65); // lemon
  vec3 c4 = vec3(1.00, 0.78, 0.66); // peach
  vec3 c5 = vec3(1.00, 0.62, 0.80); // pink (outside)
`;
const D_RAINBOW_BANDS = `
  vec3 c0 = vec3(0.56, 0.36, 0.92); // violet (inside)
  vec3 c1 = vec3(0.26, 0.55, 1.00); // blue
  vec3 c2 = vec3(0.30, 0.86, 0.42); // green
  vec3 c3 = vec3(1.00, 0.92, 0.30); // yellow
  vec3 c4 = vec3(1.00, 0.60, 0.20); // orange
  vec3 c5 = vec3(0.96, 0.27, 0.24); // red (outside)
`;
const rainbowFrag = (bands: string) => /* glsl */ `
precision highp float;
varying float vR;
varying float vY;
uniform float uAmt, uOuter;
vec3 band(float t) {${bands}  float x = t * 5.0;
  vec3 c = mix(c0, c1, smoothstep(0.25, 0.75, x));
  c = mix(c, c2, smoothstep(1.25, 1.75, x));
  c = mix(c, c3, smoothstep(2.25, 2.75, x));
  c = mix(c, c4, smoothstep(3.25, 3.75, x));
  c = mix(c, c5, smoothstep(4.25, 4.75, x));
  return c;
}
void main() {
  float edge = smoothstep(0.0, 0.12, vR) * smoothstep(1.0, 0.88, vR);
  float ground = smoothstep(0.0, uOuter * 0.42, vY);
  gl_FragColor = vec4(band(vR), edge * ground * uAmt);
}`;

function v3(c: RGB): THREE.Vector3 {
  return new THREE.Vector3(c[0], c[1], c[2]);
}

export class Sky {
  /** direction TO the sun */
  readonly sunDir = new THREE.Vector3(0, 1, 0);
  /** direction TO whichever of sun / moon is lighting the world */
  readonly lightDir = new THREE.Vector3(0, 1, 0);
  readonly fogColor = new THREE.Color();
  readonly hemiSky = new THREE.Color();
  readonly hemiGround = new THREE.Color();
  readonly lightColor = new THREE.Color();
  hemiIntensity = 1;
  lightIntensity = 1;
  /** 0 = deep night, 1 = full day */
  dayT = 1;
  nightT = 0;

  private dome: THREE.Mesh;
  private domeU: Record<string, THREE.IUniform>;
  private stars: THREE.Points;
  private starU: Record<string, THREE.IUniform>;
  private clouds: THREE.Mesh;
  private cloudU!: Record<string, THREE.IUniform>;
  private rainbow: THREE.Mesh;
  private rainbowU: Record<string, THREE.IUniform>;
  private shoot: THREE.Mesh;
  private shootMat: THREE.MeshBasicMaterial;
  private shootT = -1;
  private shootNext = 6;
  private shootFrom = new THREE.Vector3();
  private shootVel = new THREE.Vector3();
  private rainMix = 0;
  private time = 0;
  private dark: boolean;

  private zen = new Float32Array(3);
  private mid = new Float32Array(3);
  private hor = new Float32Array(3);
  private tmp = new Float32Array(3);
  private tmpV = new THREE.Vector3();
  private duskT = 0;
  private key = (out: Float32Array, k: RGB[]): void => {
    mix3(out, k[0], k[2], this.dayT);
    mix3(out, out, k[1], this.duskT * 0.92);
  };

  constructor(scene: THREE.Scene) {
    const dark = (this.dark = isDark());
    // ---- dome ----
    this.domeU = {
      uZenith: { value: new THREE.Vector3() },
      uMid: { value: new THREE.Vector3() },
      uHorizon: { value: new THREE.Vector3() },
      uSunDir: { value: this.sunDir },
      uSunCore: { value: v3(dark ? D_SUN_CORE : SUN_CORE) },
      uSunWarm: { value: v3(dark ? D_SUN_WARM : SUN_WARM) },
      uMoonCol: { value: v3(dark ? D_MOON_COL : MOON_COL) },
      uSun: { value: 1 },
      uMoon: { value: 0 },
      uGlow: { value: 0 },
      uTime: { value: 0 },
    };
    this.dome = new THREE.Mesh(
      new THREE.IcosahedronGeometry(1, 3),
      new THREE.ShaderMaterial({
        vertexShader: DOME_VERT, fragmentShader: dark ? D_DOME_FRAG : DOME_FRAG, uniforms: this.domeU,
        side: THREE.BackSide, depthWrite: false, fog: false,
      })
    );
    this.dome.frustumCulled = false;
    // Drawn after the terrain, at the far plane, so the sky shader only runs
    // on pixels that are actually sky.
    this.dome.renderOrder = 1000;
    scene.add(this.dome);

    // ---- stars ----
    const N = dark ? D_STARS : 230;
    const pos = new Float32Array(N * 3);
    const star = new Float32Array(N * 4);
    const tint = new Float32Array(N * 3);
    const tints = dark
      ? [hex("#ffffff"), hex("#ffffff"), hex("#ffffff"), hex("#dbe6ff"), hex("#fff4d6")]
      : [hex("#ffffff"), hex("#fff3a6"), hex("#ffc4e0"), hex("#bfe6ff"), hex("#e0d2ff")];
    for (let i = 0; i < N; i++) {
      const a = Math.random() * Math.PI * 2;
      const y = 0.04 + Math.random() * 0.96;
      const r = Math.sqrt(1 - y * y);
      pos[i * 3] = Math.cos(a) * r;
      pos[i * 3 + 1] = y;
      pos[i * 3 + 2] = Math.sin(a) * r;
      const big = i < 24;
      if (dark) {
        // many small crisp squares; a handful are a pixel or two bigger
        star[i * 4] = big ? 4.6 + Math.random() * 1.2 : 2 + Math.random() * Math.random() * 2.2;
        star[i * 4 + 1] = Math.random() * 6.28;
        star[i * 4 + 2] = 0.6 + Math.random() * 1.6;
        star[i * 4 + 3] = 0;
      } else {
        star[i * 4] = big ? 24 + Math.random() * 18 : 5 + Math.random() * Math.random() * 9;
        star[i * 4 + 1] = Math.random() * 6.28;
        star[i * 4 + 2] = big ? 1.2 + Math.random() * 1.2 : 1.5 + Math.random() * 3;
        star[i * 4 + 3] = big ? 1 : 0;
      }
      const t = tints[Math.floor(Math.random() * tints.length)];
      // dark: dimmer little stars give the sky some depth
      const lum = dark && !big ? 0.45 + Math.random() * 0.55 : 1;
      tint[i * 3] = t[0] * lum;
      tint[i * 3 + 1] = t[1] * lum;
      tint[i * 3 + 2] = t[2] * lum;
    }
    const sg = new THREE.BufferGeometry();
    sg.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    sg.setAttribute("aStar", new THREE.BufferAttribute(star, 4));
    sg.setAttribute("aTint", new THREE.BufferAttribute(tint, 3));
    this.starU = { uTime: { value: 0 }, uPx: { value: 1 }, uAmt: { value: 0 } };
    this.stars = new THREE.Points(
      sg,
      new THREE.ShaderMaterial({
        vertexShader: STAR_VERT, fragmentShader: dark ? D_STAR_FRAG : STAR_FRAG, uniforms: this.starU,
        blending: THREE.AdditiveBlending, depthWrite: false, fog: false,
      })
    );
    this.stars.frustumCulled = false;
    this.stars.renderOrder = 1001;
    scene.add(this.stars);

    if (dark) {
      this.clouds = this.buildBlockClouds();
    } else {
      // ---- clouds: one instanced draw call of soft billboard puffs ----
      const CLOUDS = 20;
      const cloudTints = [hex("#ffffff"), hex("#ffc2e0"), hex("#c4e6ff"), hex("#dccbff"), hex("#fff1f8"), hex("#ffd9c4")];
      const aCloud: number[] = [];
      const aPuff: number[] = [];
      const aLook: number[] = [];
      const SPAN = 440;
      for (let c = 0; c < CLOUDS; c++) {
        const cx = (Math.random() - 0.5) * SPAN;
        const cz = (Math.random() - 0.5) * SPAN;
        const cy = 74 + Math.random() * 46;
        const t = cloudTints[c % cloudTints.length];
        const speed = 1.1 + Math.random() * 1.5;
        const w = 13 + Math.random() * 13;
        const stretch = 0.5 + Math.random() * 0.35;
        const turn = Math.random() * Math.PI;
        const n = 8 + Math.floor(Math.random() * 5);
        const big = 9 + Math.random() * 5;
        for (let i = 0; i < n; i++) {
          // a flat-bottomed heap that reads as a cloud from every side:
          // puffs spiral out over an oval, tallest in the middle...
          const rad = Math.sqrt((i + 0.5) / n);
          const a = i * 2.39996;
          const hump = 1 - rad * rad;
          const size = big * (0.55 + hump * 0.6 + Math.random() * 0.2);
          const lx = Math.cos(a) * rad * w;
          const lz = Math.sin(a) * rad * w * stretch;
          aCloud.push(cx, cy, cz);
          aPuff.push(lx * Math.cos(turn) - lz * Math.sin(turn), size * 0.42, lx * Math.sin(turn) + lz * Math.cos(turn), size);
          aLook.push(t[0], t[1], t[2], speed);
        }
        // ...with a few smaller scoops piled on top
        const tops = 2 + Math.floor(Math.random() * 3);
        for (let i = 0; i < tops; i++) {
          const a = Math.random() * Math.PI * 2;
          const rad = Math.random() * 0.4 * w * stretch;
          const size = big * (0.5 + Math.random() * 0.3);
          aCloud.push(cx, cy, cz);
          aPuff.push(Math.cos(a) * rad, big * (0.75 + Math.random() * 0.5), Math.sin(a) * rad, size);
          aLook.push(t[0], t[1], t[2], speed);
        }
      }
      const quad = new THREE.PlaneGeometry(2, 2);
      const cg = new THREE.InstancedBufferGeometry();
      cg.index = quad.index;
      cg.setAttribute("position", quad.getAttribute("position"));
      cg.setAttribute("uv", quad.getAttribute("uv"));
      cg.setAttribute("aCloud", new THREE.InstancedBufferAttribute(new Float32Array(aCloud), 3));
      cg.setAttribute("aPuff", new THREE.InstancedBufferAttribute(new Float32Array(aPuff), 4));
      cg.setAttribute("aLook", new THREE.InstancedBufferAttribute(new Float32Array(aLook), 4));
      cg.instanceCount = aCloud.length / 3;
      this.cloudU = {
        uCam: { value: new THREE.Vector3() },
        uTime: { value: 0 },
        uSpan: { value: SPAN },
        uLight: { value: new THREE.Vector3(1, 1, 1) },
        uShade: { value: new THREE.Vector3(1, 1, 1) },
        uHorizon: { value: this.domeU.uHorizon.value },
        uOpacity: { value: 0.96 },
      };
      this.clouds = new THREE.Mesh(
        cg,
        new THREE.ShaderMaterial({
          vertexShader: CLOUD_VERT, fragmentShader: CLOUD_FRAG, uniforms: this.cloudU,
          transparent: true, depthWrite: false, fog: false,
        })
      );
    }
    this.clouds.frustumCulled = false;
    this.clouds.renderOrder = -10;
    scene.add(this.clouds);

    // ---- rainbow ----
    const inner = 96;
    const outer = 116;
    this.rainbowU = { uAmt: { value: 0 }, uInner: { value: inner }, uOuter: { value: outer } };
    this.rainbow = new THREE.Mesh(
      new THREE.RingGeometry(inner, outer, 56, 1, 0, Math.PI),
      new THREE.ShaderMaterial({
        vertexShader: RAINBOW_VERT, fragmentShader: rainbowFrag(dark ? D_RAINBOW_BANDS : RAINBOW_BANDS), uniforms: this.rainbowU,
        transparent: true, depthWrite: false, fog: false, side: THREE.DoubleSide,
      })
    );
    this.rainbow.frustumCulled = false;
    this.rainbow.renderOrder = -20;
    this.rainbow.visible = false;
    scene.add(this.rainbow);

    // ---- shooting star ----
    const sc = document.createElement("canvas");
    sc.width = 128;
    sc.height = 16;
    const g = sc.getContext("2d")!;
    const grad = g.createLinearGradient(0, 0, 128, 0);
    grad.addColorStop(0, "rgba(255,255,255,0)");
    grad.addColorStop(0.7, dark ? "rgba(214,228,255,0.55)" : "rgba(255,214,236,0.55)");
    grad.addColorStop(1, "rgba(255,255,255,1)");
    g.fillStyle = grad;
    g.beginPath();
    g.moveTo(0, 8);
    g.quadraticCurveTo(100, 3, 124, 3);
    g.arc(122, 8, 5, -Math.PI / 2, Math.PI / 2);
    g.quadraticCurveTo(100, 13, 0, 8);
    g.fill();
    const st = new THREE.CanvasTexture(sc);
    st.colorSpace = THREE.SRGBColorSpace;
    this.shootMat = new THREE.MeshBasicMaterial({
      map: st, transparent: true, depthWrite: false, fog: false, blending: THREE.AdditiveBlending, opacity: 0,
      side: THREE.DoubleSide,
    });
    this.shoot = new THREE.Mesh(new THREE.PlaneGeometry(26, 1.6), this.shootMat);
    this.shoot.frustumCulled = false;
    this.shoot.visible = false;
    scene.add(this.shoot);
  }

  /** Dark Blocks rain clouds: pull a cloud colour toward grey, scaled to how bright it already is. */
  private rainGrey(c: Float32Array, rm: number, k: number): void {
    const l = Math.min(1, (c[0] + c[1] + c[2]) / 2.4);
    for (let i = 0; i < 3; i++) c[i] += (D_RAIN_CLOUD[i] * l * k - c[i]) * rm * 0.85;
  }

  /** Dark Blocks clouds: each one a flat slab of boxes on a grid, a few stacked on top. One draw call. */
  private buildBlockClouds(): THREE.Mesh {
    const SPAN = 520;
    const CELL = 9; // footprint of one cloud block
    const TALL = 4.5;
    const aCloud: number[] = [];
    const aOff: number[] = [];
    const aBox: number[] = [];
    for (let c = 0; c < 28; c++) {
      const cx = (Math.random() - 0.5) * SPAN;
      const cz = (Math.random() - 0.5) * SPAN;
      const cy = 88 + Math.floor(Math.random() * 3) * 9;
      // grow a blob of cells by a short random walk from the middle
      const w = 3 + Math.floor(Math.random() * 4);
      const d = 2 + Math.floor(Math.random() * 3);
      const cells = new Set<number>();
      let gx = 0;
      let gz = 0;
      const want = Math.floor(w * d * (0.55 + Math.random() * 0.3));
      for (let guard = 0; cells.size < want && guard < 200; guard++) {
        cells.add((gx + 16) * 64 + (gz + 16));
        if (Math.random() < 0.5) gx = Math.max(-w, Math.min(w, gx + (Math.random() < 0.5 ? -1 : 1)));
        else gz = Math.max(-d, Math.min(d, gz + (Math.random() < 0.5 ? -1 : 1)));
        if (Math.random() < 0.15) {
          gx = Math.round((Math.random() - 0.5) * w);
          gz = Math.round((Math.random() - 0.5) * d);
          if (!cells.has((gx + 16) * 64 + (gz + 16)) && cells.size > 0) {
            gx = 0;
            gz = 0;
          }
        }
      }
      for (const k of cells) {
        const x = Math.floor(k / 64) - 16;
        const z = (k % 64) - 16;
        aCloud.push(cx, cy, cz);
        aOff.push(x * CELL, 0, z * CELL);
        aBox.push(CELL, TALL, CELL);
        // a second storey on cells that are surrounded: flat bottom, lumpy top
        const inner =
          cells.has((x + 17) * 64 + (z + 16)) && cells.has((x + 15) * 64 + (z + 16)) &&
          cells.has((x + 16) * 64 + (z + 17)) && cells.has((x + 16) * 64 + (z + 15));
        if (inner || Math.random() < 0.12) {
          aCloud.push(cx, cy, cz);
          aOff.push(x * CELL, TALL, z * CELL);
          aBox.push(CELL, TALL, CELL);
        }
      }
    }
    const box = new THREE.BoxGeometry(1, 1, 1);
    const g = new THREE.InstancedBufferGeometry();
    g.index = box.index;
    g.setAttribute("position", box.getAttribute("position"));
    g.setAttribute("normal", box.getAttribute("normal"));
    g.setAttribute("aCloud", new THREE.InstancedBufferAttribute(new Float32Array(aCloud), 3));
    g.setAttribute("aOff", new THREE.InstancedBufferAttribute(new Float32Array(aOff), 3));
    g.setAttribute("aBox", new THREE.InstancedBufferAttribute(new Float32Array(aBox), 3));
    g.instanceCount = aCloud.length / 3;
    this.cloudU = {
      uCam: { value: new THREE.Vector3() },
      uTime: { value: 0 },
      uSpan: { value: SPAN },
      uSpeed: { value: 0.9 },
      uLight: { value: new THREE.Vector3(1, 1, 1) },
      uShade: { value: new THREE.Vector3(1, 1, 1) },
      uHorizon: { value: this.domeU.uHorizon.value },
      uOpacity: { value: 1 },
    };
    // depth is written so the boxes of a cloud sort among themselves
    return new THREE.Mesh(
      g,
      new THREE.ShaderMaterial({
        vertexShader: D_CLOUD_VERT, fragmentShader: D_CLOUD_FRAG, uniforms: this.cloudU,
        transparent: true, depthWrite: true, fog: false,
      })
    );
  }

  /**
   * @param dayFrac 0..1 clock (0 = sunrise, 0.25 = noon, 0.5 = sunset)
   * @param rain 0/1 target — eased internally
   * @param rainbow 0..1 how strongly the rainbow shows
   * @param pxScale drawing-buffer height / 820, for star sizes
   */
  update(dt: number, camera: THREE.Camera, dayFrac: number, rain: boolean, rainbow: number, pxScale: number): void {
    this.time += dt;
    const time = this.time;
    const theta = dayFrac * Math.PI * 2;
    this.sunDir.set(Math.cos(theta), Math.sin(theta), -0.38).normalize();
    const elev = Math.sin(theta);

    const dayT = smooth(-0.12, 0.3, elev);
    const nightT = 1 - smooth(-0.34, -0.04, elev);
    // strongest while the sun kisses the horizon, gone by mid-morning
    const dusk = smooth(-0.3, 0.02, elev) * (1 - smooth(0.1, 0.52, elev));
    this.dayT = dayT;
    this.nightT = nightT;
    this.rainMix += ((rain ? 1 : 0) - this.rainMix) * Math.min(1, dt * 0.6);
    const rm = this.rainMix;

    this.duskT = dusk;
    const key = this.key;
    const dark = this.dark;
    if (dark) {
      key(this.zen, D_ZENITH);
      key(this.mid, D_MID);
      key(this.hor, D_HORIZON);
      // real rain: the whole sky greys over (by night it just dims a touch)
      mix3(this.tmp, D_ZENITH[0], D_RAIN_SKY, 0.12 + 0.88 * dayT);
      mix3(this.zen, this.zen, this.tmp, rm * 0.78);
      mix3(this.mid, this.mid, this.tmp, rm * 0.72);
      mix3(this.hor, this.hor, this.tmp, rm * 0.6);
    } else {
      key(this.zen, ZENITH);
      key(this.mid, MID);
      key(this.hor, HORIZON);
      // a sugar shower keeps the sky pastel: a gentle lilac wash, never grey
      mix3(this.zen, this.zen, RAIN_TINT, rm * 0.42 * dayT);
      mix3(this.mid, this.mid, RAIN_TINT, rm * 0.3 * dayT);
    }

    (this.domeU.uZenith.value as THREE.Vector3).set(this.zen[0], this.zen[1], this.zen[2]);
    (this.domeU.uMid.value as THREE.Vector3).set(this.mid[0], this.mid[1], this.mid[2]);
    (this.domeU.uHorizon.value as THREE.Vector3).set(this.hor[0], this.hor[1], this.hor[2]);
    this.domeU.uSun.value = smooth(-0.14, 0.0, this.sunDir.y) * (1 - rm * (dark ? 0.8 : 0.35));
    this.domeU.uMoon.value = smooth(-0.1, 0.06, -this.sunDir.y);
    this.domeU.uGlow.value = dark ? dusk * (1 - rm * 0.7) : dusk;
    this.domeU.uTime.value = time;
    this.fogColor.setRGB(this.hor[0], this.hor[1], this.hor[2], THREE.SRGBColorSpace);

    // ---- lights ----
    key(this.tmp, dark ? D_HEMI_SKY : HEMI_SKY);
    this.hemiSky.setRGB(this.tmp[0], this.tmp[1], this.tmp[2], THREE.SRGBColorSpace);
    key(this.tmp, dark ? D_HEMI_GROUND : HEMI_GROUND);
    this.hemiGround.setRGB(this.tmp[0], this.tmp[1], this.tmp[2], THREE.SRGBColorSpace);
    key(this.tmp, dark ? D_SUN_LIGHT : SUN_LIGHT);
    this.lightColor.setRGB(this.tmp[0], this.tmp[1], this.tmp[2], THREE.SRGBColorSpace);
    // (three's Lambert divides by PI, so "1.0 albedo" needs ~PI of light)
    let sunI: number;
    let moonI: number;
    if (dark) {
      const L = DARK_LIGHT;
      const lit = Math.max(dayT, dusk * L.twilight);
      this.hemiIntensity = (L.hemiNight + lit * (L.hemiDay - L.hemiNight)) * (1 - rm * L.rainHemi * dayT);
      sunI = smooth(-0.06, 0.22, elev) * L.sunMax * (1 - rm * L.rainSun);
      moonI = smooth(0.02, -0.3, elev) * L.moonMax;
    } else {
      this.hemiIntensity = 1.68 + dayT * 0.57 - rm * 0.12 * dayT;
      sunI = smooth(-0.06, 0.22, elev) * 1.55 * (1 - rm * 0.3);
      moonI = smooth(0.02, -0.3, elev) * 0.85;
    }
    if (sunI >= moonI) {
      this.lightDir.copy(this.sunDir);
      // keep a low sun from raking the ground completely flat
      this.lightDir.y = Math.max(this.lightDir.y, 0.32);
    } else {
      this.lightDir.copy(this.sunDir).multiplyScalar(-1);
      this.lightDir.y = Math.max(this.lightDir.y, 0.4);
    }
    this.lightDir.normalize();
    this.lightIntensity = Math.max(sunI, moonI);

    // ---- stars ----
    // (Dark Blocks: the first stars come out while the horizon is still orange)
    const starAmt = dark ? 1 - smooth(-0.24, 0.0, elev) : nightT;
    this.starU.uAmt.value = starAmt;
    this.starU.uTime.value = time;
    this.starU.uPx.value = pxScale;
    this.stars.visible = starAmt > 0.01;

    // ---- clouds ----
    const camP = camera.position;
    (this.cloudU.uCam.value as THREE.Vector3).copy(camP);
    this.cloudU.uTime.value = time;
    key(this.tmp, dark ? D_CLOUD_LIGHT : CLOUD_LIGHT);
    if (dark) this.rainGrey(this.tmp, rm, 1);
    (this.cloudU.uLight.value as THREE.Vector3).set(this.tmp[0], this.tmp[1], this.tmp[2]);
    key(this.tmp, dark ? D_CLOUD_SHADE : CLOUD_SHADE);
    if (dark) this.rainGrey(this.tmp, rm, 0.7);
    (this.cloudU.uShade.value as THREE.Vector3).set(this.tmp[0], this.tmp[1], this.tmp[2]);

    // ---- rainbow: stands opposite the sun, always a fixed walk away ----
    const rb = rainbow * smooth(0.35, 0.8, dayT);
    this.rainbow.visible = rb > 0.01;
    if (this.rainbow.visible) {
      const hx = -this.sunDir.x;
      const hz = -this.sunDir.z;
      const hl = Math.hypot(hx, hz) || 1;
      this.rainbow.position.set(camP.x + (hx / hl) * 190, 8, camP.z + (hz / hl) * 190);
      this.rainbow.rotation.y = Math.atan2(-hx, -hz);
      this.rainbowU.uAmt.value = rb * (dark ? 0.5 : 0.7);
    }

    // ---- shooting star ----
    if (this.shootT < 0) {
      if (nightT > 0.8) {
        this.shootNext -= dt;
        if (this.shootNext <= 0) {
          this.shootNext = 9 + Math.random() * 16;
          this.shootT = 0;
          const a = Math.random() * Math.PI * 2;
          const e = 0.45 + Math.random() * 0.4;
          this.shootFrom.set(Math.cos(a) * Math.cos(e), Math.sin(e), Math.sin(a) * Math.cos(e)).multiplyScalar(240);
          const side = Math.random() < 0.5 ? 1 : -1;
          this.shootVel.set(-Math.sin(a) * side, -0.32, Math.cos(a) * side).normalize().multiplyScalar(150);
          this.shoot.visible = true;
        }
      }
    } else {
      this.shootT += dt;
      const life = 1.1;
      const k = this.shootT / life;
      if (k >= 1) {
        this.shootT = -1;
        this.shoot.visible = false;
      } else {
        const p = this.shoot.position;
        p.copy(camP).add(this.shootFrom).addScaledVector(this.shootVel, this.shootT);
        // lay the streak along its path, facing the viewer
        const x = this.tmpV.copy(this.shootVel).normalize();
        const m = this.shoot.matrix;
        const toCam = _a.copy(camP).sub(p).normalize();
        const y = _b.crossVectors(toCam, x).normalize();
        const z = _c.crossVectors(x, y);
        m.makeBasis(x, y, z);
        m.setPosition(p.x - x.x * 13, p.y - x.y * 13, p.z - x.z * 13);
        this.shoot.matrixAutoUpdate = false;
        this.shoot.matrixWorldNeedsUpdate = true;
        this.shootMat.opacity = Math.sin(k * Math.PI) * nightT;
      }
    }
  }
}

const _a = new THREE.Vector3();
const _b = new THREE.Vector3();
const _c = new THREE.Vector3();

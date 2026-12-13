import type { ReactNode, SVGProps } from "react";
import { isDark } from "../game/theme";

/**
 * The Cotton Candy icon set: chunky, round, friendly.
 *
 * Two families share one 24px grid and one stroke weight:
 *  - glyphs  (pause, book, mic…) are solid `currentColor` shapes, so they take
 *    the colour of whatever button or label they sit in;
 *  - candies (heart, trophy, gem…) carry their own pastel fill and a slightly
 *    deeper outline of the same hue — never black.
 */
interface IconProps extends SVGProps<SVGSVGElement> {
  size?: number;
}

function Svg({ size = 18, children, ...rest }: IconProps & { children: ReactNode }) {
  // Dark Blocks keeps the same glyphs but squares off their ends and corners
  const dark = isDark();
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2.6}
      strokeLinecap={dark ? "square" : "round"}
      strokeLinejoin={dark ? "miter" : "round"}
      aria-hidden="true"
      {...rest}
    >
      {children}
    </svg>
  );
}

/* ---------- Dark Blocks: pixel icons ----------
   The icons that matter most in play (hearts, food, stars, tools, the touch
   buttons) are redrawn as little bitmaps for the dark skin. Each is a few rows
   of characters; every character names a layer, and each layer becomes one
   path of 2-unit squares on the same 24-unit grid as the round set. */
function bits(rows: string[], chars: string, ox: number, oy: number, cell = 2): string {
  let d = "";
  rows.forEach((row, y) => {
    let x = 0;
    while (x < row.length) {
      if (!chars.includes(row[x])) {
        x++;
        continue;
      }
      let w = 1;
      while (x + w < row.length && chars.includes(row[x + w])) w++;
      d += `M${ox + x * cell} ${oy + y * cell}h${w * cell}v${cell}h${-w * cell}z`;
      x += w;
    }
  });
  return d;
}

export interface PxArt {
  rows: string[];
  /** layer character -> fill; listed back to front */
  fills: Record<string, string>;
  /** dark keyline around the whole shape */
  outline?: string;
  cell?: number;
}

const PX_CACHE = new WeakMap<PxArt, { all: string; layers: [string, string][] }>();

/** Draws a bitmap described as rows of layer characters (see PxArt). */
export function PixelArt({ art, size = 18, ...rest }: IconProps & { art: PxArt }) {
  let c = PX_CACHE.get(art);
  if (!c) {
    const cell = art.cell ?? 2;
    const w = Math.max(...art.rows.map((r) => r.length)) * cell;
    const h = art.rows.length * cell;
    const ox = Math.round((24 - w) / 2);
    const oy = Math.round((24 - h) / 2);
    const chars = Object.keys(art.fills);
    c = {
      all: bits(art.rows, chars.join(""), ox, oy, cell),
      layers: chars.map((ch) => [bits(art.rows, ch, ox, oy, cell), art.fills[ch]]),
    };
    PX_CACHE.set(art, c);
  }
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" shapeRendering="crispEdges" aria-hidden="true" {...rest}>
      {art.outline && <path d={c.all} fill={art.outline} stroke={art.outline} strokeWidth={2} strokeLinejoin="miter" />}
      {c.layers.map(([d, fill], i) => (
        <path key={i} d={d} fill={fill} />
      ))}
    </svg>
  );
}

const KEYLINE = "#16161c";

const PX_HEART_ROWS = [
  ".XX...XX.",
  "XLXX.XXXX",
  "XLXXXXXXX",
  "XXXXXXXXX",
  ".XXXXXXD.",
  "..XXXXD..",
  "...XXD...",
  "....D....",
];
const PX_HEART_ALL = bits(PX_HEART_ROWS, "XLD", 3, 4);
const PX_HEART_LIGHT = bits(PX_HEART_ROWS, "L", 3, 4);
const PX_HEART_SHADE = bits(PX_HEART_ROWS, "D", 3, 4);

const PX_FOOD: PxArt = {
  rows: [
    ".....MMM..",
    "....MLMMM.",
    "...MLMMMMM",
    "...MMMMMMM",
    "...MMMMMDD",
    "..BMMMMDD.",
    ".BBBMDD...",
    "BBB.......",
    "BB.B......",
  ],
  fills: { M: "#c8793a", L: "#e9a35c", D: "#96511f", B: "#f4ead6" },
  outline: KEYLINE,
};
const PX_FOOD_EMPTY: PxArt = {
  rows: PX_FOOD.rows,
  fills: { M: "rgba(0,0,0,0.5)", L: "rgba(0,0,0,0.5)", D: "rgba(0,0,0,0.5)", B: "rgba(0,0,0,0.5)" },
  outline: "rgba(22,22,28,0.85)",
};
const PX_STAR: PxArt = {
  rows: [
    "....XX....",
    "....XX....",
    "...XXXX...",
    "XXXXXXXXXX",
    ".XXXXXXXX.",
    "..XXXXXX..",
    "..XXXXXX..",
    ".XXXXXXXX.",
    ".XXX..XXX.",
    ".X......X.",
  ],
  fills: { X: "currentColor" },
};
const PX_SPARKLE: PxArt = {
  rows: ["...X...", "...X...", "..XXX..", "XXXXXXX", "..XXX..", "...X...", "...X..."],
  fills: { X: "currentColor" },
  cell: 3,
};
const PX_SUN: PxArt = {
  rows: [
    "....RR....",
    ".R......R.",
    "...XXXX...",
    "..XLLXXX..",
    "R.XLXXXX.R",
    "R.XXXXXX.R",
    "..XXXXXX..",
    "...XXXX...",
    ".R......R.",
    "....RR....",
  ],
  fills: { X: "#ffd83d", L: "#fff3a6", R: "#ffb62e" },
};
const PX_MOON: PxArt = {
  rows: [
    "...XXXX...",
    "..XXX.....",
    ".XXX....S.",
    ".XXX......",
    ".XXX......",
    ".XXXX.....",
    ".XXXXX..X.",
    "..XXXXXXX.",
    "...XXXXX..",
  ],
  fills: { X: "#c9d4ff", S: "#ffd83d" },
};
const PX_RAIN: PxArt = {
  rows: [
    "...XXX....",
    "..XXXXXX..",
    ".XXXXXXXX.",
    "XXXXXXXXXX",
    "XXXXXXXXXX",
    "..........",
    ".D..D..D..",
    "D..D..D...",
  ],
  fills: { X: "#dfe8f5", D: "#6ea8ff" },
};
const PX_TROPHY: PxArt = {
  rows: [
    ".XXXXXXXX.",
    "XXLXXXXXXX",
    "X.LXXXXX.X",
    "XXLXXXXXXX",
    "..XXXXXX..",
    "...XXXX...",
    "....DD....",
    "....DD....",
    "..DDDDDD..",
    "..XXXXXX..",
  ],
  fills: { X: "#ffd83d", L: "#fff3a6", D: "#d49a1c" },
  outline: KEYLINE,
};
const PX_HAMMER: PxArt = {
  rows: [
    ".HHHHHHHH.",
    "HLLLLLLHHH",
    "HHHHHHHHHH",
    ".DDDSSDDD.",
    "....SS....",
    "....SS....",
    "....ST....",
    "....ST....",
    "....ST....",
    "....ST....",
  ],
  fills: { H: "#b9bcc8", L: "#eceef5", D: "#7c7f8c", S: "#b9824a", T: "#8a5a2c" },
  outline: KEYLINE,
};
const PX_PICK_ROWS = [
  ".HHHHHH...",
  "..HLLLHH..",
  ".....SHHH.",
  "....SS.HH.",
  "...SS..HH.",
  "..SS....H.",
  ".SS.....H.",
  "SS........",
  "S.........",
];
const PX_PICK: PxArt = {
  rows: PX_PICK_ROWS,
  fills: { H: "#b9bcc8", L: "#eceef5", S: "#b9824a" },
  outline: KEYLINE,
};
const PX_PICK_MONO: PxArt = { rows: PX_PICK_ROWS, fills: { H: "currentColor", L: "currentColor", S: "currentColor" } };
const PX_ARROW: PxArt = {
  rows: [
    "....XX....",
    "...XXXX...",
    "..XXXXXX..",
    ".XXXXXXXX.",
    "XXXXXXXXXX",
    "...XXXX...",
    "...XXXX...",
    "...XXXX...",
    "...XXXX...",
  ],
  fills: { X: "currentColor" },
};
const PX_HAND: PxArt = {
  rows: [
    "...XX.....",
    "...XX.....",
    "...XX.....",
    "...XX.X.X.",
    "...XXXXXXX",
    "XX.XXXXXXX",
    "XXXXXXXXXX",
    ".XXXXXXXXX",
    "..XXXXXXX.",
    "..XXXXXXX.",
  ],
  fills: { X: "currentColor" },
};

const HEART_D =
  "M12 20.3c-.5 0-1-.2-1.4-.5C7 16.9 3.2 13.6 3.2 9.5c0-2.8 2.1-5 4.7-5 1.6 0 3.1.9 4.1 2.3 1-1.4 2.5-2.3 4.1-2.3 2.6 0 4.700 2.2 4.700 5 0 4.100-3.800 7.400-7.400 10.300-.400.300-.900.500-1.400.500z";

/**
 * Health heart. The test-suite counts hearts by their `fill` attribute
 * (#e8342c full, rgba(0,0,0,0.45) empty), so those stay on the path; hud.css
 * repaints them in candy colours through the `ic-heart-*` classes.
 */
export const IconHeart = ({ size = 18, empty = false, ...rest }: IconProps & { empty?: boolean }) => {
  if (isDark()) {
    // a classic red pixel heart; the pinned fill attribute is the real colour here
    return (
      <svg width={size} height={size} viewBox="0 0 24 24" shapeRendering="crispEdges" aria-hidden="true" {...rest}>
        <path d={PX_HEART_ALL} fill={KEYLINE} stroke={KEYLINE} strokeWidth={2} strokeLinejoin="miter" />
        <path d={PX_HEART_ALL} fill={empty ? "rgba(0,0,0,0.45)" : "#e8342c"} />
        {!empty && (
          <>
            <path d={PX_HEART_LIGHT} fill="#ff9a90" />
            <path d={PX_HEART_SHADE} fill="#a81f19" />
          </>
        )}
      </svg>
    );
  }
  return (
    <Svg size={size} {...rest}>
      <path className="ic-sticker" d={HEART_D} fill="#fff" stroke="#fff" strokeWidth={3.4} />
      <path
        className={empty ? "ic-heart-empty" : "ic-heart-full"}
        d={HEART_D}
        fill={empty ? "rgba(0,0,0,0.45)" : "#e8342c"}
        stroke="none"
      />
      {!empty && (
        <ellipse cx="8.2" cy="8.7" rx="2.1" ry="1.35" transform="rotate(-32 8.2 8.7)" fill="#fff" opacity="0.8" stroke="none" />
      )}
    </Svg>
  );
};

export const IconSun = ({ size = 18, ...rest }: IconProps) => {
  if (isDark()) return <PixelArt art={PX_SUN} size={size} {...rest} />;
  return (
    <Svg size={size} {...rest}>
      <path
        d="M12 2.6v2M12 19.4v2M2.600 12h2M19.400 12h2M5.400 5.400l1.400 1.400M17.200 17.200l1.400 1.400M18.600 5.400l-1.400 1.400M6.800 17.200l-1.400 1.400"
        stroke="#ffb02e"
        strokeWidth={2.4}
      />
      <circle cx="12" cy="12" r="5" fill="#ffd35c" stroke="#f5a623" strokeWidth={1.6} />
      <ellipse cx="10.300" cy="10.200" rx="1.500" ry="1" transform="rotate(-30 10.300 10.200)" fill="#fff" opacity="0.75" stroke="none" />
    </Svg>
  );
};

export const IconMoon = ({ size = 18, ...rest }: IconProps) => {
  if (isDark()) return <PixelArt art={PX_MOON} size={size} {...rest} />;
  return (
    <Svg size={size} {...rest}>
      <path d="M19.500 14.200A8 8 0 0 1 9.800 4.500a8 8 0 1 0 9.700 9.700z" fill="#d9c8ff" stroke="#9b7bf0" strokeWidth={1.7} />
      <path d="M17.500 4.200l.6 1.500 1.500.6-1.500.6-.6 1.500-.6-1.500-1.500-.6 1.500-.6z" fill="#ffd35c" stroke="#ffd35c" strokeWidth={0.8} />
    </Svg>
  );
};

export const IconStar = ({ size = 18, ...rest }: IconProps) => {
  if (isDark()) return <PixelArt art={PX_STAR} size={size} {...rest} />;
  return (
    <Svg size={size} {...rest}>
      <path
        d="M12 3.600l2.400 5.100 5.600.7-4.100 3.900 1 5.500L12 16.100l-4.900 2.700 1-5.500L4 9.400l5.600-.7z"
        fill="currentColor"
        stroke="currentColor"
        strokeWidth={2.2}
      />
    </Svg>
  );
};

export const IconPause = ({ size = 18, ...rest }: IconProps) => (
  <Svg size={size} {...rest}>
    <rect x="5.500" y="4.500" width="4.800" height="15" rx="2.400" fill="currentColor" stroke="none" />
    <rect x="13.700" y="4.500" width="4.800" height="15" rx="2.400" fill="currentColor" stroke="none" />
  </Svg>
);

export const IconPlay = ({ size = 18, ...rest }: IconProps) => (
  <Svg size={size} {...rest}>
    <path d="M8.500 6.200v11.600l9.500-5.800z" fill="currentColor" strokeWidth={3.2} />
  </Svg>
);

export const IconBook = ({ size = 18, ...rest }: IconProps) => (
  <Svg size={size} {...rest}>
    <path
      fillRule="evenodd"
      d="M4.500 5.800A2.800 2.800 0 0 1 7.300 3H18a1.500 1.500 0 0 1 1.500 1.500V16A1.500 1.500 0 0 1 18 17.500H7.300a2.800 2.800 0 0 0-2.800 2.300zM9 6.800a1 1 0 0 0-1 1v2.400a1 1 0 0 0 1 1h6a1 1 0 0 0 1-1V7.800a1 1 0 0 0-1-1z"
      fill="currentColor"
      stroke="none"
    />
    <path d="M5.800 20.300a1.800 1.800 0 0 1 1.800-1.500h11.200M7.600 21.400h11.200" strokeWidth={2} />
  </Svg>
);

export const IconTrophy = ({ size = 18, ...rest }: IconProps) => {
  if (isDark()) return <PixelArt art={PX_TROPHY} size={size} {...rest} />;
  return (
    <Svg size={size} {...rest}>
      <path d="M7.500 6H4.600a3.300 3.300 0 0 0 3.500 4M16.500 6h2.900a3.300 3.300 0 0 1-3.500 4" stroke="#f0a63a" strokeWidth={2.2} />
      <path d="M10.300 14.500h3.400v3.300h-3.400z" fill="#ffc857" stroke="#f0a63a" strokeWidth={1.6} />
      <rect x="7.800" y="17.600" width="8.400" height="3.200" rx="1.500" fill="#ffc857" stroke="#f0a63a" strokeWidth={1.6} />
      <path d="M7.200 3.800h9.600v5.400a4.800 4.800 0 0 1-9.600 0z" fill="#ffd96b" stroke="#f0a63a" strokeWidth={1.7} />
      <path d="M9.600 6v3" stroke="#fff" strokeWidth={1.8} opacity="0.85" />
    </Svg>
  );
};

export const IconX = ({ size = 18, ...rest }: IconProps) => (
  <Svg size={size} {...rest}>
    <path d="M6.500 6.500l11 11M17.500 6.500l-11 11" strokeWidth={3.4} />
  </Svg>
);

export const IconCheck = ({ size = 18, ...rest }: IconProps) => (
  <Svg size={size} {...rest}>
    <path d="M4.800 12.800l4.700 4.700L19.200 7" strokeWidth={3.6} />
  </Svg>
);

export const IconMic = ({ size = 18, ...rest }: IconProps) => (
  <Svg size={size} {...rest}>
    <rect x="8.600" y="2.600" width="6.800" height="11.400" rx="3.400" fill="currentColor" stroke="none" />
    <path d="M5.400 11.400a6.600 6.600 0 0 0 13.200 0M12 18v3.200M8.800 21.300h6.400" />
  </Svg>
);

const SPEAKER_BODY = "M4.200 9.800a1 1 0 0 1 1-1H8l3.700-3a.8.8 0 0 1 1.300.6v11.200a.8.800 0 0 1-1.300.6L8 15.200H5.200a1 1 0 0 1-1-1z";

export const IconSpeaker = ({ size = 18, ...rest }: IconProps) => (
  <Svg size={size} {...rest}>
    <path d={SPEAKER_BODY} fill="currentColor" strokeWidth={1.4} />
    <path d="M16.300 9a4.300 4.300 0 0 1 0 6M18.900 6.400a8 8 0 0 1 0 11.200" />
  </Svg>
);

export const IconRain = ({ size = 18, ...rest }: IconProps) => {
  if (isDark()) return <PixelArt art={PX_RAIN} size={size} {...rest} />;
  return (
    <Svg size={size} {...rest}>
      <path d="M7.400 17.500l-.8 2.600M12.200 17.500l-.8 2.600M17 17.500l-.8 2.600" stroke="#4aa8ee" strokeWidth={2.2} />
      <path
        d="M7 15.200a4.200 4.200 0 0 1-.4-8.400 5.600 5.600 0 0 1 10.700 1.100 3.700 3.700 0 0 1-.5 7.300z"
        fill="#bfe6ff"
        stroke="#4aa8ee"
        strokeWidth={1.7}
      />
    </Svg>
  );
};

export const IconHammer = ({ size = 18, ...rest }: IconProps) => {
  if (isDark()) return <PixelArt art={PX_HAMMER} size={size} {...rest} />;
  return (
    <Svg size={size} {...rest}>
      <path d="M12.600 9.600L5 18.200a1.700 1.700 0 0 0 2.400 2.400l8.600-7.600z" fill="#ffcfae" stroke="#e39a6b" strokeWidth={1.6} />
      <path
        d="M11 5.300l3.200-2.400a1.200 1.200 0 0 1 1.600.1l5.200 5.200a1.200 1.200 0 0 1 .1 1.600l-2.400 3.200a1.200 1.200 0 0 1-1.800.1l-6-6a1.200 1.200 0 0 1 .1-1.800z"
        fill="#d4c2ff"
        stroke="#9b7bf0"
        strokeWidth={1.6}
      />
    </Svg>
  );
};

export const IconGem = ({ size = 18, ...rest }: IconProps) => (
  <Svg size={size} {...rest}>
    <path d="M7.400 4.200h9.200l4.200 5.400L12 20.600 3.200 9.600z" fill="#a9e0ff" stroke="#4aa8ee" strokeWidth={1.7} />
    <path d="M3.600 9.600h16.800M9.600 4.600L12 9.600l2.400-5M12 20l-2.600-10.400M12 20l2.600-10.400" stroke="#4aa8ee" strokeWidth={1.2} />
    <path d="M7.600 6.400l-1.600 2" stroke="#fff" strokeWidth={1.6} opacity="0.9" />
  </Svg>
);

export const IconChest = ({ size = 18, ...rest }: IconProps) => (
  <Svg size={size} {...rest}>
    <path d="M3.600 11V8.600A4.100 4.100 0 0 1 7.700 4.500h8.600a4.100 4.100 0 0 1 4.100 4.100V11z" fill="#ffcfae" stroke="#e08f5f" strokeWidth={1.7} />
    <rect x="3.600" y="11" width="16.800" height="8.600" rx="1.800" fill="#ffb98f" stroke="#e08f5f" strokeWidth={1.7} />
    <rect x="10.200" y="9.200" width="3.600" height="4.800" rx="1.200" fill="#ffd96b" stroke="#f0a63a" strokeWidth={1.3} />
  </Svg>
);

/** "Turn your device" — a phone with two spin arrows. */
export const IconRotate = ({ size = 18, ...rest }: IconProps) => (
  <Svg size={size} {...rest}>
    <rect x="7.600" y="3.600" width="8.800" height="16.800" rx="2.400" strokeWidth={2.4} />
    <path d="M20.200 8.800a8.600 8.600 0 0 1 0 6.400M3.800 15.200a8.600 8.600 0 0 1 0-6.400" strokeWidth={2.2} />
    <path d="M20.300 15.800l-2-1.300 2.500-1zM3.700 8.200l2 1.300-2.500 1z" fill="currentColor" strokeWidth={1.2} />
  </Svg>
);

/** Two chasing arrows: refresh / shuffle. */
export const IconRefresh = ({ size = 18, ...rest }: IconProps) => (
  <Svg size={size} {...rest}>
    <path d="M19.200 11a7.300 7.300 0 0 0-13.300-3M4.800 13a7.300 7.300 0 0 0 13.300 3" />
    <path d="M5.300 3.800v4.400h4.400M18.700 20.200v-4.400h-4.400" />
  </Svg>
);

export const IconSound = ({ size = 18, muted = false, ...rest }: IconProps & { muted?: boolean }) => (
  <Svg size={size} {...rest}>
    <path d={SPEAKER_BODY} fill="currentColor" strokeWidth={1.4} />
    {muted ? <path d="M16.600 9.600l4.800 4.800M21.400 9.600l-4.800 4.800" /> : <path d="M16.300 9a4.300 4.300 0 0 1 0 6M18.900 6.400a8 8 0 0 1 0 11.200" />}
  </Svg>
);

export const IconGear = ({ size = 18, ...rest }: IconProps) => (
  <Svg size={size} {...rest}>
    <path
      d="M12 3v3M12 18v3M3 12h3M18 12h3M5.600 5.600l2.200 2.200M16.200 16.200l2.200 2.200M18.400 5.600l-2.200 2.200M7.800 16.200l-2.200 2.200"
      strokeWidth={3.6}
    />
    <path
      fillRule="evenodd"
      d="M12 5.600a6.400 6.400 0 1 0 0 12.800 6.400 6.400 0 0 0 0-12.800zm0 3.900a2.500 2.500 0 1 1 0 5 2.500 2.500 0 0 1 0-5z"
      fill="currentColor"
      stroke="none"
    />
  </Svg>
);

export const IconClock = ({ size = 18, ...rest }: IconProps) => (
  <Svg size={size} {...rest}>
    <circle cx="12" cy="12" r="8.600" />
    <path d="M12 7.400V12l3 2" />
  </Svg>
);

export const IconShield = ({ size = 18, ...rest }: IconProps) => (
  <Svg size={size} {...rest}>
    <path
      d="M12 2.800l7 2.600a1 1 0 0 1 .7 1v4.800c0 4.900-3.100 8.200-7.300 9.700a1.200 1.200 0 0 1-.8 0c-4.200-1.500-7.300-4.800-7.300-9.700V6.400a1 1 0 0 1 .7-1z"
      fill="#a6f2cf"
      stroke="#36b884"
      strokeWidth={1.7}
    />
    <path d="M8.600 12l2.400 2.400 4.400-4.800" stroke="#fff" strokeWidth={2.600} />
  </Svg>
);

export const IconLeaf = ({ size = 18, ...rest }: IconProps) => (
  <Svg size={size} {...rest}>
    <path d="M5.200 18.800C4.200 10 10 4.400 19.800 4.200c.6 9.400-4.400 15.200-12.800 14.800z" fill="#a6f2cf" stroke="#36b884" strokeWidth={1.7} />
    <path d="M4.400 20.400c2.600-4.800 6.200-8 10.600-10" stroke="#36b884" strokeWidth={1.7} />
  </Svg>
);

export const IconInstall = ({ size = 18, ...rest }: IconProps) => (
  <Svg size={size} {...rest}>
    <path d="M12 3.600v10.200M7.600 9.800l4.400 4.400 4.400-4.400" strokeWidth={3} />
    <path d="M4.600 16.600v1.800a2 2 0 0 0 2 2h10.800a2 2 0 0 0 2-2v-1.800" />
  </Svg>
);

/** `mono` draws the tool in currentColor for use on a coloured button. */
export const IconPick = ({ size = 18, mono = false, ...rest }: IconProps & { mono?: boolean }) => {
  if (isDark()) return <PixelArt art={mono ? PX_PICK_MONO : PX_PICK} size={size} {...rest} />;
  return (
    <Svg size={size} {...rest}>
      <path d="M13.600 10.400L5 19" stroke={mono ? "currentColor" : "#e8a57a"} strokeWidth={3.4} />
      <path
        d="M8.200 4.600c4.600-1.800 9.800.4 12 4.800.3.600-.3 1.200-.9.9-3.300-1.600-6.700-1.600-9.700.2-.500.300-1.100.200-1.500-.300-.900-1.300-1.200-3.400-.6-4.800.1-.400.400-.700.700-.800z"
        fill={mono ? "currentColor" : "#d4c2ff"}
        stroke={mono ? "currentColor" : "#9b7bf0"}
        strokeWidth={mono ? 1.2 : 1.6}
      />
    </Svg>
  );
};

/** A friendly pointing hand: "use this / put it here". */
export const IconHand = ({ size = 18, ...rest }: IconProps) => {
  if (isDark()) return <PixelArt art={PX_HAND} size={size} {...rest} />;
  return (
    <Svg size={size} {...rest}>
      <path
        d="M10.200 3.400a1.800 1.800 0 0 1 1.800 1.800v5.600l4.700.9a2.600 2.600 0 0 1 2.100 2.900l-.5 3.600a3.200 3.200 0 0 1-3.200 2.800h-3.700a3.200 3.200 0 0 1-2.600-1.300l-3.400-4.600a1.600 1.600 0 0 1 2.300-2.200l.7.700V5.200a1.800 1.800 0 0 1 1.800-1.800z"
        fill="currentColor"
        strokeWidth={1.4}
      />
    </Svg>
  );
};

export const IconArrowUp = ({ size = 18, ...rest }: IconProps) => {
  if (isDark()) return <PixelArt art={PX_ARROW} size={size} {...rest} />;
  return (
    <Svg size={size} {...rest}>
      <path d="M12 4.200l7.200 8h-4.900v7.200H9.700v-7.200H4.800z" fill="currentColor" strokeWidth={2.2} />
    </Svg>
  );
};

/**
 * Hunger pip. Still exported as IconWheat, now drawn as a little cookie —
 * a round shape reads far better than an ear of wheat at 16px.
 */
export const IconWheat = ({ size = 18, empty = false, ...rest }: IconProps & { empty?: boolean }) => {
  if (isDark()) return <PixelArt art={empty ? PX_FOOD_EMPTY : PX_FOOD} size={size} {...rest} />;
  return (
    <Svg size={size} {...rest}>
      <circle className="ic-sticker" cx="12" cy="12" r="9.600" fill="#fff" stroke="none" />
      <circle
        cx="12"
        cy="12"
        r="8"
        fill={empty ? "rgba(201,179,255,0.5)" : "#ffc56e"}
        stroke={empty ? "rgba(155,123,240,0.35)" : "#eea03c"}
        strokeWidth={1.5}
      />
      {!empty && (
        <>
          <circle cx="9" cy="9.400" r="1.500" fill="#b9744f" stroke="none" />
          <circle cx="14.800" cy="10.800" r="1.300" fill="#b9744f" stroke="none" />
          <circle cx="10.600" cy="14.800" r="1.400" fill="#b9744f" stroke="none" />
          <circle cx="15" cy="15.400" r="1" fill="#b9744f" stroke="none" />
          <path d="M7.200 7.200a6.600 6.600 0 0 1 3-2" stroke="#fff" strokeWidth={1.5} opacity="0.8" />
        </>
      )}
    </Svg>
  );
};

export const IconGamepad = ({ size = 18, ...rest }: IconProps) => (
  <Svg size={size} {...rest}>
    <path
      d="M7.400 7.200h9.200a5 5 0 0 1 5 5v1.600a3.800 3.800 0 0 1-6.800 2.300l-.5-.7H9.700l-.5.7a3.800 3.800 0 0 1-6.800-2.300v-1.600a5 5 0 0 1 5-5z"
      fill="#a9e0ff"
      stroke="#4aa8ee"
      strokeWidth={1.7}
    />
    <path d="M7.600 10.200v3.600M5.800 12h3.600" stroke="#fff" strokeWidth={2} />
    <circle cx="15.400" cy="10.800" r="1.300" fill="#ff8fc7" stroke="none" />
    <circle cx="18" cy="13.200" r="1.300" fill="#ffd35c" stroke="none" />
  </Svg>
);

export const IconFriends = ({ size = 18, ...rest }: IconProps) => (
  <Svg size={size} {...rest}>
    <circle cx="16.600" cy="8.200" r="2.600" fill="currentColor" stroke="none" opacity="0.75" />
    <path d="M14.600 19.600h6a1 1 0 0 0 1-1.100c-.3-2.700-2.300-4.700-5-4.700-.9 0-1.700.2-2.400.6" fill="currentColor" stroke="none" opacity="0.75" />
    <circle cx="9" cy="7.800" r="3.400" fill="currentColor" stroke="none" />
    <path d="M3.400 19.600h11.200a1 1 0 0 0 1-1.200c-.5-3.300-3.200-5.600-6.600-5.600s-6.100 2.300-6.600 5.600a1 1 0 0 0 1 1.200z" fill="currentColor" stroke="none" />
  </Svg>
);

export const IconLock = ({ size = 18, ...rest }: IconProps) => (
  <Svg size={size} {...rest}>
    <path d="M8 10.600V8a4 4 0 0 1 8 0v2.600" />
    <rect x="5" y="10.400" width="14" height="10.200" rx="3" fill="currentColor" stroke="none" />
  </Svg>
);

export const IconBackspace = ({ size = 18, ...rest }: IconProps) => (
  <Svg size={size} {...rest}>
    <path d="M9.200 5.400h9.600a2 2 0 0 1 2 2v9.200a2 2 0 0 1-2 2H9.200a2 2 0 0 1-1.500-.7l-4.400-5.200a1 1 0 0 1 0-1.400l4.400-5.200a2 2 0 0 1 1.500-.7z" strokeWidth={2.2} />
    <path d="M11.600 9.800l4.400 4.400M16 9.800l-4.400 4.400" strokeWidth={2.4} />
  </Svg>
);

/** Compass needle — rotate the whole icon to point somewhere. */
export const IconNeedle = ({ size = 18, ...rest }: IconProps) => (
  <Svg size={size} {...rest}>
    <path d="M12 3.400l6 15.600a.6.6 0 0 1-.8.8L12 17.400l-5.200 2.400a.6.6 0 0 1-.8-.8z" fill="currentColor" strokeWidth={1.6} />
  </Svg>
);

/** Four-point sparkle for rewards. */
export const IconSparkle = ({ size = 18, ...rest }: IconProps) => {
  if (isDark()) return <PixelArt art={PX_SPARKLE} size={size} {...rest} />;
  return (
    <Svg size={size} {...rest}>
      <path
        d="M12 2.800c.6 4.600 2 6.600 9.200 9.200-7.200 2.600-8.600 4.600-9.200 9.200-.6-4.600-2-6.600-9.200-9.200C10 9.400 11.400 7.400 12 2.800z"
        fill="currentColor"
        strokeWidth={1.4}
      />
    </Svg>
  );
};

export const ACH_ICON: Record<string, (p: { size?: number; className?: string }) => ReactNode> = {
  star: (p) => <IconStar {...p} />,
  book: (p) => <IconBook {...p} />,
  mic: (p) => <IconMic {...p} />,
  hammer: (p) => <IconHammer {...p} />,
  gem: (p) => <IconGem {...p} />,
  trophy: (p) => <IconTrophy {...p} />,
  sun: (p) => <IconSun {...p} />,
  chest: (p) => <IconChest {...p} />,
};

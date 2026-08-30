import type { ReactNode, SVGProps } from "react";

interface IconProps extends SVGProps<SVGSVGElement> {
  size?: number;
}

function Svg({ size = 18, children, ...rest }: IconProps & { children: ReactNode }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2.4}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      {...rest}
    >
      {children}
    </svg>
  );
}

export const IconHeart = ({ size = 18, empty = false, ...rest }: IconProps & { empty?: boolean }) => (
  <Svg size={size} {...rest}>
    <path
      d="M12 21s-8-4.9-10-10C.7 7 3 3.5 6.8 3.5c2.4 0 4.1 1.5 5.2 3 1.1-1.5 2.8-3 5.2-3C21 3.5 23.3 7 22 11c-2 5.1-10 10-10 10z"
      fill={empty ? "rgba(0,0,0,0.45)" : "#e8342c"}
      stroke={empty ? "#5a1512" : "#7a0f0b"}
      strokeWidth={1.6}
    />
  </Svg>
);

export const IconSun = ({ size = 18, ...rest }: IconProps) => (
  <Svg size={size} {...rest}>
    <circle cx="12" cy="12" r="4.5" fill="#ffd83d" stroke="#c9992a" strokeWidth={1.5} />
    <path d="M12 2v2.5M12 19.5V22M2 12h2.5M19.5 12H22M4.5 4.5l1.8 1.8M17.7 17.7l1.8 1.8M19.5 4.5l-1.8 1.8M6.3 17.7l-1.8 1.8" stroke="#ffd83d" />
  </Svg>
);

export const IconMoon = ({ size = 18, ...rest }: IconProps) => (
  <Svg size={size} {...rest}>
    <path d="M20 13.5A8.5 8.5 0 0 1 10.5 4 8.5 8.5 0 1 0 20 13.5z" fill="#dfe6f5" stroke="#8fa0c8" strokeWidth={1.5} />
  </Svg>
);

export const IconStar = ({ size = 18, ...rest }: IconProps) => (
  <Svg size={size} {...rest}>
    <path
      d="M12 2.5l2.9 6 6.6.9-4.8 4.6 1.2 6.5L12 17.4l-5.9 3.1 1.2-6.5L2.5 9.4l6.6-.9z"
      fill="currentColor"
      stroke="rgba(0,0,0,0.35)"
      strokeWidth={1.2}
    />
  </Svg>
);

export const IconPause = ({ size = 18, ...rest }: IconProps) => (
  <Svg size={size} {...rest}>
    <rect x="6" y="4" width="4" height="16" fill="currentColor" stroke="none" />
    <rect x="14" y="4" width="4" height="16" fill="currentColor" stroke="none" />
  </Svg>
);

export const IconPlay = ({ size = 18, ...rest }: IconProps) => (
  <Svg size={size} {...rest}>
    <path d="M7 4.5v15l13-7.5z" fill="currentColor" stroke="none" />
  </Svg>
);

export const IconBook = ({ size = 18, ...rest }: IconProps) => (
  <Svg size={size} {...rest}>
    <path d="M4 5a2 2 0 0 1 2-2h14v18H6a2 2 0 0 1-2-2z" />
    <path d="M4 17a2 2 0 0 1 2-2h14" />
    <path d="M9 7h7M9 10.5h5" />
  </Svg>
);

export const IconTrophy = ({ size = 18, ...rest }: IconProps) => (
  <Svg size={size} {...rest}>
    <path d="M8 4h8v6a4 4 0 0 1-8 0z" fill="#ffd83d" stroke="#c9992a" strokeWidth={1.6} />
    <path d="M8 5H4.5a3.5 3.5 0 0 0 3.6 3.5M16 5h3.5a3.5 3.5 0 0 1-3.6 3.5" stroke="#c9992a" />
    <path d="M12 14v3M8.5 20.5h7M10 17.5h4v3h-4z" stroke="#c9992a" fill="#ffd83d" />
  </Svg>
);

export const IconX = ({ size = 18, ...rest }: IconProps) => (
  <Svg size={size} {...rest}>
    <path d="M6 6l12 12M18 6L6 18" />
  </Svg>
);

export const IconCheck = ({ size = 18, ...rest }: IconProps) => (
  <Svg size={size} {...rest}>
    <path d="M4 12.5l5.5 5.5L20 6.5" strokeWidth={3.2} />
  </Svg>
);

export const IconMic = ({ size = 18, ...rest }: IconProps) => (
  <Svg size={size} {...rest}>
    <rect x="9" y="2.5" width="6" height="11" rx="3" fill="currentColor" stroke="none" />
    <path d="M5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v3.5M8.5 21.5h7" />
  </Svg>
);

export const IconSpeaker = ({ size = 18, ...rest }: IconProps) => (
  <Svg size={size} {...rest}>
    <path d="M4 9.5v5h3.5L13 19V5L7.5 9.5z" fill="currentColor" stroke="none" />
    <path d="M16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12" />
  </Svg>
);

export const IconRain = ({ size = 18, ...rest }: IconProps) => (
  <Svg size={size} {...rest}>
    <path d="M7 14a5 5 0 1 1 .8-9.9A6 6 0 0 1 19.5 7 4 4 0 0 1 18 14.5" />
    <path d="M8 17l-1 3M12.5 17l-1 3M17 17l-1 3" stroke="#6ba7ff" />
  </Svg>
);

export const IconHammer = ({ size = 18, ...rest }: IconProps) => (
  <Svg size={size} {...rest}>
    <path d="M13.5 6.5l4 4L8 20l-4-4z" fill="#b08a4f" stroke="#7a5c2c" strokeWidth={1.5} />
    <path d="M12 4l3-1.5L20.5 8 18 10.5 12 4z" fill="#9a9aa4" stroke="#5a5a64" strokeWidth={1.5} />
  </Svg>
);

export const IconGem = ({ size = 18, ...rest }: IconProps) => (
  <Svg size={size} {...rest}>
    <path d="M7 4h10l4 5.5L12 21 3 9.5z" fill="#5fd6d6" stroke="#2f9494" strokeWidth={1.5} />
    <path d="M3 9.5h18M9.5 4L12 9.5 14.5 4M12 21L9.5 9.5M12 21l2.5-11.5" stroke="#2f9494" strokeWidth={1.2} />
  </Svg>
);

export const IconChest = ({ size = 18, ...rest }: IconProps) => (
  <Svg size={size} {...rest}>
    <rect x="3" y="6" width="18" height="14" rx="1" fill="#9a6b33" stroke="#5c3d1c" strokeWidth={1.6} />
    <path d="M3 11h18" stroke="#5c3d1c" />
    <rect x="10.5" y="9" width="3" height="5" fill="#ffd83d" stroke="#8a6508" strokeWidth={1.2} />
  </Svg>
);

export const IconRotate = ({ size = 18, ...rest }: IconProps) => (
  <Svg size={size} {...rest}>
    <rect x="7" y="3" width="10" height="18" rx="2" />
    <path d="M20.5 8.5a9 9 0 0 1 0 7M3.5 15.5a9 9 0 0 1 0-7" />
    <path d="M20.5 15.5l-1.8-1.4 2.2-.8zM3.5 8.5l1.8 1.4-2.2.8z" fill="currentColor" stroke="none" />
  </Svg>
);

export const IconSound = ({ size = 18, muted = false, ...rest }: IconProps & { muted?: boolean }) => (
  <Svg size={size} {...rest}>
    <path d="M4 9.5v5h3.5L13 19V5L7.5 9.5z" fill="currentColor" stroke="none" />
    {muted ? <path d="M16.5 9.5l5 5M21.5 9.5l-5 5" /> : <path d="M16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12" />}
  </Svg>
);

export const IconGear = ({ size = 18, ...rest }: IconProps) => (
  <Svg size={size} {...rest}>
    <circle cx="12" cy="12" r="3.2" />
    <path d="M12 2.8l1.2 2.6 2.8-.7 1 2.7 2.8.8-.7 2.8 2 2-2 2 .7 2.8-2.8.8-1 2.7-2.8-.7L12 21.2l-1.2-2.6-2.8.7-1-2.7-2.8-.8.7-2.8-2-2 2-2-.7-2.8 2.8-.8 1-2.7 2.8.7z" strokeWidth={1.6} />
  </Svg>
);

export const IconClock = ({ size = 18, ...rest }: IconProps) => (
  <Svg size={size} {...rest}>
    <circle cx="12" cy="12" r="9" />
    <path d="M12 7v5l3.5 2" />
  </Svg>
);

export const IconShield = ({ size = 18, ...rest }: IconProps) => (
  <Svg size={size} {...rest}>
    <path d="M12 2.5l8 3v6c0 5.2-3.4 8.6-8 10-4.6-1.4-8-4.8-8-10v-6z" fill="#6ee7a0" stroke="#2f8a55" strokeWidth={1.6} />
    <path d="M8.5 12l2.5 2.5 4.5-5" stroke="#2f8a55" strokeWidth={2.2} />
  </Svg>
);

export const IconLeaf = ({ size = 18, ...rest }: IconProps) => (
  <Svg size={size} {...rest}>
    <path d="M5 19C5 9 12 4 20 4c0 9-5 15-13 15" fill="#6faf4a" stroke="#3e7a1f" strokeWidth={1.6} />
    <path d="M5 19c3-5 7-8 11-10" stroke="#3e7a1f" strokeWidth={1.4} />
  </Svg>
);

export const IconInstall = ({ size = 18, ...rest }: IconProps) => (
  <Svg size={size} {...rest}>
    <path d="M12 3v11M7.5 10L12 14.5 16.5 10" />
    <path d="M4 17v3h16v-3" />
  </Svg>
);

export const IconPick = ({ size = 18, ...rest }: IconProps) => (
  <Svg size={size} {...rest}>
    <path d="M4 20L14.5 9.5" strokeWidth={3} stroke="#b08a4f" />
    <path d="M9 4.5C13.5 3 18.5 5 20.5 9c-3.5-2-8-2.5-11.5 0-1-1.5-1-3 0-4.5z" fill="#9a9aa4" stroke="#5a5a64" strokeWidth={1.4} />
  </Svg>
);

export const IconHand = ({ size = 18, ...rest }: IconProps) => (
  <Svg size={size} {...rest}>
    <path d="M8 12V5.5a1.5 1.5 0 0 1 3 0V11m0-5.5v-1a1.5 1.5 0 0 1 3 0V11m0-4.5a1.5 1.5 0 0 1 3 0V13m-9-1l-1.8-2.2a1.6 1.6 0 0 0-2.6 1.9L8 17.5c1.5 2.5 3 4 6 4 3.5 0 6-2.5 6-6v-2.5" />
  </Svg>
);

export const IconArrowUp = ({ size = 18, ...rest }: IconProps) => (
  <Svg size={size} {...rest}>
    <path d="M12 20V5M5.5 11.5L12 5l6.5 6.5" strokeWidth={3} />
  </Svg>
);

export const IconWheat = ({ size = 18, empty = false, ...rest }: IconProps & { empty?: boolean }) => (
  <Svg size={size} {...rest}>
    <path
      d="M12 21V9"
      stroke={empty ? "#5a4a1a" : "#a68a2c"}
      strokeWidth={2}
    />
    <path
      d="M12 4l-3 3 3 2 3-2zM9 8l-3 3 3 2 3-2-3-2zM15 8l3 3-3 2-3-2 3-2z"
      fill={empty ? "rgba(0,0,0,0.45)" : "#e8c93f"}
      stroke={empty ? "#5a4a1a" : "#c9a82e"}
      strokeWidth={1.2}
      strokeLinejoin="round"
    />
  </Svg>
);

export const IconGamepad = ({ size = 18, ...rest }: IconProps) => (
  <Svg size={size} {...rest}>
    <rect x="2.5" y="8" width="19" height="10" rx="4" fill="#6ee7ff" stroke="#2f9494" strokeWidth={1.6} />
    <path d="M7 10.5v5M4.5 13h5" stroke="#0e2a2a" strokeWidth={1.8} />
    <circle cx="16" cy="11.5" r="1.1" fill="#0e2a2a" stroke="none" />
    <circle cx="18.5" cy="14" r="1.1" fill="#0e2a2a" stroke="none" />
  </Svg>
);

export const IconFriends = ({ size = 18, ...rest }: IconProps) => (
  <Svg size={size} {...rest}>
    <path d="M9 11a3.2 3.2 0 1 0 0-6.4A3.2 3.2 0 0 0 9 11zM2.5 20v-1.6C2.5 15.9 5.4 14 9 14s6.5 1.9 6.5 4.4V20" />
    <path d="M16.5 10.5a2.6 2.6 0 1 0 0-5.2M18 14.2c2.1.5 3.5 1.9 3.5 3.7V20" />
  </Svg>
);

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

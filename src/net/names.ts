// Random fun names: the whole of Wordcraft's "identity" system.
//
// There is no sign-up, no profile and nowhere to type a name — a device makes
// one up the first time it goes online and keeps it in local storage, so a kid
// is always "Sunny Otter" to their family and nothing personal ever leaves the
// iPad.

const ADJECTIVES = [
  "Sunny", "Brave", "Sparkly", "Speedy", "Giggly", "Mighty", "Cosy", "Zippy",
  "Bouncy", "Clever", "Jolly", "Lucky", "Cheerful", "Curious", "Dizzy", "Fuzzy",
  "Happy", "Wiggly", "Snowy", "Rainbow", "Golden", "Bubbly", "Sleepy", "Wild",
  "Peppy", "Silly", "Swift", "Twinkly", "Breezy", "Chunky", "Mellow", "Plucky",
];

const CREATURES = [
  "Otter", "Panda", "Badger", "Fox", "Bunny", "Puffin", "Wombat", "Dragon",
  "Penguin", "Koala", "Narwhal", "Hedgehog", "Llama", "Tiger", "Dolphin", "Moose",
  "Squirrel", "Falcon", "Turtle", "Walrus", "Beaver", "Gecko", "Raccoon", "Yak",
  "Sloth", "Manatee", "Lemur", "Toucan", "Meerkat", "Owl", "Seal", "Bison",
];

// Bright, high-contrast against grass and stone, and distinct from each other.
const COLORS = [
  "#6ee7ff", "#ffd83d", "#7dff8a", "#ff8ab0", "#b06fe0", "#ffb37a",
  "#5fd6d6", "#e8342c", "#9fb4ff", "#f4c53d", "#7ee081", "#ff6fd8",
];

const pick = <T,>(a: T[]): T => a[Math.floor(Math.random() * a.length)];

export interface Identity {
  name: string;
  color: string;
}

export function randomIdentity(): Identity {
  return { name: `${pick(ADJECTIVES)} ${pick(CREATURES)}`, color: pick(COLORS) };
}

const NAME_KEY = "wc_net_name";
const COLOR_KEY = "wc_net_color";

/** The name this device goes by — generated once, then remembered. */
export function loadIdentity(): Identity {
  try {
    const name = localStorage.getItem(NAME_KEY);
    const color = localStorage.getItem(COLOR_KEY);
    if (name && color) return { name, color };
  } catch {
    /* storage unavailable — a fresh name every session still works */
  }
  const id = randomIdentity();
  saveIdentity(id);
  return id;
}

export function saveIdentity(id: Identity): void {
  try {
    localStorage.setItem(NAME_KEY, id.name);
    localStorage.setItem(COLOR_KEY, id.color);
  } catch {
    /* noop */
  }
}

/** Roll a new name that is not the one already on screen. */
export function rerollIdentity(current: Identity): Identity {
  let next = randomIdentity();
  for (let i = 0; i < 8 && next.name === current.name; i++) next = randomIdentity();
  saveIdentity(next);
  return next;
}

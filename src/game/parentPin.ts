// Parent PIN: a simple, app-level lock for Parent Dashboard and continuing
// play past the daily limit. Native Face ID/passcode auth proved unreliable
// across devices, so this stores a 4-digit PIN the parent sets themselves —
// no native plugin, works identically on iOS and the web build.
const KEY = "wc_parent_pin";

export function hasParentPin(): boolean {
  try {
    return !!localStorage.getItem(KEY);
  } catch {
    return false;
  }
}

export function checkParentPin(pin: string): boolean {
  try {
    return localStorage.getItem(KEY) === pin;
  } catch {
    return false;
  }
}

export function setParentPin(pin: string): void {
  try {
    localStorage.setItem(KEY, pin);
  } catch {
    /* storage full/unavailable */
  }
}

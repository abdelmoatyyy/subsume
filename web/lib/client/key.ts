/** The visitor's API key, kept in this browser only (localStorage can be unavailable: fail quietly). */
const SLOT = "subsume.key";
export function savedKey(): string {
  try {
    return localStorage.getItem(SLOT) ?? "";
  } catch {
    return "";
  }
}
export function saveKey(k: string) {
  try {
    if (k) localStorage.setItem(SLOT, k);
    else localStorage.removeItem(SLOT);
  } catch {
    /* storage unavailable: the key just isn't remembered */
  }
}

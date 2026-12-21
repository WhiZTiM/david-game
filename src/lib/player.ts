import type { Language } from "./text";

/** Who is playing. Kept in this browser only. */
export interface Player {
  name: string;
  /** Most recent first. */
  recentNames: string[];
  language: Language;
  /** Spoken words. Off by default: the adult does the talking, the game makes the sounds. */
  voice: boolean;
  /** Every sound off: clips, words and made sounds. */
  muted: boolean;
  /** No prompt bar on the screen: the adult reads it on the phone remote instead. */
  hidePrompt: boolean;
}

const KEY = "player";
const MAX_RECENT = 8;

export function parsePlayer(json: string | null): Player {
  let saved: Partial<Record<keyof Player, unknown>> = {};
  try {
    saved = JSON.parse(json ?? "{}") ?? {};
  } catch {
    // Damaged settings: start fresh.
  }
  return {
    name: typeof saved.name === "string" ? saved.name : "",
    recentNames: Array.isArray(saved.recentNames)
      ? saved.recentNames.filter((name) => typeof name === "string")
      : [],
    language: saved.language === "nl" ? "nl" : "en",
    voice: saved.voice === true,
    muted: saved.muted === true,
    hidePrompt: saved.hidePrompt === true,
  };
}

export function rename(player: Player, input: string): Player {
  const name = input.trim().slice(0, 30);
  if (!name) return { ...player, name };
  const others = player.recentNames.filter((recent) => recent !== name);
  return { ...player, name, recentNames: [name, ...others].slice(0, MAX_RECENT) };
}

export function loadPlayer(): Player {
  return parsePlayer(localStorage.getItem(KEY));
}

export function savePlayer(player: Player): void {
  localStorage.setItem(KEY, JSON.stringify(player));
}

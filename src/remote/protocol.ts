/**
 * The messages between the TV, the phone remote and the server, as JSON over one
 * WebSocket each. Shared by the browser and the server, so it imports nothing.
 */

export type Side = "left" | "middle" | "right";
export const ADULT_ACTIONS = [
  "next",
  "back",
  "skip",
  "skip-back",
  "easier",
  "harder",
  "repeat",
  "menu",
] as const;
export type RemoteAdultAction = (typeof ADULT_ACTIONS)[number];

/** Settings the phone may change on the TV. */
export interface RemoteSettings {
  name: string;
  language: "en" | "nl";
  voice: boolean;
  muted: boolean;
  /** The adult reads the prompt on the phone, and the TV leaves it out. */
  hidePrompt: boolean;
}

/** What the phone asks the TV to do. Each one is something an adult or child can do there. */
export type RemoteInput =
  | { kind: "child"; side: Side }
  | { kind: "adult"; action: RemoteAdultAction }
  /** Open a game, or the main menu with no id. */
  | { kind: "go"; game?: string }
  /** What a click on the TV does: pick the Nth thing, such as a hiding place. */
  | { kind: "pick"; index: number }
  | { kind: "option"; id: string; value: boolean | string }
  | { kind: "settings"; settings: Partial<RemoteSettings> };

export type OptionState =
  | { kind: "toggle"; id: string; section: string; label: string; value: boolean }
  | {
      kind: "choice";
      id: string;
      section: string;
      label: string;
      value: string;
      choices: [value: string, label: string][];
    };

/** What the TV shows, sent to the phone so the adult can follow along. */
export interface ScreenState {
  /** The game being played, or undefined on the main menu. */
  game?: { id: string; title: string; childKey?: string };
  games: { id: string; title: string; icon: string }[];
  /** The prompt bar's question and labels, as shown, in the player's language. */
  prompt?: { ask: string; labels: string[] };
  /** The game's buttons, as in its menu. */
  controls: [label: string, action: RemoteAdultAction][];
  /** The things a click can pick on the TV now, by name. */
  picks: string[];
  /** The game's level and round, in words, for the phone's steppers. */
  status: { level?: string; round?: string };
  options: OptionState[];
  settings: RemoteSettings;
  /** False until someone has pressed or clicked on the TV, so it may make sounds. */
  started: boolean;
}

/** From the TV to the server. */
export type FromTv =
  | { type: "tv" }
  | { type: "state"; state: ScreenState }
  /** A new pairing code: every phone has to pair again. */
  | { type: "new-code" };

/** From the server to the TV. */
export type ToTv =
  | {
      type: "code";
      code: string;
      /** The server's addresses on the network, such as 192.168.1.20. */
      hosts: string[];
      /** Set when the server is behind a proxy with an address of its own. */
      publicUrl?: string;
      phones: number;
    }
  | { type: "input"; input: RemoteInput }
  /** Another TV connected and took over. */
  | { type: "replaced" };

/** From a phone to the server. */
export type FromPhone =
  | { type: "phone"; token?: string }
  | { type: "pair"; code: string }
  | { type: "input"; input: RemoteInput };

/** From the server to a phone. */
export type ToPhone =
  | { type: "paired"; token: string }
  /** Not paired, or no longer: ask for the code. */
  | { type: "unpaired"; reason: "new" | "wrong-code" | "too-many-tries" | "code-changed" }
  /** The TV's screen, or null while no TV is connected. */
  | { type: "screen"; state: ScreenState | null };

type Json = Record<string, unknown>;

function object(text: string): Json | undefined {
  try {
    const value: unknown = JSON.parse(text);
    return value && typeof value === "object" && !Array.isArray(value)
      ? (value as Json)
      : undefined;
  } catch {
    return undefined;
  }
}

const isSide = (value: unknown): value is Side =>
  value === "left" || value === "middle" || value === "right";

/** Checks an input from a phone, field by field. Anything else is dropped. */
export function parseInput(value: unknown): RemoteInput | undefined {
  if (!value || typeof value !== "object") return undefined;
  const input = value as Json;
  switch (input.kind) {
    case "child":
      return isSide(input.side) ? { kind: "child", side: input.side } : undefined;
    case "adult":
      return ADULT_ACTIONS.includes(input.action as RemoteAdultAction)
        ? { kind: "adult", action: input.action as RemoteAdultAction }
        : undefined;
    case "go":
      if (input.game === undefined) return { kind: "go" };
      return typeof input.game === "string" && /^[a-z0-9-]{1,40}$/.test(input.game)
        ? { kind: "go", game: input.game }
        : undefined;
    case "pick":
      return Number.isInteger(input.index) &&
        (input.index as number) >= 0 &&
        (input.index as number) < 20
        ? { kind: "pick", index: input.index as number }
        : undefined;
    case "option":
      return typeof input.id === "string" &&
        input.id.length <= 40 &&
        (typeof input.value === "boolean" ||
          (typeof input.value === "string" && input.value.length <= 40))
        ? { kind: "option", id: input.id, value: input.value }
        : undefined;
    case "settings":
      return input.settings && typeof input.settings === "object"
        ? { kind: "settings", settings: parseSettings(input.settings as Json) }
        : undefined;
    default:
      return undefined;
  }
}

function parseSettings(raw: Json): Partial<RemoteSettings> {
  const settings: Partial<RemoteSettings> = {};
  if (typeof raw.name === "string") settings.name = raw.name.slice(0, 30);
  if (raw.language === "en" || raw.language === "nl") settings.language = raw.language;
  for (const key of ["voice", "muted", "hidePrompt"] as const) {
    if (typeof raw[key] === "boolean") settings[key] = raw[key];
  }
  return settings;
}

/** A message from a phone, checked. */
export function parseFromPhone(text: string): FromPhone | undefined {
  const message = object(text);
  if (!message) return undefined;
  if (message.type === "phone") {
    return typeof message.token === "string" && message.token.length <= 100
      ? { type: "phone", token: message.token }
      : { type: "phone" };
  }
  if (message.type === "pair") {
    return typeof message.code === "string" && /^\d{4}$/.test(message.code)
      ? { type: "pair", code: message.code }
      : undefined;
  }
  if (message.type === "input") {
    const input = parseInput(message.input);
    return input ? { type: "input", input } : undefined;
  }
  return undefined;
}

/**
 * A message from the TV. Its screen state is passed on to the phones as it is, so only
 * its shape is checked here; the phone draws it with textContent, never as HTML.
 */
export function parseFromTv(text: string): FromTv | undefined {
  const message = object(text);
  if (!message) return undefined;
  if (message.type === "tv" || message.type === "new-code") return { type: message.type };
  if (message.type === "state" && message.state && typeof message.state === "object") {
    return { type: "state", state: message.state as ScreenState };
  }
  return undefined;
}

/** The first message on a socket says who it is. */
export function parseHello(text: string): "tv" | FromPhone | undefined {
  const message = object(text);
  if (message?.type === "tv") return "tv";
  const phone = parseFromPhone(text);
  return phone?.type === "phone" ? phone : undefined;
}

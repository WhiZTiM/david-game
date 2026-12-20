import type { GameAudio } from "../lib/audio";
import type { AdultAction, InputHandlers } from "../lib/input";
import type { Player } from "../lib/player";

export interface GameContext {
  /** Empty full-window element; the game owns everything inside it. */
  stage: HTMLElement;
  /** Live: the settings popup can change language or voice mid-game. */
  player: Player;
  /** Speaks and plays clips in the player's language. Stops when the game closes. */
  audio: GameAudio;
  /** Register handlers. "menu" is already handled by the shell. */
  input: (handlers: InputHandlers) => void;
  /** Aborts when the game closes. Pass it to listeners; stop timers on it. */
  signal: AbortSignal;
  /** Adds a section of the game's own options to the adult's menu. */
  menu: (title: string, content: HTMLElement) => void;
}

/** What the adult's menu offers for a game. */
export interface GameMenu {
  /** Buttons that do what an adult key does. */
  controls: [label: string, action: AdultAction][];
  /** The keys and what they do, listed in the menu. */
  keys: [keys: string, meaning: string][];
}

export interface Game {
  /** Matches the folder name; used in the URL: #/play/<id> */
  id: string;
  title: string;
  /** Asset name for the menu card, e.g. "animals/cow" */
  icon: string;
  audience: "toddler" | "adult";
  menu: GameMenu;
  start: (context: GameContext) => void;
}

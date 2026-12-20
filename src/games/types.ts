import type { GameAudio } from "../lib/audio";
import type { InputHandlers } from "../lib/input";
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
}

export interface Game {
  /** Matches the folder name; used in the URL: #/play/<id> */
  id: string;
  title: string;
  /** Asset name for the menu card, e.g. "animals/cow" */
  icon: string;
  audience: "toddler" | "adult";
  start: (context: GameContext) => void;
}

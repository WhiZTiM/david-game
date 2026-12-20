import type { InputHandlers } from "../lib/input";

export interface GameContext {
  /** Empty full-window element; the game owns everything inside it. */
  stage: HTMLElement;
  /** Register handlers. "menu" is already handled by the shell. */
  input: (handlers: InputHandlers) => void;
  /** Aborts when the game closes. Pass it to listeners; stop timers and audio on it. */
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

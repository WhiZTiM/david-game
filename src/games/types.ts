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
  /**
   * Adds an on/off option of the game's own to the adult's menu, and to the phone remote.
   * Anything that runs by itself, such as a timer, is an option that starts off.
   */
  toggle: (option: GameOption<boolean>) => void;
  /** Adds a choice of the game's own, such as which room, to the menu and the phone. */
  choice: (option: GameOption<string> & { choices: [value: string, label: string][] }) => void;
  /**
   * The names of the things a click on the screen can pick now, in order, such as the
   * hiding places. The phone remote shows them as buttons, and its press arrives as
   * `onPick(index)`. Pass [] when there is nothing to pick.
   */
  picks: (names: string[]) => void;
}

export interface GameOption<T> {
  /** Unique within the game. */
  id: string;
  /** The menu section it goes in, such as "Lights". */
  section: string;
  label: string;
  value: T;
  onChange: (value: T) => void;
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

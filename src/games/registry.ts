import { bridge } from "./bridge";
import { bunny } from "./bunny";
import { door } from "./door";
import { takeoff } from "./takeoff";
import { teddy } from "./teddy";
import { traffic } from "./traffic";
import type { Game } from "./types";

/** Menu order. Add a game by importing it here. */
export const games: Game[] = [door, takeoff, teddy, bunny, bridge, traffic];

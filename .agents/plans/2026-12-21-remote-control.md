# Plan: a remote-controlled mode (TV screen, phone remote)

Status: in progress.

**Goal:** one build, two modes.

- **Standalone:** exactly as now. Static files, the keyboard, no server.
- **Remote:** a self-hosted server. A TV browser shows the game, and a phone is the remote.

The games themselves do not change: the phone sends the same actions the keyboard does today.

## How it fits the code we have

- All input already ends up as a `ChildSide` (left, middle, right) or an `AdultAction` in `src/lib/input.ts`.
- Add `sendChild(side)` next to `sendAdult(action)`. Each remote message becomes one of these two calls.
- The TV's own keys keep working, so a keyboard or TV remote stays usable alongside the phone.

## Server

It goes in a new `server/` folder: Node, with `ws` as its only runtime dependency.

- `node:http` serves the built `dist/`, and the same server accepts a WebSocket at `/ws`.
- One TV and its phones share one WebSocket channel. The phone sends `{"child":"left"}` or `{"adult":"next"}`, and the TV sends its state back.
- Both sides reconnect by themselves after Wi-Fi drops or the TV sleeps, and they resend their state when they do.
- One server runs one TV. A second TV that connects takes over, and the first one shows "Playing on another screen".
- The server keeps only the latest TV state and a pairing code, in memory. Nothing is written to disk.

## Pairing

- On the TV, `#/tv` connects and shows a 4-digit code and the phone link in large type. A QR code can come later.
- The phone opens `http://<host>:<port>/#/remote` and types the code. It keeps a token, so a reload stays paired.
- Someone presses OK or clicks once on the TV ("Press OK to start"). TV browsers only allow sound after a real press on the TV itself.
- A new code ("Pair again" in the TV menu) signs out every phone.

## The phone remote

It is a new page at `#/remote`, in `src/remote/`.

- **Child buttons:** big Left, Middle and Right buttons, for the child to press or the adult to tap.
- **Adult buttons:** next, back, skip, easier, harder, repeat and menu, plus the list of games.
- **TV state on the phone:** the TV sends back the current game, level and prompt. The phone shows the adult's clue ("Bunny is under the red table").
- **Prompt on the TV:** shown by default, as now. The phone has a "Hide prompt on TV" switch, for a calmer screen when the adult reads from the phone.
- **Game options:** options such as Bunny's room or Traffic's timer need a declarative form, because the phone cannot see the TV's DOM. Add `options` to a game's `menu`, drawn both in the TV menu and on the phone.
- **Picking a place:** clicking a place on the TV becomes "pick place N" from the phone. Games with places can offer it through a small optional `onPick(index)`.

## Build and running

- `npm run build` stays the same.
- `npm run serve` builds the app and starts the server on one port, for example 5190.
- In development, Vite proxies `/api` to the server.
- Add a small Dockerfile and a systemd example, for a home server or a Raspberry Pi.

## Safety and privacy

- It is for the home network: no accounts, no internet services, no analytics.
- The code and the token stop others on the same network from taking over. Tokens expire after 30 idle days.
- The README will warn that the server must sit behind a VPN, or a reverse proxy with a login, if it is ever exposed to the internet.

## Steps

- [x] **1. Playable end to end.** `sendChild`, the server with `ws`, pairing, and the phone's Left, Middle, Right and adult buttons.
- [x] **2. TV state on the phone.** The prompt, the level, the list of games, and the "Hide prompt on TV" switch.
- [x] **3. Options and picking.** Declarative game options, and pick-by-index.
- [x] **4a. Ready for home use.** `deployment/debian/` (build on a Mac, install on Debian 13 as a systemd service), `deployment/docker/`, and `docs/remote.md`.
- [ ] **4b. Playtest on the real TV** with a real phone.

## How we will know it works

- **Unit tests:** message parsing, the code and token rules, and a second TV taking over.
- **End to end:** one test with two pages, a TV and a phone, plays a round of Where's Bunny? from the phone.
- **Standalone:** its tests and behaviour stay as they are.
- **Real devices:** a playtest on the real TV with a real phone. Note the TV browser, any sound problems, and how long a press takes to reach the TV.

## Decisions

- **Dependencies:** a few are fine, so the server uses WebSockets with the `ws` package.
- **Screens:** one server runs one TV.
- **Prompt:** the TV keeps showing the prompt, and the phone can hide it.

## Notes from building it

- **Phone links:** the TV builds the phone's link from its own address. It uses the server's network address only when the TV is at `localhost`, which keeps the dev server's port working in development.
- **Pairing:** tokens live in memory, so restarting the server means pairing again.
- **Docker:** the image was not built here, because the Docker daemon was not running. Its steps were run by hand in a temporary folder instead: a production install, then `node server/main.ts`, then the page, the scripts, `/health` and the WebSocket were checked.
- **The game API:** `context.menu` became `context.toggle` and `context.choice`, so the phone can draw the options too. `context.picks` was added with `onPick`. Where's Bunny? and Build a Bridge use it.
- **Debian 13's Node:** it ships Node 20.19, which cannot run TypeScript. So releases carry the server bundled into one JavaScript file with `ws` inside (`npm run build:server`), and Debian's own `nodejs` is enough. The bundle was checked under Node 20.
- **Testing the install:** `install.sh` was run on the Mac in a sandbox, with a stand-in `systemctl`: an install, an upgrade over it, the trimming of old releases, and `uninstall.sh --purge`. It has not yet run on a real Debian machine.

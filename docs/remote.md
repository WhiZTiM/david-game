# Playing on a TV with a phone remote

The games run in two ways from the same code:

- **Standalone:** one computer, played with its keyboard. This is what `make dev`, or the
  plain files from `make build`, give you. No server is needed.
- **TV and phone:** a small server on your home network serves the games. A TV browser
  shows them, and a phone is the remote: the child's Left, Middle and Right keys, the
  adult's buttons, the game's options and the prompt to read out.

The TV's own keys keep working alongside the phone, so a keyboard or a TV remote still
works too.

## Quick start

On the computer that will serve the games, such as a laptop, a home server or a
Raspberry Pi, with Node 22.18 or newer:

```sh
make serve
```

This builds the games and starts the server on port 5190. It prints the address to
open on the TV, such as `http://192.168.1.20:5190/#/tv`.

1. **On the TV**, open that address in its browser. It shows a QR code and a 4-digit
   code.
2. **On the phone**, scan the QR code. Or open `http://192.168.1.20:5190/#/remote` and
   type the code. The phone remembers that it is paired.
3. **On the TV**, press OK or click "Press OK to start" once. Browsers only allow a page
   to make sounds after a press on that screen itself, so the phone cannot do this step.
   Until it is done, the phone shows a yellow reminder.
4. **On the phone**, pick a game.

The TV remembers that it is a TV. After a restart, opening the games' address is enough:
`http://192.168.1.20:5190`.

## What the phone does

The buttons are in the same places in every game, and none of them moves during one.

- **The child's row,** at the bottom, has big buttons shaped by the game:
  - one key, such as "Open · Answer" in Who's Behind the Door?;
  - the things on the TV by name, left to right, such as "The plant" and "The cupboard"
    in Where's Bunny? and Build a Bridge;
  - otherwise Left, Middle and Right, which do what the left half of the keyboard, Space
    and the right half do.

  Mashing still counts as one press.
- **The main row,** just above it: Back, Again, and a wide Next. Each game names them,
  such as "Find Bunny →" or "Say it again".
- **Level and Round,** at the top: − and + for easier and harder, ⇤ and ⇥ for the
  previous and next turn, with where the game is now, such as "1 · Bunny peeks" and
  "3 of 6".
- **The prompt:** the question to ask, as on the TV.
- **⚙ Settings,** folded away: the game's own options, such as Bunny's room, then the
  name, language, spoken words, mute, and "Hide the prompt on the TV", which keeps the TV
  calmer and leaves the words on the phone only.
- **Games** goes back to the list. It asks "Leave?" first, so a stray tap does not end
  the game.

## Pairing and safety

- The server is for your home network. It has no accounts, uses no internet services
  and keeps nothing on disk.
- **One TV:** if a second screen opens `/#/tv`, it takes over. The first one then says so
  and offers "Play here".
- **Pairing:** a phone needs the 4-digit code shown on the TV, then keeps a secret token.
  After 10 wrong codes in a minute, pairing pauses for a minute.
- **New code:** in the TV's menu, under "Phone remote", "New code" signs out every phone.
  Restarting the server does the same.
- **The internet:** do not expose the server to the internet as it is. A 4-digit code is
  only meant to keep out a curious guest on your Wi-Fi. To reach it from outside, use a
  VPN such as WireGuard or Tailscale, or a reverse proxy that asks for a login (see
  below).

## Settings

The server reads these environment variables:

| Variable     | Default   | What it does                                                      |
| ------------ | --------- | ----------------------------------------------------------------- |
| `PORT`       | `5190`    | The port to listen on.                                            |
| `HOST`       | `0.0.0.0` | The address to listen on. `0.0.0.0` means every network.          |
| `PUBLIC_URL` |           | The address phones should open, if the one the TV shows is wrong. |
| `DIST`       | `dist/`   | The built games.                                                  |

**How the TV picks the phone's address:** it uses its own address, such as
`http://pi.local:5190`, so a phone on the same Wi-Fi can open it too. Only when the TV
browser is on the server's own machine, at `localhost`, does it use the server's network
address instead. Set `PUBLIC_URL` when the server is behind a proxy, or inside Docker with
the TV at `localhost`.

## Deploying

Everything for deploying is in [`deployment/`](../deployment/README.md).

**It is portable.** A release can be built on a Mac and run on a Debian amd64 or arm64
server, because:

- the games are plain HTML, JavaScript, SVG and sound files;
- `npm run build:server` turns the server into one JavaScript file with `ws` inside,
  for Node 20 or newer;
- nothing is compiled for a particular machine.

### Debian (13, amd64 or arm64)

```sh
deployment/debian/deploy.sh you@server
```

This builds a release here, copies it over ssh, and installs it as a systemd service
using Debian's own `nodejs`. See [deployment/debian/README.md](../deployment/debian/README.md).

### Docker

From the repository's root:

```sh
docker build -f deployment/docker/Dockerfile -t david-game .
docker run -d --name david-game -p 5190:5190 --restart unless-stopped david-game
```

Or `docker compose up -d --build` in `deployment/docker/`.

Inside a container, the server only knows the container's own address. Open the TV with
the host's address, such as `http://192.168.1.20:5190/#/tv`, and the QR code will match.
If it does not, set `PUBLIC_URL`.

The image holds only the built games and the bundled server. The build includes
`src/assets/private/` if you have one, so keep an image with family recordings on your
own machines: do not push it to a public registry.

### Anywhere else with Node 22.18 or newer

```sh
npm ci && npm run build
PORT=5190 node server/main.ts
```

Node 22.18 and newer run the server's TypeScript directly. With an older Node 20, run
`npm run build:server` and then `node build/server/main.mjs` instead. Keep `dist/` next
to `build/`, or set `DIST`.

### Behind a reverse proxy

The phone and the TV use a WebSocket at `/ws`, so the proxy has to pass on the upgrade.

Caddy (it handles WebSockets, and its HTTPS, by itself):

```caddy
games.home.example {
  basic_auth {
    family <hashed password from `caddy hash-password`>
  }
  reverse_proxy localhost:5190
}
```

nginx:

```nginx
location / {
  proxy_pass http://127.0.0.1:5190;
  proxy_http_version 1.1;
  proxy_set_header Upgrade $http_upgrade;
  proxy_set_header Connection "upgrade";
  proxy_set_header Host $host;
  proxy_read_timeout 1h;
}
```

Set `PUBLIC_URL=https://games.home.example` so the TV shows the right address.

The examples assume the proxy runs on the same machine, with `HOST=127.0.0.1` so that
only it can reach the server. With the proxy on another machine:

- proxy to the server's network address instead, such as `http://192.168.1.20:5190`;
- keep `HOST=0.0.0.0`;
- let only the proxy reach the port with the firewall. On Debian, see
  [deployment/debian/README.md](../deployment/debian/README.md#notes).

The hop from the proxy to the server is plain http. On a home network that is normally
fine: the TV and the phone still talk to the proxy over https.

## Developing the remote

```sh
make remote
```

This starts the dev server on port 5180, open to the network, together with the remote
server on 5190, which restarts when you edit `server/`. Vite passes `/ws` on to the
remote server. Open `http://localhost:5180/#/tv` on the computer. The QR code then
points a phone at this computer's network address, port 5180.

How it fits together:

- `server/hub.ts` pairs one TV with its phones and passes messages between them. It
  has no network code, so the unit tests drive it directly.
- `server/main.ts` serves `dist/` and the WebSocket. `server/static.ts` serves the
  files.
- `src/remote/protocol.ts` lists every message, and checks what phones send. Both sides
  share it.
- `src/remote/tv.ts` turns a phone's message into what a key or click would do:
  `sendChild`, `sendAdult` and `sendPick` from `src/lib/input.ts`.
- `src/remote/screen.ts` keeps what the TV shows for the phone. The shell sets the game
  and its options, `createPrompt` sets the prompt, and a game sets its `picks`.
- `src/remote/phone.ts` is the phone's page, and `src/remote/tv-page.ts` is the TV's
  pairing page and its menu section.

Tests: `tests/unit/remote.test.ts` covers the messages, the pairing rules and the file
serving. `tests/e2e/remote.spec.ts` pairs a phone with a TV, using two browser windows
and the real server, and plays a round.

## Troubleshooting

- **The TV says "Looking for the remote server…":** the page came from plain files or
  `make dev`, not from the server. Open the address `make serve` printed.
- **The phone cannot open the address:** the phone and the server must be on the same
  network, and the server's firewall must allow port 5190. On macOS, allow Node when it
  asks. On Linux with ufw, run `sudo ufw allow 5190/tcp`.
- **No sound on the TV:** press OK or click once on the TV itself. Check, too, that
  "Mute all sounds" is off under the phone's Settings.
- **The phone shows "TV is off":** the TV's browser closed or went to sleep. It reconnects
  by itself when it wakes up; reload the page on the TV if it does not.

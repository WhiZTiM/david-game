# david-game

Simple games to play together with a 2-3 year old, on a laptop or desktop, or on a TV
with a phone as the remote.

## Play on one computer

```sh
make dev
```

This installs what is needed and opens http://localhost:5180 in the browser. Run `make`
to see the other commands.

Letters, numbers and space are for the child.
For the adult: Esc menu, → ← step, Shift → ← skip a whole turn, ↑ harder, ↓ easier,
Enter repeat. The ⚙ in a game's corner changes language and spoken words.

To put the games on any web host, `make build` writes plain files to `dist/`. They need
no server of their own.

## Play on a TV, with a phone as the remote

```sh
make serve
```

This builds the games and serves them on port 5190 to your home network. It prints the
address to open on the TV. The TV then shows a QR code: scan it with the phone, press OK
once on the TV, and pick a game on the phone.

How the remote works, and safety notes, are in [docs/remote.md](docs/remote.md).

To install it on a Debian server, from your own computer:

```sh
deployment/debian/deploy.sh you@server
```

Docker, and the details, are in [deployment/](deployment/README.md).

Working on the code, by hand or with an agent? Start with [AGENTS.md](AGENTS.md).

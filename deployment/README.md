# Deployment

How to run the games with the phone remote on a server at home. What the remote does,
and how to use it, is in [docs/remote.md](../docs/remote.md).

| Folder            | For                                                                    |
| ----------------- | ---------------------------------------------------------------------- |
| [debian](debian/) | A Debian server: build a release here, install it as a systemd service |
| [docker](docker/) | Any machine with Docker                                                |

Both run the same release:

- the built games (`npm run build` → `dist/`);
- the server, bundled into one file (`npm run build:server` → `build/server/main.mjs`).

A release built on a Mac runs on Linux on amd64 or arm64, because nothing in it is
compiled for a particular machine. The server needs only Node 20 or newer.

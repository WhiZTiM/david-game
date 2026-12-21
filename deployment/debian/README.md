# Installing on a Debian server

These scripts put the games, with the phone remote, on a Debian server as a systemd
service. They are tested for Debian 13 (trixie) on amd64. Debian 12 works too, given a
Node 20 or newer from NodeSource.

The release is built on your own computer (a Mac works) and copied over. It holds:

- the built games, which are plain HTML, JavaScript, SVG and sound files;
- the server, as one JavaScript file with its one dependency (`ws`) inside.

So the server needs only Node 20 or newer. Debian 13's own `nodejs` package is 20.19,
and `install.sh` installs it if needed. No npm, no compiler and nothing built on the
server, so any CPU works: amd64, arm64 or a Raspberry Pi.

## One command, from your computer

```sh
deployment/debian/deploy.sh you@server
```

This needs ssh access to the server, and sudo there; sudo may ask for your password.
It builds a release, copies it over, installs it, and prints the address to open on the
TV, such as `http://192.168.1.20:5190/#/tv`. Run it again after changing the games to
upgrade them.

Options:

- `--port 8080`: serve on another port. It is remembered in the settings file.
- `--no-firewall`: leave ufw alone. Use it when only a reverse proxy may reach the port
  (see below).
- `--no-build`: install the newest release already in `build/`.

## By hand

```sh
# On your computer: writes build/david-game-<version>.tar.gz
deployment/debian/build.sh
scp build/david-game-*.tar.gz you@server:

# On the server
tar -xzf david-game-*.tar.gz
sudo david-game-*/debian/install.sh            # --port 8080, --no-firewall
```

## What goes where

| Path                                     | What                                                     |
| ---------------------------------------- | -------------------------------------------------------- |
| `/opt/david-game/releases/<version>/`    | Each installed release. The last 3 are kept.             |
| `/opt/david-game/current`                | A link to the running release.                           |
| `/opt/david-game/uninstall.sh`           | Removes it all again.                                    |
| `/etc/default/david-game`                | Settings: `PORT`, `HOST`, `PUBLIC_URL`. Kept on upgrade. |
| `/etc/systemd/system/david-game.service` | The service.                                             |

The service runs as a user that systemd makes up for it (`DynamicUser`). It can read
the games and nothing else in your home folders, and it can write nowhere but its own
temporary folder. Nothing is kept on disk: restarting it means pairing the phone again.

## Day to day

```sh
sudo systemctl status david-game         # is it running?
journalctl -u david-game -f              # its log, with the address for the TV
sudo systemctl restart david-game        # after changing /etc/default/david-game
```

**Going back a release:** point the link at an older one, then restart:

```sh
ls /opt/david-game/releases
sudo ln -sfn releases/<older> /opt/david-game/current && sudo systemctl restart david-game
```

**Removing it:**

```sh
sudo /opt/david-game/uninstall.sh            # keeps /etc/default/david-game
sudo /opt/david-game/uninstall.sh --purge    # removes it too
```

## Notes

- **Firewall:** if ufw is on, `install.sh` opens the port (pass `--no-firewall` not to).
  With another firewall, allow TCP on the port yourself.
- **Port 80, or HTTPS:** the service may not use ports below 1024. Put a reverse proxy,
  such as Caddy or nginx, in front of it, and set `PUBLIC_URL` to its https address. See
  [the remote docs](../../docs/remote.md#behind-a-reverse-proxy).
- **A reverse proxy on another machine:** proxy to `http://<this server>:5190`, and keep
  `HOST=0.0.0.0`. Let only the proxy reach the port:

  ```sh
  sudo ufw delete allow 5190/tcp
  sudo ufw allow from <proxy-ip> to any port 5190 proto tcp
  ```

  Then upgrade with `deploy.sh you@server --no-firewall`, so the port stays closed to the
  rest of the network.
- **Safety:** this is for your home network. Do not expose it to the internet without
  a VPN or a proxy that asks for a login.

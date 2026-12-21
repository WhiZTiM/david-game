#!/usr/bin/env bash
# Installs or upgrades the games, with the phone remote, on Debian 13 (or 12 with a
# newer Node). Run it as root from an unpacked release:
#
#   sudo ./debian/install.sh [--port 5190] [--no-firewall]
#
# What it does:
#   - installs Debian's `nodejs` (Node 20 or newer) if Node is missing or too old;
#   - puts the release in /opt/david-game/releases/<version>, and points
#     /opt/david-game/current at it;
#   - writes /etc/default/david-game the first time (your settings, kept on upgrade);
#   - installs and starts the systemd service `david-game`;
#   - opens the port in ufw, if ufw is on;
#   - keeps the last 3 releases, for going back by hand.
#
# Running it again with a newer release upgrades in place. To remove it: uninstall.sh.
set -euo pipefail

# Where things go. Changed only by the tests.
PREFIX="${PREFIX:-/opt/david-game}"
ETC="${ETC:-/etc}"
SYSTEMD_DIR="${SYSTEMD_DIR:-/etc/systemd/system}"
KEEP=3

port=""
firewall=1
while [ $# -gt 0 ]; do
  case "$1" in
    --port) port="${2:?--port needs a number}"; shift 2 ;;
    --no-firewall) firewall=0; shift ;;
    -h|--help) sed -n '2,18p' "$0"; exit 0 ;;
    *) echo "Unknown option: $1" >&2; exit 2 ;;
  esac
done
if [ -n "$port" ] && ! [[ "$port" =~ ^[0-9]+$ && "$port" -ge 1 && "$port" -le 65535 ]]; then
  echo "--port must be a number from 1 to 65535" >&2
  exit 2
fi

say() { printf '\033[1m==> %s\033[0m\n' "$*"; }
die() { printf 'Error: %s\n' "$*" >&2; exit 1; }

[ "$(id -u)" = 0 ] || [ -n "${DAVID_GAME_TEST:-}" ] || die "run it as root, with sudo"
release=$(cd "$(dirname "$0")/.." && pwd)
[ -f "$release/VERSION" ] && [ -f "$release/server/main.mjs" ] && [ -f "$release/dist/index.html" ] ||
  die "run it from an unpacked release (see deployment/debian/build.sh)"
version=$(cat "$release/VERSION")

node_major() {
  command -v node >/dev/null 2>&1 || { echo 0; return; }
  node -p 'process.versions.node.split(".")[0]' 2>/dev/null || echo 0
}

# 1. Node 20 or newer.
if [ "$(node_major)" -lt 20 ]; then
  command -v apt-get >/dev/null 2>&1 || die "Node 20 or newer is needed, and there is no apt-get"
  say "Installing Node from Debian"
  apt-get update -q
  DEBIAN_FRONTEND=noninteractive apt-get install -y -q nodejs
fi
major=$(node_major)
[ "$major" -ge 20 ] || die "Node $major is too old: version 20 or newer is needed.
On Debian 12, install a newer one from https://github.com/nodesource/distributions"
node_bin=$(command -v node)
say "Using Node $(node --version) at $node_bin"

# 2. The release.
say "Installing $version into $PREFIX"
dest="$PREFIX/releases/$version"
mkdir -p "$PREFIX/releases"
rm -rf "$dest.new"
mkdir -p "$dest.new"
cp -R "$release/dist" "$release/server" "$release/VERSION" "$dest.new/"
chmod -R u=rwX,go=rX "$dest.new"
rm -rf "$dest"
mv "$dest.new" "$dest"
# Switch at once: a link made beside the old one, then moved over it.
ln -sfn "releases/$version" "$PREFIX/current.new"
mv -fT "$PREFIX/current.new" "$PREFIX/current" 2>/dev/null ||
  { rm -f "$PREFIX/current"; mv -f "$PREFIX/current.new" "$PREFIX/current"; }

install -m 755 "$release/debian/uninstall.sh" "$PREFIX/uninstall.sh"

# 3. Settings: written once, then they are yours.
env_file="$ETC/default/david-game"
mkdir -p "$ETC/default"
if [ ! -f "$env_file" ]; then
  say "Writing $env_file"
  install -m 644 "$release/debian/david-game.env" "$env_file"
fi
if [ -n "$port" ]; then
  if grep -q '^PORT=' "$env_file"; then
    sed -i.bak "s/^PORT=.*/PORT=$port/" "$env_file" && rm -f "$env_file.bak"
  else
    echo "PORT=$port" >>"$env_file"
  fi
fi
# shellcheck disable=SC1090
port=$(set +u; . "$env_file"; echo "${PORT:-5190}")

# 4. The service.
say "Installing the systemd service"
mkdir -p "$SYSTEMD_DIR"
sed -e "s#@NODE@#$node_bin#g" -e "s#@PREFIX@#$PREFIX#g" -e "s#@ENV@#$env_file#g" \
  "$release/debian/david-game.service" >"$SYSTEMD_DIR/david-game.service"
chmod 644 "$SYSTEMD_DIR/david-game.service"
systemctl daemon-reload
systemctl enable david-game.service >/dev/null 2>&1
systemctl restart david-game.service

# 5. The firewall.
if [ "$firewall" = 1 ] && command -v ufw >/dev/null 2>&1 && ufw status 2>/dev/null | grep -q '^Status: active'; then
  say "Opening port $port in ufw"
  ufw allow "$port/tcp" >/dev/null
fi

# 6. Is it up?
say "Waiting for it to answer on port $port"
up=0
for _ in $(seq 1 30); do
  if node -e "fetch('http://127.0.0.1:$port/health').then(r => process.exit(r.ok ? 0 : 1), () => process.exit(1))" 2>/dev/null; then
    up=1
    break
  fi
  sleep 0.5
done
if [ "$up" = 0 ]; then
  systemctl --no-pager status david-game.service || true
  die "it did not start. See: journalctl -u david-game -e"
fi

# 7. Older releases: keep a few, never the current one.
(
  cd "$PREFIX/releases"
  ls -1t | { grep -vx "$version" || true; } | tail -n +"$KEEP" | while read -r old; do
    rm -rf "./$old"
  done
)

address=$( (hostname -I 2>/dev/null || true) | awk '{print $1}')
say "Done: $version is running"
echo
echo "  On the TV, open:   http://${address:-<this server>}:$port/#/tv"
echo "  Settings:          $env_file (then: sudo systemctl restart david-game)"
echo "  Log:               journalctl -u david-game -f"

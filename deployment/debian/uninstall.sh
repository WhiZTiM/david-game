#!/usr/bin/env bash
# Removes the games' service and files.
#
#   sudo ./uninstall.sh [--purge]
#
# --purge also removes the settings in /etc/default/david-game. Node, and the ufw rule
# for the port, are left alone.
set -euo pipefail

PREFIX="${PREFIX:-/opt/david-game}"
ETC="${ETC:-/etc}"
SYSTEMD_DIR="${SYSTEMD_DIR:-/etc/systemd/system}"

purge=0
case "${1:-}" in
  --purge) purge=1 ;;
  "") ;;
  *) echo "Usage: $0 [--purge]" >&2; exit 2 ;;
esac
[ "$(id -u)" = 0 ] || [ -n "${DAVID_GAME_TEST:-}" ] || { echo "Run it as root, with sudo" >&2; exit 1; }

if [ -f "$SYSTEMD_DIR/david-game.service" ]; then
  systemctl disable --now david-game.service >/dev/null 2>&1 || true
  rm -f "$SYSTEMD_DIR/david-game.service"
  systemctl daemon-reload
fi
rm -rf "$PREFIX"
if [ "$purge" = 1 ]; then rm -f "$ETC/default/david-game"; fi
echo "Removed david-game.$([ "$purge" = 1 ] || echo " Settings kept in $ETC/default/david-game.")"

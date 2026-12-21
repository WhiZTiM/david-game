#!/usr/bin/env bash
# Builds a release here, copies it to a Debian server, and installs or upgrades it there.
#
#   deployment/debian/deploy.sh <user>@<server> [--port 5190] [--no-firewall] [--no-build]
#
# <user> needs sudo on the server, and ssh access. sudo may ask for a password.
set -euo pipefail

usage() {
  echo "Usage: $0 <user>@<server> [--port <port>] [--no-firewall] [--no-build]" >&2
  exit 2
}

target=""
port=""
build=1
firewall=1
while [ $# -gt 0 ]; do
  case "$1" in
    --port) port="${2:?--port needs a number}"; shift 2 ;;
    --no-build) build=0; shift ;;
    --no-firewall) firewall=0; shift ;;
    -h|--help) usage ;;
    -*) echo "Unknown option: $1" >&2; usage ;;
    *) [ -z "$target" ] || usage; target="$1"; shift ;;
  esac
done
[ -n "$target" ] || usage

cd "$(dirname "$0")/../.."
if [ "$build" = 1 ]; then deployment/debian/build.sh; fi

tarball=$(ls -t build/david-game-*.tar.gz 2>/dev/null | head -1 || true)
[ -n "$tarball" ] || { echo "No release in build/. Run without --no-build." >&2; exit 1; }
name=$(basename "$tarball" .tar.gz)

echo "Copying $name to $target"
remote_dir="/tmp/$name-$$"
ssh "$target" "mkdir -p '$remote_dir'"
scp -q "$tarball" "$target:$remote_dir/"

install_args=""
[ -z "$port" ] || install_args="--port $port"
[ "$firewall" = 1 ] || install_args="$install_args --no-firewall"
echo "Installing on $target"
# -t: so sudo can ask for a password.
ssh -t "$target" "cd '$remote_dir' && tar -xzf '$name.tar.gz' && sudo '$name/debian/install.sh' $install_args; status=\$?; rm -rf '$remote_dir'; exit \$status"

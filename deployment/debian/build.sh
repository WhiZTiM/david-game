#!/usr/bin/env bash
# Builds a release to install on a Debian server, on any machine with Node 22.18 or
# newer, such as a Mac:
#
#   deployment/debian/build.sh
#
# It writes build/david-game-<version>.tar.gz. The release is plain files: the built
# games, and the server as one JavaScript file with its dependency inside. The server
# needs only Node 20 or newer, such as Debian 13's own `nodejs` package. Nothing in it
# depends on the machine it was built on.
set -euo pipefail

cd "$(dirname "$0")/../.."
root=$(pwd)

version=$(git describe --tags --always --dirty 2>/dev/null || date +%Y%m%d%H%M%S)
name="david-game-$version"
stage="$root/build/release/$name"

echo "Building $name"
npm ci --ignore-scripts --no-audit --no-fund
npm run build
npm run build:server

rm -rf "$root/build/release"
mkdir -p "$stage/server" "$stage/debian"
cp -R dist "$stage/dist"
cp build/server/main.mjs "$stage/server/main.mjs"
cp deployment/debian/install.sh deployment/debian/uninstall.sh \
  deployment/debian/david-game.service deployment/debian/david-game.env \
  deployment/debian/README.md "$stage/debian/"
chmod +x "$stage/debian/install.sh" "$stage/debian/uninstall.sh"
echo "$version" >"$stage/VERSION"

# No macOS extras (._ files, extended attributes) in the archive.
tarball="$root/build/$name.tar.gz"
COPYFILE_DISABLE=1 tar -C "$root/build/release" -czf "$tarball" "$name"
rm -rf "$root/build/release"

echo
echo "Release: $tarball ($(du -h "$tarball" | cut -f1))"
echo "Install it with: deployment/debian/deploy.sh <user>@<server>"

#!/usr/bin/env bash
# BIG-9 Part 1: install the official Blender LTS build on a runner (free; no account, no key).
#
#   render/three-d/install-blender.sh [target-dir]
#
# The tarball is cached by the workflow (actions/cache) under the same directory, so a warm cache means no
# download at all. The checksum published beside the tarball is verified before anything is unpacked; a
# mismatch stops the run instead of rendering with a half-written binary.
set -euo pipefail

VERSION="${BLENDER_VERSION:-4.5.9}"
SERIES="${VERSION%.*}"
TARGET="${1:-$HOME/blender}"
FILE="blender-${VERSION}-linux-x64.tar.xz"
PRIMARY="${BLENDER_BASE:-https://download.blender.org/release}/Blender${SERIES}"
# The official site's mirror, used when the primary host refuses this runner.
MIRROR="https://mirrors.dotsrc.org/blender/release/Blender${SERIES}"

if [ -x "$TARGET/blender" ]; then
  echo "Blender ${VERSION} already installed at $TARGET"
  "$TARGET/blender" --version | head -1
  exit 0
fi

mkdir -p "$TARGET"
TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT

fetch() {
  local base="$1"
  echo "Downloading $base/$FILE"
  curl -fsSL --retry 3 --retry-delay 5 --max-time 900 -o "$TMP/$FILE" "$base/$FILE" || return 1
  # Blender publishes one checksum list per release (blender-X.Y.Z.sha256), not one file per tarball.
  curl -fsSL --retry 3 --max-time 60 -o "$TMP/all.sha256" "$base/blender-${VERSION}.sha256" || return 1
  grep -F "$FILE" "$TMP/all.sha256" > "$TMP/$FILE.sha256" || return 1
}

if ! fetch "$PRIMARY"; then
  echo "::warning::$PRIMARY did not answer; trying the mirror"
  fetch "$MIRROR"
fi

EXPECTED="$(awk '{print $1}' "$TMP/$FILE.sha256" | head -1)"
ACTUAL="$(sha256sum "$TMP/$FILE" | awk '{print $1}')"
if [ "$EXPECTED" != "$ACTUAL" ]; then
  echo "::error::Blender checksum mismatch: expected $EXPECTED, got $ACTUAL"
  exit 1
fi

tar -xJf "$TMP/$FILE" -C "$TMP"
SRC="$TMP/blender-${VERSION}-linux-x64"
if [ ! -x "$SRC/blender" ]; then
  echo "::error::The tarball did not contain a blender binary"
  exit 1
fi
cp -a "$SRC/." "$TARGET/"
"$TARGET/blender" --version | head -1
echo "BLENDER_BIN=$TARGET/blender" >> "${GITHUB_ENV:-/dev/null}"
echo "Installed Blender ${VERSION} at $TARGET/blender"

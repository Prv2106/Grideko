#!/bin/bash
# Installs or updates Grideko on macOS with one pasted command (see README):
#   curl -fsSL https://github.com/Prv2106/Grideko/releases/latest/download/install-mac.sh | bash
# curl does not set the quarantine flag, so Gatekeeper does not block the unnotarized app.
set -euo pipefail

case "$(uname -m)" in
  arm64) arch=arm64 ;;
  x86_64) arch=x64 ;;
  *) echo "Unsupported Mac: $(uname -m)" >&2; exit 1 ;;
esac

if pgrep -xq Grideko; then
  echo "Grideko is open: quit it, then run this command again." >&2
  exit 1
fi

# Without admin rights /Applications is read-only: use the per-user Applications folder.
target=/Applications
[ -w "$target" ] || { target="$HOME/Applications"; mkdir -p "$target"; }

work="$(mktemp -d)"
trap 'hdiutil detach -quiet "$work/mount" 2>/dev/null || true; rm -rf "$work"' EXIT

echo "Downloading Grideko for $arch..."
curl -fL --progress-bar -o "$work/Grideko.dmg" "https://github.com/Prv2106/Grideko/releases/latest/download/Grideko-${arch}.dmg"
hdiutil attach -quiet -nobrowse -readonly -mountpoint "$work/mount" "$work/Grideko.dmg"

echo "Installing into $target..."
rm -rf "$target/Grideko.app"
ditto "$work/mount/Grideko.app" "$target/Grideko.app"

echo "Done. Opening Grideko."
open "$target/Grideko.app"

#!/usr/bin/env bash
# Publishes the .NET CLI as a self-contained single-file binary and copies it where Tauri expects it:
# app/src-tauri/binaries/gen3-to-bw-cli-<target triple>
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
export DOTNET_ROOT="${DOTNET_ROOT:-$HOME/.dotnet}"
export PATH="$DOTNET_ROOT:$PATH"
export DOTNET_CLI_TELEMETRY_OPTOUT=1 DOTNET_NOLOGO=1

TRIPLE="$(rustc --print host-tuple)"
case "$TRIPLE" in
  aarch64-apple-darwin) RID="osx-arm64" ;;
  x86_64-apple-darwin)  RID="osx-x64" ;;
  *) echo "Unsupported target: $TRIPLE" >&2; exit 1 ;;
esac

OUT="$ROOT/dist/$RID"
DEST="$ROOT/app/src-tauri/binaries"

dotnet publish "$ROOT/src/Gen3ToBw.Cli" -c Release -r "$RID" --self-contained \
  -p:PublishSingleFile=true -p:DebugType=none -o "$OUT"

mkdir -p "$DEST"
cp "$OUT/gen3-to-bw" "$DEST/gen3-to-bw-cli-$TRIPLE"
chmod +x "$DEST/gen3-to-bw-cli-$TRIPLE"
echo "Sidecar ready: $DEST/gen3-to-bw-cli-$TRIPLE"

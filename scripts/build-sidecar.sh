#!/usr/bin/env bash
# Publishes the .NET CLI as a self-contained single-file binary and copies it where Tauri expects it:
# app/src-tauri/binaries/pokehop-cli-<target triple>[.exe] (macOS, Windows, Linux)
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
export DOTNET_ROOT="${DOTNET_ROOT:-$HOME/.dotnet}"
export PATH="$DOTNET_ROOT:$PATH"
export DOTNET_CLI_TELEMETRY_OPTOUT=1 DOTNET_NOLOGO=1

TRIPLE="$(rustc --print host-tuple)"
EXE=""
case "$TRIPLE" in
  aarch64-apple-darwin)      RID="osx-arm64" ;;
  x86_64-apple-darwin)       RID="osx-x64" ;;
  x86_64-pc-windows-msvc)    RID="win-x64"; EXE=".exe" ;;
  aarch64-pc-windows-msvc)   RID="win-arm64"; EXE=".exe" ;;
  x86_64-unknown-linux-gnu)  RID="linux-x64" ;;
  aarch64-unknown-linux-gnu) RID="linux-arm64" ;;
  *) echo "Unsupported target: $TRIPLE" >&2; exit 1 ;;
esac

OUT="$ROOT/dist/$RID"
DEST="$ROOT/app/src-tauri/binaries"

dotnet publish "$ROOT/src/Gen3ToBw.Cli" -c Release -r "$RID" --self-contained \
  -p:PublishSingleFile=true -p:DebugType=none -o "$OUT"

mkdir -p "$DEST"
cp "$OUT/pokehop$EXE" "$DEST/pokehop-cli-$TRIPLE$EXE"
chmod +x "$DEST/pokehop-cli-$TRIPLE$EXE"
echo "Sidecar ready: $DEST/pokehop-cli-$TRIPLE$EXE"

---
title: Command line
nav_order: 9
has_children: true
---

# Command line
{: .no_toc }

Everything the app does is also available as a command line tool, `pokehop`. The app itself runs it
in the background.

1. TOC
{:toc}

## Build it

```bash
# .NET 10 SDK without admin rights, in ~/.dotnet
curl -sSL https://dot.net/v1/dotnet-install.sh | bash -s -- --channel 10.0
export DOTNET_ROOT="$HOME/.dotnet" PATH="$HOME/.dotnet:$PATH"

dotnet publish src/Gen3ToBw.Cli -c Release -r osx-arm64 --self-contained \
  -p:PublishSingleFile=true -o dist/osx-arm64
```

The tool is `dist/osx-arm64/pokehop`. During development: `dotnet run --project src/Gen3ToBw.Cli --
<arguments>`.

## Modes

| Command | What it does |
|---|---|
| `pokehop list` | Lists the Pokémon of the Gen 3 saves, with Eggs, HMs and Mail already flagged. |
| `pokehop plan` | Gen 3 → Black/White simulation: conversion, legality, duplicates, placement. **Writes no save.** The default mode. |
| `pokehop apply` | Same as `plan`, then writes the new Black/White save, after asking. |
| `pokehop vc --save <file>` | Checks a Gen 1/2 save for Poké Transporter. **Read only.** |
| `pokehop sm --save <file> --target <file>` | [Advanced transfer](advanced.md) from one save into a later one. Simulation, or a new save with `--output`. |

## Gen 3 → Black/White

By default, the tool looks for this layout in the current folder:

```
saves/gen3/FireRed.sav        one or more Gen 3 saves (128 KB)
saves/gen3/Emerald.sav
saves/bw.sav                  the Black/White save, from Checkpoint
```

```bash
pokehop list
pokehop plan --only Emerald:1:1
pokehop apply --only Emerald:1:1
```

| Option | Purpose |
|---|---|
| `--lang <en\|fr\|es\|de\|it\|ja>` | Language of every text (default `en`). It never changes the Pokémon written. |
| `--gen3 <file>` | A Gen 3 save (repeatable, replaces `--gen3-dir`). |
| `--from <file>` | Only this Gen 3 save. |
| `--only <ids>` | Only these Pokémon: `save:box:slot` or `save:party:n`, separated by commas. |
| `--selection <file.json>` | Same, from a JSON file, with optional fixes (see below). |
| `--start-box <N>` | First box to fill (default 2: box 1 stays free for Poké Transporter). |
| `--free-box1` | Start in box 1; its Pokémon, if any, move unchanged to an empty box. |
| `--keep-box-names` | Rename no box (otherwise "Send 1", "Send 2"…). |
| `--journal <file>` | [Transfer journal](safety.md#the-transfer-journal). |
| `--game <file>=FR\|LG\|R\|S` | The game of an ambiguous save. |
| `--gen3-dir`, `--bw`, `--out`, `--output`, `--backups` | Other paths. |
| `--json` | Only JSON on stdout, errors included (see [JSON output](json-schema.md)). |
| `--yes` | No confirmation for `apply` (required with `--json`). |

A selection file can ask for fixes:

```json
{
  "only": ["Emerald:1:9"],
  "fixes": { "Emerald:1:9": { "forgetHms": true, "replacement": 33, "removeMail": false } }
}
```

`forgetHms` forgets every HM, `replacement` is a level-up move to relearn if the Pokémon only knew
HMs, `removeMail` takes the Mail back.

## Gen 1/2 and advanced transfer

```bash
pokehop vc --save Crystal.sav
pokehop sm --save Emerald.sav --target X.sav                       # simulation
pokehop sm --save Emerald.sav --target X.sav --output X-new.sav --yes
```

`vc` and `sm` also take `--backups`, `--journal` (for `sm`), `--lang` and `--json`.

```bash
pokehop info --save Emerald.sav          # the card of any save, Gen 1 to 7
```

`info` only reads the save: the game, the trainer, the Pokémon count, badges, Pokédex, money and
play time. It takes `--lang` and `--json`.

## On every run

- The input saves are copied to `backups/<date>/` before anything else.
- The report goes to `out/report.md` (readable) and `out/report.json`.

Exit codes: `0` OK, `1` error, `2` bad arguments, `3` blocked (not enough room, or the check after
writing failed).

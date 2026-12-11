# PokeHop

**Move your Gen 3 Pokémon to Black & White in one hop.**

Bulk transfer of Pokémon from **Gen 3 saves (Ruby, Sapphire, Emerald, FireRed, LeafGreen)** to a **Black/White save (1 or 2)**, from a Mac, using PKHeX.Core. From there, your Pokémon follow the official route: Poké Transporter → Pokémon Bank → HOME.

It replaces Pal Park (6 Pokémon a day, DS Lite required) and Poké Transfer (two consoles): everything moves in one go, and the Pokémon stay legitimate.

**Documentation, with screenshots of every step: https://kevindupas.github.io/pokehop/**

There is a **desktop app** and a **command line tool**. Both are available in English, French, Spanish, German, Italian and Japanese.

## How it works
1. **Gen 3 saves**: get the `.sav` files of your Ruby, Sapphire, Emerald, FireRed or LeafGreen games.
2. **Black/White save**: on a 3DS with Luma3DS, insert the cartridge and make a *Backup* with Checkpoint, then bring the save to the Mac (SD card reader, or wirelessly with ftpd).
3. **Simulation**: check what will be transferred, and why some Pokémon are refused. No save is written.
4. **Test**: transfer 1 to 3 Pokémon, restore the save, check in game.
5. **Full transfer**: write the new save, put it in the cartridge's Checkpoint folder and *Restore* it.
6. **Later, if you want**: Poké Transporter → Bank → HOME → Scarlet/Violet.

Your Gen 3 saves are never modified: the Pokémon stay there, and copies go to Black/White.

## Desktop app

Requires an Apple Silicon Mac, the **.NET 10** SDK (see below), Node.js and Rust.

```bash
scripts/build-sidecar.sh   # builds the command line tool used by the app
cd app
npm install
npm run tauri dev          # run in development
npm run tauri build        # build the .app
```

The app starts in your system language. You can change it in the settings.

The optional **wireless 3DS** plugin (Plugins page) fetches the save from Checkpoint and sends the new one back over Wi-Fi, with ftpd running on the 3DS. It always creates a new backup folder and never overwrites anything.

## Command line tool

### Installation

```bash
# .NET 10 SDK without admin rights, in ~/.dotnet
curl -sSL https://dot.net/v1/dotnet-install.sh | bash -s -- --channel 10.0
echo 'export DOTNET_ROOT="$HOME/.dotnet"' >> ~/.zshrc
echo 'export PATH="$HOME/.dotnet:$PATH"' >> ~/.zshrc

# Build and test
dotnet build
dotnet test

# Standalone binary (no .NET needed to run it)
dotnet publish src/Gen3ToBw.Cli -c Release -r osx-arm64 --self-contained -p:PublishSingleFile=true -o dist/osx-arm64
```

The binary is `dist/osx-arm64/pokehop`. During development: `dotnet run --project src/Gen3ToBw.Cli -- <arguments>`.

### Usage

Expected layout, in the folder you run the tool from:

```
saves/gen3/FireRed.sav        one or more Gen 3 saves (128 KB)
saves/gen3/Emerald.sav
saves/bw.sav                  Black/White save extracted with Checkpoint
```

**Name your Gen 3 saves after the game** ("FireRed", "LeafGreen", "Ruby", "Sapphire", "Emerald"). FireRed/LeafGreen and Ruby/Sapphire share the same format, and the file name helps tell them apart. Otherwise, use `--game`.

| Command | Effect |
|---|---|
| `pokehop list` | Inventory of the Gen 3 saves (eggs, HMs and Mail already flagged) |
| `pokehop plan` | Full simulation: conversion, legality, duplicates, placement. **No save written.** (default mode) |
| `pokehop apply` | Same as `plan`, then writes `out/bw_modified.sav` after confirmation |
| `pokehop vc --save <file>` | Gen 1/2 save (Red, Blue, Yellow, Gold, Silver, Crystal): checks which Pokémon Poké Transporter will send from the 3DS Virtual Console, and what they become. **Read only.** |

Options:

| Option | Purpose |
|---|---|
| `--lang <en\|fr\|es\|de\|it\|ja>` | Output language (default: `en`) |
| `--gen3 <file>` | Gen 3 save to process (repeatable, replaces `--gen3-dir`) |
| `--from <file>` | Process a single Gen 3 save |
| `--only <ids>` | Process a selection: `save:box:slot` or `save:party:n`, separated by commas (`save` = file name without `.sav`) |
| `--selection <file.json>` | Same, from a JSON file (`["Emerald:1:1", …]`) |
| `--start-box <N>` | First box to fill (default 2: box 1 stays free for Poké Transporter) |
| `--free-box1` | Start in box 1; if it is occupied, its contents move unchanged to the last empty box |
| `--keep-box-names` | Do not rename any box (otherwise "Send 1", "Send 2"…) |
| `--journal <file>` | Transfer journal: Pokémon already transferred are skipped, and those written by `apply` are added to it |
| `--game <file>=FR\|LG\|R\|S` | Set the game of an ambiguous save |
| `--gen3-dir`, `--bw`, `--out`, `--output`, `--backups` | Change the default paths |
| `--json` | JSON only on stdout, errors included (used by the app, see [docs/json-schema.md](docs/json-schema.md)) |
| `--yes` | No confirmation for `apply` (required with `--json`) |

Exit codes: `0` OK, `1` error, `2` bad arguments, `3` blocked (not enough room, or verification failed).

On every run:
- the input saves are copied to `backups/<timestamp>/` **before** anything else;
- the report is written to `out/report.md` (readable) and `out/report.json`.

### First test with a single Pokémon

1. Run `pokehop list` and pick a Pokémon with no HM and no Mail, for example `Emerald:1:1`.
2. Run `pokehop plan --only Emerald:1:1` and read `out/report.md` (destination, item, warnings).
3. Run `pokehop apply --only Emerald:1:1` and confirm.
4. In Checkpoint, make a fresh *Backup* of the cartridge. Then copy `out/bw_modified.sav` to the cartridge's Checkpoint folder, named like the original save, and *Restore* it.
5. In game, check that the Pokémon is in its box with its moves and item.
6. If all is well, make a new *Backup* (your new `bw.sav`) and run the full transfer with `apply`.

## What it does, and what it refuses

- **Simulated official conversion** from PKHeX.Core: PK3 → PK4 (Pal Park) → PK5 (Poké Transfer). Settings are hard-coded to the strictest values: `AllowIncompatibleConversion = DisallowIncompatible`, `RejuvenateHOME = None`.
- **Refused**, with the reason in the report:
  - eggs, Bad Eggs and data with an invalid checksum;
  - Pokémon that know an **HM** (Cut, Fly, Surf, Strength, Flash, Rock Smash, Waterfall, Dive), as in Pal Park. PKHeX would silently delete the move; this tool refuses before conversion and lists the HM to forget;
  - Pokémon holding **Mail**;
  - Pokémon found illegal by `LegalityAnalysis` after conversion (full messages included);
  - Pokémon whose original data would change (species, PID, nature, IVs, EVs, trainer, language, nickname, shininess, ribbons).
- **Fixes** (HMs, Mail), only if you ask for them (in the app, or with `fixes` in `--selection`). The tool does on a copy what the Gen 3 game allows: forget all HMs (Move Deleter), relearn a level-up move if the Pokémon only knew HMs (Move Reminder), and take the Mail back. The fixed Pokémon is then converted and checked like any other, and the report lists the fixes.
- **Duplicates** (same PID and same original trainer) are transferred once, including when they are already in the Black/White save.
- **Placement in batches of 30**: Pokémon fill boxes that are **completely empty and unlocked**, in save → box → slot order, starting from box 2. Occupied boxes are skipped and no existing Pokémon is overwritten. If there is not enough room, nothing is written.
- **Poké Transporter plan**: Transporter only sends box 1, so the filled boxes are named "Send 1", "Send 2"… and the report lists the trips. For each one, move the "Send N" box to an empty box 1 in game, save, then start Poké Transporter.
- **Journal** (`--journal`, always on in the app): Pokémon written to a verified save are recorded and not offered again, since the Gen 3 saves themselves do not change.
- **Writing**: only the added Pokémon, the "Send N" box names and the **Pokédex** (seen and caught, as with the official route) change, plus box 1 if you chose to free it. The rest of the save is untouched, and this is verified by reloading the written file.
- **National Pokédex**: if it is not unlocked in your Black/White save (so no access to the Poké Transfer Lab), `plan` warns you.

## Tests on your own saves

`dotnet test` also runs two tests on `./saves`, skipped if the files are missing: valid checksums when reading, a full round trip, and unchanged SHA-256 of the inputs. To check the number of Pokémon read, create `saves/expected-counts.txt`:

```
Emerald.sav=187
FireRed.sav=94
```

## Precautions
- Keep a copy of your original saves (the tool also makes one).
- Test with 2 or 3 Pokémon before transferring everything.
- Saves (`*.sav`) are never committed (see `.gitignore`).

---

Pokémon is a trademark of Nintendo, Creatures Inc. and GAME FREAK inc. This project is not affiliated with them.

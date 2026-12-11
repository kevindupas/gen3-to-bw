---
title: Before you start
nav_order: 2
---

# Before you start
{: .no_toc }

1. TOC
{:toc}

## What you need

- **A Mac with Apple Silicon** (M1 or later).
- **Your saves**, as files on the Mac (see below).
- To put a save back in a 3DS or DS game: **a 3DS with Luma3DS** and the **Checkpoint** app.
- Optional, to skip the SD card: the **ftpd** app on the 3DS, on the same Wi-Fi as the Mac
  (see [Wireless 3DS](wireless-3ds.md)).

## Install PokeHop

PokeHop is built from its source code for now. You need the .NET 10 SDK, Node.js and Rust.

```bash
git clone https://github.com/kevindupas/pokehop.git
cd pokehop
scripts/build-sidecar.sh      # builds the command line tool the app uses
cd app
npm install
npm run tauri build           # builds PokeHop.app
```

The app opens in your system language (English, French, Spanish, German, Italian or Japanese). You
can change it in **Settings**, at the bottom of the bar on the left. The language never changes the
Pokémon that are written.

## Find your way around

The bar on the left holds every page. Hover an icon to see its name.

![The bar on the left, with the name of a page on hover](assets/shots/rail.png)

| Icon | Page |
|---|---|
| House | Home: the three routes |
| Two arrows | [Gen 3 → Black/White](gen3-to-bw.md) |
| Game Boy | [Gen 1/2 → Virtual Console](virtual-console.md) |
| Globe | [Advanced transfer](advanced.md) |
| Puzzle piece | [Plugins](wireless-3ds.md) |
| Page | [Report](safety.md#the-report) of the last run |
| Book | This documentation |
| Gear | Settings |

## Get your saves

| Games | Save file | How to get it |
|---|---|---|
| Ruby, Sapphire, Emerald, FireRed, LeafGreen | 128 KB `.sav` | A backup of your cartridge's save, or your emulator's save file. |
| Red, Blue, Yellow, Gold, Silver, Crystal | 32 KB or 64 KB `.sav` | A backup of the cartridge, or the 3DS Virtual Console game backed up with Checkpoint. |
| Diamond to White 2 (DS) | 512 KB | Insert the cartridge in the 3DS, then Checkpoint → the game → **Backup**. |
| X to Ultra Moon (3DS) | `main` | Checkpoint → the game → **Backup**. |

Checkpoint puts its backups on the SD card, in `/3ds/Checkpoint/saves/<game>/<date>/`. Copy that
file to the Mac with an SD card reader, or let the [Wireless 3DS](wireless-3ds.md) plugin fetch it.

{: .tip }
Name your Gen 3 saves after their game ("FireRed.sav", "Ruby.sav"…). FireRed and LeafGreen share
the same format, and so do Ruby and Sapphire: the file name lets PokeHop tell them apart. If it
can't, it asks you.

## Put a save back

PokeHop never writes into your original save. It writes a new file next to it, and checks it by
reading it back. To use it:

1. Copy the new file into the game's Checkpoint folder on the SD card, in a new folder, under the
   original file name.
2. On the 3DS: Checkpoint → the game → that folder → **Restore**.
3. Start the game and check your boxes.

{: .warning }
Make a fresh Checkpoint backup of the cartridge right before you restore, and try with two or three
Pokémon the first time.

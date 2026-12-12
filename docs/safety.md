---
title: Your saves are safe
nav_order: 8
---

# Your saves are safe
{: .no_toc }

1. TOC
{:toc}

## Your saves are never changed

PokeHop only **reads** the saves you give it. It always writes a **new** file, never over one of
yours, and only after you confirm. Before writing, it shows what will change; after writing, it
reads the new file back and checks every Pokémon. If the check fails, it says so and you keep your
original save.

In the arrival save, only the new Pokémon, the names of the filled boxes and the Pokédex (seen and
caught, as the official route does) change. No existing Pokémon is ever moved or overwritten, except
box 1 if you ask to free it, and then its Pokémon move unchanged to an empty box.

## Backups

Every time a save is read, a dated copy of it goes to `Documents/PokeHop/backups/`. The
**Create a backup** button makes one on demand.

## The transfer journal

Since your starting save doesn't change, the same Pokémon could be sent twice. The journal
(`Documents/PokeHop/journal.json`) remembers each Pokémon written in a checked save, and refuses to
send it again. **Settings** shows how many Pokémon it holds, and can clear it (the old journal is
kept next to it).

![Settings, with the transfer journal](assets/shots/settings.webp)

## The report

The **Report** page shows what happened in the last run: the saves, the trainers, the Pokémon sent
and refused, with every reason. **Download the report** saves it as a Markdown file.

![The report of the last transfer](assets/shots/report.webp)

## The Internet

The only thing PokeHop downloads is Pokémon sprites, from PokeAPI's GitHub repository, kept in a
cache afterwards. Turn **Show sprites** off in Settings and the app never goes online. Your saves
never leave your computer, except to your own 3DS with the [Wireless 3DS](wireless-3ds.md) plugin.

## Good habits

- Make a fresh Checkpoint backup of your cartridge before every restore.
- The first time, transfer two or three Pokémon, restore, and check them in the game.
- Keep your original saves somewhere safe.

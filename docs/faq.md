---
title: FAQ
nav_order: 10
---

# FAQ
{: .no_toc }

1. TOC
{:toc}

## Are the Pokémon legitimate?

Yes. Each one goes through the same conversion as the official tools (PKHeX.Core simulates them),
then through PKHeX's legality check after each step. PokeHop has no option to skip it. A Pokémon that
the official route would refuse stays in your save.

## Will Pokémon HOME accept them?

They are what the official route would have produced, so they follow the same road: Poké
Transporter → Pokémon Bank → Pokémon HOME. Nothing is invented on the way.

## Does PokeHop change my saves?

Never. It reads them, makes a dated copy, and writes a new file. See
[Your saves are safe](safety.md).

## Why is box 1 left empty?

Poké Transporter only sends box 1 of a Black/White game. PokeHop starts in box 2 and names the
filled boxes "Send 1", "Send 2"… so you can move them to box 1 one at a time, later. Turn on
**Free box 1** if you want box 1 filled as well.

## Can I send the same Pokémon twice?

No: the [transfer journal](safety.md#the-transfer-journal) remembers it. That keeps one Pokémon from
being copied into several games.

## My Gen 3 save says "FireRed or LeafGreen?"

Those two games, like Ruby and Sapphire, share the same save format. Name the file after its game
("LeafGreen.sav"), or pick the game when PokeHop asks.

## My Black/White save isn't recognised

Use the backup Checkpoint made of the cartridge, without renaming or changing it. A save from an
emulator works too if it is the plain 512 KB file.

## It says the National Pokédex isn't unlocked

Without it, the Poké Transfer Lab isn't open in Black/White, so the official route isn't possible
yet. Unlock it in the game first.

## Does it work on Windows, Linux or Intel Macs?

Windows and Linux: yes, there is an installer for each in every
[release](https://github.com/kevindupas/pokehop/releases/latest). These versions are new, so tell us
on GitHub if something doesn't work. Intel Macs: not yet, but PokeHop can be built for them from the
source code (see [Development](development.md)).

## Which languages?

The app and the command line tool speak English, French, Spanish, German, Italian and Japanese. The
language only changes the texts, never the Pokémon written.

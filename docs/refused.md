---
title: Why a Pokémon is refused
nav_order: 7
---

# Why a Pokémon is refused
{: .no_toc }

PokeHop refuses exactly what the official tools refuse, plus anything PKHeX's legality check finds
wrong. A refused Pokémon stays in your save, and its details say why and what to do.

1. TOC
{:toc}

## Refused by an official tool

| Reason | Who refuses it | What to do |
|---|---|---|
| **Egg** | Pal Park, Poké Transporter, Pokémon Bank | Hatch it in the game. |
| Knows an **HM** (Cut, Fly, Surf, Strength, Flash, Rock Smash, Waterfall, Dive) | Pal Park | Forget it with the Move Deleter, or let PokeHop [fix it](gen3-to-bw.md#fix-a-pokémon). |
| Knows a **Gen 4 HM** (Cut, Fly, Surf, Strength, Rock Smash, Waterfall, Rock Climb, Defog, Whirlpool) | Poké Transfer | Forget it with the Move Deleter in the Gen 4 game. |
| Holds **Mail** | Pal Park | Take it back in the game, or let PokeHop fix it. |
| **Holds an item**, from a Game Boy game | Poké Transporter | Take the item back in the game. |
| **Giratina in its Origin Forme** | Poké Transfer | Take the Griseous Orb back in the Gen 4 game. |
| **Fused Kyurem** (Black or White Kyurem) | Pokémon Bank | Separate it with the DNA Splicers. |
| **Pikachu in costume** (Omega Ruby, Alpha Sapphire) | Pokémon Bank | It can't travel. |
| A name blocked by **Nintendo's name filter** | Nintendo's tools | Change the nickname in the game if you're its Original Trainer. A trainer name can't be changed. |
| The arrival game **doesn't know** the species, a move, the item or the form | The arrival game | It can only go to a later game. |

## Refused by the legality check

After each conversion, PKHeX checks that the Pokémon matches one obtained normally: where it was
caught, its level, its moves, its IVs, its trainer… If anything doesn't, the Pokémon is refused and
the details list PKHeX's messages.

![A refused Pokémon, with the reason](assets/shots/adv-refused.webp)

PokeHop has no "force" option. A Pokémon edited with a cheat device or a save editor is often
refused here: that is on purpose, since Pokémon HOME would not accept it either.

## Not refused, but not sent again

| Status | Meaning |
|---|---|
| **Duplicate** | The same Pokémon (same PID and same Original Trainer) is in two saves: it goes once. |
| **Already in the arrival save** | You already have this exact Pokémon there. |
| **Already transferred** | The [journal](safety.md#the-transfer-journal) says it was sent before. |

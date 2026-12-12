---
title: Advanced transfer
nav_order: 5
---

# Advanced transfer
{: .no_toc }

A shortcut: straight from one save to another, from Gen 1 up to Gen 7. PokeHop doesn't skip any
rule on the way: each Pokémon goes through every official conversion in turn (Pal Park, Poké
Transfer, Poké Transporter, Pokémon Bank), and is refused if any of them would refuse it. Your two
saves are never changed: PokeHop writes a new one.

1. TOC
{:toc}

## Which routes

| From | To |
|---|---|
| Gen 1 and 2: Red to Crystal | Sun, Moon, Ultra Sun, Ultra Moon |
| Gen 3: Ruby to LeafGreen | Gen 4, 5, 6 and 7 |
| Gen 4: Diamond to SoulSilver | Gen 5, 6 and 7 |
| Gen 5: Black to White 2 | Gen 6 and 7 |
| Gen 6: X to Alpha Sapphire | Gen 7 |
| Any generation | Another game of the same generation (a trade) |

The page shows the same table under the two saves, as a grid: where the Pokémon leave (rows) and
where they arrive (columns). A tick is a route the official tools allow, the two arrows a trade
within one generation.

![The advanced transfer page, before picking the saves](assets/shots/adv-setup.webp)

## Pick the two saves

**Choose the starting save**, then **Choose the arrival save** (or drop the files on the two
zones). Each save shows its card: the game, the trainer and how many Pokémon it holds; **Details**
gives the rest (IDs, badges, Pokédex, money, play time).

![The cards of the two saves](assets/shots/adv-saves.webp)

Their row and column light up in the table, and the square where they meet turns green when the
route exists:

![Emerald (Gen 3) to X (Gen 6): the route exists](assets/shots/adv-route.webp)

PokeHop then checks every Pokémon of the starting save and gives each one the free slot it would go
to. **Back** (or **Your saves** at the top) returns to the two saves without losing them.

![Emerald to X: 34 go, 1 refused](assets/shots/adv-board.webp)

Click a Pokémon to see its details. A refused one says why, and what to do in the game:

![The details of a Pokémon](assets/shots/adv-detail.webp)

![A Wingull that knows Fly, refused by Pal Park](assets/shots/adv-refused.webp)

## Write

**Write to …** writes a new save next to your saves, reads it back and checks it.

![The Pokémon arrive in X](assets/shots/adv-arrived.webp)

![Done](assets/shots/adv-done.webp)

Then put the new save in the game with Checkpoint (**Restore**), or send it with the
[Wireless 3DS](wireless-3ds.md) plugin when the arrival game is Sun, Moon, Ultra Sun or Ultra Moon.

## From a Game Boy game

From Red, Blue, Yellow, Gold, Silver or Crystal, the Pokémon arrive in Sun, Moon, Ultra Sun or Ultra
Moon as Poké Transporter would make them: its nature, its Hidden Ability, its perfect IVs. Every box
and the party can go, not only box 1.

![Crystal to Ultra Sun](assets/shots/adv-gb-board.webp)

![Sent to the 3DS](assets/shots/adv-gb-sent.webp)

## Held items

The official tools don't carry items the whole way:

- Pal Park keeps the item (Gen 3 → Gen 4).
- Poké Transfer, Poké Transporter and Pokémon Bank don't carry items: the item stays behind.

PokeHop follows the same rules: the details of each Pokémon say whether its item arrives with it or
stays in the starting save.

## The journal

The starting save doesn't change, so the same Pokémon could be sent again and again. The **transfer
journal** remembers every Pokémon written in a checked save and refuses to send it twice. You can
see it, and clear it, in **Settings**.

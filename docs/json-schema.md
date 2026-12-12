---
title: JSON output
parent: Command line
nav_order: 1
---

# CLI JSON output (`--json`)

Stable contract between the .NET CLI and the Tauri app. **Schema version: `2`** (`schemaVersion` field).
Any incompatible change increments this number.

Rules:
- with `--json`, **stdout contains a single JSON document** (UTF-8, camelCase properties). Progress messages go to stderr;
- on error, stdout contains an `ErrorDocument` and the exit code is non-zero;
- a report document can come with exit code `3` (plan blocked: not enough room, or failed verification), so always read stdout, whatever the exit code;
- **codes never depend on the language** (`status`, `code`, `location`, `error`, `mode`, `kind`, `game`). Every other text is ready to display, in the language given by `--lang`. Never compare or parse these texts.

## Language

`--lang <en|fr|es|de|it|ja>`, default `en`. An unknown value is a usage error. The option is read before all the others, so argument errors are localised too.

It applies to: messages, warnings, reasons, fixes applied, procedure, game and language names, species, moves, items, natures, PKHeX legality messages, `report.md`, and the names given to the batch boxes ("Send 1", « Envoi 1 »…). It changes nothing in the conversion, the legality verdicts, the Pokémon data or the placement: with `--keep-box-names`, the written save is byte-identical in every language.

A few technical details stay in English in every language: .NET error messages quoted in parentheses (invalid JSON, for example), PKHeX sector details for a corrupted save, and PKHeX conversion result codes.

## Exit codes

| Code | Meaning | stdout |
|---|---|---|
| `0` | OK | `ReportDocument` |
| `1` | Error (save not found, not recognised, corrupted, refusal to write…) | `ErrorDocument` |
| `2` | Bad arguments | `ErrorDocument` |
| `3` | Blocked: not enough room, or failed round-trip check | `ReportDocument` |

## Calls

```bash
# Loading the saves ("Saves" screen): Gen 3 inventory + Black/White boxes
pokehop list --json --lang en --gen3 A.sav --gen3 B.sav --bw bw.sav --out <folder> --backups <folder> [--game A.sav=FR]

# Simulation
pokehop plan --json --lang en --gen3 … --bw … --selection selection.json --start-box 2 --journal journal.json --out … --backups …

# Writing
pokehop apply --json --lang en --yes --gen3 … --bw … --selection selection.json --start-box 2 --journal journal.json --output <bw_modified.sav> --out … --backups …

# Gen 1/2 save checked for Poké Transporter (read only): VcReportDocument
pokehop vc --json --lang en --save <file.sav> --backups <folder>
```

`--journal`: local journal of the Pokémon already transferred. The ones it contains are duplicates (code `already_transferred`); after a verified `apply`, the written Pokémon are added to it. The app uses `~/Documents/pokehop/journal.json`. The key is PID + TID + SID; `sourceId` and `speciesName` are informational, so journals written by schema version 1 still work.

`selection.json`: `["A:1:1", "A:party:2"]` or `{ "only": [...], "fixes": { ... } }`. Without a selection, everything is processed (same with `"only": null`). The old `A:equipe:2` spelling is still accepted as input, here and in `--only`.

`fixes`: fixes per identifier, applied to a copy of the Pokémon before the checks (the Gen 3 save is not modified):

```json
{ "fixes": { "A:1:3": { "forgetHms": true, "replacement": 33, "removeMail": false } } }
```

- `forgetHms`: forgets all its HM moves (Move Deleter). The other moves shift up, keeping their PP.
- `replacement`: identifier of a level-up move it can relearn at its level in the save's game (Move Reminder), taken from `fixable.replacements`. Required if `fixable.replacementRequired`.
- `removeMail`: takes the Mail back.

An impossible fix (move outside the list, nothing to fix) refuses the Pokémon with the code `invalid_fix`. An unknown field is a usage error. The fixed Pokémon is then converted and checked by `LegalityAnalysis` like the others.

## `ErrorDocument`

```json
{ "error": "error", "message": "saves/bw.sav: Black/White save not found (--bw option).", "schemaVersion": 2 }
```

`error` is `"error"` (exit code 1) or `"usage"` (exit code 2). `message` is localised, ready to display.

## `ReportDocument`

| Field | Type | Present | Description |
|---|---|---|---|
| `schemaVersion` | `number` | always | `2` |
| `mode` | `"list" \| "plan" \| "apply"` | always | also `"plan"` for a blocked `apply` (nothing written) |
| `generatedAt` | `string` (local ISO date) | always | |
| `gen3Saves` | `SaveSummary[]` | always | sorted by identifier |
| `bwSave` | `SaveSummary \| null` | plan/apply, list with `--bw` | |
| `bwBoxes` | `BwBox[] \| null` | plan/apply, list with `--bw` | content of Black/White **before** the transfer |
| `bwSpecies` | `number[] \| null` | plan/apply, list with `--bw` | species present in Black/White before the transfer (boxes and party) |
| `mons` | `MonResult[]` | always | order: save → party → box → slot |
| `summary` | `ReportSummary \| null` | plan/apply | |
| `startBox` | `number \| null` | plan/apply | 1-based, `2` by default (box 1 left free for Poké Transporter) |
| `transporterPlan` | `TransporterPlan \| null` | plan/apply | Poké Transporter trips |
| `nationalDexUnlocked` | `boolean \| null` | plan/apply | |
| `warnings` | `string[]` | always | localised messages |
| `backupDir` | `string \| null` | always | timestamped copy of the input saves |
| `apply` | `ApplyInfo \| null` | apply | |
| `reportPath` | `string \| null` | always | absolute path of `report.md` |

### `SaveSummary`

| Field | Type | Description |
|---|---|---|
| `id` | `string` | file name without extension; prefix of the Pokémon identifiers |
| `path` | `string` | absolute path |
| `kind` | `"gen3" \| "gen5"` | |
| `game` | `string` | `R`, `S`, `RS`, `E`, `FR`, `LG`, `FRLG`, `B`, `W`, `B2`, `W2` |
| `gameName` | `string` | localised name ("FireRed/LeafGreen (to be specified)" if ambiguous) |
| `gameAmbiguous` | `boolean` | `true`: to be specified with `--game <file>=FR\|LG\|R\|S` |
| `trainerName`, `tid`, `sid` | `string`, `number`, `number` | |
| `language` | `string` | localised name of the save's language ("French", "Italian"…) |
| `languageDetected` | `boolean` | `false` if it is only a default (Gen 3, file name not recognised) |
| `playTime` | `string` | `"262h26"` |
| `pokemonCount` | `number` | party + boxes |
| `checksumsValid` | `boolean` | all sectors; a Gen 3 save can be accepted with `false` (extra sector, see `warnings`) |
| `sha256` | `string` | of the file read |
| `boxCount`, `boxSlotCount` | `number` | 14×30 in Gen 3, 24×30 in Gen 5 |
| `boxNames` | `string[]` | box names in the save |
| `trainerGender` | `number` | `0` = boy, `1` = girl |
| `money`, `badges` | `number` | `badges`: number of badges, out of 8 |
| `dexSeen`, `dexCaught`, `dexMax` | `number` | `dexMax`: size of the game's National Pokédex |
| `nationalDex` | `boolean \| null` | National Pokédex unlocked |
| `warnings` | `string[]` | non-blocking problems of this save |

### `MonResult`

| Field | Type | Description |
|---|---|---|
| `id` | `string` | **stable identifier**: `save:box:slot` or `save:party:slot` (1-based) |
| `source` | `{ id, saveId, location: "party" \| "box", box: number \| null, slot }` | |
| `info` | `MonInfo` | data of the Gen 3 Pokémon |
| `status` | `MonStatus` | see below |
| `reasons` | `Reason[]` | empty if `ok` |
| `hmMoves` | `string[]` | HM moves it knows (to be forgotten) |
| `item` | `ItemChange \| null` | held item and what becomes of it |
| `duplicateOf` | `string \| null` | id of the Pokémon that is kept, for a duplicate between saves |
| `target` | `{ box, slot } \| null` | Black/White slot (1-based), for `ok` in plan/apply |
| `fixable` | `FixOptions \| null` | possible fixes (HM moves, Mail), computed on the original Pokémon |
| `fixesApplied` | `string[]` | fixes applied (e.g. "HM move forgotten: Surf"); `info` then describes the fixed Pokémon |

`MonStatus`:

| Value | Meaning |
|---|---|
| `ok` | transferable (plan) or transferred (apply) |
| `refused` | refused, reasons in `reasons` |
| `duplicate` | exact duplicate, transferred only once (or already in Black/White, or already transferred) |
| `listed` | `list` mode: no known obstacle before conversion (not converted or analysed yet) |
| `not_selected` | outside the `--only` / `--selection` selection |

### `MonInfo`

`species` (National Pokédex number), `speciesName`, `nickname`, `isNicknamed`, `isEgg`, `level`, `nature`, `isShiny`, `heldItemId` (Gen 3 identifier), `heldItem` (`string | null`), `moves` (`{ id, name }[]`), `otName`, `tid`, `sid`, `pid` (`number`, unsigned 32-bit), `originGame`, `language`.

`speciesName`, `nature`, `heldItem`, `moves[].name`, `originGame` and `language` are localised. `nickname` and `otName` are the Pokémon's own data, never translated.

### `Reason`

`{ code, message, details }`. `message` is localised; `details` (`string[] | null`): legality messages line by line, HM moves involved, data differences.

| `code` | Meaning |
|---|---|
| `egg` | Egg |
| `bad_egg` | "Bad Egg" |
| `invalid_checksum` | corrupted Pokémon data |
| `hm` | knows an HM move (`details` = names of the HM moves) |
| `mail` | is holding Mail |
| `conversion_failed` | PKHeX.Core refuses the conversion |
| `illegal` | `LegalityAnalysis` invalid after conversion (`details` = messages) |
| `filtered_name` | nickname or Original Trainer name blocked by the word filter of the legality check |
| `conversion_anomaly` | some original data is not kept (`details` = differences) |
| `duplicate` | exact duplicate of another Gen 3 Pokémon |
| `already_in_bw` | already in the Black/White save |
| `already_transferred` | already transferred by a previous run (`--journal` journal) |
| `invalid_fix` | requested fix not allowed |
| `held_item` | `vc` mode: holds an item (Poké Transporter refuses it) |
| `route` | `sm` mode: blocked by a rule of the official route (Origin Forme Giratina, fused Kyurem, Pikachu in costume) |
| `incompatible` | `sm` mode: the target game doesn’t know the species, a move, the item or the form |

### `FixOptions`

| Field | Type | Meaning |
|---|---|---|
| `hms` | `{ id, name }[]` | HM moves to forget |
| `mail` | `string \| null` | held Mail |
| `replacementRequired` | `boolean` | only knows HM moves: a replacement move is required |
| `replacements` | `{ id, name }[]` | level-up moves it can relearn (except HM moves and the moves it keeps), sorted by localised name: the order depends on the language |

### `ItemChange`

`{ fromId, from, toId, to, kept }`: original Gen 3 item and resulting Gen 5 item; `kept: false` if removed.

### `BwBox`

`{ box, name, occupied: BwSlotInfo[] }`, with `BwSlotInfo` = `{ box, slot, species, speciesName, nickname, level, isShiny, isEgg }`. Only occupied slots are listed.

### `ReportSummary`

`perSave` (`{ saveId, total, ok, refused, duplicates, notSelected }[]`), `transferred`, `refused`, `duplicates`, `freeSlotsBefore`, `freeSlotsAfter`, `missing`, `itemsRemoved`.

### `TransporterPlan`

Poké Transporter only sends box 1 of Black/White (30 Pokémon). The Pokémon are therefore placed in batches of 30 in **completely empty, unlocked** boxes, from `startBox` on; each box is renamed "Send 1", "Send 2"… when writing (name in the `--lang` language, 8 characters at most).

| Field | Type | Meaning |
|---|---|---|
| `passCount` | `number` | number of trips |
| `passes` | `{ pass, box, boxName, mons }[]` | one trip per box; `mons` = `{ id, saveId, species, speciesName, nickname, isNicknamed, level, isShiny }[]` |
| `box1Occupied` | `number` | Pokémon already in box 1 (to be emptied in the game before the first trip, unless `box1MovedTo`) |
| `box1MovedTo` | `number \| null` | with `--free-box1`: box that receives the content of box 1, unchanged, when writing |
| `keepBoxNames` | `boolean` | with `--keep-box-names`: no box renamed, `boxName` is then the current name |
| `unlockedBoxes` | `number` | unlocked boxes (the others are never used) |
| `skippedBoxes` | `number[]` | boxes skipped because they are already occupied |
| `procedure` | `string[]` | steps in the game, localised |

### `ApplyInfo`

`{ outputPath, sha256, written, verified, verificationErrors: string[] }`.

## `VcReportDocument`

Output of `vc`: a Gen 1/2 save (Red, Green, Blue, Yellow, Gold, Silver, Crystal) checked for the route 3DS Virtual Console → Poké Transporter → Pokémon Bank. Nothing is written, except the backup of the save.

| Field | Type | Meaning |
|---|---|---|
| `schemaVersion` | `number` | `2` |
| `mode` | `string` | `"vc"` |
| `generatedAt` | `string` | ISO 8601 date |
| `save` | `SaveSummary` | `kind` = `gen1` or `gen2`; `language` = language of the Virtual Console game (guessed from the Pokémon names, except Japanese) |
| `transferGame`, `transferGameName` | `string` | origin game written by Poké Transporter (code `RD`, `GN`, `BU`, `YW`, `GD`, `SI`, `C`, and its localised name) |
| `transferLanguage` | `string` | language of the Virtual Console game: `ja`, `en`, `fr`, `de`, `it`, `es` (guessed from the Pokémon unless the save is Japanese) |
| `mons` | `VcMon[]` | party, then boxes |
| `summary` | `{ total, ok, refused, box1Total, box1Ok, box1Refused }` | counts |
| `warnings` | `string[]` | |
| `backupDir` | `string` | backup folder |

### `VcMon`

`{ id, source, info, status, reasons, inBox1, transported }`. `id`, `source`, `info` and `reasons` are the same as in `MonResult`; `status` is `ok` or `refused`.

- `inBox1`: Poké Transporter only sends box 1, so only these Pokémon leave on the next trip.
- `transported`: what Poké Transporter makes of it, `{ speciesName, level, nature, ability, hiddenAbility, isShiny, guaranteedPerfectIvs }`, or `null` for an Egg. The other IVs are random.

The checks: Egg (`egg`), held item (`held_item`, Gen 2), `LegalityAnalysis` in the original game under the Virtual Console rules, then on the Pokémon as Poké Transporter converts it (`illegal`), and the conversion itself (`conversion_anomaly`).

## `info` mode

`pokehop info --save <file>`. The document is `{ schemaVersion, mode: "info", save }`, where `save` is a `SaveSummary` of any game from Gen 1 to Gen 7. The save is only read.

## `sm` mode (advanced transfer)

`pokehop sm --save <source> --target <target> [--output <new file> --yes]`. The document has `save`, `target`, `mons` (`VcMon`, each with a `target` slot when it goes), `summary` (`{ total, ok, refused, freeSlots, missing }`), `apply` once written, `warnings` and `backupDir`. `mode` is `sm`, then `sm-apply`.

Routes (reach of the official route): Gen 1/2 → Gen 7 (Poké Transporter, see above), Gen 3 → Gen 4 to 7, Gen 4 → 5 to 7, Gen 5 → 6 and 7, Gen 6 → 7, and trades within one generation from Gen 3 on. Anything else is refused before any Pokémon is read.

From Gen 3 on, each Pokémon goes one step at a time, each with the rules of Nintendo's tool: Pal Park (no HM move, no Mail, National Pokédex in the Gen 4 game), Poké Transfer (no Gen 4 HM move, no Origin Forme Giratina), Poké Transporter and Pokémon Bank (no fused Kyurem, no Pikachu in costume). The held item stays behind from Poké Transfer on: `item` (`ItemChange`) says so. Eggs are refused. The Pokémon must be legal in its own game, then once arrived, and known to the target game (`incompatible`). The trainer of the target save becomes its handler.

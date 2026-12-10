# Sortie JSON du CLI (`--json`)

Contrat stable entre le CLI .NET et l'appli Tauri. **Version du schéma : `1`** (champ `schemaVersion`).
Toute modification incompatible incrémente ce numéro.

Règles :
- avec `--json`, **stdout ne contient qu'un seul document JSON** (UTF-8, propriétés en camelCase). Les messages de suivi partent sur stderr ;
- en cas d'erreur, stdout contient un `ErrorDocument` et le code de sortie est non nul ;
- un document de rapport peut accompagner un code de sortie `3` (plan bloqué : pas assez de place, ou vérification échouée) : il faut donc toujours lire stdout, quel que soit le code.

## Codes de sortie

| Code | Sens | stdout |
|---|---|---|
| `0` | OK | `ReportDocument` |
| `1` | Erreur (save introuvable, non reconnue, corrompue, refus d'écrire…) | `ErrorDocument` |
| `2` | Mauvais arguments | `ErrorDocument` |
| `3` | Bloqué : pas assez de place, ou vérification aller-retour échouée | `ReportDocument` |

## Appels

```bash
# Chargement des saves (écran « Saves ») : inventaire 3G + boîtes Noir/Blanc
gen3-to-bw list --json --gen3 A.sav --gen3 B.sav --bw bw.sav --out <dossier> --backups <dossier> [--game A.sav=FR]

# Simulation
gen3-to-bw plan --json --gen3 … --bw … --selection selection.json --start-box 2 --journal journal.json --out … --backups …

# Écriture
gen3-to-bw apply --json --yes --gen3 … --bw … --selection selection.json --start-box 2 --journal journal.json --output <bw_modified.sav> --out … --backups …
```

`--journal` : journal local des Pokémon déjà transférés. Ceux qu'il contient sont des doublons (code `deja_transfere`) ; après un `apply` vérifié, les Pokémon écrits y sont ajoutés. L'interface utilise `~/Documents/gen3-to-bw/journal.json`.

`selection.json` : `["A:1:1", "A:equipe:2"]` ou `{ "only": [...], "fixes": { ... } }`. Sans sélection, tout est traité (`"only": null` aussi).

`fixes` : corrections par identifiant, appliquées sur une copie du Pokémon avant les contrôles (la save 3G n'est pas modifiée) :

```json
{ "fixes": { "A:1:3": { "forgetHms": true, "replacement": 33, "removeMail": false } } }
```

- `forgetHms` : oublie toutes ses CS (Effaceur de capacités). Les autres attaques remontent, avec leurs PP.
- `replacement` : identifiant d'une attaque de niveau réapprenable à son niveau dans le jeu de la save (Maître des capacités), prise dans `fixable.replacements`. Obligatoire si `fixable.replacementRequired`.
- `removeMail` : reprend la Lettre.

Toute autre demande (champ inconnu, attaque hors liste, rien à corriger) refuse le Pokémon avec le code `correction_invalide`. Le Pokémon corrigé est ensuite converti et vérifié par `LegalityAnalysis` comme les autres.

## `ErrorDocument`

```json
{ "error": "erreur", "message": "saves/bw.sav : save Noir/Blanc introuvable (option --bw).", "schemaVersion": 1 }
```

`error` vaut `"erreur"` (code 1) ou `"usage"` (code 2). `message` est en français, prêt à afficher.

## `ReportDocument`

| Champ | Type | Présent | Description |
|---|---|---|---|
| `schemaVersion` | `number` | toujours | `1` |
| `mode` | `"list" \| "plan" \| "apply"` | toujours | `"plan"` aussi pour un `apply` bloqué (rien écrit) |
| `generatedAt` | `string` (date ISO locale) | toujours | |
| `gen3Saves` | `SaveSummary[]` | toujours | triées par identifiant |
| `bwSave` | `SaveSummary \| null` | plan/apply, list avec `--bw` | |
| `bwBoxes` | `BwBox[] \| null` | plan/apply, list avec `--bw` | contenu de Noir/Blanc **avant** transfert |
| `bwSpecies` | `number[] \| null` | plan/apply, list avec `--bw` | espèces présentes dans Noir/Blanc avant transfert (boîtes et équipe) |
| `mons` | `MonResult[]` | toujours | ordre : save → équipe → boîte → emplacement |
| `summary` | `ReportSummary \| null` | plan/apply | |
| `startBox` | `number \| null` | plan/apply | 1-indexé, `2` par défaut (boîte 1 laissée libre pour Poké Transporter) |
| `transporterPlan` | `TransporterPlan \| null` | plan/apply | passages Poké Transporter |
| `nationalDexUnlocked` | `boolean \| null` | plan/apply | |
| `warnings` | `string[]` | toujours | messages en français |
| `backupDir` | `string \| null` | toujours | copie horodatée des saves d'entrée |
| `apply` | `ApplyInfo \| null` | apply | |
| `reportPath` | `string \| null` | toujours | chemin absolu de `report.md` |

### `SaveSummary`

| Champ | Type | Description |
|---|---|---|
| `id` | `string` | nom du fichier sans extension ; préfixe des identifiants de Pokémon |
| `path` | `string` | chemin absolu |
| `kind` | `"gen3" \| "gen5"` | |
| `game` | `string` | `R`, `S`, `RS`, `E`, `FR`, `LG`, `FRLG`, `B`, `W`, `B2`, `W2` |
| `gameName` | `string` | nom français (« Rouge Feu/Vert Feuille (à préciser) » si ambigu) |
| `gameAmbiguous` | `boolean` | `true` : à préciser avec `--game <fichier>=FR\|LG\|R\|S` |
| `trainerName`, `tid`, `sid` | `string`, `number`, `number` | |
| `language` | `string` | en français (« français », « italien »…) |
| `languageDetected` | `boolean` | `false` si déduite par défaut (3G, nom de fichier non reconnu) |
| `playTime` | `string` | `"262h26"` |
| `pokemonCount` | `number` | équipe + boîtes |
| `checksumsValid` | `boolean` | tous les secteurs ; une save 3G peut être acceptée avec `false` (secteur annexe, voir `warnings`) |
| `sha256` | `string` | du fichier lu |
| `boxCount`, `boxSlotCount` | `number` | 14×30 en 3G, 24×30 en 5G |
| `boxNames` | `string[]` | noms des boîtes dans la save |
| `warnings` | `string[]` | problèmes non bloquants de cette save |

### `MonResult`

| Champ | Type | Description |
|---|---|---|
| `id` | `string` | **identifiant stable** : `save:boîte:emplacement` ou `save:equipe:n` (1-indexés) |
| `source` | `{ saveId, location: "equipe" \| "boite", box: number \| null, slot }` | |
| `info` | `MonInfo` | données du Pokémon 3G |
| `status` | `MonStatus` | voir plus bas |
| `reasons` | `Reason[]` | vide si `ok` |
| `hmMoves` | `string[]` | CS connues (à faire oublier) |
| `item` | `ItemChange \| null` | objet tenu et son sort |
| `duplicateOf` | `string \| null` | id du Pokémon gardé, pour un doublon entre saves |
| `target` | `{ box, slot } \| null` | emplacement Noir/Blanc (1-indexé), pour `ok` en plan/apply |
| `fixable` | `FixOptions \| null` | corrections possibles (CS, Lettre), calculées sur le Pokémon d'origine |
| `fixesApplied` | `string[]` | corrections appliquées (ex. « CS oubliée : Surf ») ; `info` décrit alors le Pokémon corrigé |

`MonStatus` :

| Valeur | Sens |
|---|---|
| `ok` | transférable (plan) ou transféré (apply) |
| `refuse` | refusé, raisons dans `reasons` |
| `doublon` | doublon exact, transféré une seule fois (ou déjà dans Noir/Blanc) |
| `inventaire` | mode `list` : pas d'obstacle connu avant conversion (pas encore converti ni analysé) |
| `non_selectionne` | hors de la sélection `--only` / `--selection` |

### `MonInfo`

`species` (n° national), `speciesName`, `nickname`, `isNicknamed`, `isEgg`, `level`, `nature`, `isShiny`, `heldItemId` (identifiant 3G), `heldItem` (`string | null`), `moves` (`{ id, name }[]`), `otName`, `tid`, `sid`, `pid` (`number`, 32 bits non signé), `originGame`, `language`.

### `Reason`

`{ code, message, details }`. `message` en français ; `details` (`string[] | null`) : messages de légalité ligne par ligne, CS en cause, différences de données.

| `code` | Sens |
|---|---|
| `oeuf` | œuf |
| `bad_egg` | « Bad Egg » |
| `checksum_invalide` | données du Pokémon corrompues |
| `cs` | connaît une CS (`details` = noms des CS) |
| `lettre` | tient une Lettre |
| `conversion_impossible` | PKHeX.Core refuse la conversion |
| `illegal` | `LegalityAnalysis` invalide après conversion (`details` = messages) |
| `nom_filtre` | Surnom ou nom du dresseur d’origine bloqué par le filtre de mots du contrôle de légalité |
| `anomalie_conversion` | une donnée d'origine n'est pas conservée (`details` = différences) |
| `doublon` | doublon exact d'un autre Pokémon 3G |
| `deja_dans_noir_blanc` | déjà présent dans la save Noir/Blanc |
| `deja_transfere` | déjà transféré lors d'un transfert précédent (journal `--journal`) |
| `correction_invalide` | correction demandée non permise |

### `FixOptions`

| Champ | Type | Sens |
|---|---|---|
| `hms` | `{ id, name }[]` | CS à oublier |
| `mail` | `string \| null` | Lettre tenue |
| `replacementRequired` | `bool` | ne connaît que des CS : une attaque de remplacement est obligatoire |
| `replacements` | `{ id, name }[]` | attaques de niveau réapprenables (hors CS et attaques gardées) |

### `ItemChange`

`{ fromId, from, toId, to, kept }` : objet 3G d'origine et objet 5G obtenu ; `kept: false` si retiré.

### `BwBox`

`{ box, name, occupied: BwSlotInfo[] }`, avec `BwSlotInfo` = `{ box, slot, species, speciesName, nickname, level, isShiny, isEgg }`. Seuls les emplacements occupés sont listés.

### `ReportSummary`

`perSave` (`{ saveId, total, ok, refused, duplicates, notSelected }[]`), `transferred`, `refused`, `duplicates`, `freeSlotsBefore`, `freeSlotsAfter`, `missing`, `itemsRemoved`.

### `TransporterPlan`

Poké Transporter n'envoie que la boîte 1 de Noir/Blanc (30 Pokémon). Les Pokémon sont donc placés par fournées de 30 dans des boîtes **entièrement vides et débloquées**, à partir de `startBox` ; chacune est renommée « Envoi 1 », « Envoi 2 »… à l'écriture.

| Champ | Type | Sens |
|---|---|---|
| `passCount` | `number` | nombre de passages |
| `passes` | `{ pass, box, boxName, mons }[]` | un passage par boîte ; `mons` = `{ id, saveId, species, speciesName, nickname, isNicknamed, level, isShiny }[]` |
| `box1Occupied` | `number` | Pokémon déjà dans la boîte 1 (à vider en jeu avant le premier passage, sauf si `box1MovedTo`) |
| `box1MovedTo` | `number \| null` | Avec `--free-box1` : boîte où le contenu de la boîte 1 est déplacé, inchangé, à l'écriture |
| `keepBoxNames` | `boolean` | Avec `--keep-box-names` : aucune boîte renommée, `boxName` est alors le nom actuel |
| `unlockedBoxes` | `number` | boîtes débloquées (les autres ne sont jamais utilisées) |
| `skippedBoxes` | `number[]` | boîtes sautées car déjà occupées |
| `procedure` | `string[]` | étapes en jeu, en français |

### `ApplyInfo`

`{ outputPath, sha256, written, verified, verificationErrors: string[] }`.

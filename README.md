# gen3-to-bw

Transfert en masse des Pokémon de saves **3G (Rubis, Saphir, Émeraude, Rouge Feu, Vert Feuille)** vers une save **Noir/Blanc (1 ou 2)**, depuis un Mac, avec PKHeX.Core. Les Pokémon partent ensuite par la voie officielle : Poké Transporter → Pokémon Bank → HOME.

Ça remplace le Parc des Amis (6 Pokémon par jour, DS Lite obligatoire) et le Poké Transfert (deux consoles) : tout passe en une seule fois, avec des Pokémon qui restent légitimes.

## Parcours
1. **Saves 3G** : récupérer les `.sav` de Rubis, Saphir, Émeraude, Rouge Feu et Vert Feuille, et les mettre dans `./saves/gen3/`.
2. **Save Noir/Blanc** : sur la 3DS (Luma3DS), insérer la cartouche, faire un *Backup* avec Checkpoint, puis copier la save sur le Mac (lecteur SD ou ftpd) dans `./saves/bw.sav`.
3. **Simulation** : lancer l'outil en mode `plan` et lire le rapport (`./out/report.md`).
4. **Test** : transférer 1 à 3 Pokémon (`--only`), restaurer, vérifier en jeu.
5. **Transfert complet** : `apply`, puis copier `bw_modified.sav` dans le dossier Checkpoint de la cartouche et faire *Restore*.
6. **Envoi** : Poké Transporter → Bank → HOME → Écarlate/Violet.

## Installation

Prérequis : Mac Apple Silicon et SDK **.NET 10** (LTS).

```bash
# SDK .NET 10 sans droits admin, dans ~/.dotnet
curl -sSL https://dot.net/v1/dotnet-install.sh | bash -s -- --channel 10.0
echo 'export DOTNET_ROOT="$HOME/.dotnet"' >> ~/.zshrc
echo 'export PATH="$HOME/.dotnet:$PATH"' >> ~/.zshrc

# Build + tests
dotnet build
dotnet test

# Binaire autonome (aucun .NET requis pour l'exécuter)
dotnet publish src/Gen3ToBw.Cli -c Release -r osx-arm64 --self-contained -p:PublishSingleFile=true -o dist/osx-arm64
```

Le binaire est `dist/osx-arm64/gen3-to-bw`. En développement : `dotnet run --project src/Gen3ToBw.Cli -- <arguments>`.

## Utilisation

Disposition attendue (à la racine, d'où tu lances l'outil) :

```
saves/gen3/Rouge Feu.sav      une ou plusieurs saves 3G (128 Ko)
saves/gen3/Emeraude.sav
saves/bw.sav                  save Noir/Blanc extraite avec Checkpoint
```

**Nomme les saves 3G avec le nom du jeu** (« Rouge Feu », « Vert Feuille », « Rubis », « Saphir », « Emeraude ») : PKHeX s'en sert pour distinguer Rouge Feu/Vert Feuille et Rubis/Saphir, qui ont le même format, et pour la langue. Sinon, utilise `--game`.

| Commande | Effet |
|---|---|
| `gen3-to-bw list` | Inventaire des saves 3G (œufs, CS et Lettres déjà signalés) |
| `gen3-to-bw plan` | Simulation complète : conversion, légalité, doublons, placement. **Aucune save écrite.** (mode par défaut) |
| `gen3-to-bw apply` | Comme `plan`, puis écrit `out/bw_modified.sav` après confirmation |

Options :

| Option | Rôle |
|---|---|
| `--from <fichier>` | Ne traiter qu'une save 3G |
| `--only <ids>` | Ne traiter qu'une sélection : `save:boîte:emplacement` ou `save:equipe:n`, séparés par des virgules (`save` = nom du fichier sans `.sav`) |
| `--selection <fichier.json>` | Pareil, depuis un fichier JSON (`["Emeraude:1:1", …]`) |
| `--start-box <N>` | Première boîte de placement (2 par défaut : la boîte 1 reste libre pour Poké Transporter) |
| `--free-box1` | Commencer dans la boîte 1 ; si elle est occupée, son contenu est déplacé tel quel dans la dernière boîte vide |
| `--keep-box-names` | Ne renommer aucune boîte (sinon « Envoi 1 », « Envoi 2 »…) |
| `--journal <fichier>` | Journal des transferts : les Pokémon déjà transférés sont ignorés, ceux écrits par `apply` y sont ajoutés |
| `--game <fichier>=FR\|LG\|R\|S` | Préciser le jeu d'une save ambiguë |
| `--gen3-dir`, `--bw`, `--out`, `--output`, `--backups` | Changer les chemins par défaut |
| `--json` | Sortie JSON pure sur stdout (pour l'interface), erreurs comprises |
| `--yes` | Pas de confirmation pour `apply` (obligatoire avec `--json`) |

Codes de sortie : `0` OK, `1` erreur, `2` mauvais arguments, `3` bloqué (pas assez de place, ou vérification échouée).

À chaque exécution :
- les saves d'entrée sont copiées dans `backups/<horodatage>/` **avant** tout traitement ;
- le rapport est écrit dans `out/report.md` (lisible) et `out/report.json`.

### Ce que fait l'outil (et ce qu'il refuse)

- **Conversion officielle simulée** de PKHeX.Core : PK3 → PK4 (Parc des Amis) → PK5 (Poké Transfert). Réglages fixés en dur au plus strict : `AllowIncompatibleConversion = DisallowIncompatible`, `RejuvenateHOME = None`.
- **Refusés**, avec la raison dans le rapport :
  - œufs, « Bad Eggs », données au checksum invalide ;
  - Pokémon qui connaissent une **CS** (Coupe, Vol, Surf, Force, Flash, Éclate-Roc, Cascade, Plongée), comme le Parc des Amis. PKHeX les effacerait en silence, l'outil refuse avant la conversion et liste la CS à faire oublier ;
  - Pokémon qui tiennent une **Lettre** ;
  - Pokémon jugés illégaux par `LegalityAnalysis` après conversion (messages complets en français) ;
  - Pokémon dont une donnée d'origine changerait (espèce, PID, nature, IV, EV, dresseur, langue, surnom, chromatique, rubans).
- **Corrections** (CS, Lettre), seulement si tu les demandes (interface, ou `fixes` dans `--selection`, voir `docs/json-schema.md`) : l'outil fait sur une copie ce que le jeu 3G permet. Il fait oublier toutes les CS (Effaceur de capacités), réapprend une attaque de niveau si le Pokémon ne connaissait que des CS (Maître des capacités) et reprend la Lettre. La save 3G n'est pas modifiée. Le Pokémon corrigé est converti puis vérifié par `LegalityAnalysis` comme les autres, et le rapport liste les corrections.
- **Doublons** (même PID + même dresseur d'origine) : transférés une seule fois, y compris s'ils sont déjà dans la save Noir/Blanc.
- **Placement par fournées de 30** pour Poké Transporter, qui n'envoie que la boîte 1 : les Pokémon remplissent, dans l'ordre save → boîte → emplacement, des boîtes **entièrement vides et débloquées** à partir de la boîte 2. Les boîtes déjà occupées sont sautées, aucun Pokémon existant n'est touché. S'il manque de la place, rien n'est écrit.
- **Plan Poké Transporter** : les boîtes remplies sont renommées « Envoi 1 », « Envoi 2 »… Le rapport donne la liste des passages ; pour chacun, en jeu, déplace la boîte « Envoi N » vers la boîte 1 (vide), sauvegarde, puis lance Poké Transporter.
- **Journal** (`--journal`, toujours actif dans l'interface) : les Pokémon écrits dans une save vérifiée y sont notés et ne sont plus proposés ensuite, puisque les saves 3G, elles, ne changent pas.
- **Écriture** : seuls les Pokémon ajoutés, les noms des boîtes « Envoi N » et le **Pokédex** (vu + capturé, comme la vraie voie) changent. Le reste de la save n'est pas touché, et c'est vérifié par un rechargement aller-retour.
- **Pokédex National** : si ta save Noir/Blanc ne l'a pas débloqué (donc pas de Labo de Poké Transfert), `plan` te prévient.

### Premier test avec un seul Pokémon

1. `gen3-to-bw list`, puis choisis un Pokémon sans CS ni Lettre, par exemple `Emeraude:1:1`.
2. `gen3-to-bw plan --only Emeraude:1:1` et lis `out/report.md` (destination, objet, avertissements).
3. `gen3-to-bw apply --only Emeraude:1:1`, puis tape `oui`.
4. Copie `out/bw_modified.sav` dans le dossier Checkpoint de la cartouche (en le renommant comme la save d'origine), puis *Restore*.
5. En jeu : vérifie que le Pokémon est bien dans la boîte, avec ses capacités et son objet. Sauvegarde, puis teste Poké Transporter avec lui seul.
6. Si tout va bien : refais un *Backup* Checkpoint (nouvelle `bw.sav`) et lance le transfert complet avec `apply`.

### Tests sur tes vraies saves

`dotnet test` lance aussi deux tests sur `./saves` (ignorés si les fichiers sont absents) : lecture avec checksums valides, aller-retour complet et SHA-256 des entrées inchangé. Pour vérifier le nombre de Pokémon lus, crée `saves/expected-counts.txt` :

```
Emeraude.sav=187
Rouge Feu.sav=94
```

## Précautions
- Garder une copie des saves d'origine (l'outil en fait aussi une dans `./backups/`).
- Tester avec 2 ou 3 Pokémon avant de tout transférer.
- CS : le Parc des Amis les refuse, et l'outil applique la même règle. Fais-les oublier dans le jeu 3G, ou demande la correction à l'outil.
- Les saves (`*.sav`) ne sont jamais commitées (voir `.gitignore`).

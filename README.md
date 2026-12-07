# emerald-to-bw

Transfert en masse des Pokémon de saves **3G (Rubis, Saphir, Émeraude, Rouge Feu, Vert Feuille)** vers une save **Noir/Blanc (1 ou 2)**, depuis un Mac, avec PKHeX.Core. Les Pokémon partent ensuite par la voie officielle : Poké Transporter → Pokémon Bank → HOME.

## Parcours
1. Sur la 3DS (Luma3DS), faire un *Backup* de la cartouche Noir/Blanc avec Checkpoint, puis copier la save sur le Mac (lecteur SD ou ftpd).
2. Mettre les saves 3G dans `./saves/gen3/` et `bw.sav` dans `./saves/`.
3. Lancer l'outil : dry-run d'abord, puis `--apply`.
4. Remettre `bw_modified.sav` dans le dossier Checkpoint et faire *Restore* sur la cartouche.
5. Poké Transporter → Bank → HOME → Écarlate/Violet.

## Précautions
- Garder une copie des saves d'origine (3G et Noir/Blanc).
- Tester avec 2 ou 3 Pokémon avant de tout transférer.
- Avant Poké Transporter : retirer les objets tenus et faire oublier les CS.
- Les saves (`*.sav`) ne sont jamais commitées (voir `.gitignore`).

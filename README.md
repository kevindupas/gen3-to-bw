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

## Précautions
- Garder une copie des saves d'origine (l'outil en fait aussi une dans `./backups/`).
- Tester avec 2 ou 3 Pokémon avant de tout transférer.
- Faire oublier les CS dans les jeux 3G : le Parc des Amis les refuse, et l'outil applique la même règle.
- Les saves (`*.sav`) ne sont jamais commitées (voir `.gitignore`).

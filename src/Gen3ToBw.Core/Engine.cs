using PKHeX.Core;

namespace Gen3ToBw.Core;

public sealed record EngineOptions
{
    /// <summary>Saves 3G à traiter (déjà filtrées par --from).</summary>
    public required IReadOnlyList<string> Gen3Paths { get; init; }
    /// <summary>Save Noir/Blanc. Facultative en mode list.</summary>
    public string? BwPath { get; init; }
    /// <summary>Jeu forcé par fichier (nom de fichier ou id de save → FR/LG/R/S).</summary>
    public IReadOnlyDictionary<string, string> GameOverrides { get; init; } = new Dictionary<string, string>();
    /// <summary>Sélection (--only) : identifiants <c>save:boîte:emplacement</c>. Null = tout.</summary>
    public IReadOnlySet<string>? Only { get; init; }
    /// <summary>
    /// Boîte de départ dans Noir/Blanc (1-indexée). 2 par défaut : la boîte 1 reste libre pour Poké Transporter.
    /// </summary>
    public int StartBox { get; init; } = DefaultStartBox;
    public const int DefaultStartBox = 2;
    /// <summary>
    /// Commence dans la boîte 1. Si elle est occupée, son contenu est d'abord échangé, tel quel, avec la
    /// dernière boîte vide et débloquée. Prioritaire sur <see cref="StartBox"/>.
    /// </summary>
    public bool FreeBox1 { get; init; }
    /// <summary>Aucune boîte renommée : les boîtes de fournée gardent leur nom au lieu de devenir « Envoi N ».</summary>
    public bool KeepBoxNames { get; init; }
    /// <summary>Journal des Pokémon déjà transférés (clé PID + TID/SID).</summary>
    public IReadOnlyDictionary<(uint, ushort, ushort), JournalEntry> AlreadyTransferred { get; init; } =
        new Dictionary<(uint, ushort, ushort), JournalEntry>();
    /// <summary>Corrections demandées par Pokémon (identifiant → correction).</summary>
    public IReadOnlyDictionary<string, MonFix> Fixes { get; init; } = new Dictionary<string, MonFix>();
}

public sealed record PlanResult
{
    public required IReadOnlyList<SaveSummary> Gen3Saves { get; init; }
    public required SaveSummary BwSave { get; init; }
    public required IReadOnlyList<MonResult> Mons { get; init; }
    public required int EmptySlotsSkipped { get; init; }
    public required int FreeSlots { get; init; }
    public required int Needed { get; init; }
    public required int Missing { get; init; }
    public required bool NationalDexUnlocked { get; init; }
    public required IReadOnlyList<string> Warnings { get; init; }
    public required int StartBox { get; init; }
    public required TransporterPlan Transporter { get; init; }

    internal LoadedSave Bw { get; init; } = null!;
    internal IReadOnlyList<LoadedSave> Gen3 { get; init; } = [];
    internal IReadOnlyDictionary<string, PK5> Converted { get; init; } = new Dictionary<string, PK5>();
    public IReadOnlyDictionary<string, MonFix> Fixes { get; init; } = new Dictionary<string, MonFix>();

    public bool CanApply => Missing == 0;
    public IEnumerable<MonResult> ToTransfer => Mons.Where(m => m.Status == MonStatus.Ok);
}

public static class Engine
{
    public const string NationalDexWarning =
        "Le Pokédex National n'est pas débloqué dans ta save Noir/Blanc : le Labo de Poké Transfert n'est donc pas encore accessible. Par la voie officielle, ce transfert serait impossible. Débloque-le dans le jeu avant de continuer.";

    /// <summary>Chargement + inventaire, sans conversion.</summary>
    public static (IReadOnlyList<LoadedSave> Saves, IReadOnlyList<(SlotRef Ref, PK3 Pk)> Mons, int Empty) Inventory(EngineOptions o)
    {
        PkhexSetup.ApplyStrict();
        var saves = LoadGen3(o);
        var mons = new List<(SlotRef, PK3)>();
        int empty = 0;
        foreach (var save in saves)
            empty += Enumerate(save, mons);
        return (saves, mons, empty);
    }

    /// <summary>Mode list : inventaire + contrôles qui ne demandent pas de conversion (œufs, CS, Lettres).</summary>
    public static ReportDocument List(EngineOptions o)
    {
        var (saves, mons, _) = Inventory(o);
        var versions = saves.ToDictionary(s => s.Summary.Id, s => s.Sav.Version, StringComparer.OrdinalIgnoreCase);
        var results = new List<MonResult>();
        foreach (var (slot, original) in mons)
        {
            if (o.Only is not null && !o.Only.Contains(slot.Id))
            {
                results.Add(new MonResult { Id = slot.Id, Source = slot, Info = MonDescriber.Describe(original), Status = MonStatus.NotSelected, Reasons = [] });
                continue;
            }
            if (!TryFix(o, slot, original, versions[slot.SaveId], out var pk3, out var fixable, out var applied, out var invalid))
            {
                results.Add(invalid);
                continue;
            }
            var reasons = TransferRules.CheckBeforeConversion(pk3, out var hms);
            results.Add(new MonResult
            {
                Id = slot.Id, Source = slot, Info = MonDescriber.Describe(pk3), Reasons = reasons, Item = ItemOnly(pk3),
                Status = reasons.Count > 0 ? MonStatus.Refused : MonStatus.Listed,
                HmMoves = hms.Select(m => MonDescriber.MoveName(m)).ToList(),
                Fixable = fixable, FixesApplied = applied,
            });
        }
        var warnings = saves.SelectMany(s => s.Summary.Warnings).ToList();
        warnings.AddRange(saves.Where(s => s.Summary.GameAmbiguous)
            .Select(s => $"{s.Summary.Id} : jeu ambigu ({s.Summary.GameName}). Précise-le avec --game {Path.GetFileName(s.Summary.Path)}=FR|LG|R|S, ou renomme le fichier (ex. « Rouge Feu.sav »)."));
        LoadedSave? bw = o.BwPath is null ? null : SaveLoader.LoadBw(o.BwPath);
        if (bw is not null && !(bw.Sav is SAV5 s5 && s5.Zukan.IsNationalDexUnlocked))
            warnings.Add(NationalDexWarning);
        return new ReportDocument
        {
            Mode = "list",
            BwSave = bw?.Summary,
            BwBoxes = bw is null ? null : SaveLoader.GetBwBoxes(bw.Sav),
            BwSpecies = bw is null ? null : SaveLoader.GetSpecies(bw.Sav),
            GeneratedAt = DateTime.Now,
            Gen3Saves = saves.Select(s => s.Summary).ToList(),
            Mons = results,
            Warnings = warnings,
        };
    }

    public static PlanResult Plan(EngineOptions o)
    {
        PkhexSetup.ApplyStrict();
        var bw = SaveLoader.LoadBw(o.BwPath ?? throw new SaveLoadException("Save Noir/Blanc manquante (--bw)."));
        ParseSettings.InitFromSaveFileData(bw.Sav);
        var (saves, mons, empty) = Inventory(o);
        ParseSettings.InitFromSaveFileData(bw.Sav); // Inventory() ne le touche pas, mais on reste explicite.

        int startBox = o.FreeBox1 ? 1 : o.StartBox;
        if (startBox < 1 || startBox > bw.Sav.BoxCount)
            throw new SaveLoadException($"--start-box {startBox} : la save Noir/Blanc a des boîtes de 1 à {bw.Sav.BoxCount}.");

        // Pokémon déjà présents dans Noir/Blanc (boîtes + équipe), pour ne pas les transférer deux fois.
        var existing = new HashSet<(uint, ushort, ushort)>();
        for (int b = 0; b < bw.Sav.BoxCount; b++)
            for (int s = 0; s < bw.Sav.BoxSlotCount; s++)
                AddKey(existing, bw.Sav.GetBoxSlotAtIndex(b, s));
        foreach (var p in bw.Sav.PartyData)
            AddKey(existing, p);

        var results = new List<MonResult>();
        var converted = new Dictionary<string, PK5>();
        var seen = new Dictionary<(uint, ushort, ushort), string>();

        var versions = saves.ToDictionary(s => s.Summary.Id, s => s.Sav.Version, StringComparer.OrdinalIgnoreCase);
        foreach (var (slot, original) in mons)
        {
            if (o.Only is not null && !o.Only.Contains(slot.Id))
            {
                results.Add(new MonResult { Id = slot.Id, Source = slot, Info = MonDescriber.Describe(original), Status = MonStatus.NotSelected, Reasons = [] });
                continue;
            }
            if (!TryFix(o, slot, original, versions[slot.SaveId], out var pk3, out var fixable, out var applied, out var invalid))
            {
                results.Add(invalid);
                continue;
            }
            var info = MonDescriber.Describe(pk3);

            var reasons = TransferRules.CheckBeforeConversion(pk3, out var hms);
            var hmNames = hms.Select(m => MonDescriber.MoveName(m)).ToList();
            if (reasons.Count > 0)
            {
                results.Add(new MonResult { Id = slot.Id, Source = slot, Info = info, Status = MonStatus.Refused, Reasons = reasons, HmMoves = hmNames, Item = ItemOnly(pk3), Fixable = fixable, FixesApplied = applied });
                continue;
            }

            var outcome = Conversion.Convert(pk3);
            if (outcome.Reasons.Count > 0 || outcome.Pk5 is null)
            {
                results.Add(new MonResult { Id = slot.Id, Source = slot, Info = info, Status = MonStatus.Refused, Reasons = outcome.Reasons, Item = outcome.Item, Fixable = fixable, FixesApplied = applied });
                continue;
            }

            var key = (pk3.PID, pk3.TID16, pk3.SID16);
            if (o.AlreadyTransferred.TryGetValue(key, out var done))
            {
                results.Add(new MonResult
                {
                    Id = slot.Id, Source = slot, Info = info, Status = MonStatus.Duplicate, Item = outcome.Item, Fixable = fixable, FixesApplied = applied,
                    Reasons = [new Reason(ReasonCode.AlreadyTransferred, $"Déjà transféré le {done.TransferredAt:dd/MM/yyyy} (journal des transferts).")],
                });
                continue;
            }
            if (existing.Contains(key))
            {
                results.Add(new MonResult
                {
                    Id = slot.Id, Source = slot, Info = info, Status = MonStatus.Duplicate, Item = outcome.Item, Fixable = fixable, FixesApplied = applied,
                    Reasons = [new Reason(ReasonCode.AlreadyInBw, "Déjà présent dans la save Noir/Blanc (même PID et même dresseur d'origine).")],
                });
                continue;
            }
            if (seen.TryGetValue(key, out var firstId))
            {
                results.Add(new MonResult
                {
                    Id = slot.Id, Source = slot, Info = info, Status = MonStatus.Duplicate, Item = outcome.Item, DuplicateOf = firstId, Fixable = fixable, FixesApplied = applied,
                    Reasons = [new Reason(ReasonCode.Duplicate, $"Doublon exact de {firstId} (même PID et même dresseur d'origine) : transféré une seule fois.")],
                });
                continue;
            }

            seen[key] = slot.Id;
            converted[slot.Id] = outcome.Pk5;
            results.Add(new MonResult { Id = slot.Id, Source = slot, Info = info, Status = MonStatus.Ok, Reasons = [], Item = outcome.Item, Fixable = fixable, FixesApplied = applied });
        }

        // Placement par fournées de 30 pour Poké Transporter : uniquement dans des boîtes entièrement vides
        // et débloquées, à partir de la boîte de départ, chaque boîte remplie avant la suivante,
        // dans l'ordre save → boîte → emplacement.
        var (batchBoxes, skipped) = Transporter.BatchBoxes(bw.Sav, startBox);
        int box1 = Transporter.Box1Occupied(bw.Sav);
        int? box1MovedTo = null;
        if (o.FreeBox1 && box1 > 0 && results.Any(r => r.Status == MonStatus.Ok)
            && batchBoxes.Count > 0 && Transporter.CanMoveBox1(bw.Sav))
        {
            // Une boîte vide prise, la boîte 1 libérée : même capacité.
            box1MovedTo = batchBoxes[^1];
            batchBoxes.RemoveAt(batchBoxes.Count - 1);
            batchBoxes.Insert(0, 1);
            skipped.Remove(1);
        }
        int slots = bw.Sav.BoxSlotCount;
        int capacity = batchBoxes.Count * slots;
        int needed = results.Count(r => r.Status == MonStatus.Ok);
        int missing = Math.Max(0, needed - capacity);
        if (missing == 0)
        {
            int i = 0;
            for (int r = 0; r < results.Count; r++)
            {
                if (results[r].Status != MonStatus.Ok)
                    continue;
                results[r] = results[r] with { Target = new TargetSlot(batchBoxes[i / slots], i % slots + 1) };
                i++;
            }
        }
        int unlocked = Transporter.UnlockedBoxes(bw.Sav);
        var transporter = Transporter.Build(results, box1, missing == 0 ? box1MovedTo : null, unlocked, skipped,
            o.KeepBoxNames ? (int box) => SaveLoader.BoxName(bw.Sav, box - 1) : null);

        var warnings = saves.SelectMany(s => s.Summary.Warnings).ToList();
        bool national = bw.Sav is SAV5 s5 && s5.Zukan.IsNationalDexUnlocked;
        if (!national)
            warnings.Add(NationalDexWarning);
        foreach (var s in saves.Where(s => s.Summary.GameAmbiguous))
            warnings.Add($"{s.Summary.Id} : jeu ambigu ({s.Summary.GameName}). Précise-le avec --game {Path.GetFileName(s.Summary.Path)}=FR|LG|R|S, ou renomme le fichier (ex. « Rouge Feu.sav »).");
        if (box1 > 0 && transporter.Box1MovedTo is null)
            warnings.Add($"La boîte 1 de ta save Noir/Blanc contient déjà {box1} Pokémon : Poké Transporter les enverrait aussi au premier passage. Vide-la en jeu avant de commencer.");
        if (unlocked < bw.Sav.BoxCount)
            warnings.Add($"Seules les {unlocked} premières boîtes sont débloquées dans ta save Noir/Blanc : les boîtes {unlocked + 1} à {bw.Sav.BoxCount} ne sont pas utilisées.");
        if (missing > 0)
            warnings.Add($"Pas assez de place dans Noir/Blanc : {needed} Pokémon à placer, soit {(needed + slots - 1) / slots} boîte(s) vide(s), mais seulement {batchBoxes.Count} boîte(s) entièrement vide(s) et débloquée(s) à partir de la boîte {startBox}. Il manque {missing} place(s) : décoche des Pokémon, ou fais le transfert en plusieurs fois.");

        return new PlanResult
        {
            Gen3Saves = saves.Select(s => s.Summary).ToList(),
            BwSave = bw.Summary,
            Mons = results,
            EmptySlotsSkipped = empty,
            FreeSlots = capacity,
            Needed = needed,
            Missing = missing,
            NationalDexUnlocked = national,
            Warnings = warnings,
            StartBox = startBox,
            Transporter = transporter,
            Bw = bw,
            Gen3 = saves,
            Converted = converted,
            Fixes = o.Fixes,
        };
    }

    /// <summary>
    /// Applique la correction demandée pour ce Pokémon, sur une copie. Faux si elle n'est pas permise
    /// (le Pokémon est alors refusé, avec la raison).
    /// </summary>
    private static bool TryFix(EngineOptions o, SlotRef slot, PK3 original, GameVersion version,
        out PK3 pk3, out FixOptions? fixable, out IReadOnlyList<string> applied, out MonResult invalid)
    {
        pk3 = original;
        fixable = Fixes.GetOptions(original, version);
        applied = [];
        invalid = null!;
        if (!o.Fixes.TryGetValue(slot.Id, out var fix))
            return true;
        try
        {
            pk3 = Fixes.Apply(original, fix, version, out var changes);
            applied = changes;
            return true;
        }
        catch (FixException e)
        {
            invalid = new MonResult
            {
                Id = slot.Id, Source = slot, Info = MonDescriber.Describe(original), Status = MonStatus.Refused,
                Reasons = [new Reason(ReasonCode.InvalidFix, e.Message)], Fixable = fixable,
            };
            return false;
        }
    }

    private static void AddKey(HashSet<(uint, ushort, ushort)> set, PKM pk)
    {
        if (pk.Species != 0)
            set.Add((pk.PID, pk.TID16, pk.SID16));
    }

    private static ItemChange? ItemOnly(PK3 pk)
    {
        if (pk.HeldItem == 0)
            return null;
        var (id, name) = MonDescriber.GetHeldItem(pk);
        return new ItemChange(id, name, null, null, Kept: false);
    }

    private static List<LoadedSave> LoadGen3(EngineOptions o)
    {
        var list = new List<LoadedSave>();
        var ids = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        foreach (var path in o.Gen3Paths.OrderBy(SaveLoader.GetSaveId, StringComparer.OrdinalIgnoreCase))
        {
            var id = SaveLoader.GetSaveId(path);
            if (!ids.Add(id))
                throw new SaveLoadException($"Deux saves 3G ont le même nom ({id}) : renomme-en une.");
            string? game = null;
            if (o.GameOverrides.TryGetValue(Path.GetFileName(path), out var g) || o.GameOverrides.TryGetValue(id, out g))
                game = g;
            list.Add(SaveLoader.LoadGen3(path, game));
        }
        return list;
    }

    /// <summary>Équipe puis boîtes. Renvoie le nombre d'emplacements vides.</summary>
    private static int Enumerate(LoadedSave save, List<(SlotRef, PK3)> into)
    {
        var sav = save.Sav;
        int empty = 0;
        var party = sav.PartyData;
        for (int i = 0; i < party.Count; i++)
        {
            if (party[i] is PK3 pk && pk.Species != 0)
                into.Add((new SlotRef(save.Summary.Id, "equipe", null, i + 1), pk));
        }
        for (int b = 0; b < sav.BoxCount; b++)
        {
            for (int s = 0; s < sav.BoxSlotCount; s++)
            {
                var pk = (PK3)sav.GetBoxSlotAtIndex(b, s);
                if (pk.Species == 0 && !pk.FlagIsBadEgg)
                {
                    empty++;
                    continue;
                }
                into.Add((new SlotRef(save.Summary.Id, "boite", b + 1, s + 1), pk));
            }
        }
        return empty;
    }
}

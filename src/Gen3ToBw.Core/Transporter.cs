using PKHeX.Core;

namespace Gen3ToBw.Core;

/// <summary>Pokémon d'un passage de Poké Transporter.</summary>
public sealed record TransporterMon(string Id, string SaveId, int Species, string SpeciesName, string Nickname, bool IsNicknamed, int Level, bool IsShiny);

/// <summary>Un passage : la boîte « Envoi N » à déplacer vers la boîte 1, puis Poké Transporter.</summary>
public sealed record TransporterPass(int Pass, int Box, string BoxName, IReadOnlyList<TransporterMon> Mons);

/// <summary>
/// Plan Poké Transporter. Transporter n'envoie que la boîte 1 de Noir/Blanc (30 Pokémon par passage) :
/// chaque boîte de fournée (« Envoi 1 », « Envoi 2 »…) ne contient que des Pokémon transférés,
/// et se déplace en entier vers la boîte 1 en jeu.
/// </summary>
public sealed record TransporterPlan
{
    public required int PassCount { get; init; }
    public required IReadOnlyList<TransporterPass> Passes { get; init; }
    /// <summary>Pokémon déjà présents dans la boîte 1 : Transporter les enverrait aussi au premier passage.</summary>
    public required int Box1Occupied { get; init; }
    /// <summary>Boîte (1-indexée) où le contenu de la boîte 1 est déplacé à l'écriture. Null : la boîte 1 ne bouge pas.</summary>
    public int? Box1MovedTo { get; init; }
    /// <summary>Vrai : aucune boîte n'est renommée à l'écriture.</summary>
    public bool KeepBoxNames { get; init; }
    /// <summary>Boîtes débloquées dans la save (les suivantes sont invisibles en jeu, donc jamais utilisées).</summary>
    public required int UnlockedBoxes { get; init; }
    /// <summary>Boîtes sautées parce qu'elles contiennent déjà des Pokémon (numéros 1-indexés).</summary>
    public required IReadOnlyList<int> SkippedBoxes { get; init; }
    public required IReadOnlyList<string> Procedure { get; init; }
}

public static class Transporter
{
    public const int MaxPerPass = 30;
    /// <summary>Longueur maximale d'un nom de boîte saisi en jeu (5G).</summary>
    public const int MaxBoxNameLength = 8;

    /// <summary>Nom de la boîte de la fournée n (1-indexée) : « Envoi 1 » … « Envoi 24 ».</summary>
    public static string BoxName(int pass) => $"Envoi {pass}";

    /// <summary>
    /// Étapes en jeu. <paramref name="firstInBox1"/> : la première fournée est déjà dans la boîte 1.
    /// </summary>
    public static IReadOnlyList<string> Procedure(bool firstInBox1, bool keepNames) =>
    [
        firstInBox1
            ? "Premier passage : les Pokémon sont déjà dans la boîte 1, lance directement Poké Transporter. Pour les suivants :"
            : "Avant le premier passage : vide la boîte 1 en jeu (Poké Transporter envoie tout son contenu).",
        "En jeu, ouvre le PC et déplace tout le contenu de la boîte " + (keepNames ? "du passage" : "« Envoi N »") + " vers la boîte 1.",
        "Sauvegarde, puis quitte le jeu.",
        "Lance Poké Transporter : il envoie la boîte 1 vers Pokémon Bank.",
        "Recommence avec la boîte suivante jusqu'à la dernière.",
    ];

    /// <summary>Nombre de boîtes débloquées. Si la valeur lue est incohérente, toutes les boîtes.</summary>
    public static int UnlockedBoxes(SaveFile sav)
    {
        int u = sav.BoxesUnlocked;
        return u > 0 && u <= sav.BoxCount ? u : sav.BoxCount;
    }

    /// <summary>
    /// Boîtes de fournée possibles (1-indexées) : à partir de <paramref name="startBox"/>, débloquées,
    /// et entièrement vides (aucun Pokémon, aucun emplacement protégé). Les autres sont sautées.
    /// </summary>
    public static (List<int> Boxes, List<int> Skipped) BatchBoxes(SaveFile sav, int startBox)
    {
        var boxes = new List<int>();
        var skipped = new List<int>();
        int unlocked = UnlockedBoxes(sav);
        for (int b = startBox - 1; b < unlocked; b++)
        {
            bool empty = true;
            for (int s = 0; s < sav.BoxSlotCount && empty; s++)
                empty = sav.GetBoxSlotAtIndex(b, s).Species == 0 && !sav.IsBoxSlotOverwriteProtected(b, s);
            if (empty)
                boxes.Add(b + 1);
            else
                skipped.Add(b + 1);
        }
        return (boxes, skipped);
    }

    /// <summary>Faux si un emplacement de la boîte 1 est protégé.</summary>
    public static bool CanMoveBox1(SaveFile sav)
        => Enumerable.Range(0, sav.BoxSlotCount).All(s => !sav.IsBoxSlotOverwriteProtected(0, s));

    public static int Box1Occupied(SaveFile sav)
    {
        int n = 0;
        for (int s = 0; s < sav.BoxSlotCount; s++)
            if (sav.GetBoxSlotAtIndex(0, s).Species != 0)
                n++;
        return n;
    }

    /// <summary>
    /// Plan des passages, d'après les emplacements cibles déjà attribués.
    /// <paramref name="keptName"/> : nom actuel d'une boîte (1-indexée) si les boîtes ne sont pas renommées.
    /// </summary>
    public static TransporterPlan Build(IEnumerable<MonResult> placed, int box1Occupied, int? box1MovedTo, int unlocked, IReadOnlyList<int> skipped,
        Func<int, string>? keptName = null)
    {
        var passes = placed
            .Where(m => m.Status == MonStatus.Ok && m.Target is not null)
            .GroupBy(m => m.Target!.Box)
            .OrderBy(g => g.Key)
            .Select((g, i) => new TransporterPass(i + 1, g.Key, keptName?.Invoke(g.Key) ?? BoxName(i + 1),
                g.OrderBy(m => m.Target!.Slot)
                 .Select(m => new TransporterMon(m.Id, m.Source.SaveId, m.Info.Species, m.Info.SpeciesName, m.Info.Nickname,
                     m.Info.IsNicknamed, m.Info.Level, m.Info.IsShiny))
                 .ToList()))
            .ToList();
        return new TransporterPlan
        {
            PassCount = passes.Count,
            Passes = passes,
            Box1Occupied = box1Occupied,
            Box1MovedTo = box1MovedTo,
            KeepBoxNames = keptName is not null,
            UnlockedBoxes = unlocked,
            SkippedBoxes = skipped,
            Procedure = Procedure(passes.Count > 0 && passes[0].Box == 1, keptName is not null),
        };
    }
}

using PKHeX.Core;

namespace Gen3ToBw.Core;

/// <summary>Pokémon of a Poké Transporter trip.</summary>
public sealed record TransporterMon(string Id, string SaveId, int Species, string SpeciesName, string Nickname, bool IsNicknamed, int Level, bool IsShiny);

/// <summary>One trip: the "Send N" box to move into box 1, then Poké Transporter.</summary>
public sealed record TransporterPass(int Pass, int Box, string BoxName, IReadOnlyList<TransporterMon> Mons);

/// <summary>
/// Poké Transporter plan. Transporter only sends box 1 of Black/White (30 Pokémon per trip):
/// each batch box ("Send 1", "Send 2"…) only contains transferred Pokémon,
/// and is moved as a whole into box 1 in the game.
/// </summary>
public sealed record TransporterPlan
{
    public required int PassCount { get; init; }
    public required IReadOnlyList<TransporterPass> Passes { get; init; }
    /// <summary>Pokémon already in box 1: Transporter would send them too on the first trip.</summary>
    public required int Box1Occupied { get; init; }
    /// <summary>Box (1-based) that receives the content of box 1 when writing. Null: box 1 does not move.</summary>
    public int? Box1MovedTo { get; init; }
    /// <summary>True: no box is renamed when writing.</summary>
    public bool KeepBoxNames { get; init; }
    /// <summary>Boxes unlocked in the save (the next ones are invisible in the game, so never used).</summary>
    public required int UnlockedBoxes { get; init; }
    /// <summary>Boxes skipped because they already contain Pokémon (1-based numbers).</summary>
    public required IReadOnlyList<int> SkippedBoxes { get; init; }
    public required IReadOnlyList<string> Procedure { get; init; }
}

public static class Transporter
{
    public const int MaxPerPass = 30;
    /// <summary>Maximum length of a box name typed in the game (Gen 5).</summary>
    public const int MaxBoxNameLength = 8;

    /// <summary>Name of the box of batch n (1-based), in the current language: "Send 1" … "Send 24". Only written, never parsed.</summary>
    public static string BoxName(int pass) => Texts.T("transporter.boxName", pass);

    /// <summary>
    /// Steps in the game. <paramref name="firstInBox1"/>: the first batch is already in box 1.
    /// </summary>
    public static IReadOnlyList<string> Procedure(bool firstInBox1, bool keepNames) =>
    [
        firstInBox1 ? Texts.T("transporter.stepFirstInBox1") : Texts.T("transporter.stepEmptyBox1"),
        keepNames ? Texts.T("transporter.stepMoveKept") : Texts.T("transporter.stepMoveNamed", Texts.T("transporter.boxName", "N")),
        Texts.T("transporter.stepSave"),
        Texts.T("transporter.stepLaunch"),
        Texts.T("transporter.stepRepeat"),
    ];

    /// <summary>Number of unlocked boxes. If the stored value makes no sense, all boxes.</summary>
    public static int UnlockedBoxes(SaveFile sav)
    {
        int u = sav.BoxesUnlocked;
        return u > 0 && u <= sav.BoxCount ? u : sav.BoxCount;
    }

    /// <summary>
    /// Possible batch boxes (1-based): from <paramref name="startBox"/> on, unlocked,
    /// and completely empty (no Pokémon, no protected slot). The others are skipped.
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

    /// <summary>False if a slot of box 1 is protected.</summary>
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
    /// Trips, from the target slots already assigned.
    /// <paramref name="keptName"/>: current name of a box (1-based) if boxes are not renamed.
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

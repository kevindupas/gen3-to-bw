using PKHeX.Core;

namespace Gen3ToBw.Core;

/// <summary>
/// Fix requested for a refused Pokémon. Only two actions are possible, the ones the Gen 3 games allow:
/// making it forget all its HM moves (Move Deleter), optionally teaching it a level-up move instead
/// (Move Reminder), and taking its Mail.
/// </summary>
public sealed record MonFix
{
    public bool ForgetHms { get; init; }
    /// <summary>Move learned in place of the HM moves (move identifier). Optional, unless the Pokémon only knows HM moves.</summary>
    public ushort? Replacement { get; init; }
    public bool RemoveMail { get; init; }
}

/// <summary>What can be fixed on a refused Pokémon (for the app).</summary>
public sealed record FixOptions
{
    /// <summary>HM moves to forget (all of them, otherwise Pal Park still refuses).</summary>
    public required IReadOnlyList<MoveInfo> Hms { get; init; }
    /// <summary>Held Mail, to be taken.</summary>
    public required string? Mail { get; init; }
    /// <summary>True if the Pokémon only knows HM moves: the game refuses to delete the last move.</summary>
    public required bool ReplacementRequired { get; init; }
    /// <summary>Level-up moves it can learn at its current level (Move Reminder), except HM moves and the moves it keeps.</summary>
    public required IReadOnlyList<MoveInfo> Replacements { get; init; }
}

public sealed class FixException(string message) : Exception(message);

public static class Fixes
{
    /// <summary>Possible fixes, or null if nothing can be fixed (Egg, Bad Egg, checksum…).</summary>
    public static FixOptions? GetOptions(PK3 pk, GameVersion saveVersion)
    {
        if (!pk.ChecksumValid || pk.FlagIsBadEgg || pk.IsEgg)
            return null;
        var hms = TransferRules.GetHmMoves(pk);
        bool mail = TransferRules.IsHoldingMail(pk);
        if (hms.Count == 0 && !mail)
            return null;
        var kept = pk.Moves.Where(m => m != 0 && !hms.Contains(m)).ToList();
        return new FixOptions
        {
            Hms = hms.Select(m => new MoveInfo(m, MonDescriber.MoveName(m))).ToList(),
            Mail = mail ? MonDescriber.GetHeldItem(pk).Name : null,
            ReplacementRequired = hms.Count > 0 && kept.Count == 0,
            Replacements = hms.Count == 0 ? [] : Candidates(pk, saveVersion, kept).Select(m => new MoveInfo(m, MonDescriber.MoveName(m))).ToList(),
        };
    }

    /// <summary>
    /// Applies the fix to a copy of the Pokémon (the original, in the Gen 3 save, is never touched).
    /// Throws <see cref="FixException"/> if the requested fix is not allowed.
    /// </summary>
    public static PK3 Apply(PK3 pk, MonFix fix, GameVersion saveVersion, out List<string> changes)
    {
        changes = [];
        var options = GetOptions(pk, saveVersion) ?? throw new FixException(Texts.T("fix.nothingToFix"));
        var clone = pk.Clone();

        if (fix.RemoveMail)
        {
            if (options.Mail is null)
                throw new FixException(Texts.T("fix.noMail"));
            clone.HeldItem = 0;
            changes.Add(Texts.T("fix.mailRemoved", options.Mail));
        }

        if (fix.Replacement is not null && !fix.ForgetHms)
            throw new FixException(Texts.T("fix.replacementWithoutHm"));

        if (fix.ForgetHms)
        {
            if (options.Hms.Count == 0)
                throw new FixException(Texts.T("fix.noHm"));
            if (fix.Replacement is { } r && options.Replacements.All(m => m.Id != r))
                throw new FixException(Texts.T("fix.replacementNotAllowed", MonDescriber.MoveName(r)));
            if (options.ReplacementRequired && fix.Replacement is null)
                throw new FixException(Texts.T("fix.replacementRequired"));

            // Move Deleter: the other moves shift up, keeping their PP and PP Ups.
            var hms = options.Hms.Select(m => (ushort)m.Id).ToHashSet();
            var slots = new List<(ushort Move, int Pp, int PpUps)>();
            for (int i = 0; i < 4; i++)
            {
                var (move, pp, ups) = GetSlot(clone, i);
                if (move != 0 && !hms.Contains(move))
                    slots.Add((move, pp, ups));
            }
            if (fix.Replacement is { } learn)
                slots.Add((learn, clone.GetMovePP(learn, 0), 0));
            for (int i = 0; i < 4; i++)
                SetSlot(clone, i, i < slots.Count ? slots[i] : ((ushort)0, 0, 0));

            changes.Add(Texts.N("fix.hmsForgotten", hms.Count, Texts.Join(options.Hms.Select(m => m.Name))));
            if (fix.Replacement is { } l)
                changes.Add(Texts.T("fix.moveRelearned", MonDescriber.MoveName(l)));
        }

        if (changes.Count == 0)
            throw new FixException(Texts.T("fix.empty"));
        clone.RefreshChecksum();
        return clone;
    }

    /// <summary>Level-up moves up to the current level, in the save's game (Move Reminder).</summary>
    private static IEnumerable<ushort> Candidates(PK3 pk, GameVersion saveVersion, List<ushort> kept)
    {
        var version = saveVersion == GameVersion.FRLG ? GameVersion.FR : saveVersion;
        var learnset = GameData.GetLearnSource(version).GetLearnset(pk.Species, pk.Form);
        var hidden = PersonalInfo3.MachineMovesHidden.ToArray();
        return learnset.GetMoveRange((byte)pk.CurrentLevel).ToArray()
            .Where(m => m != 0 && !hidden.Contains(m) && !kept.Contains(m))
            .Distinct()
            .OrderBy(m => MonDescriber.MoveName(m), StringComparer.CurrentCulture);
    }

    private static (ushort, int, int) GetSlot(PK3 pk, int i) => i switch
    {
        0 => (pk.Move1, pk.Move1_PP, pk.Move1_PPUps),
        1 => (pk.Move2, pk.Move2_PP, pk.Move2_PPUps),
        2 => (pk.Move3, pk.Move3_PP, pk.Move3_PPUps),
        _ => (pk.Move4, pk.Move4_PP, pk.Move4_PPUps),
    };

    private static void SetSlot(PK3 pk, int i, (ushort Move, int Pp, int PpUps) s)
    {
        switch (i)
        {
            case 0: pk.Move1 = s.Move; pk.Move1_PP = s.Pp; pk.Move1_PPUps = s.PpUps; break;
            case 1: pk.Move2 = s.Move; pk.Move2_PP = s.Pp; pk.Move2_PPUps = s.PpUps; break;
            case 2: pk.Move3 = s.Move; pk.Move3_PP = s.Pp; pk.Move3_PPUps = s.PpUps; break;
            default: pk.Move4 = s.Move; pk.Move4_PP = s.Pp; pk.Move4_PPUps = s.PpUps; break;
        }
    }
}

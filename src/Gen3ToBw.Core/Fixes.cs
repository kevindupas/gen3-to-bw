using PKHeX.Core;

namespace Gen3ToBw.Core;

/// <summary>
/// Correction demandée pour un Pokémon refusé. Seules deux actions possibles, celles que le jeu 3G permet :
/// faire oublier toutes ses CS (Effaceur de capacités), éventuellement en lui apprenant une attaque
/// de niveau à la place (Maître des capacités), et retirer sa Lettre.
/// </summary>
public sealed record MonFix
{
    public bool ForgetHms { get; init; }
    /// <summary>Attaque apprise à la place des CS (identifiant d'attaque). Facultative, sauf si le Pokémon ne connaît que des CS.</summary>
    public ushort? Replacement { get; init; }
    public bool RemoveMail { get; init; }
}

/// <summary>Ce qu'on peut corriger sur un Pokémon refusé (pour l'interface).</summary>
public sealed record FixOptions
{
    /// <summary>CS à faire oublier (toutes, sinon le Parc des Amis refuse toujours).</summary>
    public required IReadOnlyList<MoveInfo> Hms { get; init; }
    /// <summary>Lettre tenue, à retirer.</summary>
    public required string? Mail { get; init; }
    /// <summary>Vrai si le Pokémon ne connaît que des CS : le jeu refuse d'effacer la dernière attaque.</summary>
    public required bool ReplacementRequired { get; init; }
    /// <summary>Attaques de niveau apprenables à son niveau actuel (Maître des capacités), hors CS et attaques gardées.</summary>
    public required IReadOnlyList<MoveInfo> Replacements { get; init; }
}

public sealed class FixException(string message) : Exception(message);

public static class Fixes
{
    /// <summary>Corrections possibles, ou null si rien n'est corrigeable (œuf, Bad Egg, checksum…).</summary>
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
    /// Applique la correction sur une copie du Pokémon (l'original, dans la save 3G, n'est jamais touché).
    /// Lève <see cref="FixException"/> si la correction demandée n'est pas permise.
    /// </summary>
    public static PK3 Apply(PK3 pk, MonFix fix, GameVersion saveVersion, out List<string> changes)
    {
        changes = [];
        var options = GetOptions(pk, saveVersion) ?? throw new FixException("Ce Pokémon n'a rien de corrigeable.");
        var clone = pk.Clone();

        if (fix.RemoveMail)
        {
            if (options.Mail is null)
                throw new FixException("Retirer la Lettre : ce Pokémon ne tient pas de Lettre.");
            clone.HeldItem = 0;
            changes.Add($"Lettre retirée ({options.Mail})");
        }

        if (fix.Replacement is not null && !fix.ForgetHms)
            throw new FixException("Une attaque de remplacement ne s'apprend qu'à la place des CS oubliées.");

        if (fix.ForgetHms)
        {
            if (options.Hms.Count == 0)
                throw new FixException("Oublier les CS : ce Pokémon n'en connaît pas.");
            if (fix.Replacement is { } r && options.Replacements.All(m => m.Id != r))
                throw new FixException($"{MonDescriber.MoveName(r)} : pas une attaque de niveau que ce Pokémon peut réapprendre à son niveau.");
            if (options.ReplacementRequired && fix.Replacement is null)
                throw new FixException("Ce Pokémon ne connaît que des CS : choisis une attaque à lui apprendre (le jeu refuse d'effacer la dernière attaque).");

            // Effaceur de capacités : les autres attaques remontent, avec leurs PP et PP Plus.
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

            changes.Add($"CS oubliée{(hms.Count > 1 ? "s" : "")} : {string.Join(", ", options.Hms.Select(m => m.Name))}");
            if (fix.Replacement is { } l)
                changes.Add($"Attaque réapprise : {MonDescriber.MoveName(l)}");
        }

        if (changes.Count == 0)
            throw new FixException("Correction vide.");
        clone.RefreshChecksum();
        return clone;
    }

    /// <summary>Attaques de niveau jusqu'au niveau actuel, dans le jeu de la save (Maître des capacités).</summary>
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

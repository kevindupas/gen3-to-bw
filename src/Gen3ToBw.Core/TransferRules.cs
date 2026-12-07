using PKHeX.Core;

namespace Gen3ToBw.Core;

/// <summary>
/// Restrictions de la voie officielle que PKHeX.Core n'applique pas lui-même.
/// </summary>
public static class TransferRules
{
    /// <summary>
    /// Lettres 3G (identifiants d'objet 3G 121 à 132 : Lettre Orange … Lettre Rétro).
    /// Règle du projet : un Pokémon qui tient une Lettre est refusé.
    /// </summary>
    public const int FirstMail3 = 121;
    public const int LastMail3 = 132;

    public static bool IsHoldingMail(PK3 pk) => pk.HeldItem is >= FirstMail3 and <= LastMail3;

    /// <summary>
    /// CS connues par le Pokémon. Le Parc des Amis refuse ces Pokémon ;
    /// PKHeX.Core (PK3.ConvertToPK4) les effacerait en silence, donc on refuse AVANT la conversion.
    /// Liste : PersonalInfo3.MachineMovesHidden (Coupe, Vol, Surf, Force, Flash, Éclate-Roc, Cascade, Plongée).
    /// </summary>
    public static IReadOnlyList<ushort> GetHmMoves(PK3 pk)
    {
        var hms = PersonalInfo3.MachineMovesHidden;
        var found = new List<ushort>();
        foreach (var m in pk.Moves)
        {
            if (m != 0 && hms.Contains(m))
                found.Add(m);
        }
        return found;
    }

    /// <summary>Contrôles avant conversion. Renvoie les raisons de refus (vide si accepté).</summary>
    public static List<Reason> CheckBeforeConversion(PK3 pk, out IReadOnlyList<ushort> hmMoves)
    {
        hmMoves = [];
        var reasons = new List<Reason>();

        if (!pk.ChecksumValid)
        {
            reasons.Add(new Reason(ReasonCode.BadChecksum, "Données au checksum invalide."));
            return reasons;
        }
        if (pk.FlagIsBadEgg)
        {
            reasons.Add(new Reason(ReasonCode.BadEgg, "« Bad Egg » : données corrompues."));
            return reasons;
        }
        if (pk.IsEgg)
        {
            reasons.Add(new Reason(ReasonCode.Egg, "Œuf : le Parc des Amis n'accepte pas les œufs. Fais-le éclore dans le jeu 3G."));
            return reasons;
        }

        hmMoves = GetHmMoves(pk);
        if (hmMoves.Count > 0)
        {
            var names = hmMoves.Select(m => MonDescriber.MoveName(m)).ToList();
            reasons.Add(new Reason(ReasonCode.Hm,
                $"Connaît une CS ({string.Join(", ", names)}) : le Parc des Amis le refuse. {(names.Count > 1 ? "Fais-les" : "Fais-la")} oublier dans le jeu 3G (Effaceur de capacités), puis relance.",
                names));
        }

        if (IsHoldingMail(pk))
        {
            var (_, item) = MonDescriber.GetHeldItem(pk);
            reasons.Add(new Reason(ReasonCode.Mail, $"Tient une Lettre ({item}) : retire-la dans le jeu 3G avant le transfert."));
        }

        return reasons;
    }
}

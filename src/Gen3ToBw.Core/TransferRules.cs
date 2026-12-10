using PKHeX.Core;

namespace Gen3ToBw.Core;

/// <summary>
/// Restrictions of the official route that PKHeX.Core does not enforce itself.
/// </summary>
public static class TransferRules
{
    /// <summary>
    /// Gen 3 Mail (Gen 3 item identifiers 121 to 132: Orange Mail … Retro Mail).
    /// Project rule: a Pokémon holding Mail is refused.
    /// </summary>
    public const int FirstMail3 = 121;
    public const int LastMail3 = 132;

    public static bool IsHoldingMail(PK3 pk) => pk.HeldItem is >= FirstMail3 and <= LastMail3;

    /// <summary>
    /// HM moves known by the Pokémon. Pal Park refuses these Pokémon; PKHeX.Core (PK3.ConvertToPK4) would
    /// silently delete the moves, so we refuse BEFORE the conversion.
    /// List: PersonalInfo3.MachineMovesHidden (Cut, Fly, Surf, Strength, Flash, Rock Smash, Waterfall, Dive).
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

    /// <summary>Checks made before the conversion. Returns the refusal reasons (empty if accepted).</summary>
    public static List<Reason> CheckBeforeConversion(PK3 pk, out IReadOnlyList<ushort> hmMoves)
    {
        hmMoves = [];
        var reasons = new List<Reason>();

        if (!pk.ChecksumValid)
        {
            reasons.Add(new Reason(ReasonCode.BadChecksum, Texts.T("reason.invalidChecksum")));
            return reasons;
        }
        if (pk.FlagIsBadEgg)
        {
            reasons.Add(new Reason(ReasonCode.BadEgg, Texts.T("reason.badEgg")));
            return reasons;
        }
        if (pk.IsEgg)
        {
            reasons.Add(new Reason(ReasonCode.Egg, Texts.T("reason.egg")));
            return reasons;
        }

        hmMoves = GetHmMoves(pk);
        if (hmMoves.Count > 0)
        {
            var names = hmMoves.Select(m => MonDescriber.MoveName(m)).ToList();
            reasons.Add(new Reason(ReasonCode.Hm, Texts.N("reason.hm", names.Count, Texts.Join(names)), names));
        }

        if (IsHoldingMail(pk))
        {
            var (_, item) = MonDescriber.GetHeldItem(pk);
            reasons.Add(new Reason(ReasonCode.Mail, Texts.T("reason.mail", item)));
        }

        return reasons;
    }
}

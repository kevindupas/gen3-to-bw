using PKHeX.Core;

namespace Gen3ToBw.Core;

/// <summary>Turns a PKM into readable information, in the current language.</summary>
public static class MonDescriber
{
    public static MonInfo Describe(PKM pk)
    {
        var s = PkhexSetup.Strings;
        var (itemId, itemName) = GetHeldItem(pk);
        var moves = pk.Moves.Where(m => m != 0).Select(m => new MoveInfo(m, Name(s.movelist, m))).ToList();
        return new MonInfo
        {
            Species = pk.Species,
            SpeciesName = Name(s.specieslist, pk.Species),
            Nickname = pk.Nickname,
            IsNicknamed = pk.IsNicknamed,
            IsEgg = pk.IsEgg,
            Level = pk.CurrentLevel,
            Nature = NatureName(pk.Nature),
            IsShiny = pk.IsShiny,
            HeldItemId = itemId,
            HeldItem = itemName,
            Moves = moves,
            OtName = pk.OriginalTrainerName,
            Tid = pk.TID16,
            Sid = pk.SID16,
            Pid = pk.PID,
            OriginGame = GameNames.Get(pk.Version),
            Language = Languages.Name(pk.Language),
        };
    }

    /// <summary>
    /// Held item: identifier in the Pokémon's own format (Gen 3 for a PK3) and its name, read from the item list
    /// of that generation (identifiers and Mail names differ between Gen 3, Gen 4 and Gen 5).
    /// </summary>
    public static (int Id, string? Name) GetHeldItem(PKM pk)
    {
        if (pk.HeldItem == 0)
            return (0, null);
        var list = PkhexSetup.Strings.GetItemStrings(pk.Context, pk.Version);
        return (pk.HeldItem, Name(list, pk.HeldItem));
    }

    public static string MoveName(int move) => Name(PkhexSetup.Strings.movelist, move);

    public static string SpeciesName(int species) => Name(PkhexSetup.Strings.specieslist, species);

    public static string NatureName(Nature nature) => Name(PkhexSetup.Strings.natures, (int)nature);

    private static string Name(string[] list, int index)
        => (uint)index < (uint)list.Length && !string.IsNullOrWhiteSpace(list[index]) ? list[index] : $"#{index}";
}

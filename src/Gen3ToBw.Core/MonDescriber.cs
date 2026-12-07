using PKHeX.Core;

namespace Gen3ToBw.Core;

/// <summary>Transforme un PKM en informations lisibles (en français).</summary>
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
            Level = pk.CurrentLevel,
            Nature = Name(s.natures, (int)pk.Nature),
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

    /// <summary>Objet tenu en identifiant 4G+ (les objets 3G sont convertis pour avoir leur nom).</summary>
    public static (int Id, string? Name) GetHeldItem(PKM pk)
    {
        if (pk.HeldItem == 0)
            return (0, null);
        int id = pk is PK3 ? ItemConverter.GetItemFuture3((ushort)pk.HeldItem) : pk.HeldItem;
        return (pk.HeldItem, Name(PkhexSetup.Strings.itemlist, id));
    }

    public static string MoveName(int move) => Name(PkhexSetup.Strings.movelist, move);

    private static string Name(string[] list, int index)
        => (uint)index < (uint)list.Length && !string.IsNullOrWhiteSpace(list[index]) ? list[index] : $"#{index}";
}

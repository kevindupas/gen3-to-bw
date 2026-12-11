namespace Gen3ToBw.Core;

/// <summary>Final status of a Gen 3 Pokémon (stable values, used in the JSON).</summary>
public static class MonStatus
{
    public const string Ok = "ok";
    public const string Refused = "refused";
    public const string Duplicate = "duplicate";
    /// <summary><c>list</c> mode: inventory only, not converted or checked yet.</summary>
    public const string Listed = "listed";
    /// <summary>Left out by <c>--only</c> or <c>--selection</c>.</summary>
    public const string NotSelected = "not_selected";
}

/// <summary>Stable reason codes (JSON).</summary>
public static class ReasonCode
{
    public const string Egg = "egg";
    public const string BadEgg = "bad_egg";
    public const string BadChecksum = "invalid_checksum";
    public const string Hm = "hm";
    public const string Mail = "mail";
    public const string Conversion = "conversion_failed";
    public const string Illegal = "illegal";
    /// <summary>Nickname or trainer name blocked by the word filter (legality check).</summary>
    public const string FilteredName = "filtered_name";
    public const string Anomaly = "conversion_anomaly";
    public const string Duplicate = "duplicate";
    public const string AlreadyInBw = "already_in_bw";
    /// <summary>Already transferred by a previous run (journal).</summary>
    public const string AlreadyTransferred = "already_transferred";
    /// <summary>Requested fix not allowed (see <see cref="Fixes"/>).</summary>
    public const string InvalidFix = "invalid_fix";
    /// <summary>Gen 2: Poké Transporter refuses a Pokémon holding an item.</summary>
    public const string HeldItem = "held_item";
    /// <summary>Advanced transfer: blocked by a rule of the official route (form, Pokédex, game…).</summary>
    public const string Route = "route";
    /// <summary>Advanced transfer: the target game does not know the species, a move, the item or the form.</summary>
    public const string Incompatible = "incompatible";
}

public sealed record Reason(string Code, string Message, IReadOnlyList<string>? Details = null);

public sealed record SaveSummary
{
    public required string Id { get; init; }
    public required string Path { get; init; }
    public required string Kind { get; init; } // "gen1" … "gen7"
    public required string Game { get; init; } // code: R, S, E, FR, LG, RS, FRLG, B, W, B2, W2
    public required string GameName { get; init; }
    public required bool GameAmbiguous { get; init; }
    public required string TrainerName { get; init; }
    public required int Tid { get; init; }
    public required int Sid { get; init; }
    public required string Language { get; init; }
    public required bool LanguageDetected { get; init; }
    public required string PlayTime { get; init; }
    public required int PokemonCount { get; init; }
    public required bool ChecksumsValid { get; init; }
    public string? Sha256 { get; init; }
    public int BoxCount { get; init; }
    public int BoxSlotCount { get; init; }
    public IReadOnlyList<string> BoxNames { get; init; } = [];
    /// <summary>0 = boy, 1 = girl.</summary>
    public int TrainerGender { get; init; }
    public uint Money { get; init; }
    /// <summary>Number of badges earned (out of 8).</summary>
    public int Badges { get; init; }
    public int DexSeen { get; init; }
    public int DexCaught { get; init; }
    /// <summary>Size of the game's National Pokédex (386 in Gen 3, 649 in Gen 5).</summary>
    public int DexMax { get; init; }
    public bool? NationalDex { get; init; }
    /// <summary>Non-blocking problems found while loading.</summary>
    public IReadOnlyList<string> Warnings { get; init; } = [];
}

public sealed record MoveInfo(int Id, string Name);

public sealed record MonInfo
{
    public required int Species { get; init; }
    public required string SpeciesName { get; init; }
    public required string Nickname { get; init; }
    public required bool IsNicknamed { get; init; }
    public required bool IsEgg { get; init; }
    public required int Level { get; init; }
    public required string Nature { get; init; }
    public required bool IsShiny { get; init; }
    public required int HeldItemId { get; init; }
    public required string? HeldItem { get; init; }
    public required IReadOnlyList<MoveInfo> Moves { get; init; }
    public required string OtName { get; init; }
    public required int Tid { get; init; }
    public required int Sid { get; init; }
    public required uint Pid { get; init; }
    public required string OriginGame { get; init; }
    public required string Language { get; init; }
}

public sealed record SlotRef(string SaveId, string Location, int? Box, int Slot)
{
    public const string Party = "party";
    public const string InBox = "box";
    private const string OldParty = "equipe"; // spelling used by schema version 1

    /// <summary>Stable identifier: <c>save:box:slot</c> or <c>save:party:slot</c> (1-based).</summary>
    public string Id => Box is { } b ? $"{SaveId}:{b}:{Slot}" : $"{SaveId}:{Party}:{Slot}";

    /// <summary>Accepts the old <c>save:equipe:slot</c> spelling. Any other identifier is returned unchanged.</summary>
    public static string NormalizeId(string id)
    {
        // The save name comes first and may itself contain ':', so only the last two parts are looked at.
        int slot = id.LastIndexOf(':');
        int location = slot > 0 ? id.LastIndexOf(':', slot - 1) : -1;
        return location >= 0 && id[(location + 1)..slot].Equals(OldParty, StringComparison.OrdinalIgnoreCase)
            ? $"{id[..location]}:{Party}{id[slot..]}"
            : id;
    }
}

public sealed record TargetSlot(int Box, int Slot)
{
    public override string ToString() => Texts.T("place.boxSlot", Box, Slot);
}

public sealed record ItemChange(int? FromId, string? From, int? ToId, string? To, bool Kept);

public sealed record MonResult
{
    public required string Id { get; init; }
    public required SlotRef Source { get; init; }
    public required MonInfo Info { get; init; }
    public required string Status { get; init; }
    public required IReadOnlyList<Reason> Reasons { get; init; }
    public IReadOnlyList<string> HmMoves { get; init; } = [];
    public ItemChange? Item { get; init; }
    public string? DuplicateOf { get; init; }
    public TargetSlot? Target { get; init; }
    /// <summary>Possible fixes (HM moves, Mail), null if nothing can be fixed.</summary>
    public FixOptions? Fixable { get; init; }
    /// <summary>Fixes applied to the transferred copy (empty if none).</summary>
    public IReadOnlyList<string> FixesApplied { get; init; } = [];
}


/// <summary>Pokémon already in a Black/White box (1-based slots).</summary>
public sealed record BwSlotInfo(int Box, int Slot, int Species, string SpeciesName, string Nickname, int Level, bool IsShiny, bool IsEgg);

/// <summary>Black/White box: name and occupied slots.</summary>
public sealed record BwBox(int Box, string Name, IReadOnlyList<BwSlotInfo> Occupied);

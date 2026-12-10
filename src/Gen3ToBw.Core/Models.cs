namespace Gen3ToBw.Core;

/// <summary>Statut final d'un Pokémon 3G (valeurs stables, utilisées dans le JSON).</summary>
public static class MonStatus
{
    public const string Ok = "ok";
    public const string Refused = "refuse";
    public const string Duplicate = "doublon";
    /// <summary>Mode <c>list</c> : inventaire seul, pas encore converti ni vérifié.</summary>
    public const string Listed = "inventaire";
    /// <summary>Non retenu par <c>--only</c> ou <c>--from</c>.</summary>
    public const string NotSelected = "non_selectionne";
}

/// <summary>Codes de raison stables (JSON).</summary>
public static class ReasonCode
{
    public const string Egg = "oeuf";
    public const string BadEgg = "bad_egg";
    public const string BadChecksum = "checksum_invalide";
    public const string Hm = "cs";
    public const string Mail = "lettre";
    public const string Conversion = "conversion_impossible";
    public const string Illegal = "illegal";
    /// <summary>Surnom ou nom du dresseur bloqué par le filtre de mots (contrôle de légalité).</summary>
    public const string FilteredName = "nom_filtre";
    public const string Anomaly = "anomalie_conversion";
    public const string Duplicate = "doublon";
    public const string AlreadyInBw = "deja_dans_noir_blanc";
    /// <summary>Déjà transféré lors d'un transfert précédent (journal).</summary>
    public const string AlreadyTransferred = "deja_transfere";
    /// <summary>Correction demandée non permise (voir <see cref="Fixes"/>).</summary>
    public const string InvalidFix = "correction_invalide";
}

public sealed record Reason(string Code, string Message, IReadOnlyList<string>? Details = null);

public sealed record SaveSummary
{
    public required string Id { get; init; }
    public required string Path { get; init; }
    public required string Kind { get; init; } // "gen3" | "gen5"
    public required string Game { get; init; } // code : R, S, E, FR, LG, RS, FRLG, B, W, B2, W2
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
    /// <summary>0 = garçon, 1 = fille.</summary>
    public int TrainerGender { get; init; }
    public uint Money { get; init; }
    /// <summary>Nombre de badges obtenus (sur 8).</summary>
    public int Badges { get; init; }
    public int DexSeen { get; init; }
    public int DexCaught { get; init; }
    /// <summary>Taille du Pokédex National du jeu (386 en 3G, 649 en 5G).</summary>
    public int DexMax { get; init; }
    public bool? NationalDex { get; init; }
    /// <summary>Problèmes non bloquants détectés au chargement.</summary>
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
    /// <summary>Identifiant stable : <c>save:boîte:emplacement</c> ou <c>save:equipe:emplacement</c> (1-indexés).</summary>
    public string Id => Box is { } b ? $"{SaveId}:{b}:{Slot}" : $"{SaveId}:equipe:{Slot}";
}

public sealed record TargetSlot(int Box, int Slot)
{
    public override string ToString() => $"Boîte {Box}, emplacement {Slot}";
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
    /// <summary>Corrections possibles (CS, Lettre), null si rien n'est corrigeable.</summary>
    public FixOptions? Fixable { get; init; }
    /// <summary>Corrections appliquées à la copie transférée (vide si aucune).</summary>
    public IReadOnlyList<string> FixesApplied { get; init; } = [];
}


/// <summary>Pokémon déjà présent dans une boîte Noir/Blanc (emplacements 1-indexés).</summary>
public sealed record BwSlotInfo(int Box, int Slot, int Species, string SpeciesName, string Nickname, int Level, bool IsShiny, bool IsEgg);

/// <summary>Boîte Noir/Blanc : nom et emplacements occupés.</summary>
public sealed record BwBox(int Box, string Name, IReadOnlyList<BwSlotInfo> Occupied);

using PKHeX.Core;

namespace Gen3ToBw.Core;

/// <summary>What Poké Transporter will make of a Pokémon (the values that do not depend on chance).</summary>
public sealed record VcTransported(string SpeciesName, int Level, string Nature, string Ability, bool HiddenAbility, bool IsShiny, int GuaranteedPerfectIvs);

/// <summary>A Gen 1/2 Pokémon checked for Poké Transporter.</summary>
public sealed record VcMon
{
    public required string Id { get; init; }
    public required SlotRef Source { get; init; }
    public required MonInfo Info { get; init; }
    /// <summary><see cref="MonStatus.Ok"/> or <see cref="MonStatus.Refused"/>.</summary>
    public required string Status { get; init; }
    public required IReadOnlyList<Reason> Reasons { get; init; }
    /// <summary>True: in box 1, so sent on the next Poké Transporter trip.</summary>
    public required bool InBox1 { get; init; }
    /// <summary>Result of the simulated transfer, null if it could not be simulated.</summary>
    public VcTransported? Transported { get; init; }
    /// <summary><c>sm</c> mode: slot of the target save it goes to (null if it stays).</summary>
    public TargetSlot? Target { get; init; }
    /// <summary>Advanced transfer from Gen 3 on: its held item, and whether it arrives with it.</summary>
    public ItemChange? Item { get; init; }
}

public sealed record VcSummary(int Total, int Ok, int Refused, int Box1Total, int Box1Ok, int Box1Refused);

/// <summary>Stable document of the <c>vc</c> mode (stdout with --json).</summary>
public sealed record VcReportDocument
{
    public int SchemaVersion { get; init; } = ReportDocument.CurrentSchemaVersion;
    public string Mode { get; init; } = "vc";
    public required DateTime GeneratedAt { get; init; }
    public required SaveSummary Save { get; init; }
    /// <summary>Game written by Poké Transporter as the origin (code: RD, GN, BU, YW, GD, SI, C).</summary>
    public required string TransferGame { get; init; }
    public required string TransferGameName { get; init; }
    /// <summary>Language of the Virtual Console game (ja, en, fr, de, it, es): guessed unless Japanese.</summary>
    public required string TransferLanguage { get; init; }
    public required IReadOnlyList<VcMon> Mons { get; init; }
    public required VcSummary Summary { get; init; }
    public required IReadOnlyList<string> Warnings { get; init; }
    public string? BackupDir { get; init; }
}

/// <summary>
/// Read-only check of a Gen 1/2 save (Red, Green, Blue, Yellow, Gold, Silver, Crystal) for the official route
/// 3DS Virtual Console → Poké Transporter → Pokémon Bank → Sun/Moon/Ultra Sun/Ultra Moon → HOME.
/// Nothing is written: Poké Transporter does the transfer itself, on the 3DS.
/// </summary>
public static class VirtualConsole
{
    /// <summary>Poké Transporter only sends box 1 of the Virtual Console game.</summary>
    public const int SentBox = 1;

    public static VcReportDocument Check(string path)
    {
        PkhexSetup.ApplyStrict();
        var loaded = SaveLoader.LoadGb(path);
        var sav = loaded.Sav;
        var version = TransferVersion(sav);
        int language = TransferLanguage(sav);
        var receiver = Receiver(language);

        var mons = new List<VcMon>();
        string saveId = loaded.Summary.Id;
        for (int s = 0; s < sav.PartyCount; s++)
            mons.Add(CheckMon(sav.GetPartySlotAtIndex(s), new SlotRef(saveId, SlotRef.Party, null, s + 1), sav, version, language, receiver));
        for (int b = 0; b < sav.BoxCount; b++)
        {
            for (int s = 0; s < sav.BoxSlotCount; s++)
            {
                var pk = sav.GetBoxSlotAtIndex(b, s);
                if (pk.Species != 0)
                    mons.Add(CheckMon(pk, new SlotRef(saveId, SlotRef.InBox, b + 1, s + 1), sav, version, language, receiver));
            }
        }

        var box1 = mons.Where(m => m.InBox1).ToList();
        return new VcReportDocument
        {
            GeneratedAt = DateTime.Now,
            Save = loaded.Summary with
            {
                Language = Languages.Name(language),
                LanguageDetected = sav is SAV1 { Japanese: true } or SAV2 { Japanese: true } || DetectLanguage(sav) is not null,
            },
            TransferGame = version.ToString(),
            TransferGameName = GameNames.Get(version),
            TransferLanguage = LanguageCode(language),
            Mons = mons,
            Summary = new VcSummary(
                mons.Count, mons.Count(m => m.Status == MonStatus.Ok), mons.Count(m => m.Status == MonStatus.Refused),
                box1.Count, box1.Count(m => m.Status == MonStatus.Ok), box1.Count(m => m.Status == MonStatus.Refused)),
            Warnings = loaded.Summary.Warnings,
        };
    }

    private static VcMon CheckMon(PKM pk, SlotRef source, SaveFile sav, GameVersion version, int language, SAV7 receiver)
        => CheckMon(pk, source, sav, version, language, receiver, out _);

    /// <summary>
    /// Checks a Pokémon as Poké Transporter would take it, received by <paramref name="receiver"/> (the Gen 7
    /// trainer who withdraws it from Pokémon Bank). <paramref name="pk7"/>: the Pokémon as it arrives, null for an Egg.
    /// </summary>
    internal static VcMon CheckMon(PKM pk, SlotRef source, SaveFile sav, GameVersion version, int language, SAV7 receiver, out PK7? pk7)
    {
        var reasons = new List<Reason>();
        VcTransported? transported = null;
        pk7 = null;

        if (pk.IsEgg)
        {
            reasons.Add(new Reason(ReasonCode.Egg, Texts.T("reason.vcEgg")));
        }
        else
        {
            // Gen 2 only: in Gen 1, this byte is the catch rate, not an item.
            if (pk is PK2 { HeldItem: not 0 })
                reasons.Add(new Reason(ReasonCode.HeldItem, Texts.T("reason.vcHeldItem", MonDescriber.GetHeldItem(pk).Name)));

            // 1. Legality in its own game, under the Virtual Console rules (not the cartridge-only events).
            UseSourceRules(sav);
            var original = new LegalityAnalysis(pk);
            if (!original.Valid)
                reasons.Add(new Reason(ReasonCode.Illegal, Texts.T("reason.vcIllegalSource"), ReportLines(original)));

            // 2. The Pokémon as Poké Transporter makes it, then received in a Gen 7 game.
            ParseSettings.InitFromSaveFileData(receiver);
            RecentTrainerCache.SetRecentTrainer(receiver);
            pk7 = pk switch
            {
                PK1 p1 => p1.ConvertToPK7(version, language),
                PK2 p2 => p2.ConvertToPK7(version, language),
                _ => throw new InvalidOperationException(pk.GetType().Name),
            };
            if (pk7.Species != pk.Species || pk7.CurrentLevel != pk.CurrentLevel)
                reasons.Add(new Reason(ReasonCode.Anomaly, Texts.T("reason.conversionAnomaly")));
            var converted = new LegalityAnalysis(pk7);
            if (!converted.Valid && original.Valid)
                reasons.Add(new Reason(ReasonCode.Illegal, Texts.T("reason.vcIllegal"), ReportLines(converted)));

            transported = new VcTransported(
                MonDescriber.SpeciesName(pk7.Species),
                pk7.CurrentLevel,
                MonDescriber.NatureName(pk7.Nature),
                AbilityName(pk7.Ability),
                pk7.AbilityNumber == 4,
                pk7.IsShiny,
                // Transporter sets at least 3 perfect IVs (5 for Mew and Celebi), the rest at random.
                pk7.Species is (int)Species.Mew or (int)Species.Celebi ? 5 : 3);
        }

        return new VcMon
        {
            Id = source.Id,
            Source = source,
            Info = MonDescriber.Describe(pk),
            Status = reasons.Count == 0 ? MonStatus.Ok : MonStatus.Refused,
            Reasons = reasons,
            InBox1 = source.Box == SentBox,
            Transported = transported,
        };
    }

    /// <summary>
    /// Legality settings for a Gen 1/2 save. PKHeX allows the cartridge-only events (Stadium 2, GB-era
    /// distributions) for a cartridge save: Poké Transporter only knows the Virtual Console games.
    /// </summary>
    internal static void UseSourceRules(SaveFile sav)
    {
        ParseSettings.InitFromSaveFileData(sav);
        ParseSettings.AllowEraCartGB = false;
    }

    /// <summary>
    /// The trainer who withdraws the Pokémon from Pokémon Bank in a Gen 7 game. Only used for the legality
    /// check: Transporter sets him as the handler, and the 3DS region must accept the game's language.
    /// </summary>
    private static SAV7USUM Receiver(int language)
    {
        bool japanese = language == (int)LanguageID.Japanese;
        return new SAV7USUM
        {
            OT = "PokeHop",
            Language = language,
            ConsoleRegion = japanese ? (byte)0 : (byte)2, // Japan, or Europe (every other supported language)
            Country = japanese ? (byte)1 : (byte)77,
            Region = japanese ? (byte)0 : (byte)2,
        };
    }

    /// <summary>
    /// Game written by Poké Transporter. A save does not tell Red from Blue, or Gold from Silver,
    /// and the legality rules are the same for both: the first one is used.
    /// </summary>
    public static GameVersion TransferVersion(SaveFile sav) => sav.Version switch
    {
        GameVersion.YW => GameVersion.YW,
        GameVersion.GN => GameVersion.GN,
        GameVersion.BU when sav is SAV1 { Japanese: true } => GameVersion.BU,
        GameVersion.SI => GameVersion.SI,
        GameVersion.GD or GameVersion.GS => GameVersion.GD,
        GameVersion.C => GameVersion.C,
        _ => GameVersion.RD,
    };

    /// <summary>
    /// Language of the Virtual Console game. Japanese saves say so; the others do not, so it is guessed
    /// from the Pokémon whose name is their species name in one language (PKHeX does that per Pokémon).
    /// English by default.
    /// </summary>
    public static int TransferLanguage(SaveFile sav)
    {
        if (sav is SAV1 { Japanese: true } or SAV2 { Japanese: true })
            return (int)LanguageID.Japanese;
        return DetectLanguage(sav) ?? (int)LanguageID.English;
    }

    /// <summary>Short code of a Gen 1/2 language: ja, en, fr, de, it, es.</summary>
    public static string LanguageCode(int language) => language switch
    {
        (int)LanguageID.Japanese => "ja",
        (int)LanguageID.French => "fr",
        (int)LanguageID.German => "de",
        (int)LanguageID.Italian => "it",
        (int)LanguageID.Spanish => "es",
        _ => "en",
    };

    internal static int? DetectLanguage(SaveFile sav)
    {
        var votes = sav.BoxData.Concat(sav.PartyData)
            .Where(p => p.Species != 0 && !p.IsEgg)
            .Select(p => p.Language)
            .Where(l => l is (int)LanguageID.English or (int)LanguageID.French or (int)LanguageID.German or (int)LanguageID.Italian or (int)LanguageID.Spanish)
            .GroupBy(l => l)
            .OrderByDescending(g => g.Count())
            .ThenBy(g => g.Key)
            .FirstOrDefault();
        return votes?.Key;
    }

    private static string AbilityName(int ability)
    {
        var list = PkhexSetup.Strings.abilitylist;
        return (uint)ability < (uint)list.Length && list[ability].Length > 0 ? list[ability] : $"#{ability}";
    }

    internal static List<string> ReportLines(LegalityAnalysis la)
        => la.Report(PkhexSetup.Language, verbose: false)
            .Split('\n', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries)
            .ToList();
}

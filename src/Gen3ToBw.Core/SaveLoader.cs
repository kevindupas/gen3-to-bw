using System.Security.Cryptography;
using PKHeX.Core;

namespace Gen3ToBw.Core;

public sealed class SaveLoadException(string message) : Exception(message);

/// <summary>A loaded save, with its summary.</summary>
public sealed record LoadedSave(SaveFile Sav, SaveSummary Summary, byte[] OriginalBytes);

public static class SaveLoader
{
    public const int Gen3SaveSize = 0x20000; // 128 KB

    /// <summary>Identifier of a save: file name without extension.</summary>
    public static string GetSaveId(string path) => System.IO.Path.GetFileNameWithoutExtension(path);

    /// <summary>
    /// Loads a Gen 3 save (Ruby, Sapphire, Emerald, FireRed, LeafGreen).
    /// <paramref name="gameOverride"/> gives the game if the detection is ambiguous (FR, LG, R, S).
    /// </summary>
    public static LoadedSave LoadGen3(string path, string? gameOverride = null)
    {
        var (sav, bytes) = Load(path);
        if (sav is not SAV3 s3 || sav is not (SAV3RS or SAV3E or SAV3FRLG))
            throw new SaveLoadException(Texts.T("error.notGen3", path, Describe(sav)));
        if (bytes.Length < Gen3SaveSize)
            throw new SaveLoadException(Texts.T("error.gen3Size", path, bytes.Length));

        // Version detection: PKHeX infers it from the file name (SaveLanguage.InferFrom3), which knows the titles in
        // English, French, German, Italian, Spanish and Japanese ("Rouge Feu.sav", "Blattgrün.sav"…).
        // If it fails, it falls back to RS or FRLG (and English): we treat that as ambiguous.
        bool ambiguous = s3.Version is GameVersion.RS or GameVersion.FRLG;
        bool languageDetected = !ambiguous;

        if (gameOverride is not null)
        {
            var ver = ParseGen3Game(gameOverride, path);
            switch (s3)
            {
                case SAV3FRLG frlg when ver is GameVersion.FR or GameVersion.LG:
                    frlg.ResetPersonal(ver);
                    break;
                case SAV3RS rs when ver is GameVersion.R or GameVersion.S:
                    rs.Version = ver;
                    break;
                default:
                    throw new SaveLoadException(Texts.T("error.gameMismatch", path, gameOverride, Describe(sav)));
            }
            ambiguous = false;
        }

        var warnings = CheckGen3Checksums(s3, path);

        int count = CountGen3(s3);
        var summary = BuildSummary(path, "gen3", s3, ambiguous, languageDetected, count, bytes) with { Warnings = warnings };
        return new LoadedSave(s3, summary, bytes);
    }

    /// <summary>Loads the Black/White or Black 2/White 2 save.</summary>
    public static LoadedSave LoadBw(string path)
    {
        var (sav, bytes) = Load(path);
        if (sav is not (SAV5BW or SAV5B2W2))
            throw new SaveLoadException(Texts.T("error.notBw", path, Describe(sav)));
        if (!sav.ChecksumsValid)
            throw new SaveLoadException(Texts.T("error.bwChecksums", path) + "\n" + sav.ChecksumInfo);

        int count = 0;
        for (int b = 0; b < sav.BoxCount; b++)
            for (int s = 0; s < sav.BoxSlotCount; s++)
                if (sav.GetBoxSlotAtIndex(b, s).Species != 0)
                    count++;
        count += sav.PartyCount;

        var summary = BuildSummary(path, "gen5", sav, ambiguous: false, languageDetected: true, count, bytes);
        return new LoadedSave(sav, summary, bytes);
    }

    /// <summary>
    /// Loads a Gen 1 or Gen 2 save (Red, Green, Blue, Yellow, Gold, Silver, Crystal), from the cartridge
    /// or from the 3DS Virtual Console. Korean Gold/Silver is refused: it never had a Virtual Console release.
    /// </summary>
    public static LoadedSave LoadGb(string path)
    {
        var (sav, bytes) = Load(path);
        if (sav is not (SAV1 or SAV2))
            throw new SaveLoadException(Texts.T("error.notGb", path, Describe(sav)));
        if (sav is SAV2 { Korean: true })
            throw new SaveLoadException(Texts.T("error.gbKorean", path));
        if (!sav.ChecksumsValid)
            throw new SaveLoadException(Texts.T("error.gbChecksums", path));

        int count = sav.PartyCount;
        for (int b = 0; b < sav.BoxCount; b++)
            for (int s = 0; s < sav.BoxSlotCount; s++)
                if (sav.GetBoxSlotAtIndex(b, s).Species != 0)
                    count++;

        bool ambiguous = sav.Version is GameVersion.RBY or GameVersion.RB or GameVersion.GS;
        var summary = BuildSummary(path, sav is SAV1 ? "gen1" : "gen2", sav, ambiguous, languageDetected: true, count, bytes);
        return new LoadedSave(sav, summary, bytes);
    }

    /// <summary>
    /// Loads a Sun, Moon, Ultra Sun or Ultra Moon save (the one the Pokémon go into, read from the 3DS
    /// with Checkpoint). Let's Go Pikachu/Eevee is refused: Pokémon Bank does not know it.
    /// </summary>
    public static LoadedSave LoadGen7(string path)
    {
        var (sav, bytes) = Load(path);
        if (sav is not (SAV7SM or SAV7USUM))
            throw new SaveLoadException(Texts.T("error.notGen7", path, Describe(sav)));
        if (!sav.ChecksumsValid)
            throw new SaveLoadException(Texts.T("error.gen7Checksums", path) + "\n" + sav.ChecksumInfo);

        int count = sav.PartyCount;
        for (int b = 0; b < sav.BoxCount; b++)
            for (int s = 0; s < sav.BoxSlotCount; s++)
                if (sav.GetBoxSlotAtIndex(b, s).Species != 0)
                    count++;
        var summary = BuildSummary(path, "gen7", sav, ambiguous: false, languageDetected: true, count, bytes);
        return new LoadedSave(sav, summary, bytes);
    }

    /// <summary>
    /// Loads a save of any game the advanced transfer knows: Gen 1/2 (<see cref="LoadGb"/>), Gen 3 (<see cref="LoadGen3"/>),
    /// Diamond … Ultra Moon. Colosseum/XD, Let's Go and the Switch games are refused: no official route uses them here.
    /// </summary>
    public static LoadedSave LoadAny(string path)
    {
        var (sav, bytes) = Load(path);
        switch (sav)
        {
            case SAV1 or SAV2:
                return LoadGb(path);
            case SAV3RS or SAV3E or SAV3FRLG:
                return LoadGen3(path);
            case SAV4DP or SAV4Pt or SAV4HGSS or SAV5BW or SAV5B2W2 or SAV6XY or SAV6AO or SAV7SM or SAV7USUM:
                break;
            default:
                throw new SaveLoadException(Texts.T("error.notHopSave", path, Describe(sav)));
        }
        if (!sav.ChecksumsValid)
            throw new SaveLoadException(Texts.T("error.hopChecksums", path) + "\n" + sav.ChecksumInfo);

        int count = sav.PartyCount;
        for (int b = 0; b < sav.BoxCount; b++)
            for (int s = 0; s < sav.BoxSlotCount; s++)
                if (sav.GetBoxSlotAtIndex(b, s).Species != 0)
                    count++;
        var summary = BuildSummary(path, $"gen{sav.Generation}", sav, ambiguous: false, languageDetected: true, count, bytes);
        return new LoadedSave(sav, summary, bytes);
    }

    /// <summary>
    /// The 14 main sectors (party, boxes, progress) must be valid, otherwise the save is refused.
    /// The extra sectors (Hall of Fame, e-Reader, recorded battle) contain no transferable Pokémon:
    /// an invalid checksum there only gives a warning.
    /// PKHeX keeps the per-sector details private; ChecksumInfo lists the invalid main sectors
    /// as "Sector N @ … invalid." (always in English).
    /// </summary>
    public static List<string> CheckGen3Checksums(SAV3 sav, string path)
    {
        var warnings = new List<string>();
        if (sav.ChecksumsValid)
            return warnings;

        var lines = sav.ChecksumInfo.Split('\n', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries);
        var main = lines.Where(l => l.StartsWith("Sector ", StringComparison.Ordinal)).ToList();
        if (main.Count > 0)
            throw new SaveLoadException(Texts.T("error.gen3Checksums", path) + "\n" + string.Join("\n", main));

        foreach (var line in lines)
        {
            var what = line switch
            {
                "HoF first sector invalid." => Texts.T("sector.hallOfFame1"),
                "HoF second sector invalid." => Texts.T("sector.hallOfFame2"),
                "e-Reader data invalid." => Texts.T("sector.eReader"),
                "Final extra data invalid." => Texts.T("sector.recordedBattle"),
                _ => line,
            };
            warnings.Add(Texts.T("warning.extraSector", GetSaveId(path), what));
        }
        return warnings;
    }

    private static (SaveFile Sav, byte[] Bytes) Load(string path)
    {
        if (!File.Exists(path))
            throw new SaveLoadException(Texts.T("error.fileNotFound", path));
        var bytes = File.ReadAllBytes(path);
        // TryGetSaveFile(path) reads the file and, for Gen 3, infers language and version from the file name.
        if (!SaveUtil.TryGetSaveFile(path, out var sav))
            throw new SaveLoadException(Texts.T("error.saveNotRecognised", path));
        return (sav, bytes);
    }

    private static int CountGen3(SAV3 sav)
    {
        int count = sav.PartyCount;
        for (int b = 0; b < sav.BoxCount; b++)
            for (int s = 0; s < sav.BoxSlotCount; s++)
                if (sav.GetBoxSlotAtIndex(b, s).Species != 0)
                    count++;
        return count;
    }

    /// <summary>Value of --game: code, or title in any of the supported languages (spaces and hyphens ignored).</summary>
    private static GameVersion ParseGen3Game(string value, string path)
        => value.Trim().Replace(" ", "").Replace("-", "").ToUpperInvariant() switch
        {
            "FR" or "FIRERED" or "ROUGEFEU" or "ROJOFUEGO" or "FEUERROT" or "ROSSOFUOCO" or "ファイアレッド" => GameVersion.FR,
            "LG" or "VF" or "LEAFGREEN" or "VERTFEUILLE" or "VERDEHOJA" or "BLATTGRÜN" or "VERDEFOGLIA" or "リーフグリーン" => GameVersion.LG,
            "R" or "RUBY" or "RUBIS" or "RUBÍ" or "RUBI" or "RUBIN" or "RUBINO" or "ルビー" => GameVersion.R,
            "S" or "SAPPHIRE" or "SAPHIR" or "ZAFIRO" or "ZAFFIRO" or "サファイア" => GameVersion.S,
            _ => throw new SaveLoadException(Texts.T("error.unknownGame", path, value)),
        };

    /// <summary>
    /// Save language, for display. PKHeX matches "feu" (French) before "feuer", so it takes "Feuerrot" for a French save.
    /// </summary>
    private static int DetectedLanguage(string path, SaveFile sav)
        => sav is SAV3FRLG { Language: (int)LanguageID.French } && System.IO.Path.GetFileName(path).Contains("feuer", StringComparison.OrdinalIgnoreCase)
            ? (int)LanguageID.German
            : sav.Language;

    private static SaveSummary BuildSummary(string path, string kind, SaveFile sav, bool ambiguous, bool languageDetected, int count, byte[] bytes) => new()
    {
        Id = GetSaveId(path),
        Path = System.IO.Path.GetFullPath(path),
        Kind = kind,
        Game = sav.Version.ToString(),
        GameName = GameNames.Get(sav.Version),
        GameAmbiguous = ambiguous,
        TrainerName = sav.OT,
        Tid = sav.TID16,
        Sid = sav.SID16,
        Language = languageDetected ? Languages.Name(DetectedLanguage(path, sav)) : Texts.T("language.notDetected"),
        LanguageDetected = languageDetected,
        PlayTime = $"{sav.PlayedHours}h{sav.PlayedMinutes:00}",
        PokemonCount = count,
        ChecksumsValid = sav.ChecksumsValid,
        Sha256 = Convert.ToHexString(SHA256.HashData(bytes)).ToLowerInvariant(),
        BoxCount = sav.BoxCount,
        BoxSlotCount = sav.BoxSlotCount,
        BoxNames = Enumerable.Range(0, sav.BoxCount)
            .Select(b => BoxName(sav, b))
            .ToList(),
        TrainerGender = sav.Gender,
        Money = sav.Money,
        Badges = System.Numerics.BitOperations.PopCount((uint)(sav switch
        {
            SAV3 s3 => s3.Badges,
            SAV5 s5 => s5.Misc.Badges,
            _ => 0,
        } & 0xFF)),
        DexSeen = sav.SeenCount,
        DexCaught = sav.CaughtCount,
        DexMax = sav.MaxSpeciesID,
        NationalDex = sav switch
        {
            SAV3 s3 => s3.NationalDex,
            SAV4 s4 => s4.NationalDex,
            SAV5 s5 => s5.Zukan.IsNationalDexUnlocked,
            _ => null,
        },
    };

    internal static string BoxName(SaveFile sav, int box)
    {
        var name = sav is IBoxDetailNameRead n ? n.GetBoxName(box).Trim() : "";
        return name.Length > 0 ? name : Texts.T("place.box", box + 1);
    }

    /// <summary>Species present in the save (boxes and party), sorted, without duplicates.</summary>
    public static List<int> GetSpecies(SaveFile sav)
        => sav.BoxData.Concat(sav.PartyData).Select(p => (int)p.Species).Where(s => s != 0).Distinct().Order().ToList();

    /// <summary>Content of the Black/White boxes (occupied slots only).</summary>
    public static List<BwBox> GetBwBoxes(SaveFile sav)
    {
        var boxes = new List<BwBox>();
        for (int b = 0; b < sav.BoxCount; b++)
        {
            var occupied = new List<BwSlotInfo>();
            for (int s = 0; s < sav.BoxSlotCount; s++)
            {
                var pk = sav.GetBoxSlotAtIndex(b, s);
                if (pk.Species == 0)
                    continue;
                var info = MonDescriber.Describe(pk);
                occupied.Add(new BwSlotInfo(b + 1, s + 1, pk.Species, info.SpeciesName, pk.Nickname, pk.CurrentLevel, pk.IsShiny, pk.IsEgg));
            }
            boxes.Add(new BwBox(b + 1, BoxName(sav, b), occupied));
        }
        return boxes;
    }

    private static string Describe(SaveFile sav) => $"{sav.GetType().Name} / {sav.Version}";
}

public static class GameNames
{
    public static string Get(GameVersion v) => v switch
    {
        GameVersion.R => Texts.T("game.ruby"),
        GameVersion.S => Texts.T("game.sapphire"),
        GameVersion.RS => Texts.T("game.rubySapphire"),
        GameVersion.E => Texts.T("game.emerald"),
        GameVersion.FR => Texts.T("game.fireRed"),
        GameVersion.LG => Texts.T("game.leafGreen"),
        GameVersion.FRLG => Texts.T("game.fireRedLeafGreen"),
        GameVersion.CXD => Texts.T("game.colosseumXd"),
        GameVersion.B => Texts.T("game.black"),
        GameVersion.W => Texts.T("game.white"),
        GameVersion.B2 => Texts.T("game.black2"),
        GameVersion.W2 => Texts.T("game.white2"),
        GameVersion.RD => Texts.T("game.red"),
        GameVersion.GN => Texts.T("game.green"),
        GameVersion.BU => Texts.T("game.blue"),
        GameVersion.YW => Texts.T("game.yellow"),
        GameVersion.RB or GameVersion.RBY => Texts.T("game.redBlue"),
        GameVersion.GD => Texts.T("game.gold"),
        GameVersion.SI => Texts.T("game.silver"),
        GameVersion.GS => Texts.T("game.goldSilver"),
        GameVersion.C => Texts.T("game.crystal"),
        GameVersion.SN => Texts.T("game.sun"),
        GameVersion.MN => Texts.T("game.moon"),
        GameVersion.US => Texts.T("game.ultraSun"),
        GameVersion.UM => Texts.T("game.ultraMoon"),
        GameVersion.D => Texts.T("game.diamond"),
        GameVersion.P => Texts.T("game.pearl"),
        GameVersion.DP => Texts.T("game.diamondPearl"),
        GameVersion.Pt => Texts.T("game.platinum"),
        GameVersion.HG => Texts.T("game.heartGold"),
        GameVersion.SS => Texts.T("game.soulSilver"),
        GameVersion.HGSS => Texts.T("game.heartGoldSoulSilver"),
        GameVersion.X => Texts.T("game.x"),
        GameVersion.Y => Texts.T("game.y"),
        GameVersion.OR => Texts.T("game.omegaRuby"),
        GameVersion.AS => Texts.T("game.alphaSapphire"),
        _ => v.ToString(),
    };
}

public static class Languages
{
    public static string Name(int id) => (LanguageID)id switch
    {
        LanguageID.Japanese => Texts.T("language.japanese"),
        LanguageID.English => Texts.T("language.english"),
        LanguageID.French => Texts.T("language.french"),
        LanguageID.Italian => Texts.T("language.italian"),
        LanguageID.German => Texts.T("language.german"),
        LanguageID.Spanish => Texts.T("language.spanish"),
        LanguageID.Korean => Texts.T("language.korean"),
        _ => Texts.T("language.unknown", id),
    };
}

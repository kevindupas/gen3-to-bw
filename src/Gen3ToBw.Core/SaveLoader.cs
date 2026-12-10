using System.Security.Cryptography;
using PKHeX.Core;

namespace Gen3ToBw.Core;

public sealed class SaveLoadException(string message) : Exception(message);

/// <summary>Une save chargée, avec son résumé.</summary>
public sealed record LoadedSave(SaveFile Sav, SaveSummary Summary, byte[] OriginalBytes);

public static class SaveLoader
{
    public const int Gen3SaveSize = 0x20000; // 128 Ko

    /// <summary>Identifiant d'une save : nom du fichier sans extension.</summary>
    public static string GetSaveId(string path) => System.IO.Path.GetFileNameWithoutExtension(path);

    /// <summary>
    /// Charge une save 3G (Rubis, Saphir, Émeraude, Rouge Feu, Vert Feuille).
    /// <paramref name="gameOverride"/> précise le jeu si la détection est ambiguë (FR, LG, R, S).
    /// </summary>
    public static LoadedSave LoadGen3(string path, string? gameOverride = null)
    {
        var (sav, bytes) = Load(path);
        if (sav is not SAV3 s3 || sav is not (SAV3RS or SAV3E or SAV3FRLG))
            throw new SaveLoadException($"{path} : ce n'est pas une save Rubis, Saphir, Émeraude, Rouge Feu ou Vert Feuille (détecté : {Describe(sav)}).");
        if (bytes.Length < Gen3SaveSize)
            throw new SaveLoadException($"{path} : taille inattendue ({bytes.Length} octets, 128 Ko attendus).");

        // Détection de la version : PKHeX la déduit du nom du fichier (SaveLanguage.TryRevise).
        // S'il échoue, il retombe sur RS ou FRLG (et l'anglais) : on le considère comme ambigu.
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
                    throw new SaveLoadException($"{path} : --game {gameOverride} ne correspond pas au format de la save ({Describe(sav)}).");
            }
            ambiguous = false;
        }

        var warnings = CheckGen3Checksums(s3, path);

        int count = CountGen3(s3);
        var summary = BuildSummary(path, "gen3", s3, ambiguous, languageDetected, count, bytes) with { Warnings = warnings };
        return new LoadedSave(s3, summary, bytes);
    }

    /// <summary>Charge la save Noir/Blanc ou Noir 2/Blanc 2.</summary>
    public static LoadedSave LoadBw(string path)
    {
        var (sav, bytes) = Load(path);
        if (sav is not (SAV5BW or SAV5B2W2))
            throw new SaveLoadException($"{path} : ce n'est pas une save Noir/Blanc ou Noir 2/Blanc 2 (détecté : {Describe(sav)}).");
        if (!sav.ChecksumsValid)
            throw new SaveLoadException($"{path} : checksums invalides, la save semble corrompue.\n{sav.ChecksumInfo}");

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
    /// Les 14 secteurs principaux (équipe, boîtes, progression) doivent être valides : sinon, la save est refusée.
    /// Les secteurs annexes (Temple de la Renommée, e-Reader, combat enregistré) ne contiennent aucun Pokémon
    /// transférable : un checksum invalide y donne seulement un avertissement.
    /// PKHeX garde le détail par secteur en privé ; ChecksumInfo liste les secteurs principaux invalides
    /// sous la forme « Sector N @ … invalid. ».
    /// </summary>
    public static List<string> CheckGen3Checksums(SAV3 sav, string path)
    {
        var warnings = new List<string>();
        if (sav.ChecksumsValid)
            return warnings;

        var lines = sav.ChecksumInfo.Split('\n', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries);
        var main = lines.Where(l => l.StartsWith("Sector ", StringComparison.Ordinal)).ToList();
        if (main.Count > 0)
            throw new SaveLoadException($"{path} : checksums invalides dans les données principales, la save semble corrompue.\n{string.Join("\n", main)}");

        foreach (var line in lines)
        {
            var what = line switch
            {
                "HoF first sector invalid." => "Temple de la Renommée, 1er secteur",
                "HoF second sector invalid." => "Temple de la Renommée, 2e secteur",
                "e-Reader data invalid." => "e-Reader",
                "Final extra data invalid." => "combat enregistré d'Émeraude",
                _ => line,
            };
            warnings.Add($"{GetSaveId(path)} : checksum invalide dans un secteur annexe ({what}). Il ne contient aucun Pokémon transférable : on continue, et ce secteur n'est jamais modifié.");
        }
        return warnings;
    }

    private static (SaveFile Sav, byte[] Bytes) Load(string path)
    {
        if (!File.Exists(path))
            throw new SaveLoadException($"{path} : fichier introuvable.");
        var bytes = File.ReadAllBytes(path);
        // TryGetSaveFile(path) lit le fichier et, pour la 3G, déduit langue et version du nom du fichier.
        if (!SaveUtil.TryGetSaveFile(path, out var sav))
            throw new SaveLoadException($"{path} : save non reconnue ou corrompue.");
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

    private static GameVersion ParseGen3Game(string value, string path) => value.Trim().ToUpperInvariant() switch
    {
        "FR" or "ROUGEFEU" or "ROUGE-FEU" => GameVersion.FR,
        "LG" or "VF" or "VERTFEUILLE" or "VERT-FEUILLE" => GameVersion.LG,
        "R" or "RUBIS" => GameVersion.R,
        "S" or "SAPHIR" => GameVersion.S,
        _ => throw new SaveLoadException($"{path} : --game {value} inconnu (valeurs : FR, LG, R, S)."),
    };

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
        Language = languageDetected ? Languages.Name(sav.Language) : "non détectée (nommer le fichier, ex. « Rouge Feu.sav »)",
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
            SAV5 s5 => s5.Zukan.IsNationalDexUnlocked,
            _ => null,
        },
    };

    internal static string BoxName(SaveFile sav, int box)
    {
        var name = sav is IBoxDetailNameRead n ? n.GetBoxName(box).Trim() : "";
        return name.Length > 0 ? name : $"Boîte {box + 1}";
    }

    /// <summary>Espèces présentes dans la save (boîtes et équipe), triées, sans doublon.</summary>
    public static List<int> GetSpecies(SaveFile sav)
        => sav.BoxData.Concat(sav.PartyData).Select(p => (int)p.Species).Where(s => s != 0).Distinct().Order().ToList();

    /// <summary>Contenu des boîtes Noir/Blanc (emplacements occupés uniquement).</summary>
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
        GameVersion.R => "Rubis",
        GameVersion.S => "Saphir",
        GameVersion.RS => "Rubis/Saphir (à préciser)",
        GameVersion.E => "Émeraude",
        GameVersion.FR => "Rouge Feu",
        GameVersion.LG => "Vert Feuille",
        GameVersion.FRLG => "Rouge Feu/Vert Feuille (à préciser)",
        GameVersion.CXD => "Colosseum/XD",
        GameVersion.B => "Noir",
        GameVersion.W => "Blanc",
        GameVersion.B2 => "Noir 2",
        GameVersion.W2 => "Blanc 2",
        _ => v.ToString(),
    };
}

public static class Languages
{
    public static string Name(int id) => (LanguageID)id switch
    {
        LanguageID.Japanese => "japonais",
        LanguageID.English => "anglais",
        LanguageID.French => "français",
        LanguageID.Italian => "italien",
        LanguageID.German => "allemand",
        LanguageID.Spanish => "espagnol",
        LanguageID.Korean => "coréen",
        _ => $"inconnue ({id})",
    };
}

using Gen3ToBw.Core;
using PKHeX.Core;

namespace Gen3ToBw.Tests;

/// <summary>
/// Saves synthétiques générées avec PKHeX.Core : le dépôt ne contient aucune vraie save.
/// </summary>
public sealed class Workspace : IDisposable
{
    public string Root { get; }
    public string Gen3Dir => Path.Combine(Root, "saves", "gen3");
    public string BwPath => Path.Combine(Root, "saves", "bw.sav");
    public string OutDir => Path.Combine(Root, "out");
    public string OutputPath => Path.Combine(OutDir, "bw_modified.sav");
    public string BackupsDir => Path.Combine(Root, "backups");

    public Workspace()
    {
        PkhexSetup.ApplyStrict();
        Root = Path.Combine(Path.GetTempPath(), "gen3-to-bw-tests", Guid.NewGuid().ToString("N"));
        Directory.CreateDirectory(Gen3Dir);
    }

    public void Dispose()
    {
        // Dossier temporaire créé par le test lui-même.
        try { Directory.Delete(Root, recursive: true); } catch (IOException) { }
    }

    public EngineOptions Options(int startBox = EngineOptions.DefaultStartBox, IReadOnlySet<string>? only = null) => new()
    {
        Gen3Paths = Directory.GetFiles(Gen3Dir, "*.sav"),
        BwPath = BwPath,
        StartBox = startBox,
        Only = only,
    };
}

public static class Fixtures
{
    public const ushort Tid = 12345;
    public const ushort Sid = 54321;

    /// <summary>Save Émeraude vierge, dresseur « KEVIN », française.</summary>
    public static SAV3E NewEmerald()
    {
        var sav = new SAV3E(RawGen3Emerald())
        {
            OT = "KEVIN",
            TID16 = Tid,
            SID16 = Sid,
            Language = (int)LanguageID.French,
        };
        return sav;
    }

    /// <summary>
    /// Save 3G brute de 128 Ko : deux blocs de 14 secteurs avec leurs en-têtes
    /// (identifiant 0xFF4, signature 0x08012025 en 0xFF8, compteur 0xFFC).
    /// Le nom du dresseur rempli de 0xFF marque une save internationale.
    /// Une clé de sécurité non nulle en 0xAC et des données après 0x890 la font reconnaître comme Émeraude.
    /// </summary>
    private static byte[] RawGen3Emerald()
    {
        var raw = new byte[SaveLoader.Gen3SaveSize];
        for (int slot = 0; slot < 2; slot++)
        {
            for (int i = 0; i < 14; i++)
            {
                var sector = raw.AsSpan((slot * 14 + i) * 0x1000, 0x1000);
                System.Buffers.Binary.BinaryPrimitives.WriteInt16LittleEndian(sector[0xFF4..], (short)i);
                System.Buffers.Binary.BinaryPrimitives.WriteUInt32LittleEndian(sector[0xFF8..], 0x08012025);
                System.Buffers.Binary.BinaryPrimitives.WriteUInt32LittleEndian(sector[0xFFC..], (uint)slot);
                if (i == 0)
                {
                    System.Buffers.Binary.BinaryPrimitives.WriteUInt32LittleEndian(sector[0xAC..], 0x5EC0_2E7A);
                    sector[0x900] = 1;
                    sector[..8].Fill(0xFF); // nom du dresseur vide (0xFF) : save internationale, pas japonaise
                }
            }
        }
        return raw;
    }

    /// <summary>Save Noir vierge. Pokédex National débloqué par défaut.</summary>
    public static SAV5BW NewBlack(bool nationalDex = true)
    {
        var sav = new SAV5BW
        {
            OT = "Kevin",
            TID16 = 11111,
            SID16 = 22222,
            Language = (int)LanguageID.French,
            Version = GameVersion.B,
        };
        sav.Zukan.IsNationalDexUnlocked = nationalDex;
        return sav;
    }

    /// <summary>Pokémon 3G légal, généré depuis une vraie rencontre d'Émeraude.</summary>
    public static PK3 LegalMon(SAV3E trainer, Species species = Species.Zigzagoon, ushort[]? moves = null)
    {
        var template = new PK3 { Species = (ushort)species };
        var encs = EncounterMovesetGenerator.GenerateEncounters(template, trainer, moves ?? [], GameVersion.E);
        foreach (var enc in encs)
        {
            if (enc is not IEncounterConvertible conv)
                continue;
            if (conv.ConvertToPKM(trainer) is not PK3 pk || pk.IsEgg)
                continue;
            pk.RefreshChecksum();
            if (new LegalityAnalysis(pk).Valid)
                return pk;
        }
        throw new InvalidOperationException($"Aucune rencontre légale trouvée pour {species}.");
    }

    public static void Save(SaveFile sav, string path)
    {
        Directory.CreateDirectory(Path.GetDirectoryName(path)!);
        File.WriteAllBytes(path, sav.Write().ToArray());
    }
}

using Gen3ToBw.Core;
using PKHeX.Core;

// The language (Texts) and the PKHeX.Core settings are global: tests run one at a time.
[assembly: Xunit.v3.Parallelization(Mode = Xunit.Sdk.ParallelMode.None)]

namespace Gen3ToBw.Tests;

/// <summary>
/// Synthetic saves generated with PKHeX.Core: the repository contains no real save.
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
        PkhexSetup.Language = Texts.DefaultLanguage;
        Root = Path.Combine(Path.GetTempPath(), "gen3-to-bw-tests", Guid.NewGuid().ToString("N"));
        Directory.CreateDirectory(Gen3Dir);
    }

    public void Dispose()
    {
        // Temporary folder created by the test itself.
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

    /// <summary>Blank Emerald save, trainer "KEVIN", French.</summary>
    public static SAV3E NewEmerald()
    {
        var sav = new SAV3E(RawGen3(emerald: true))
        {
            OT = "KEVIN",
            TID16 = Tid,
            SID16 = Sid,
            Language = (int)LanguageID.French,
        };
        return sav;
    }

    /// <summary>
    /// Raw 128 KB Gen 3 save: two blocks of 14 sectors with their footers
    /// (identifier at 0xFF4, signature 0x08012025 at 0xFF8, counter at 0xFFC).
    /// A trainer name filled with 0xFF marks an international save.
    /// A non-zero security key at 0xAC and data after 0x890 make it recognised as Emerald.
    /// </summary>
    internal static byte[] RawGen3(bool emerald)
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
                    // 0xAC: 1 = FireRed/LeafGreen, 0 = Ruby/Sapphire, anything else = Emerald security key.
                    System.Buffers.Binary.BinaryPrimitives.WriteUInt32LittleEndian(sector[0xAC..], emerald ? 0x5EC0_2E7A : 1u);
                    sector[0x900] = (byte)(emerald ? 1 : 0);
                    sector[..8].Fill(0xFF); // empty trainer name (0xFF): international save, not Japanese
                }
            }
        }
        return raw;
    }

    /// <summary>Blank Black save. National Pokédex unlocked by default.</summary>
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

    /// <summary>Legal Gen 3 Pokémon, generated from a real Emerald encounter.</summary>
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
        throw new InvalidOperationException($"No legal encounter found for {species}.");
    }

    public static void Save(SaveFile sav, string path)
    {
        Directory.CreateDirectory(Path.GetDirectoryName(path)!);
        File.WriteAllBytes(path, sav.Write().ToArray());
    }
}

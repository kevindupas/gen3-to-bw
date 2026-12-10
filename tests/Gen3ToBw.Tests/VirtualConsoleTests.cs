using System.Security.Cryptography;
using System.Text.Json;
using Gen3ToBw.Cli;
using Gen3ToBw.Core;
using PKHeX.Core;

namespace Gen3ToBw.Tests;

/// <summary>Gen 1/2 saves checked for Poké Transporter (vc mode). Synthetic saves only.</summary>
public class VirtualConsoleTests : IDisposable
{
    private readonly Workspace _ws = new();
    public void Dispose() => _ws.Dispose();

    private string SavePath(string name) => Path.Combine(_ws.Root, "saves", name + ".sav");

    /// <summary>Blank Crystal save, trainer "KEVIN". A party Pokémon is needed for PKHeX to recognise the file.</summary>
    internal static SAV2 NewCrystal(LanguageID language = LanguageID.English, GameVersion version = GameVersion.C)
    {
        var sav = new SAV2(language, version) { OT = "KEVIN", TID16 = Fixtures.Tid };
        sav.SetPartySlotAtIndex(Legal(sav, Species.Totodile, version), 0);
        return sav;
    }

    private static SAV1 NewRed()
    {
        var sav = new SAV1(LanguageID.English, GameVersion.RD) { OT = "KEVIN", TID16 = Fixtures.Tid };
        sav.SetPartySlotAtIndex(Legal(sav, Species.Rattata, GameVersion.RD), 0);
        return sav;
    }

    /// <summary>Legal Gen 1/2 Pokémon of this species, generated from a real encounter, under the Virtual Console rules.</summary>
    internal static PKM Legal(SaveFile sav, Species species, GameVersion version)
    {
        var template = sav.BlankPKM;
        template.Species = (ushort)species;
        ParseSettings.InitFromSaveFileData(sav);
        ParseSettings.AllowEraCartGB = false;
        foreach (var enc in EncounterMovesetGenerator.GenerateEncounters(template, sav, ReadOnlyMemory<ushort>.Empty, version))
        {
            if (enc is not IEncounterConvertible conv)
                continue;
            var pk = conv.ConvertToPKM(sav);
            if (pk.Species == (ushort)species && !pk.IsEgg && new LegalityAnalysis(pk).Valid)
                return pk;
        }
        throw new InvalidOperationException($"No legal encounter found for {species}.");
    }

    private string Write(SaveFile sav, string name)
    {
        var path = SavePath(name);
        Fixtures.Save(sav, path);
        return path;
    }

    private static VcMon Mon(VcReportDocument doc, string id) => doc.Mons.Single(m => m.Id == id);

    [Fact]
    public void Legal_pokemon_in_box_1_is_sent_with_its_hidden_ability()
    {
        var sav = NewCrystal();
        sav.SetBoxSlotAtIndex(Legal(sav, Species.Chikorita, GameVersion.C), 0, 0);
        var doc = VirtualConsole.Check(Write(sav, "Crystal"));

        var m = Mon(doc, "Crystal:1:1");
        Assert.Equal(MonStatus.Ok, m.Status);
        Assert.Empty(m.Reasons);
        Assert.True(m.InBox1);
        Assert.NotNull(m.Transported);
        Assert.True(m.Transported!.HiddenAbility);
        Assert.Equal(3, m.Transported.GuaranteedPerfectIvs);
        Assert.Equal("C", doc.TransferGame);
        Assert.Equal("en", doc.TransferLanguage);
        Assert.Equal("gen2", doc.Save.Kind);
    }

    [Fact]
    public void Party_and_other_boxes_are_not_sent()
    {
        var sav = NewCrystal();
        sav.SetBoxSlotAtIndex(Legal(sav, Species.Chikorita, GameVersion.C), 0, 0);
        sav.SetBoxSlotAtIndex(Legal(sav, Species.Sentret, GameVersion.C), 1, 0);
        var doc = VirtualConsole.Check(Write(sav, "Crystal"));

        Assert.True(Mon(doc, "Crystal:1:1").InBox1);
        Assert.False(Mon(doc, "Crystal:2:1").InBox1);
        Assert.False(Mon(doc, "Crystal:party:1").InBox1);
        Assert.Equal(1, doc.Summary.Box1Total);
        Assert.Equal(3, doc.Summary.Ok);
    }

    [Fact]
    public void Pokemon_holding_an_item_is_refused()
    {
        var sav = NewCrystal();
        var pk = Legal(sav, Species.Sentret, GameVersion.C);
        pk.HeldItem = 0xAD; // Berry
        sav.SetBoxSlotAtIndex(pk, 0, 0);
        var m = Mon(VirtualConsole.Check(Write(sav, "Crystal")), "Crystal:1:1");

        Assert.Equal(MonStatus.Refused, m.Status);
        Assert.Equal([ReasonCode.HeldItem], m.Reasons.Select(r => r.Code));
    }

    [Fact]
    public void Egg_is_refused()
    {
        var sav = NewCrystal();
        var pk = Legal(sav, Species.Chikorita, GameVersion.C);
        pk.IsEgg = true;
        sav.SetBoxSlotAtIndex(pk, 0, 0);
        var m = Mon(VirtualConsole.Check(Write(sav, "Crystal")), "Crystal:1:1");

        Assert.Equal(MonStatus.Refused, m.Status);
        Assert.Equal([ReasonCode.Egg], m.Reasons.Select(r => r.Code));
        Assert.Null(m.Transported);
    }

    [Fact]
    public void Impossible_move_is_refused_by_the_legality_check()
    {
        var sav = NewCrystal();
        var pk = Legal(sav, Species.Sentret, GameVersion.C);
        pk.Move1 = (ushort)Move.Spore; // never learnt by Sentret
        sav.SetBoxSlotAtIndex(pk, 0, 0);
        var m = Mon(VirtualConsole.Check(Write(sav, "Crystal")), "Crystal:1:1");

        Assert.Equal(MonStatus.Refused, m.Status);
        Assert.Contains(m.Reasons, r => r.Code == ReasonCode.Illegal && r.Details is { Count: > 0 });
    }

    [Fact]
    public void Gen_1_save_is_checked_too()
    {
        var sav = NewRed();
        sav.SetBoxSlotAtIndex(Legal(sav, Species.Pidgey, GameVersion.RD), 0, 0);
        var doc = VirtualConsole.Check(Write(sav, "Red"));

        Assert.Equal("gen1", doc.Save.Kind);
        Assert.Equal("RD", doc.TransferGame);
        Assert.Equal(MonStatus.Ok, Mon(doc, "Red:1:1").Status);
    }

    [Fact]
    public void Korean_gold_silver_save_is_refused()
    {
        var sav = NewCrystal(LanguageID.Korean, GameVersion.GS);
        sav.SetBoxSlotAtIndex(Legal(sav, Species.Sentret, GameVersion.GS), 0, 0);
        var path = Write(sav, "Gold");
        var e = Assert.Throws<SaveLoadException>(() => VirtualConsole.Check(path));
        Assert.Equal(Texts.T("error.gbKorean", path), e.Message);
    }

    [Fact]
    public void Gen_3_save_is_refused()
    {
        var path = Path.Combine(_ws.Gen3Dir, "Emerald.sav");
        Fixtures.Save(Fixtures.NewEmerald(), path);
        Assert.Throws<SaveLoadException>(() => VirtualConsole.Check(path));
    }

    [Fact]
    public void Language_never_changes_the_result()
    {
        var sav = NewCrystal();
        sav.SetBoxSlotAtIndex(Legal(sav, Species.Chikorita, GameVersion.C), 0, 0);
        var held = Legal(sav, Species.Sentret, GameVersion.C);
        held.HeldItem = 0xAD;
        sav.SetBoxSlotAtIndex(held, 0, 1);
        var path = Write(sav, "Crystal");

        string Shape(string language)
        {
            PkhexSetup.Language = language;
            var doc = VirtualConsole.Check(path);
            return string.Join("|", doc.Mons.Select(m => $"{m.Id}:{m.Status}:{string.Join(",", m.Reasons.Select(r => r.Code))}:{m.Transported?.HiddenAbility}"));
        }

        var reference = Shape("en");
        foreach (var language in Texts.Languages)
            Assert.Equal(reference, Shape(language));
        PkhexSetup.Language = Texts.DefaultLanguage;
    }

    [Fact]
    public void Cli_vc_json_leaves_the_save_untouched_and_makes_a_backup()
    {
        var sav = NewCrystal();
        sav.SetBoxSlotAtIndex(Legal(sav, Species.Chikorita, GameVersion.C), 0, 0);
        var path = Write(sav, "Crystal");
        var before = SHA256.HashData(File.ReadAllBytes(path));

        var (code, stdout) = Run(["vc", "--save", path, "--backups", _ws.BackupsDir, "--json"]);

        Assert.Equal(Program.ExitOk, code);
        using var doc = JsonDocument.Parse(stdout);
        Assert.Equal("vc", doc.RootElement.GetProperty("mode").GetString());
        Assert.Equal("ok", doc.RootElement.GetProperty("mons")[1].GetProperty("status").GetString());
        Assert.Equal(before, SHA256.HashData(File.ReadAllBytes(path)));
        var backup = Assert.Single(Directory.GetDirectories(_ws.BackupsDir));
        Assert.Equal(before, SHA256.HashData(File.ReadAllBytes(Path.Combine(backup, "Crystal.sav"))));
    }

    [Theory]
    [InlineData("vc")]
    [InlineData("plan", "--save", "x.sav")]
    public void Cli_vc_usage_errors(params string[] args)
    {
        var (code, _) = Run([.. args, "--json"]);
        Assert.Equal(Program.ExitUsage, code);
    }

    private static (int Code, string Stdout) Run(string[] args)
    {
        var sw = new StringWriter();
        var old = Console.Out;
        Console.SetOut(sw);
        try
        {
            return (Program.Main(args), sw.ToString());
        }
        finally
        {
            Console.SetOut(old);
        }
    }
}

using System.Buffers.Binary;
using System.Security.Cryptography;
using System.Text.Json;
using Gen3ToBw.Cli;
using Gen3ToBw.Core;
using PKHeX.Core;
using static Gen3ToBw.Tests.VirtualConsoleTests;

namespace Gen3ToBw.Tests;

/// <summary>Gen 1/2 → straight into a Sun/Moon save (sm mode). Synthetic saves only.</summary>
public class SunMoonTests : IDisposable
{
    private readonly Workspace _ws = new();
    public void Dispose() => _ws.Dispose();

    private string Path_(string name) => Path.Combine(_ws.Root, "saves", name);

    /// <summary>
    /// Blank Ultra Sun save of trainer "Kevin". A blank save has no BEEF footer yet (a real one does):
    /// it is added so that PKHeX recognises the written file.
    /// </summary>
    private string NewUltraSun(string name = "UltraSun.sav", PKM? inBox1Slot1 = null)
    {
        var sav = new SAV7USUM { OT = "Kevin", TID16 = 4242, SID16 = 1717, Language = 2, ConsoleRegion = 2, Country = 77, Region = 2 };
        BinaryPrimitives.WriteUInt32LittleEndian(sav.Data[(sav.Data.Length - 0x1F0)..], 0x42454546);
        if (inBox1Slot1 is not null)
            sav.SetBoxSlotAtIndex(inBox1Slot1, 0, 0);
        var path = Path_(name);
        Directory.CreateDirectory(Path.GetDirectoryName(path)!);
        File.WriteAllBytes(path, sav.Write().ToArray());
        return path;
    }

    private string Crystal(params Species[] box1)
    {
        var sav = NewCrystal();
        for (int i = 0; i < box1.Length; i++)
            sav.SetBoxSlotAtIndex(Legal(sav, box1[i], GameVersion.C), 0, i);
        var path = Path_("Crystal.sav");
        Fixtures.Save(sav, path);
        return path;
    }

    [Fact]
    public void Legal_pokemon_are_written_read_back_and_legal()
    {
        var gb = Crystal(Species.Chikorita, Species.Pikachu);
        var target = NewUltraSun();
        var before = SHA256.HashData(File.ReadAllBytes(target));

        var plan = SunMoon.Plan(gb, target);
        Assert.True(plan.CanApply);
        Assert.Equal(3, plan.ToTransfer.Count()); // the party Totodile too
        var result = SunMoon.Apply(plan, Path_("out.sav"));

        Assert.True(result.Verified, string.Join("\n", result.VerificationErrors));
        Assert.Equal(3, result.Written);
        Assert.Equal(before, SHA256.HashData(File.ReadAllBytes(target)));
        var after = SaveLoader.LoadGen7(result.OutputPath).Sav;
        ParseSettings.InitFromSaveFileData(after);
        RecentTrainerCache.SetRecentTrainer(after);
        for (int s = 0; s < 3; s++)
        {
            var pk = after.GetBoxSlotAtIndex(0, s);
            Assert.True(new LegalityAnalysis(pk).Valid);
            Assert.Equal("Kevin", pk.HandlingTrainerName);
        }
    }

    [Fact]
    public void An_existing_pokemon_is_never_overwritten()
    {
        var keep = new PK7 { Species = (ushort)Species.Rowlet, CurrentLevel = 5, OriginalTrainerName = "Kevin", TID16 = 4242 };
        keep.RefreshChecksum();
        var plan = SunMoon.Plan(Crystal(Species.Chikorita), NewUltraSun(inBox1Slot1: keep));
        Assert.All(plan.ToTransfer, m => Assert.NotEqual(new TargetSlot(1, 1), m.Target));
        var result = SunMoon.Apply(plan, Path_("out.sav"));
        Assert.True(result.Verified, string.Join("\n", result.VerificationErrors));
        Assert.Equal((ushort)Species.Rowlet, SaveLoader.LoadGen7(result.OutputPath).Sav.GetBoxSlotAtIndex(0, 0).Species);
    }

    [Fact]
    public void Journal_keeps_a_pokemon_from_going_twice()
    {
        var gb = Crystal(Species.Chikorita);
        var journal = Path_("journal.json");
        var plan = SunMoon.Plan(gb, NewUltraSun());
        var result = SunMoon.Apply(plan, Path_("out.sav"));
        Journal.Append(journal, SunMoon.JournalEntries(plan, result));

        var again = SunMoon.Plan(gb, result.OutputPath, Journal.Index(Journal.Load(journal)));
        Assert.Empty(again.ToTransfer);
        Assert.All(again.Doc.Mons, m => Assert.Contains(m.Reasons, r => r.Code == ReasonCode.AlreadyTransferred));
    }

    [Fact]
    public void Refused_like_poke_transporter()
    {
        var sav = NewCrystal();
        var held = Legal(sav, Species.Sentret, GameVersion.C);
        held.HeldItem = 0xAD;
        sav.SetBoxSlotAtIndex(held, 0, 0);
        var egg = Legal(sav, Species.Chikorita, GameVersion.C);
        egg.IsEgg = true;
        sav.SetBoxSlotAtIndex(egg, 0, 1);
        var gb = Path_("Crystal.sav");
        Fixtures.Save(sav, gb);

        var plan = SunMoon.Plan(gb, NewUltraSun());
        Assert.Contains(plan.Doc.Mons, m => m.Id == "Crystal:1:1" && m.Target is null && m.Reasons.Any(r => r.Code == ReasonCode.HeldItem));
        Assert.Contains(plan.Doc.Mons, m => m.Id == "Crystal:1:2" && m.Target is null && m.Reasons.Any(r => r.Code == ReasonCode.Egg));
    }

    [Fact]
    public void A_black_white_save_is_not_a_target()
    {
        var bw = Path.Combine(_ws.Root, "bw.sav");
        Fixtures.Save(Fixtures.NewBlack(), bw);
        Assert.Throws<SaveLoadException>(() => SunMoon.Plan(Crystal(Species.Chikorita), bw));
    }

    [Fact]
    public void Cli_sm_json_simulates_then_writes()
    {
        var gb = Crystal(Species.Chikorita);
        var target = NewUltraSun();
        var (code, stdout) = Run(["sm", "--save", gb, "--target", target, "--backups", _ws.BackupsDir, "--json"]);
        Assert.Equal(Program.ExitOk, code);
        using (var doc = JsonDocument.Parse(stdout))
            Assert.Equal("sm", doc.RootElement.GetProperty("mode").GetString());
        Assert.False(File.Exists(Path_("out.sav")));

        (code, stdout) = Run(["sm", "--save", gb, "--target", target, "--backups", _ws.BackupsDir, "--output", Path_("out.sav"), "--yes", "--json"]);
        Assert.Equal(Program.ExitOk, code);
        using var written = JsonDocument.Parse(stdout);
        Assert.Equal("sm-apply", written.RootElement.GetProperty("mode").GetString());
        Assert.Equal(2, written.RootElement.GetProperty("apply").GetProperty("written").GetInt32());
    }

    [Theory]
    [InlineData("sm", "--save", "x.sav")]
    [InlineData("vc", "--save", "x.sav", "--target", "y.sav")]
    public void Cli_sm_usage_errors(params string[] args)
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

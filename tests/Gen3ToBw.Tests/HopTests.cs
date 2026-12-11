using System.Buffers.Binary;
using System.Security.Cryptography;
using Gen3ToBw.Core;
using PKHeX.Core;

namespace Gen3ToBw.Tests;

/// <summary>Advanced transfer from Gen 3 on (Hop): every route of the reach table. Synthetic saves only.</summary>
public class HopTests : IDisposable
{
    private readonly Workspace _ws = new();
    public void Dispose() => _ws.Dispose();

    private string Path_(string name) => Path.Combine(_ws.Root, "saves", name);

    private string Write(SaveFile sav, string name)
    {
        // A blank 3DS save has no BEEF footer yet (a real one does): it is added so that PKHeX recognises the file.
        if (sav is SAV6 or SAV7)
            BinaryPrimitives.WriteUInt32LittleEndian(sav.Data[(sav.Data.Length - 0x1F0)..], 0x42454546);
        var path = Path_(name);
        Fixtures.Save(sav, path);
        return path;
    }

    private static SAV3E Emerald(bool nationalDex = true)
    {
        var sav = Fixtures.NewEmerald();
        sav.NationalDex = nationalDex;
        return sav;
    }

    /// <summary>
    /// Platinum save of trainer "Kevin". PKHeX cannot write a blank Gen 4 save: the raw 512 KB file gets the size and
    /// magic of its two general and storage block footers (in both halves), as a real one has.
    /// </summary>
    private static SAV4Pt Platinum(bool nationalDex = true)
    {
        const int general = SAV4Pt.GeneralSize, storage = 0x121E4;
        var raw = new byte[0x80000];
        foreach (int half in new[] { 0, 0x40000 })
            foreach (var (start, size) in new[] { (0, general), (general, storage) })
            {
                var footer = raw.AsSpan(half + start + size - 0x10, 0x10);
                BinaryPrimitives.WriteUInt32LittleEndian(footer[4..], (uint)size);
                BinaryPrimitives.WriteUInt32LittleEndian(footer[8..], SAV4.MAGIC_JAPAN_INTL);
            }
        return new SAV4Pt(raw) { OT = "Kevin", TID16 = 31313, SID16 = 13131, Language = (int)LanguageID.French, NationalDex = nationalDex };
    }

    private static SAV6XY X()
    {
        var sav = new SAV6XY { OT = "Kevin", TID16 = 51515, SID16 = 15151, Language = (int)LanguageID.French, ConsoleRegion = 2, Country = 77, Region = 2 };
        sav.Version = GameVersion.X;
        return sav;
    }

    private static SAV7USUM UltraSun() =>
        new() { OT = "Kevin", TID16 = 4242, SID16 = 1717, Language = (int)LanguageID.French, ConsoleRegion = 2, Country = 77, Region = 2 };

    /// <summary>Legal Pokémon of this species in this game, generated from a real encounter.</summary>
    private static PKM Legal(SaveFile sav, Species species, GameVersion version, ushort[]? moves = null)
    {
        var template = sav.BlankPKM;
        template.Species = (ushort)species;
        ParseSettings.InitFromSaveFileData(sav);
        foreach (var enc in EncounterMovesetGenerator.GenerateEncounters(template, sav, moves ?? [], version))
        {
            if (enc is not IEncounterConvertible conv)
                continue;
            var pk = conv.ConvertToPKM(sav);
            if (pk.Species == (ushort)species && !pk.IsEgg && new LegalityAnalysis(pk).Valid)
                return pk;
        }
        throw new InvalidOperationException($"No legal encounter found for {species}.");
    }

    private static ApplyResult WriteAndCheck(SmPlan plan, string output, int expected)
    {
        Assert.True(plan.CanApply, string.Join("\n", plan.Doc.Mons.SelectMany(m => m.Reasons.Select(r => $"{m.Id}: {r.Message} {string.Join(" / ", r.Details ?? [])}"))));
        Assert.Equal(expected, plan.ToTransfer.Count());
        var before = SHA256.HashData(File.ReadAllBytes(plan.Target.Summary.Path));
        var result = SunMoon.Apply(plan, output);
        Assert.True(result.Verified, string.Join("\n", result.VerificationErrors));
        Assert.Equal(expected, result.Written);
        Assert.Equal(before, SHA256.HashData(File.ReadAllBytes(plan.Target.Summary.Path)));
        return result;
    }

    [Theory]
    [InlineData(4)]
    [InlineData(5)]
    [InlineData(6)]
    [InlineData(7)]
    public void Emerald_reaches_every_later_generation(int to)
    {
        var src = Emerald();
        src.SetBoxSlotAtIndex(Fixtures.LegalMon(src), 0, 0);
        var source = Write(src, "Emerald.sav");
        SaveFile tgt = to switch
        {
            4 => Platinum(),
            5 => Fixtures.NewBlack(),
            6 => X(),
            _ => UltraSun(),
        };
        var target = Write(tgt, $"Target{to}.sav");

        var plan = Hop.Plan(source, target);
        var result = WriteAndCheck(plan, Path_($"out{to}.sav"), 1);

        var after = SaveLoader.LoadAny(result.OutputPath).Sav;
        var pk = after.GetBoxSlotAtIndex(0, 0);
        Assert.Equal((ushort)Species.Zigzagoon, pk.Species);
        Assert.Equal(to, pk.Format);
        if (to >= 6)
            Assert.Equal("Kevin", pk.HandlingTrainerName);
    }

    [Theory]
    [InlineData(4, 5)]
    [InlineData(4, 6)]
    [InlineData(4, 7)]
    [InlineData(5, 6)]
    [InlineData(5, 7)]
    [InlineData(5, 5)]
    [InlineData(4, 4)]
    [InlineData(7, 7)]
    public void Later_generations_follow_the_table(int from, int to)
    {
        SaveFile Make(int gen, string ot, ushort tid)
        {
            SaveFile sav = gen switch
            {
                4 => Platinum(),
                5 => Fixtures.NewBlack(),
                6 => X(),
                _ => UltraSun(),
            };
            sav.OT = ot;
            sav.TID16 = tid;
            return sav;
        }
        var src = Make(from, "Sacha", 2468);
        var (species, version) = from switch
        {
            4 => (Species.Bidoof, GameVersion.Pt),
            5 => (Species.Patrat, GameVersion.B),
            _ => (Species.Pikipek, GameVersion.US),
        };
        src.SetBoxSlotAtIndex(Legal(src, species, version), 0, 0);
        var plan = Hop.Plan(Write(src, $"From{from}.sav"), Write(Make(to, "Kevin", 1357), $"To{to}.sav"));
        var result = WriteAndCheck(plan, Path_("out.sav"), 1);
        Assert.Equal(to, SaveLoader.LoadAny(result.OutputPath).Sav.GetBoxSlotAtIndex(0, 0).Format);
    }

    [Fact]
    public void The_held_item_stays_behind_from_poke_transfer_on()
    {
        var src = Emerald();
        var mon = Fixtures.LegalMon(src);
        mon.HeldItem = 13; // Potion
        mon.RefreshChecksum();
        src.SetBoxSlotAtIndex(mon, 0, 0);
        var source = Write(src, "Emerald.sav");

        var toPlatinum = Hop.Plan(source, Write(Platinum(), "Pt.sav")).Doc.Mons.Single();
        Assert.True(toPlatinum.Item!.Kept); // Pal Park keeps it
        var toBlack = Hop.Plan(source, Write(Fixtures.NewBlack(), "B.sav")).Doc.Mons.Single();
        Assert.Equal(MonStatus.Ok, toBlack.Status);
        Assert.False(toBlack.Item!.Kept); // Poké Transfer does not
    }

    [Fact]
    public void Gen4_to_gen5_refuses_hm_moves()
    {
        var src = Platinum();
        var mon = Legal(src, Species.Bibarel, GameVersion.Pt);
        mon.Move4 = (ushort)Move.Surf; // HM03, which Bibarel learns
        mon.HealPP();
        mon.RefreshChecksum();
        src.SetBoxSlotAtIndex(mon, 0, 0);
        var plan = Hop.Plan(Write(src, "Pt.sav"), Write(Fixtures.NewBlack(), "B.sav"));
        var m = plan.Doc.Mons.Single();
        Assert.Equal(MonStatus.Refused, m.Status);
        Assert.Contains(m.Reasons, r => r.Code == ReasonCode.Hm);
    }

    [Fact]
    public void Gen6_goes_to_gen7_through_pokemon_bank()
    {
        var src = X();
        src.SetBoxSlotAtIndex(Legal(src, Species.Fletchling, GameVersion.X), 0, 0);
        var plan = Hop.Plan(Write(src, "X.sav"), Write(UltraSun(), "US.sav"));
        WriteAndCheck(plan, Path_("out.sav"), 1);
    }

    [Fact]
    public void A_trade_within_one_generation_works()
    {
        var a = Emerald();
        a.SetBoxSlotAtIndex(Fixtures.LegalMon(a), 0, 0);
        var b = Emerald();
        b.OT = "SACHA";
        b.TID16 = 777;
        var plan = Hop.Plan(Write(a, "A.sav"), Write(b, "B.sav"));
        WriteAndCheck(plan, Path_("out.sav"), 1);
    }

    [Fact]
    public void Routes_outside_the_table_are_refused()
    {
        var black = Write(Fixtures.NewBlack(), "B.sav");
        var platinum = Write(Platinum(), "Pt.sav");
        Assert.Throws<SaveLoadException>(() => Hop.Plan(black, platinum));
    }

    [Fact]
    public void Pal_park_needs_the_national_dex()
    {
        var src = Emerald();
        src.SetBoxSlotAtIndex(Fixtures.LegalMon(src), 0, 0);
        Assert.Throws<SaveLoadException>(() => Hop.Plan(Write(src, "E.sav"), Write(Platinum(nationalDex: false), "Pt.sav")));
    }

    [Fact]
    public void The_journal_stops_a_second_transfer()
    {
        var src = Emerald();
        src.SetBoxSlotAtIndex(Fixtures.LegalMon(src), 0, 0);
        var source = Write(src, "E.sav");
        var plan = Hop.Plan(source, Write(Fixtures.NewBlack(), "B.sav"));
        var result = WriteAndCheck(plan, Path_("out.sav"), 1);
        var journal = Path.Combine(_ws.Root, "journal.json");
        Journal.Append(journal, SunMoon.JournalEntries(plan, result));

        var again = Hop.Plan(source, result.OutputPath, Journal.Index(Journal.Load(journal)));
        Assert.Contains(again.Doc.Mons.Single().Reasons, r => r.Code == ReasonCode.AlreadyTransferred);
    }
}

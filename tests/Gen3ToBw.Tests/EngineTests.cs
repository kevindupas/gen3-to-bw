using Gen3ToBw.Core;
using PKHeX.Core;

namespace Gen3ToBw.Tests;

public class EngineTests : IDisposable
{
    private readonly Workspace _ws = new();
    public void Dispose() => _ws.Dispose();

    private SAV3E _e = Fixtures.NewEmerald();

    private string WriteEmerald(string name = "Pokemon Emerald.sav")
    {
        var path = Path.Combine(_ws.Gen3Dir, name);
        Fixtures.Save(_e, path);
        return path;
    }

    private SAV5BW WriteBlack(bool nationalDex = true, Action<SAV5BW>? fill = null)
    {
        var bw = Fixtures.NewBlack(nationalDex);
        fill?.Invoke(bw);
        Fixtures.Save(bw, _ws.BwPath);
        return bw;
    }

    [Fact]
    public void Emerald_save_is_recognised_with_trainer_and_pokemon()
    {
        _e.SetBoxSlotAtIndex(Fixtures.LegalMon(_e), 0, 0);
        var path = WriteEmerald();

        var save = SaveLoader.LoadGen3(path);

        Assert.Equal("E", save.Summary.Game);
        Assert.Equal("KEVIN", save.Summary.TrainerName);
        Assert.Equal(Fixtures.Tid, save.Summary.Tid);
        Assert.Equal(1, save.Summary.PokemonCount);
        Assert.True(save.Summary.ChecksumsValid);
    }

    [Fact]
    public void Legal_pokemon_is_converted_and_placed_in_box_2_box_1_stays_free()
    {
        var mon = Fixtures.LegalMon(_e);
        _e.SetBoxSlotAtIndex(mon, 2, 4);
        WriteEmerald();
        WriteBlack();

        var plan = Engine.Plan(_ws.Options());

        var r = Assert.Single(plan.Mons);
        Assert.Equal(MonStatus.Ok, r.Status);
        Assert.Equal("Pokemon Emerald:3:5", r.Id);
        Assert.Equal(new TargetSlot(2, 1), r.Target);
        Assert.True(plan.CanApply);
        Assert.Empty(plan.Warnings);
    }

    [Fact]
    public void Original_data_is_kept_after_conversion()
    {
        var mon = Fixtures.LegalMon(_e);
        var outcome = Conversion.Convert(mon);

        Assert.NotNull(outcome.Pk5);
        Assert.Empty(outcome.Reasons);
        Assert.Empty(Conversion.FindAnomalies(mon, outcome.Pk5!));
        Assert.Equal(Locations.Transfer4, outcome.Pk5!.MetLocation);
    }

    [Fact]
    public void Pokemon_with_an_HM_move_is_refused_before_conversion()
    {
        var mon = Fixtures.LegalMon(_e);
        mon.Move4 = (ushort)Move.Surf;
        mon.RefreshChecksum();
        _e.SetBoxSlotAtIndex(mon, 0, 0);
        WriteEmerald();
        WriteBlack();

        var r = Assert.Single(Engine.Plan(_ws.Options()).Mons);

        Assert.Equal(MonStatus.Refused, r.Status);
        Assert.Equal(ReasonCode.Hm, r.Reasons[0].Code);
        Assert.Equal(["Surf"], r.HmMoves);
    }

    [Fact]
    public void Pokemon_holding_mail_is_refused()
    {
        var mon = Fixtures.LegalMon(_e);
        mon.HeldItem = 121; // Orange Mail
        mon.RefreshChecksum();
        _e.SetBoxSlotAtIndex(mon, 0, 0);
        WriteEmerald();
        WriteBlack();

        var r = Assert.Single(Engine.Plan(_ws.Options()).Mons);

        Assert.Equal(MonStatus.Refused, r.Status);
        Assert.Contains(r.Reasons, x => x.Code == ReasonCode.Mail);
        Assert.Equal("Orange Mail", r.Info.HeldItem); // name read from the Gen 3 item list
    }

    [Fact]
    public void The_12_Gen3_mail_items_really_are_mail()
    {
        var names = PkhexSetup.Strings.GetItemStrings(EntityContext.Gen3, GameVersion.E);
        for (int id = TransferRules.FirstMail3; id <= TransferRules.LastMail3; id++)
            Assert.Contains("Mail", names[id], StringComparison.OrdinalIgnoreCase);
        Assert.DoesNotContain("Mail", names[TransferRules.FirstMail3 - 1], StringComparison.OrdinalIgnoreCase);
        Assert.DoesNotContain("Mail", names[TransferRules.LastMail3 + 1], StringComparison.OrdinalIgnoreCase);
    }

    [Theory]
    [InlineData(true, "Original Trainer’s name, “AMO”")]
    [InlineData(false, "nickname, “AMO”")]
    public void Filtered_name_is_refused_with_a_clear_explanation(bool trainer, string expected)
    {
        var mon = Fixtures.LegalMon(Fixtures.NewEmerald());
        if (trainer)
            mon.OriginalTrainerName = "AMO";
        else
        {
            mon.Nickname = "AMO";
            mon.IsNicknamed = true;
        }
        mon.RefreshChecksum();

        var reason = Assert.Single(Conversion.Convert(mon).Reasons);

        Assert.Equal(ReasonCode.FilteredName, reason.Code);
        Assert.Contains(expected, reason.Message);
    }

    [Fact]
    public void Egg_is_refused()
    {
        var mon = Fixtures.LegalMon(_e);
        mon.IsEgg = true;
        mon.RefreshChecksum();
        _e.SetBoxSlotAtIndex(mon, 0, 0);
        WriteEmerald();
        WriteBlack();

        var r = Assert.Single(Engine.Plan(_ws.Options()).Mons);

        Assert.Equal(MonStatus.Refused, r.Status);
        Assert.Equal(ReasonCode.Egg, r.Reasons[0].Code);
    }

    [Fact]
    public void Duplicate_between_two_saves_is_transferred_only_once()
    {
        var mon = Fixtures.LegalMon(_e);
        _e.SetBoxSlotAtIndex(mon, 0, 0);
        WriteEmerald("A.sav");
        WriteEmerald("B.sav");
        WriteBlack();

        var plan = Engine.Plan(_ws.Options());

        Assert.Equal(2, plan.Mons.Count);
        Assert.Equal(MonStatus.Ok, plan.Mons[0].Status);
        Assert.Equal(MonStatus.Duplicate, plan.Mons[1].Status);
        Assert.Equal("A:1:1", plan.Mons[1].DuplicateOf);
        Assert.Equal(1, plan.Needed);
    }

    [Fact]
    public void Pokemon_already_in_black_white_is_ignored()
    {
        var mon = Fixtures.LegalMon(_e);
        _e.SetBoxSlotAtIndex(mon, 0, 0);
        WriteEmerald();
        var pk5 = Conversion.Convert(mon).Pk5!;
        WriteBlack(fill: bw => bw.SetBoxSlotAtIndex(pk5, 5, 0));

        var r = Assert.Single(Engine.Plan(_ws.Options()).Mons);

        Assert.Equal(MonStatus.Duplicate, r.Status);
        Assert.Equal(ReasonCode.AlreadyInBw, r.Reasons[0].Code);
    }

    [Fact]
    public void Occupied_box_is_skipped_entirely_and_start_box_is_respected()
    {
        _e.SetBoxSlotAtIndex(Fixtures.LegalMon(_e, Species.Zigzagoon), 0, 0);
        _e.SetBoxSlotAtIndex(Fixtures.LegalMon(_e, Species.Wurmple), 0, 1);
        WriteEmerald();
        var filler = Conversion.Convert(Fixtures.LegalMon(_e, Species.Poochyena)).Pk5!;
        WriteBlack(fill: bw => bw.SetBoxSlotAtIndex(filler, 2, 0));

        var plan = Engine.Plan(_ws.Options(startBox: 3));

        // Box 3 already contains a Pokémon: never mix, go on to box 4.
        Assert.Equal(new TargetSlot(4, 1), plan.Mons[0].Target);
        Assert.Equal(new TargetSlot(4, 2), plan.Mons[1].Target);
        Assert.Equal([3], plan.Transporter.SkippedBoxes);
    }

    [Fact]
    public void Full_save_nothing_is_written()
    {
        _e.SetBoxSlotAtIndex(Fixtures.LegalMon(_e), 0, 0);
        WriteEmerald();
        var filler = Conversion.Convert(Fixtures.LegalMon(_e, Species.Poochyena)).Pk5!;
        WriteBlack(fill: bw =>
        {
            for (int b = 0; b < bw.BoxCount; b++)
                for (int s = 0; s < bw.BoxSlotCount; s++)
                    bw.SetBoxSlotAtIndex(filler, b, s);
        });

        var plan = Engine.Plan(_ws.Options());

        Assert.False(plan.CanApply);
        Assert.Equal(1, plan.Missing);
        Assert.Throws<InvalidOperationException>(() => Applier.Apply(plan, _ws.OutputPath));
        Assert.False(File.Exists(_ws.OutputPath));
    }

    [Fact]
    public void Locked_national_pokedex_is_reported()
    {
        _e.SetBoxSlotAtIndex(Fixtures.LegalMon(_e), 0, 0);
        WriteEmerald();
        WriteBlack(nationalDex: false);

        var plan = Engine.Plan(_ws.Options());

        Assert.False(plan.NationalDexUnlocked);
        Assert.Contains(plan.Warnings, w => w.Contains("National Pokédex"));
    }

    [Fact]
    public void Unrecognised_save_gives_a_clear_error()
    {
        var path = Path.Combine(_ws.Gen3Dir, "whatever.sav");
        File.WriteAllBytes(path, new byte[1234]);
        Assert.Throws<SaveLoadException>(() => SaveLoader.LoadGen3(path));
    }

    [Fact]
    public void Black_white_save_given_as_a_Gen3_save_is_refused()
    {
        WriteBlack();
        Assert.Throws<SaveLoadException>(() => SaveLoader.LoadGen3(_ws.BwPath));
    }

    [Fact]
    public void Only_processes_just_the_selection()
    {
        _e.SetBoxSlotAtIndex(Fixtures.LegalMon(_e, Species.Zigzagoon), 0, 0);
        _e.SetBoxSlotAtIndex(Fixtures.LegalMon(_e, Species.Wurmple), 0, 1);
        WriteEmerald("E.sav");
        WriteBlack();

        var plan = Engine.Plan(_ws.Options(only: new HashSet<string> { "E:1:2" }));

        Assert.Equal(MonStatus.NotSelected, plan.Mons[0].Status);
        Assert.Equal(MonStatus.Ok, plan.Mons[1].Status);
        Assert.Equal(1, plan.Needed);
    }

    [Fact]
    public void Invalid_extra_sector_gives_a_warning_but_the_save_is_accepted()
    {
        _e.SetBoxSlotAtIndex(Fixtures.LegalMon(_e), 0, 0);
        var path = WriteEmerald();
        var raw = File.ReadAllBytes(path);
        // As in a real save found online: data without a header in sector 0x1F000.
        for (int i = 0; i < 0x200; i++)
            raw[0x1F000 + i] = (byte)(i * 7 + 3);
        File.WriteAllBytes(path, raw);
        WriteBlack();

        var save = SaveLoader.LoadGen3(path);
        Assert.Single(save.Summary.Warnings);
        Assert.Contains("extra sector (Emerald’s recorded battle)", save.Summary.Warnings[0]);

        var plan = Engine.Plan(_ws.Options());
        Assert.Equal(MonStatus.Ok, Assert.Single(plan.Mons).Status);
        Assert.Contains(plan.Warnings, w => w.Contains("extra sector"));
    }

    [Fact]
    public void Invalid_main_sector_save_is_refused()
    {
        _e.SetBoxSlotAtIndex(Fixtures.LegalMon(_e), 0, 0);
        var path = WriteEmerald();
        var raw = File.ReadAllBytes(path);
        raw[0x0100] ^= 0xFF; // main sector, block 1
        raw[0xE100] ^= 0xFF; // main sector, block 2
        File.WriteAllBytes(path, raw);

        var ex = Assert.Throws<SaveLoadException>(() => SaveLoader.LoadGen3(path));
        Assert.Contains("main data", ex.Message);
    }
}

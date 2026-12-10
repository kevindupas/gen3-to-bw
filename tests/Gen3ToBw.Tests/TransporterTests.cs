using Gen3ToBw.Core;
using PKHeX.Core;

namespace Gen3ToBw.Tests;

/// <summary>Placement in batches of 30 for Poké Transporter, "Send N" boxes, transfer journal.</summary>
public class TransporterTests : IDisposable
{
    private readonly Workspace _ws = new();
    public void Dispose() => _ws.Dispose();

    private readonly SAV3E _e = Fixtures.NewEmerald();
    private PK5? _filler;

    /// <summary>n legal Pokémon in the Emerald save (boxes 1, 2…), Black/White save prepared by <paramref name="fill"/>.</summary>
    private void Setup(int n, Action<SAV5BW>? fill = null, int? unlocked = null)
    {
        var mon = Fixtures.LegalMon(_e);
        for (int i = 0; i < n; i++)
        {
            var pk = mon.Clone();
            pk.PID = (uint)(0x1000 + i * 0x101); // different PIDs: no duplicates
            pk.RefreshChecksum();
            _e.SetBoxSlotAtIndex(pk, i / 30, i % 30);
        }
        Fixtures.Save(_e, Path.Combine(_ws.Gen3Dir, "Pokemon Emerald.sav"));
        var bw = Fixtures.NewBlack();
        if (unlocked is { } u)
            bw.BoxesUnlocked = u;
        fill?.Invoke(bw);
        Fixtures.Save(bw, _ws.BwPath);
    }

    private PK5 Filler() => _filler ??= Conversion.Convert(Fixtures.LegalMon(_e, Species.Poochyena)).Pk5!;

    [Fact]
    public void Batches_of_30_full_boxes_without_gaps_from_box_2_on()
    {
        Setup(65);

        var plan = Engine.Plan(_ws.Options());
        var tp = plan.Transporter;

        Assert.Equal(3, tp.PassCount);
        Assert.Equal([2, 3, 4], tp.Passes.Select(p => p.Box));
        Assert.Equal(["Send 1", "Send 2", "Send 3"], tp.Passes.Select(p => p.BoxName));
        Assert.Equal([30, 30, 5], tp.Passes.Select(p => p.Mons.Count));
        // Order: save → box → slot, slots 1 to 30 without gaps.
        var targets = plan.Mons.Where(m => m.Status == MonStatus.Ok).Select(m => m.Target!).ToList();
        Assert.Equal(new TargetSlot(2, 1), targets[0]);
        Assert.Equal(new TargetSlot(2, 30), targets[29]);
        Assert.Equal(new TargetSlot(3, 1), targets[30]);
        Assert.Equal(new TargetSlot(4, 5), targets[64]);
    }

    [Fact]
    public void Locked_boxes_are_never_used()
    {
        Setup(65, unlocked: 3);

        var plan = Engine.Plan(_ws.Options());

        // Boxes 2 and 3 only: 60 slots for 65 Pokémon.
        Assert.False(plan.CanApply);
        Assert.Equal(5, plan.Missing);
        Assert.Equal(3, plan.Transporter.UnlockedBoxes);
        Assert.Contains(plan.Warnings, w => w.Contains("are unlocked"));
    }

    [Fact]
    public void Occupied_box_1_gives_a_warning()
    {
        Setup(1, fill: bw => bw.SetBoxSlotAtIndex(Filler(), 0, 4));

        var plan = Engine.Plan(_ws.Options());

        Assert.Equal(1, plan.Transporter.Box1Occupied);
        Assert.Contains(plan.Warnings, w => w.Contains("Box 1") && w.Contains("Poké Transporter"));
        Assert.Equal(new TargetSlot(2, 1), plan.Mons[0].Target);
    }

    [Fact]
    public void Occupied_box_1_is_moved_untouched_to_the_last_empty_box()
    {
        Setup(31, unlocked: 5, fill: bw =>
        {
            bw.SetBoxSlotAtIndex(Filler(), 0, 4);
            bw.SetBoxSlotAtIndex(Filler(), 0, 29);
            bw.SetBoxSlotAtIndex(Filler(), 4, 0); // box 5 occupied: the last empty one is 4
            bw.SetBoxName(0, "Team A");
        });
        var hash = Hashing.Sha256File(_ws.BwPath);
        var before = SaveLoader.LoadBw(_ws.BwPath).Sav;

        var plan = Engine.Plan(_ws.Options() with { FreeBox1 = true });
        var result = Applier.Apply(plan, _ws.OutputPath);

        Assert.Equal(4, plan.Transporter.Box1MovedTo);
        Assert.Equal([1, 2], plan.Transporter.Passes.Select(p => p.Box));
        Assert.Equal(90, plan.FreeSlots); // same capacity as without moving (boxes 2, 3, 4)
        Assert.DoesNotContain(plan.Warnings, w => w.Contains("Box 1"));
        Assert.True(result.Verified, string.Join("\n", result.VerificationErrors));
        Assert.Equal(hash, Hashing.Sha256File(_ws.BwPath));

        var after = SaveLoader.LoadBw(_ws.OutputPath).Sav;
        for (int s = 0; s < 30; s++)
        {
            Assert.Equal(before.GetBoxSlotAtIndex(0, s).Data.ToArray(), after.GetBoxSlotAtIndex(3, s).Data.ToArray());
            Assert.Equal((ushort)Species.Zigzagoon, after.GetBoxSlotAtIndex(0, s).Species);
        }
        Assert.Equal(before.GetBoxSlotAtIndex(4, 0).Data.ToArray(), after.GetBoxSlotAtIndex(4, 0).Data.ToArray());
        Assert.Equal("Send 1", ((IBoxDetailNameRead)after).GetBoxName(0));
        Assert.Equal("Team A", ((IBoxDetailNameRead)after).GetBoxName(3));
    }

    [Theory]
    [InlineData(false)]
    [InlineData(true)]
    public void Box_names_are_kept(bool freeBox1)
    {
        Setup(31, fill: bw =>
        {
            bw.SetBoxSlotAtIndex(Filler(), 0, 0);
            for (int b = 0; b < bw.BoxCount; b++)
                bw.SetBoxName(b, $"Dex {b + 1}");
        });

        var plan = Engine.Plan(_ws.Options() with { KeepBoxNames = true, FreeBox1 = freeBox1 });
        var result = Applier.Apply(plan, _ws.OutputPath);

        Assert.True(result.Verified, string.Join("\n", result.VerificationErrors));
        Assert.Equal(freeBox1 ? ["Dex 1", "Dex 2"] : ["Dex 2", "Dex 3"], plan.Transporter.Passes.Select(p => p.BoxName));
        var after = (IBoxDetailNameRead)SaveLoader.LoadBw(_ws.OutputPath).Sav;
        Assert.All(Enumerable.Range(0, 24), b => Assert.Equal($"Dex {b + 1}", after.GetBoxName(b)));
    }

    [Fact]
    public void Species_present_in_boxes_and_party()
    {
        var bw = Fixtures.NewBlack();
        bw.SetBoxSlotAtIndex(Filler(), 3, 0);
        bw.SetBoxSlotAtIndex(Filler(), 5, 0);
        bw.SetPartySlotAtIndex(Conversion.Convert(Fixtures.LegalMon(_e, Species.Taillow)).Pk5!, 0);

        Assert.Equal([(int)Species.Poochyena, (int)Species.Taillow], SaveLoader.GetSpecies(bw));
    }

    [Fact]
    public void Occupied_box_1_without_any_empty_box_nothing_moves()
    {
        Setup(1, unlocked: 2, fill: bw =>
        {
            bw.SetBoxSlotAtIndex(Filler(), 0, 0);
            bw.SetBoxSlotAtIndex(Filler(), 1, 0);
        });

        var plan = Engine.Plan(_ws.Options() with { FreeBox1 = true });

        Assert.False(plan.CanApply);
        Assert.Null(plan.Transporter.Box1MovedTo);
        Assert.Contains(plan.Warnings, w => w.Contains("Box 1 "));
    }

    [Fact]
    public void Empty_box_1_gets_the_first_batch()
    {
        Setup(1);

        var plan = Engine.Plan(_ws.Options() with { FreeBox1 = true });

        Assert.Null(plan.Transporter.Box1MovedTo);
        Assert.Equal(new TargetSlot(1, 1), plan.Mons[0].Target);
    }

    [Fact]
    public void Writing_renames_the_boxes_and_reads_them_back()
    {
        Setup(31);
        var plan = Engine.Plan(_ws.Options());

        var result = Applier.Apply(plan, _ws.OutputPath);

        Assert.True(result.Verified, string.Join("\n", result.VerificationErrors));
        var after = (IBoxDetailNameRead)SaveLoader.LoadBw(_ws.OutputPath).Sav;
        Assert.Equal("Send 1", after.GetBoxName(1));
        Assert.Equal("Send 2", after.GetBoxName(2));
        Assert.All(Enumerable.Range(1, 24), n => Assert.True(Transporter.BoxName(n).Length <= Transporter.MaxBoxNameLength));
    }

    [Fact]
    public void Transporter_plan_in_the_report()
    {
        Setup(2);
        var plan = Engine.Plan(_ws.Options());

        var doc = Report.Write(Report.FromPlan("plan", plan, null, null), _ws.OutDir);
        var json = File.ReadAllText(Path.Combine(_ws.OutDir, "report.json"));
        var md = File.ReadAllText(Path.Combine(_ws.OutDir, "report.md"));

        Assert.Equal(1, doc.TransporterPlan!.PassCount);
        Assert.Contains("\"transporterPlan\"", json);
        Assert.Contains("Poké Transporter plan", md);
        Assert.Contains("Trip 1/1: box 2 “Send 1”", md);
    }

    [Fact]
    public void Journal_already_transferred_pokemon_are_ignored()
    {
        Setup(2);
        var plan = Engine.Plan(_ws.Options());
        var result = Applier.Apply(plan, _ws.OutputPath);
        var journal = Path.Combine(_ws.Root, "journal.json");
        Journal.Append(journal, Journal.FromApply(plan, result));

        var again = Engine.Plan(_ws.Options() with { AlreadyTransferred = Journal.Index(Journal.Load(journal)) });

        Assert.All(again.Mons, m =>
        {
            Assert.Equal(MonStatus.Duplicate, m.Status);
            Assert.Equal(ReasonCode.AlreadyTransferred, m.Reasons[0].Code);
        });
        Assert.Equal(0, again.Transporter.PassCount);
    }
}

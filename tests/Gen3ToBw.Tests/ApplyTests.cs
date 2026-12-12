using Gen3ToBw.Core;
using PKHeX.Core;

namespace Gen3ToBw.Tests;

public class ApplyTests : IDisposable
{
    private readonly Workspace _ws = new();
    public void Dispose() => _ws.Dispose();

    /// <summary>Emerald with 3 Pokémon (one with an HM move) + Black with an existing Pokémon in box 1.</summary>
    private (PK5 Existing, string Gen3Path) Setup()
    {
        var e = Fixtures.NewEmerald();
        e.SetBoxSlotAtIndex(Fixtures.LegalMon(e, Species.Zigzagoon), 0, 0);
        e.SetBoxSlotAtIndex(Fixtures.LegalMon(e, Species.Wurmple), 0, 1);
        var hm = Fixtures.LegalMon(e, Species.Poochyena);
        hm.Move4 = (ushort)Move.Strength;
        hm.RefreshChecksum();
        e.SetBoxSlotAtIndex(hm, 1, 0);
        var gen3 = Path.Combine(_ws.Gen3Dir, "Emerald.sav");
        Fixtures.Save(e, gen3);

        var existing = Conversion.Convert(Fixtures.LegalMon(e, Species.Taillow)).Pk5!;
        var bw = Fixtures.NewBlack();
        bw.SetBoxSlotAtIndex(existing, 0, 0);
        Fixtures.Save(bw, _ws.BwPath);
        return (existing, gen3);
    }

    [Fact]
    public void Round_trip_pokemon_are_present_and_legal_and_existing_ones_untouched()
    {
        var (existing, gen3) = Setup();
        var hashGen3 = Hashing.Sha256File(gen3);
        var hashBw = Hashing.Sha256File(_ws.BwPath);

        var plan = Engine.Plan(_ws.Options());
        var result = Applier.Apply(plan, _ws.OutputPath);

        Assert.True(result.Verified, string.Join("\n", result.VerificationErrors));
        Assert.Equal(2, result.Written);

        // Original saves untouched (SHA-256).
        Assert.Equal(hashGen3, Hashing.Sha256File(gen3));
        Assert.Equal(hashBw, Hashing.Sha256File(_ws.BwPath));

        // Independent reload.
        var after = SaveLoader.LoadBw(_ws.OutputPath).Sav;
        Assert.Equal(existing.Data.ToArray(), after.GetBoxSlotAtIndex(0, 0).Data.ToArray());
        // Box 1 left to Poké Transporter: batch 1 in box 2, renamed "Send 1".
        var a = after.GetBoxSlotAtIndex(1, 0);
        var b = after.GetBoxSlotAtIndex(1, 1);
        Assert.Equal((ushort)Species.Zigzagoon, a.Species);
        Assert.Equal((ushort)Species.Wurmple, b.Species);
        Assert.True(new LegalityAnalysis(a).Valid);
        Assert.True(new LegalityAnalysis(b).Valid);
        Assert.Equal(0, after.GetBoxSlotAtIndex(1, 2).Species); // the Pokémon with an HM move was not transferred
        Assert.Equal("Send 1", ((IBoxDetailNameRead)after).GetBoxName(1));
        Assert.Equal(((IBoxDetailNameRead)SaveLoader.LoadBw(_ws.BwPath).Sav).GetBoxName(2), ((IBoxDetailNameRead)after).GetBoxName(2));
    }

    [Fact]
    public void Pokedex_is_updated_seen_and_caught()
    {
        Setup();
        var plan = Engine.Plan(_ws.Options());
        Applier.Apply(plan, _ws.OutputPath);

        var after = SaveLoader.LoadBw(_ws.OutputPath).Sav;
        Assert.True(after.GetCaught((ushort)Species.Zigzagoon));
        Assert.True(after.GetSeen((ushort)Species.Zigzagoon));
        Assert.True(after.GetCaught((ushort)Species.Wurmple));
        Assert.False(after.GetCaught((ushort)Species.Poochyena)); // refused (HM)
    }

    [Fact]
    public void Outside_boxes_and_pokedex_nothing_changes()
    {
        Setup();
        var before = File.ReadAllBytes(_ws.BwPath);
        var plan = Engine.Plan(_ws.Options());
        Applier.Apply(plan, _ws.OutputPath);
        var after = File.ReadAllBytes(_ws.OutputPath);

        Assert.Equal(before.Length, after.Length);

        // Blocks allowed to change: boxes 1 to 24, Pokédex (55) and checksum table (69).
        // Plus the names of the "Send N" boxes (block 0), see below.
        var blocks = ((SAV5BW)SaveLoader.LoadBw(_ws.BwPath).Sav).Blocks.BlockInfo;
        var allowed = new List<(int Start, int End)>();
        foreach (var id in Enumerable.Range(1, 24).Append(55).Append(69))
        {
            int start = blocks[id].Offset;
            int end = id + 1 < blocks.Count ? blocks[id + 1].Offset : start + blocks[id].Length + 0x10;
            allowed.Add((start, end));
        }
        // Block 0 (BoxLayout5): only the name (0x14 bytes, at 4 + 0x28 × box) of the renamed batch boxes,
        // plus the block footer (checksum).
        foreach (var pass in plan.Transporter.Passes)
        {
            int nameStart = blocks[0].Offset + 4 + 0x28 * (pass.Box - 1);
            allowed.Add((nameStart, nameStart + 0x14));
        }
        allowed.Add((blocks[0].Offset + blocks[0].Length - 0x10, blocks[1].Offset));

        var unexpected = new List<string>();
        for (int i = 0; i < before.Length; i++)
        {
            if (before[i] == after[i] || allowed.Any(r => i >= r.Start && i < r.End))
                continue;
            unexpected.Add($"0x{i:X5}");
            if (unexpected.Count > 20)
                break;
        }
        Assert.True(unexpected.Count == 0, "Bytes modified outside boxes/Pokédex: " + string.Join(", ", unexpected));
    }

    [Fact]
    public void Refuses_to_write_over_an_input_file()
    {
        Setup();
        var hash = Hashing.Sha256File(_ws.BwPath);
        var plan = Engine.Plan(_ws.Options());

        Assert.Throws<InvalidOperationException>(() => Applier.Apply(plan, _ws.BwPath));
        Assert.Equal(hash, Hashing.Sha256File(_ws.BwPath));
    }

    [Fact]
    public void Backup_copy_is_identical_to_the_inputs()
    {
        var (_, gen3) = Setup();
        var dir = Backup.CopyInputs(_ws.BackupsDir, [gen3, _ws.BwPath]);

        Assert.Equal(Hashing.Sha256File(gen3), Hashing.Sha256File(Path.Combine(dir, Path.GetFileName(gen3))));
        Assert.Equal(Hashing.Sha256File(_ws.BwPath), Hashing.Sha256File(Path.Combine(dir, "bw.sav")));
    }

    [Fact]
    public void Backups_started_in_the_same_second_each_get_their_own_folder()
    {
        var (_, gen3) = Setup();
        var now = new DateTime(2026, 12, 12, 10, 0, 0);
        var dirs = Enumerable.Range(0, 8).AsParallel()
            .Select(_ => Backup.CopyInputs(_ws.BackupsDir, [gen3, _ws.BwPath], now))
            .ToList();

        Assert.Equal(8, dirs.Distinct().Count());
        foreach (var dir in dirs)
        {
            Assert.StartsWith("20261212-100000", Path.GetFileName(dir));
            Assert.Equal(Hashing.Sha256File(gen3), Hashing.Sha256File(Path.Combine(dir, Path.GetFileName(gen3))));
        }
        Assert.Empty(Directory.GetDirectories(_ws.BackupsDir, ".*"));
    }
}

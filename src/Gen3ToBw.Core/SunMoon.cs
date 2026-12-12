using PKHeX.Core;

namespace Gen3ToBw.Core;

public sealed record SmSummary(int Total, int Ok, int Refused, int FreeSlots, int Missing);

/// <summary>Stable document of the <c>info</c> mode (stdout with --json): one save, read without changing anything.</summary>
public sealed record SaveInfoDocument
{
    public int SchemaVersion { get; init; } = ReportDocument.CurrentSchemaVersion;
    public string Mode { get; init; } = "info";
    public required SaveSummary Save { get; init; }
}

/// <summary>Stable document of the <c>sm</c> mode (stdout with --json).</summary>
public sealed record SmReportDocument
{
    public int SchemaVersion { get; init; } = ReportDocument.CurrentSchemaVersion;
    /// <summary><c>sm</c> (simulation, nothing written) or <c>sm-apply</c> (the target save was written).</summary>
    public required string Mode { get; init; }
    public required DateTime GeneratedAt { get; init; }
    /// <summary>The save the Pokémon leave (<c>kind</c> gen1 … gen7), never modified.</summary>
    public required SaveSummary Save { get; init; }
    /// <summary>The save they go into (<c>kind</c> gen3 … gen7), never modified: the result is a new file.</summary>
    public required SaveSummary Target { get; init; }
    public required string TransferGame { get; init; }
    public required string TransferGameName { get; init; }
    public required string TransferLanguage { get; init; }
    /// <summary>Every Pokémon of the source save; those that go have a <c>target</c>.</summary>
    public required IReadOnlyList<VcMon> Mons { get; init; }
    public required SmSummary Summary { get; init; }
    public ApplyResult? Apply { get; init; }
    public required IReadOnlyList<string> Warnings { get; init; }
    public string? BackupDir { get; init; }
}

/// <summary>Result of <see cref="SunMoon.Plan"/> or <see cref="Hop.Plan"/>: the document, and what <see cref="SunMoon.Apply"/> needs.</summary>
public sealed record SmPlan(SmReportDocument Doc, LoadedSave Source, LoadedSave Target, IReadOnlyDictionary<string, PKM> Converted)
{
    public bool CanApply => Doc.Summary.Missing == 0 && Doc.Summary.Ok > 0;
    public IEnumerable<VcMon> ToTransfer => Doc.Mons.Where(m => m.Target is not null);
}

/// <summary>
/// Gen 1/2 → Sun/Moon/Ultra Sun/Ultra Moon, straight into the Gen 7 save: each Pokémon is made exactly as
/// Poké Transporter makes it, then withdrawn from Pokémon Bank by the trainer of the Gen 7 save. Same rules as
/// Poké Transporter (no Egg, no held item, legal under the Virtual Console rules), but every box goes at once.
/// The Pokémon stay in the Game Boy save: the journal keeps them from being sent twice.
/// </summary>
public static class SunMoon
{
    public static SmPlan Plan(string gbPath, string targetPath, IReadOnlyDictionary<(uint, ushort, ushort), JournalEntry>? journal = null)
    {
        PkhexSetup.ApplyStrict();
        var gb = SaveLoader.LoadGb(gbPath);
        var target = SaveLoader.LoadGen7(targetPath);
        var sav = gb.Sav;
        var receiver = (SAV7)target.Sav;
        var version = VirtualConsole.TransferVersion(sav);
        int language = VirtualConsole.TransferLanguage(sav);

        // Free slots of the Gen 7 save, in order: box 1 slot 1, box 1 slot 2…
        var free = new Queue<TargetSlot>();
        for (int b = 0; b < receiver.BoxCount; b++)
            for (int s = 0; s < receiver.BoxSlotCount; s++)
                if (receiver.GetBoxSlotAtIndex(b, s).Species == 0 && !receiver.IsBoxSlotOverwriteProtected(b, s))
                    free.Enqueue(new TargetSlot(b + 1, s + 1));
        int freeSlots = free.Count;

        var mons = new List<VcMon>();
        var converted = new Dictionary<string, PKM>();
        string saveId = gb.Summary.Id;
        void Add(PKM pk, SlotRef source)
        {
            var m = VirtualConsole.CheckMon(pk, source, sav, version, language, receiver, out var pk7);
            m = m with { InBox1 = false };
            if (journal is not null && journal.TryGetValue(Key(pk), out var done))
                m = m with
                {
                    Status = MonStatus.Refused,
                    Reasons = [.. m.Reasons, new Reason(ReasonCode.AlreadyTransferred, Texts.T("reason.alreadyTransferred", Texts.Date(done.TransferredAt)))],
                };
            if (m.Status == MonStatus.Ok && pk7 is not null && free.TryDequeue(out var slot))
            {
                m = m with { Target = slot };
                converted[m.Id] = pk7;
            }
            mons.Add(m);
        }
        for (int s = 0; s < sav.PartyCount; s++)
            Add(sav.GetPartySlotAtIndex(s), new SlotRef(saveId, SlotRef.Party, null, s + 1));
        for (int b = 0; b < sav.BoxCount; b++)
            for (int s = 0; s < sav.BoxSlotCount; s++)
            {
                var pk = sav.GetBoxSlotAtIndex(b, s);
                if (pk.Species != 0)
                    Add(pk, new SlotRef(saveId, SlotRef.InBox, b + 1, s + 1));
            }

        int ok = mons.Count(m => m.Status == MonStatus.Ok);
        int missing = Math.Max(0, ok - freeSlots);
        var warnings = gb.Summary.Warnings.Concat(target.Summary.Warnings).ToList();
        if (missing > 0)
            warnings.Add(Texts.N("warning.notEnoughRoom", missing));

        var doc = new SmReportDocument
        {
            Mode = "sm",
            GeneratedAt = DateTime.Now,
            Save = gb.Summary with
            {
                Language = Languages.Name(language),
                LanguageDetected = sav is SAV1 { Japanese: true } or SAV2 { Japanese: true } || VirtualConsole.DetectLanguage(sav) is not null,
            },
            Target = target.Summary,
            TransferGame = version.ToString(),
            TransferGameName = GameNames.Get(version),
            TransferLanguage = VirtualConsole.LanguageCode(language),
            Mons = mons,
            Summary = new SmSummary(mons.Count, ok, mons.Count - ok, freeSlots, missing),
            Warnings = warnings,
        };
        return new SmPlan(doc, gb, target, converted);
    }

    /// <summary>
    /// Writes a new target save (any generation, see <see cref="Hop"/>) (<paramref name="outputPath"/>): the loaded one plus the Pokémon, each in an
    /// empty slot. Then reloads it and checks every slot. The input saves are never modified.
    /// </summary>
    public static ApplyResult Apply(SmPlan plan, string outputPath)
    {
        if (!plan.CanApply)
            throw new InvalidOperationException(Texts.N("error.notEnoughRoom", plan.Doc.Summary.Missing));
        var full = Path.GetFullPath(outputPath);
        if (new[] { plan.Source.Summary.Path, plan.Target.Summary.Path }.Any(p => string.Equals(Path.GetFullPath(p), full, StringComparison.Ordinal)))
            throw new InvalidOperationException(Texts.T("error.outputIsInput", full));

        var sav = plan.Target.Sav.Clone();
        int written = 0;
        foreach (var mon in plan.ToTransfer)
        {
            var t = mon.Target!;
            int box = t.Box - 1, slot = t.Slot - 1;
            if (sav.GetBoxSlotAtIndex(box, slot).Species != 0 || sav.IsBoxSlotOverwriteProtected(box, slot))
                throw new InvalidOperationException(Texts.T("error.targetNotFree", t));
            sav.SetBoxSlotAtIndex(plan.Converted[mon.Id].Clone(), box, slot, Applier.WriteSettings);
            written++;
        }

        var bytes = sav.Write().ToArray();
        Directory.CreateDirectory(Path.GetDirectoryName(full)!);
        var tmp = full + ".tmp";
        File.WriteAllBytes(tmp, bytes);
        File.Move(tmp, full, overwrite: true);
        return new ApplyResult(full, Hashing.Sha256(bytes), written, Verify(plan, full));
    }

    /// <summary>The written save reloads, each Pokémon is at its slot and legal, nothing else moved.</summary>
    private static List<string> Verify(SmPlan plan, string path)
    {
        var errors = new List<string>();
        LoadedSave after;
        try
        {
            after = SaveLoader.LoadAny(path);
        }
        catch (SaveLoadException e)
        {
            errors.Add(Texts.T("verify.cannotReload", e.Message));
            return errors;
        }
        var before = plan.Target.Sav;
        var sav = after.Sav;
        if (sav.GetType() != before.GetType())
            errors.Add(Texts.T("verify.typeChanged", before.GetType().Name, sav.GetType().Name));

        ParseSettings.InitFromSaveFileData(sav);
        RecentTrainerCache.SetRecentTrainer(sav);
        var targets = plan.ToTransfer.ToDictionary(m => (m.Target!.Box - 1, m.Target.Slot - 1));
        for (int b = 0; b < before.BoxCount; b++)
        {
            for (int s = 0; s < before.BoxSlotCount; s++)
            {
                var now = sav.GetBoxSlotAtIndex(b, s);
                if (targets.TryGetValue((b, s), out var mon))
                {
                    var expected = plan.Converted[mon.Id];
                    if (now.Species != expected.Species || now.PID != expected.PID || now.EncryptionConstant != expected.EncryptionConstant)
                        errors.Add(Texts.T("verify.missing", new TargetSlot(b + 1, s + 1), mon.Id));
                    else if (!new LegalityAnalysis(now).Valid)
                        errors.Add(Texts.T("verify.notLegal", new TargetSlot(b + 1, s + 1), mon.Id));
                }
                else if (!before.GetBoxSlotAtIndex(b, s).Data.SequenceEqual(now.Data))
                {
                    errors.Add(Texts.T("verify.existingModified", new TargetSlot(b + 1, s + 1)));
                }
            }
        }
        if (before.PartyCount != sav.PartyCount)
            errors.Add(Texts.T("verify.partyChanged"));
        return errors;
    }

    /// <summary>
    /// Journal key of a Game Boy Pokémon: it has no PID, so its DVs, its trainer ID and a hash of the
    /// trainer name stand for it (they never change, even when it evolves or levels up).
    /// </summary>
    public static (uint, ushort, ushort) Key(PKM pk)
    {
        uint dv = pk is GBPKM g ? (uint)g.DV16 : 0;
        ushort name = 0;
        foreach (var c in pk.OriginalTrainerName)
            name = (ushort)(name * 31 + c);
        return Journal.Key(0x6B000000u | dv, pk.TID16, name);
    }

    public static IEnumerable<JournalEntry> JournalEntries(SmPlan plan, ApplyResult result)
    {
        var now = DateTime.Now;
        var sav = plan.Source.Sav;
        foreach (var m in plan.ToTransfer)
        {
            var pk = m.Source.Box is { } b ? sav.GetBoxSlotAtIndex(b - 1, m.Source.Slot - 1) : sav.GetPartySlotAtIndex(m.Source.Slot - 1);
            var (pid, tid, sid) = pk is GBPKM ? Key(pk) : Journal.Key(pk.PID, pk.TID16, pk.SID16);
            yield return new JournalEntry(pid, tid, sid, m.Info.Species, m.Info.SpeciesName, m.Id, now, result.OutputPath, result.Sha256);
        }
    }
}

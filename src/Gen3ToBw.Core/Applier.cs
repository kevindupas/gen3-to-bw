using PKHeX.Core;

namespace Gen3ToBw.Core;

public sealed record ApplyResult(string OutputPath, string Sha256, int Written, IReadOnlyList<string> VerificationErrors)
{
    public bool Verified => VerificationErrors.Count == 0;
}

public static class Applier
{
    /// <summary>
    /// Only settings active when writing: Pokédex update (seen + caught, like the real route)
    /// and Pokémon checksum. No adaptation to the trainer, no healing, no records.
    /// Besides the Pokémon and the Pokédex, only the names of the batch boxes change ("Send 1"…).
    /// On request, the content of box 1 is swapped as is with an empty box.
    /// </summary>
    public static readonly EntityImportSettings WriteSettings =
        EntityImportSettings.FromFlags(EntityImportFlags.Dex | EntityImportFlags.Checksum);

    public static ApplyResult Apply(PlanResult plan, string outputPath)
    {
        if (!plan.CanApply)
            throw new InvalidOperationException(Texts.N("error.notEnoughRoom", plan.Missing));

        var full = Path.GetFullPath(outputPath);
        var inputs = plan.Gen3Saves.Select(s => s.Path).Append(plan.BwSave.Path);
        if (inputs.Any(p => PathsEqual(p, full)))
            throw new InvalidOperationException(Texts.T("error.outputIsInput", full));

        // Working copy: the loaded save is never modified.
        var sav = plan.Bw.Sav.Clone();
        if (plan.Transporter.Box1MovedTo is { } movedTo)
            SwapBox1(sav, movedTo - 1, plan.Transporter.KeepBoxNames);
        int written = 0;
        foreach (var mon in plan.ToTransfer)
        {
            var t = mon.Target ?? throw new InvalidOperationException(Texts.T("error.noTarget", mon.Id));
            int box = t.Box - 1, slot = t.Slot - 1;
            if (sav.GetBoxSlotAtIndex(box, slot).Species != 0 || sav.IsBoxSlotOverwriteProtected(box, slot))
                throw new InvalidOperationException(Texts.T("error.targetNotFree", t));
            sav.SetBoxSlotAtIndex(plan.Converted[mon.Id].Clone(), box, slot, WriteSettings);
            written++;
        }

        // Batch boxes renamed "Send 1", "Send 2"… for the Poké Transporter trips.
        if (!plan.Transporter.KeepBoxNames && sav is IBoxDetailName names)
        {
            foreach (var pass in plan.Transporter.Passes)
            {
                if (pass.BoxName.Length > Transporter.MaxBoxNameLength)
                    throw new InvalidOperationException(Texts.T("error.boxNameTooLong", pass.BoxName));
                names.SetBoxName(pass.Box - 1, pass.BoxName);
            }
        }

        var bytes = sav.Write().ToArray();
        Directory.CreateDirectory(Path.GetDirectoryName(full)!);
        var tmp = full + ".tmp";
        File.WriteAllBytes(tmp, bytes);
        File.Move(tmp, full, overwrite: true);

        var errors = Verifier.Verify(plan, full);
        return new ApplyResult(full, Hashing.Sha256(bytes), written, errors);
    }

    /// <summary>
    /// Swaps box 1 with an empty box, slot by slot, without modifying the Pokémon.
    /// The name of box 1 follows its content, unless no box may be renamed.
    /// </summary>
    private static void SwapBox1(SaveFile sav, int dest, bool keepNames)
    {
        for (int s = 0; s < sav.BoxSlotCount; s++)
        {
            var empty = sav.GetBoxSlotAtIndex(dest, s);
            if (empty.Species != 0 || sav.IsBoxSlotOverwriteProtected(dest, s) || sav.IsBoxSlotOverwriteProtected(0, s))
                throw new InvalidOperationException(Texts.T("error.box1DestinationNotFree", new TargetSlot(dest + 1, s + 1)));
            var mon = sav.GetBoxSlotAtIndex(0, s);
            sav.SetBoxSlotAtIndex(mon, dest, s, EntityImportSettings.None);
            sav.SetBoxSlotAtIndex(empty, 0, s, EntityImportSettings.None);
        }
        if (!keepNames && sav is IBoxDetailName names)
            names.SetBoxName(dest, names.GetBoxName(0));
    }

    private static bool PathsEqual(string a, string b)
        => string.Equals(Path.GetFullPath(a), Path.GetFullPath(b), StringComparison.OrdinalIgnoreCase);
}

/// <summary>Round-trip check of the written save.</summary>
public static class Verifier
{
    public static List<string> Verify(PlanResult plan, string outputPath)
    {
        var errors = new List<string>();
        LoadedSave after;
        try
        {
            after = SaveLoader.LoadBw(outputPath);
        }
        catch (SaveLoadException e)
        {
            errors.Add(Texts.T("verify.cannotReload", e.Message));
            return errors;
        }

        var before = plan.Bw.Sav;
        var sav = after.Sav;
        if (sav.GetType() != before.GetType())
            errors.Add(Texts.T("verify.typeChanged", before.GetType().Name, sav.GetType().Name));

        var targets = plan.ToTransfer.ToDictionary(m => (m.Target!.Box - 1, m.Target.Slot - 1));
        // Box 1 swapped with an empty box: each Pokémon is expected, identical, at its new place.
        int? moved = plan.Transporter.Box1MovedTo - 1;
        int Origin(int b) => moved is not { } d ? b : b == 0 ? d : b == d ? 0 : b;
        for (int b = 0; b < before.BoxCount; b++)
        {
            for (int s = 0; s < before.BoxSlotCount; s++)
            {
                var old = before.GetBoxSlotAtIndex(Origin(b), s);
                var now = sav.GetBoxSlotAtIndex(b, s);
                if (targets.TryGetValue((b, s), out var mon))
                {
                    var expected = plan.Converted[mon.Id];
                    if (now.Species != expected.Species || now.PID != expected.PID || now.TID16 != expected.TID16 || now.SID16 != expected.SID16)
                        errors.Add(Texts.T("verify.missing", new TargetSlot(b + 1, s + 1), mon.Id));
                    else if (!new LegalityAnalysis(now).Valid)
                        errors.Add(Texts.T("verify.notLegal", new TargetSlot(b + 1, s + 1), mon.Id));
                }
                else if (!old.Data.SequenceEqual(now.Data))
                {
                    errors.Add(Texts.T("verify.existingModified", new TargetSlot(b + 1, s + 1)));
                }
            }
        }

        // Box names (all unchanged with KeepBoxNames): the planned name for batch boxes, the name of box 1 for the box that received its content, unchanged elsewhere.
        if (before is IBoxDetailNameRead nb && sav is IBoxDetailNameRead na)
        {
            bool keep = plan.Transporter.KeepBoxNames;
            var renamed = keep ? [] : plan.Transporter.Passes.ToDictionary(p => p.Box - 1, p => p.BoxName);
            for (int b = 0; b < before.BoxCount; b++)
            {
                var expected = renamed.TryGetValue(b, out var n) ? n : nb.GetBoxName(!keep && b == moved ? 0 : b);
                if (na.GetBoxName(b) != expected)
                    errors.Add(Texts.T("verify.boxName", b + 1, na.GetBoxName(b), expected));
            }
        }
        if (sav.BoxesUnlocked != before.BoxesUnlocked)
            errors.Add(Texts.T("verify.unlockedChanged"));

        var partyBefore = before.PartyData;
        var partyAfter = sav.PartyData;
        if (partyBefore.Count != partyAfter.Count)
            errors.Add(Texts.T("verify.partyChanged"));
        else
            for (int i = 0; i < partyBefore.Count; i++)
                if (!partyBefore[i].Data.SequenceEqual(partyAfter[i].Data))
                    errors.Add(Texts.T("verify.partySlotModified", i + 1));

        return errors;
    }
}

public static class Hashing
{
    public static string Sha256(ReadOnlySpan<byte> data)
        => Convert.ToHexString(System.Security.Cryptography.SHA256.HashData(data)).ToLowerInvariant();

    public static string Sha256File(string path) => Sha256(File.ReadAllBytes(path));
}

public static class Backup
{
    /// <summary>
    /// Copies all input saves to <c>backupRoot/&lt;timestamp&gt;/</c>. Returns the folder.
    /// The copies are made in a private folder first, then moved to their final name: two runs
    /// started in the same second (the app runs several at once) each get their own folder.
    /// </summary>
    public static string CopyInputs(string backupRoot, IEnumerable<string> inputs, DateTime? now = null)
    {
        var stamp = (now ?? DateTime.Now).ToString("yyyyMMdd-HHmmss");
        Directory.CreateDirectory(backupRoot);
        var work = Path.Combine(backupRoot, $".{stamp}-{Guid.NewGuid():N}");
        Directory.CreateDirectory(work);
        foreach (var path in inputs.Distinct())
        {
            var dest = Path.Combine(work, Path.GetFileName(path));
            if (File.Exists(dest))
                dest = Path.Combine(work, $"{Path.GetFileNameWithoutExtension(path)}-{Guid.NewGuid():N}{Path.GetExtension(path)}");
            File.Copy(path, dest);
            if (Hashing.Sha256File(path) != Hashing.Sha256File(dest))
                throw new IOException(Texts.T("error.badBackup", path));
        }

        // Moving a folder fails if the name is taken: the first free name wins.
        for (int n = 0; ; n++)
        {
            var dir = Path.Combine(backupRoot, n == 0 ? stamp : $"{stamp}-{n}");
            if (Directory.Exists(dir)) continue;
            try
            {
                Directory.Move(work, dir);
                return dir;
            }
            catch (IOException) when (Directory.Exists(dir) && n < 1000)
            {
                // Taken by another run in the meantime: next name.
            }
        }
    }
}

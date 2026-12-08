using PKHeX.Core;

namespace Gen3ToBw.Core;

public sealed record ApplyResult(string OutputPath, string Sha256, int Written, IReadOnlyList<string> VerificationErrors)
{
    public bool Verified => VerificationErrors.Count == 0;
}

public static class Applier
{
    /// <summary>
    /// Seuls réglages actifs à l'écriture : mise à jour du Pokédex (vu + capturé, comme la vraie voie)
    /// et checksum du Pokémon. Pas d'adaptation au dresseur, pas de soins, pas de records.
    /// En plus des Pokémon et du Pokédex, seuls les noms des boîtes de fournée changent (« Envoi 1 »…).
    /// </summary>
    public static readonly EntityImportSettings WriteSettings =
        EntityImportSettings.FromFlags(EntityImportFlags.Dex | EntityImportFlags.Checksum);

    public static ApplyResult Apply(PlanResult plan, string outputPath)
    {
        if (!plan.CanApply)
            throw new InvalidOperationException($"Pas assez de place dans Noir/Blanc : il manque {plan.Missing} emplacement(s). Rien n'a été écrit.");

        var full = Path.GetFullPath(outputPath);
        var inputs = plan.Gen3Saves.Select(s => s.Path).Append(plan.BwSave.Path);
        if (inputs.Any(p => PathsEqual(p, full)))
            throw new InvalidOperationException($"{full} est un fichier d'entrée : refus de l'écraser.");

        // Copie de travail : la save chargée n'est jamais modifiée.
        var sav = plan.Bw.Sav.Clone();
        int written = 0;
        foreach (var mon in plan.ToTransfer)
        {
            var t = mon.Target ?? throw new InvalidOperationException($"{mon.Id} : aucun emplacement cible.");
            int box = t.Box - 1, slot = t.Slot - 1;
            if (sav.GetBoxSlotAtIndex(box, slot).Species != 0 || sav.IsBoxSlotOverwriteProtected(box, slot))
                throw new InvalidOperationException($"{t} n'est pas libre : refus d'écraser un Pokémon. Rien n'a été écrit.");
            sav.SetBoxSlotAtIndex(plan.Converted[mon.Id].Clone(), box, slot, WriteSettings);
            written++;
        }

        // Boîtes de fournée renommées « Envoi 1 », « Envoi 2 »… pour les passages de Poké Transporter.
        if (sav is IBoxDetailName names)
        {
            foreach (var pass in plan.Transporter.Passes)
            {
                if (pass.BoxName.Length > Transporter.MaxBoxNameLength)
                    throw new InvalidOperationException($"Nom de boîte trop long : {pass.BoxName}.");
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

    private static bool PathsEqual(string a, string b)
        => string.Equals(Path.GetFullPath(a), Path.GetFullPath(b), StringComparison.OrdinalIgnoreCase);
}

/// <summary>Vérification aller-retour de la save écrite.</summary>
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
            errors.Add($"La save écrite ne se recharge pas : {e.Message}");
            return errors;
        }

        var before = plan.Bw.Sav;
        var sav = after.Sav;
        if (sav.GetType() != before.GetType())
            errors.Add($"Type de save changé : {before.GetType().Name} → {sav.GetType().Name}.");

        var targets = plan.ToTransfer.ToDictionary(m => (m.Target!.Box - 1, m.Target.Slot - 1));
        for (int b = 0; b < before.BoxCount; b++)
        {
            for (int s = 0; s < before.BoxSlotCount; s++)
            {
                var old = before.GetBoxSlotAtIndex(b, s);
                var now = sav.GetBoxSlotAtIndex(b, s);
                if (targets.TryGetValue((b, s), out var mon))
                {
                    var expected = plan.Converted[mon.Id];
                    if (now.Species != expected.Species || now.PID != expected.PID || now.TID16 != expected.TID16 || now.SID16 != expected.SID16)
                        errors.Add($"Boîte {b + 1}, emplacement {s + 1} : {mon.Id} absent ou différent.");
                    else if (!new LegalityAnalysis(now).Valid)
                        errors.Add($"Boîte {b + 1}, emplacement {s + 1} : {mon.Id} n'est plus légal après rechargement.");
                }
                else if (!old.Data.SequenceEqual(now.Data))
                {
                    errors.Add($"Boîte {b + 1}, emplacement {s + 1} : un Pokémon existant a été modifié.");
                }
            }
        }

        // Noms des boîtes : « Envoi N » pour les boîtes de fournée, inchangés ailleurs.
        if (before is IBoxDetailNameRead nb && sav is IBoxDetailNameRead na)
        {
            var renamed = plan.Transporter.Passes.ToDictionary(p => p.Box - 1, p => p.BoxName);
            for (int b = 0; b < before.BoxCount; b++)
            {
                var expected = renamed.TryGetValue(b, out var n) ? n : nb.GetBoxName(b);
                if (na.GetBoxName(b) != expected)
                    errors.Add($"Boîte {b + 1} : nom « {na.GetBoxName(b)} », attendu « {expected} ».");
            }
        }
        if (sav.BoxesUnlocked != before.BoxesUnlocked)
            errors.Add("Le nombre de boîtes débloquées a changé.");

        var partyBefore = before.PartyData;
        var partyAfter = sav.PartyData;
        if (partyBefore.Count != partyAfter.Count)
            errors.Add("L'équipe a changé.");
        else
            for (int i = 0; i < partyBefore.Count; i++)
                if (!partyBefore[i].Data.SequenceEqual(partyAfter[i].Data))
                    errors.Add($"Équipe, emplacement {i + 1} : modifié.");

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
    /// <summary>Copie toutes les saves d'entrée dans <c>backupRoot/&lt;horodatage&gt;/</c>. Renvoie le dossier.</summary>
    public static string CopyInputs(string backupRoot, IEnumerable<string> inputs, DateTime? now = null)
    {
        var stamp = (now ?? DateTime.Now).ToString("yyyyMMdd-HHmmss");
        var dir = Path.Combine(backupRoot, stamp);
        int n = 1;
        while (Directory.Exists(dir))
            dir = Path.Combine(backupRoot, $"{stamp}-{n++}");
        Directory.CreateDirectory(dir);
        foreach (var path in inputs.Distinct())
        {
            var dest = Path.Combine(dir, Path.GetFileName(path));
            if (File.Exists(dest))
                dest = Path.Combine(dir, $"{Path.GetFileNameWithoutExtension(path)}-{Guid.NewGuid():N}{Path.GetExtension(path)}");
            File.Copy(path, dest);
            if (Hashing.Sha256File(path) != Hashing.Sha256File(dest))
                throw new IOException($"Copie de sauvegarde incorrecte : {path}");
        }
        return dir;
    }
}

using Gen3ToBw.Core;
using PKHeX.Core;

namespace Gen3ToBw.Tests;

public class ApplyTests : IDisposable
{
    private readonly Workspace _ws = new();
    public void Dispose() => _ws.Dispose();

    /// <summary>Émeraude avec 3 Pokémon (dont un avec CS) + Noir avec un Pokémon existant en boîte 1.</summary>
    private (PK5 Existing, string Gen3Path) Setup()
    {
        var e = Fixtures.NewEmerald();
        e.SetBoxSlotAtIndex(Fixtures.LegalMon(e, Species.Zigzagoon), 0, 0);
        e.SetBoxSlotAtIndex(Fixtures.LegalMon(e, Species.Wurmple), 0, 1);
        var hm = Fixtures.LegalMon(e, Species.Poochyena);
        hm.Move4 = (ushort)Move.Strength;
        hm.RefreshChecksum();
        e.SetBoxSlotAtIndex(hm, 1, 0);
        var gen3 = Path.Combine(_ws.Gen3Dir, "Emeraude.sav");
        Fixtures.Save(e, gen3);

        var existing = Conversion.Convert(Fixtures.LegalMon(e, Species.Taillow)).Pk5!;
        var bw = Fixtures.NewBlack();
        bw.SetBoxSlotAtIndex(existing, 0, 0);
        Fixtures.Save(bw, _ws.BwPath);
        return (existing, gen3);
    }

    [Fact]
    public void Aller_retour_pokemon_presents_legaux_et_existants_intacts()
    {
        var (existing, gen3) = Setup();
        var hashGen3 = Hashing.Sha256File(gen3);
        var hashBw = Hashing.Sha256File(_ws.BwPath);

        var plan = Engine.Plan(_ws.Options());
        var result = Applier.Apply(plan, _ws.OutputPath);

        Assert.True(result.Verified, string.Join("\n", result.VerificationErrors));
        Assert.Equal(2, result.Written);

        // Saves d'origine intactes (SHA-256).
        Assert.Equal(hashGen3, Hashing.Sha256File(gen3));
        Assert.Equal(hashBw, Hashing.Sha256File(_ws.BwPath));

        // Rechargement indépendant.
        var after = SaveLoader.LoadBw(_ws.OutputPath).Sav;
        Assert.Equal(existing.Data.ToArray(), after.GetBoxSlotAtIndex(0, 0).Data.ToArray());
        // Boîte 1 laissée à Poké Transporter : fournée 1 en boîte 2, renommée « Envoi 1 ».
        var a = after.GetBoxSlotAtIndex(1, 0);
        var b = after.GetBoxSlotAtIndex(1, 1);
        Assert.Equal((ushort)Species.Zigzagoon, a.Species);
        Assert.Equal((ushort)Species.Wurmple, b.Species);
        Assert.True(new LegalityAnalysis(a).Valid);
        Assert.True(new LegalityAnalysis(b).Valid);
        Assert.Equal(0, after.GetBoxSlotAtIndex(1, 2).Species); // le Pokémon avec CS n'est pas passé
        Assert.Equal("Envoi 1", ((IBoxDetailNameRead)after).GetBoxName(1));
        Assert.Equal(((IBoxDetailNameRead)SaveLoader.LoadBw(_ws.BwPath).Sav).GetBoxName(2), ((IBoxDetailNameRead)after).GetBoxName(2));
    }

    [Fact]
    public void Pokedex_mis_a_jour_vu_et_capture()
    {
        Setup();
        var plan = Engine.Plan(_ws.Options());
        Applier.Apply(plan, _ws.OutputPath);

        var after = SaveLoader.LoadBw(_ws.OutputPath).Sav;
        Assert.True(after.GetCaught((ushort)Species.Zigzagoon));
        Assert.True(after.GetSeen((ushort)Species.Zigzagoon));
        Assert.True(after.GetCaught((ushort)Species.Wurmple));
        Assert.False(after.GetCaught((ushort)Species.Poochyena)); // refusé (CS)
    }

    [Fact]
    public void Hors_boites_et_pokedex_rien_ne_change()
    {
        Setup();
        var before = File.ReadAllBytes(_ws.BwPath);
        var plan = Engine.Plan(_ws.Options());
        Applier.Apply(plan, _ws.OutputPath);
        var after = File.ReadAllBytes(_ws.OutputPath);

        Assert.Equal(before.Length, after.Length);

        // Blocs autorisés à changer : boîtes 1 à 24, Pokédex (55) et table des checksums (69).
        // Plus les noms des boîtes « Envoi N » (bloc 0), voir plus bas.
        var blocks = ((SAV5BW)SaveLoader.LoadBw(_ws.BwPath).Sav).Blocks.BlockInfo;
        var allowed = new List<(int Start, int End)>();
        foreach (var id in Enumerable.Range(1, 24).Append(55).Append(69))
        {
            int start = blocks[id].Offset;
            int end = id + 1 < blocks.Count ? blocks[id + 1].Offset : start + blocks[id].Length + 0x10;
            allowed.Add((start, end));
        }
        // Bloc 0 (BoxLayout5) : seulement le nom (0x14 octets, à 4 + 0x28 × boîte) des boîtes de fournée renommées,
        // plus le pied de bloc (checksum).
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
        Assert.True(unexpected.Count == 0, "Octets modifiés hors boîtes/Pokédex : " + string.Join(", ", unexpected));
    }

    [Fact]
    public void Refuse_d_ecrire_sur_un_fichier_d_entree()
    {
        Setup();
        var hash = Hashing.Sha256File(_ws.BwPath);
        var plan = Engine.Plan(_ws.Options());

        Assert.Throws<InvalidOperationException>(() => Applier.Apply(plan, _ws.BwPath));
        Assert.Equal(hash, Hashing.Sha256File(_ws.BwPath));
    }

    [Fact]
    public void Copie_de_sauvegarde_identique_aux_entrees()
    {
        var (_, gen3) = Setup();
        var dir = Backup.CopyInputs(_ws.BackupsDir, [gen3, _ws.BwPath]);

        Assert.Equal(Hashing.Sha256File(gen3), Hashing.Sha256File(Path.Combine(dir, Path.GetFileName(gen3))));
        Assert.Equal(Hashing.Sha256File(_ws.BwPath), Hashing.Sha256File(Path.Combine(dir, "bw.sav")));
    }
}

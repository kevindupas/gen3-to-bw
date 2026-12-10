using Gen3ToBw.Core;
using PKHeX.Core;

namespace Gen3ToBw.Tests;

/// <summary>Placement par fournées de 30 pour Poké Transporter, boîtes « Envoi N », journal des transferts.</summary>
public class TransporterTests : IDisposable
{
    private readonly Workspace _ws = new();
    public void Dispose() => _ws.Dispose();

    private readonly SAV3E _e = Fixtures.NewEmerald();
    private PK5? _filler;

    /// <summary>n Pokémon légaux dans la save Émeraude (boîtes 1, 2…), save Noir/Blanc préparée par <paramref name="fill"/>.</summary>
    private void Setup(int n, Action<SAV5BW>? fill = null, int? unlocked = null)
    {
        var mon = Fixtures.LegalMon(_e);
        for (int i = 0; i < n; i++)
        {
            var pk = mon.Clone();
            pk.PID = (uint)(0x1000 + i * 0x101); // PID différents : pas de doublons
            pk.RefreshChecksum();
            _e.SetBoxSlotAtIndex(pk, i / 30, i % 30);
        }
        Fixtures.Save(_e, Path.Combine(_ws.Gen3Dir, "Pokemon Emeraude.sav"));
        var bw = Fixtures.NewBlack();
        if (unlocked is { } u)
            bw.BoxesUnlocked = u;
        fill?.Invoke(bw);
        Fixtures.Save(bw, _ws.BwPath);
    }

    private PK5 Filler() => _filler ??= Conversion.Convert(Fixtures.LegalMon(_e, Species.Poochyena)).Pk5!;

    [Fact]
    public void Fournees_de_30_boites_pleines_sans_trou_a_partir_de_la_boite_2()
    {
        Setup(65);

        var plan = Engine.Plan(_ws.Options());
        var tp = plan.Transporter;

        Assert.Equal(3, tp.PassCount);
        Assert.Equal([2, 3, 4], tp.Passes.Select(p => p.Box));
        Assert.Equal(["Envoi 1", "Envoi 2", "Envoi 3"], tp.Passes.Select(p => p.BoxName));
        Assert.Equal([30, 30, 5], tp.Passes.Select(p => p.Mons.Count));
        // Ordre : save → boîte → emplacement, emplacements 1 à 30 sans trou.
        var targets = plan.Mons.Where(m => m.Status == MonStatus.Ok).Select(m => m.Target!).ToList();
        Assert.Equal(new TargetSlot(2, 1), targets[0]);
        Assert.Equal(new TargetSlot(2, 30), targets[29]);
        Assert.Equal(new TargetSlot(3, 1), targets[30]);
        Assert.Equal(new TargetSlot(4, 5), targets[64]);
    }

    [Fact]
    public void Boites_verrouillees_jamais_utilisees()
    {
        Setup(65, unlocked: 3);

        var plan = Engine.Plan(_ws.Options());

        // Boîtes 2 et 3 seulement : 60 places pour 65 Pokémon.
        Assert.False(plan.CanApply);
        Assert.Equal(5, plan.Missing);
        Assert.Equal(3, plan.Transporter.UnlockedBoxes);
        Assert.Contains(plan.Warnings, w => w.Contains("débloquées"));
    }

    [Fact]
    public void Boite_1_occupee_avertissement()
    {
        Setup(1, fill: bw => bw.SetBoxSlotAtIndex(Filler(), 0, 4));

        var plan = Engine.Plan(_ws.Options());

        Assert.Equal(1, plan.Transporter.Box1Occupied);
        Assert.Contains(plan.Warnings, w => w.Contains("boîte 1") && w.Contains("Poké Transporter"));
        Assert.Equal(new TargetSlot(2, 1), plan.Mons[0].Target);
    }

    [Fact]
    public void Boite_1_occupee_deplacee_intacte_dans_la_derniere_boite_vide()
    {
        Setup(31, unlocked: 5, fill: bw =>
        {
            bw.SetBoxSlotAtIndex(Filler(), 0, 4);
            bw.SetBoxSlotAtIndex(Filler(), 0, 29);
            bw.SetBoxSlotAtIndex(Filler(), 4, 0); // boîte 5 occupée : la dernière vide est la 4
            bw.SetBoxName(0, "Equipe A");
        });
        var hash = Hashing.Sha256File(_ws.BwPath);
        var before = SaveLoader.LoadBw(_ws.BwPath).Sav;

        var plan = Engine.Plan(_ws.Options() with { FreeBox1 = true });
        var result = Applier.Apply(plan, _ws.OutputPath);

        Assert.Equal(4, plan.Transporter.Box1MovedTo);
        Assert.Equal([1, 2], plan.Transporter.Passes.Select(p => p.Box));
        Assert.Equal(90, plan.FreeSlots); // même capacité que sans déplacement (boîtes 2, 3, 4)
        Assert.DoesNotContain(plan.Warnings, w => w.Contains("boîte 1"));
        Assert.True(result.Verified, string.Join("\n", result.VerificationErrors));
        Assert.Equal(hash, Hashing.Sha256File(_ws.BwPath));

        var after = SaveLoader.LoadBw(_ws.OutputPath).Sav;
        for (int s = 0; s < 30; s++)
        {
            Assert.Equal(before.GetBoxSlotAtIndex(0, s).Data.ToArray(), after.GetBoxSlotAtIndex(3, s).Data.ToArray());
            Assert.Equal((ushort)Species.Zigzagoon, after.GetBoxSlotAtIndex(0, s).Species);
        }
        Assert.Equal(before.GetBoxSlotAtIndex(4, 0).Data.ToArray(), after.GetBoxSlotAtIndex(4, 0).Data.ToArray());
        Assert.Equal("Envoi 1", ((IBoxDetailNameRead)after).GetBoxName(0));
        Assert.Equal("Equipe A", ((IBoxDetailNameRead)after).GetBoxName(3));
    }

    [Theory]
    [InlineData(false)]
    [InlineData(true)]
    public void Noms_de_boites_gardes(bool freeBox1)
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
    public void Especes_presentes_boites_et_equipe()
    {
        var bw = Fixtures.NewBlack();
        bw.SetBoxSlotAtIndex(Filler(), 3, 0);
        bw.SetBoxSlotAtIndex(Filler(), 5, 0);
        bw.SetPartySlotAtIndex(Conversion.Convert(Fixtures.LegalMon(_e, Species.Taillow)).Pk5!, 0);

        Assert.Equal([(int)Species.Poochyena, (int)Species.Taillow], SaveLoader.GetSpecies(bw));
    }

    [Fact]
    public void Boite_1_occupee_sans_aucune_boite_vide_rien_ne_bouge()
    {
        Setup(1, unlocked: 2, fill: bw =>
        {
            bw.SetBoxSlotAtIndex(Filler(), 0, 0);
            bw.SetBoxSlotAtIndex(Filler(), 1, 0);
        });

        var plan = Engine.Plan(_ws.Options() with { FreeBox1 = true });

        Assert.False(plan.CanApply);
        Assert.Null(plan.Transporter.Box1MovedTo);
        Assert.Contains(plan.Warnings, w => w.Contains("La boîte 1"));
    }

    [Fact]
    public void Boite_1_vide_premiere_fournee_dedans()
    {
        Setup(1);

        var plan = Engine.Plan(_ws.Options() with { FreeBox1 = true });

        Assert.Null(plan.Transporter.Box1MovedTo);
        Assert.Equal(new TargetSlot(1, 1), plan.Mons[0].Target);
    }

    [Fact]
    public void Ecriture_renomme_les_boites_et_relit()
    {
        Setup(31);
        var plan = Engine.Plan(_ws.Options());

        var result = Applier.Apply(plan, _ws.OutputPath);

        Assert.True(result.Verified, string.Join("\n", result.VerificationErrors));
        var after = (IBoxDetailNameRead)SaveLoader.LoadBw(_ws.OutputPath).Sav;
        Assert.Equal("Envoi 1", after.GetBoxName(1));
        Assert.Equal("Envoi 2", after.GetBoxName(2));
        Assert.All(Enumerable.Range(1, 24), n => Assert.True(Transporter.BoxName(n).Length <= Transporter.MaxBoxNameLength));
    }

    [Fact]
    public void Plan_transporter_dans_le_rapport()
    {
        Setup(2);
        var plan = Engine.Plan(_ws.Options());

        var doc = Report.Write(Report.FromPlan("plan", plan, null, null), _ws.OutDir);
        var json = File.ReadAllText(Path.Combine(_ws.OutDir, "report.json"));
        var md = File.ReadAllText(Path.Combine(_ws.OutDir, "report.md"));

        Assert.Equal(1, doc.TransporterPlan!.PassCount);
        Assert.Contains("\"transporterPlan\"", json);
        Assert.Contains("Plan Poké Transporter", md);
        Assert.Contains("Passage 1/1 : boîte 2 « Envoi 1 »", md);
    }

    [Fact]
    public void Journal_les_pokemon_deja_transferes_sont_ignores()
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

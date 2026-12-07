using Gen3ToBw.Cli;
using Gen3ToBw.Core;
using PKHeX.Core;

namespace Gen3ToBw.Tests;

/// <summary>Corrections depuis l'interface : oublier les CS, réapprendre une attaque de niveau, retirer la Lettre.</summary>
public class FixesTests : IDisposable
{
    private readonly Workspace _ws = new();
    public void Dispose() => _ws.Dispose();

    private readonly SAV3E _e = Fixtures.NewEmerald();
    private const string Id = "Pokemon Emeraude:1:1";

    private MonResult PlanOne(PK3 mon, MonFix? fix = null)
    {
        mon.RefreshChecksum();
        _e.SetBoxSlotAtIndex(mon, 0, 0);
        Fixtures.Save(_e, Path.Combine(_ws.Gen3Dir, "Pokemon Emeraude.sav"));
        Fixtures.Save(Fixtures.NewBlack(), _ws.BwPath);
        var fixes = fix is null ? new Dictionary<string, MonFix>() : new Dictionary<string, MonFix> { [Id] = fix };
        return Assert.Single(Engine.Plan(_ws.Options() with { Fixes = fixes }).Mons);
    }

    [Fact]
    public void CS_oubliee_le_pokemon_passe_et_garde_ses_autres_attaques()
    {
        var mon = Fixtures.LegalMon(_e);
        var before = mon.Moves.Where(m => m != 0).ToList();
        mon.Move4 = (ushort)Move.Surf;

        var refused = PlanOne(mon.Clone());
        Assert.Equal(MonStatus.Refused, refused.Status);
        Assert.NotNull(refused.Fixable);
        Assert.Equal(["Surf"], refused.Fixable!.Hms.Select(m => m.Name));
        Assert.False(refused.Fixable.ReplacementRequired);

        var r = PlanOne(mon, new MonFix { ForgetHms = true });
        Assert.Equal(MonStatus.Ok, r.Status);
        Assert.Equal(before.Where(m => m != (ushort)Move.Surf), r.Info.Moves.Select(m => (ushort)m.Id));
        Assert.Contains(r.FixesApplied, c => c.Contains("Surf"));
    }

    [Fact]
    public void Seulement_des_CS_il_faut_une_attaque_de_remplacement()
    {
        var mon = Fixtures.LegalMon(_e);
        mon.SetMoves([(ushort)Move.Cut]);

        var opts = PlanOne(mon.Clone()).Fixable!;
        Assert.True(opts.ReplacementRequired);
        Assert.Contains(opts.Replacements, m => m.Id == (ushort)Move.Tackle);
        Assert.DoesNotContain(opts.Replacements, m => m.Id == (ushort)Move.Cut);

        var sans = PlanOne(mon.Clone(), new MonFix { ForgetHms = true });
        Assert.Equal(ReasonCode.InvalidFix, Assert.Single(sans.Reasons).Code);

        var avec = PlanOne(mon, new MonFix { ForgetHms = true, Replacement = (ushort)Move.Tackle });
        Assert.Equal(MonStatus.Ok, avec.Status);
        Assert.Equal([(int)Move.Tackle], avec.Info.Moves.Select(m => m.Id));
    }

    [Fact]
    public void Attaque_de_remplacement_hors_liste_refusee()
    {
        var mon = Fixtures.LegalMon(_e);
        mon.Move4 = (ushort)Move.Surf;

        var r = PlanOne(mon, new MonFix { ForgetHms = true, Replacement = (ushort)Move.HyperBeam });

        Assert.Equal(MonStatus.Refused, r.Status);
        Assert.Equal(ReasonCode.InvalidFix, Assert.Single(r.Reasons).Code);
    }

    [Fact]
    public void Lettre_retiree_le_pokemon_passe_sans_objet()
    {
        var mon = Fixtures.LegalMon(_e);
        mon.HeldItem = 121; // Lettre Orange

        var r = PlanOne(mon, new MonFix { RemoveMail = true });

        Assert.Equal(MonStatus.Ok, r.Status);
        Assert.Null(r.Info.HeldItem);
        Assert.Contains(r.FixesApplied, c => c.Contains("Lettre"));
    }

    [Fact]
    public void Correction_sans_objet_refusee()
    {
        var mon = Fixtures.LegalMon(_e);

        var r = PlanOne(mon, new MonFix { RemoveMail = true });

        Assert.Equal(MonStatus.Refused, r.Status);
        Assert.Equal(ReasonCode.InvalidFix, Assert.Single(r.Reasons).Code);
    }

    [Fact]
    public void La_correction_ne_touche_pas_au_pokemon_d_origine()
    {
        var mon = Fixtures.LegalMon(_e);
        mon.Move4 = (ushort)Move.Surf;
        mon.HeldItem = 121;
        mon.RefreshChecksum();
        var bytes = mon.Data.ToArray();

        Fixes.Apply(mon, new MonFix { ForgetHms = true, RemoveMail = true }, GameVersion.E, out var changes);

        Assert.Equal(bytes, mon.Data.ToArray());
        Assert.Equal(2, changes.Count);
    }

    [Fact]
    public void Fichier_de_selection_avec_corrections()
    {
        var path = Path.Combine(_ws.Root, "sel.json");
        File.WriteAllText(path, """{ "only": ["a:1:1"], "fixes": { "a:1:1": { "forgetHms": true, "replacement": 33, "removeMail": false } } }""");

        var o = CliOptions.Parse(["plan", "--selection", path]);

        Assert.Equal(["a:1:1"], o.Only!);
        Assert.Equal(new MonFix { ForgetHms = true, Replacement = 33 }, o.Fixes["a:1:1"]);
    }

    [Fact]
    public void Fichier_de_selection_champ_inconnu_refuse()
    {
        var path = Path.Combine(_ws.Root, "sel.json");
        File.WriteAllText(path, """{ "fixes": { "a:1:1": { "setLevel": 100 } } }""");

        Assert.Throws<UsageException>(() => CliOptions.Parse(["plan", "--selection", path]));
    }
}

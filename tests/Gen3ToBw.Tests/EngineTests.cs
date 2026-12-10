using Gen3ToBw.Core;
using PKHeX.Core;

namespace Gen3ToBw.Tests;

public class EngineTests : IDisposable
{
    private readonly Workspace _ws = new();
    public void Dispose() => _ws.Dispose();

    private SAV3E _e = Fixtures.NewEmerald();

    private string WriteEmerald(string name = "Pokemon Emeraude.sav")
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
    public void Save_emeraude_reconnue_avec_dresseur_et_pokemon()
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
    public void Pokemon_legal_converti_et_place_en_boite_2_la_boite_1_reste_libre()
    {
        var mon = Fixtures.LegalMon(_e);
        _e.SetBoxSlotAtIndex(mon, 2, 4);
        WriteEmerald();
        WriteBlack();

        var plan = Engine.Plan(_ws.Options());

        var r = Assert.Single(plan.Mons);
        Assert.Equal(MonStatus.Ok, r.Status);
        Assert.Equal("Pokemon Emeraude:3:5", r.Id);
        Assert.Equal(new TargetSlot(2, 1), r.Target);
        Assert.True(plan.CanApply);
        Assert.Empty(plan.Warnings);
    }

    [Fact]
    public void Donnees_d_origine_conservees_apres_conversion()
    {
        var mon = Fixtures.LegalMon(_e);
        var outcome = Conversion.Convert(mon);

        Assert.NotNull(outcome.Pk5);
        Assert.Empty(outcome.Reasons);
        Assert.Empty(Conversion.FindAnomalies(mon, outcome.Pk5!));
        Assert.Equal(Locations.Transfer4, outcome.Pk5!.MetLocation);
    }

    [Fact]
    public void Pokemon_avec_CS_refuse_avant_conversion()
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
    public void Pokemon_tenant_une_lettre_refuse()
    {
        var mon = Fixtures.LegalMon(_e);
        mon.HeldItem = 121; // Lettre Orange
        mon.RefreshChecksum();
        _e.SetBoxSlotAtIndex(mon, 0, 0);
        WriteEmerald();
        WriteBlack();

        var r = Assert.Single(Engine.Plan(_ws.Options()).Mons);

        Assert.Equal(MonStatus.Refused, r.Status);
        Assert.Contains(r.Reasons, x => x.Code == ReasonCode.Mail);
        Assert.Contains("Lettre", r.Info.HeldItem); // nom lu dans la liste d'objets 3G
    }

    [Fact]
    public void Les_12_lettres_3G_sont_bien_des_lettres()
    {
        var names = PkhexSetup.Strings.GetItemStrings(EntityContext.Gen3, GameVersion.E);
        for (int id = TransferRules.FirstMail3; id <= TransferRules.LastMail3; id++)
            Assert.Contains("Lettre", names[id], StringComparison.OrdinalIgnoreCase);
        Assert.DoesNotContain("Lettre", names[TransferRules.FirstMail3 - 1], StringComparison.OrdinalIgnoreCase);
        Assert.DoesNotContain("Lettre", names[TransferRules.LastMail3 + 1], StringComparison.OrdinalIgnoreCase);
    }

    [Theory]
    [InlineData(true, "dresseur d'origine, « AMO »")]
    [InlineData(false, "surnom, « AMO »")]
    public void Nom_filtre_refuse_avec_une_explication_claire(bool trainer, string expected)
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
    public void Oeuf_refuse()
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
    public void Doublon_entre_deux_saves_transfere_une_seule_fois()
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
    public void Pokemon_deja_present_dans_noir_blanc_ignore()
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
    public void Boite_deja_occupee_sautee_en_entier_et_start_box_respecte()
    {
        _e.SetBoxSlotAtIndex(Fixtures.LegalMon(_e, Species.Zigzagoon), 0, 0);
        _e.SetBoxSlotAtIndex(Fixtures.LegalMon(_e, Species.Wurmple), 0, 1);
        WriteEmerald();
        var filler = Conversion.Convert(Fixtures.LegalMon(_e, Species.Poochyena)).Pk5!;
        WriteBlack(fill: bw => bw.SetBoxSlotAtIndex(filler, 2, 0));

        var plan = Engine.Plan(_ws.Options(startBox: 3));

        // La boîte 3 contient déjà un Pokémon : jamais de mélange, on passe à la boîte 4.
        Assert.Equal(new TargetSlot(4, 1), plan.Mons[0].Target);
        Assert.Equal(new TargetSlot(4, 2), plan.Mons[1].Target);
        Assert.Equal([3], plan.Transporter.SkippedBoxes);
    }

    [Fact]
    public void Save_pleine_rien_n_est_ecrit()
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
    public void Pokedex_national_non_debloque_signale()
    {
        _e.SetBoxSlotAtIndex(Fixtures.LegalMon(_e), 0, 0);
        WriteEmerald();
        WriteBlack(nationalDex: false);

        var plan = Engine.Plan(_ws.Options());

        Assert.False(plan.NationalDexUnlocked);
        Assert.Contains(plan.Warnings, w => w.Contains("Pokédex National"));
    }

    [Fact]
    public void Save_non_reconnue_erreur_claire()
    {
        var path = Path.Combine(_ws.Gen3Dir, "nimporte.sav");
        File.WriteAllBytes(path, new byte[1234]);
        Assert.Throws<SaveLoadException>(() => SaveLoader.LoadGen3(path));
    }

    [Fact]
    public void Save_noir_blanc_donnee_comme_save_3G_refusee()
    {
        WriteBlack();
        Assert.Throws<SaveLoadException>(() => SaveLoader.LoadGen3(_ws.BwPath));
    }

    [Fact]
    public void Only_ne_traite_que_la_selection()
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
    public void Secteur_annexe_invalide_avertissement_mais_save_acceptee()
    {
        _e.SetBoxSlotAtIndex(Fixtures.LegalMon(_e), 0, 0);
        var path = WriteEmerald();
        var raw = File.ReadAllBytes(path);
        // Comme sur une vraie save trouvée en ligne : données sans en-tête dans le secteur 0x1F000.
        for (int i = 0; i < 0x200; i++)
            raw[0x1F000 + i] = (byte)(i * 7 + 3);
        File.WriteAllBytes(path, raw);
        WriteBlack();

        var save = SaveLoader.LoadGen3(path);
        Assert.Single(save.Summary.Warnings);
        Assert.Contains("secteur annexe (combat enregistré d'Émeraude)", save.Summary.Warnings[0]);

        var plan = Engine.Plan(_ws.Options());
        Assert.Equal(MonStatus.Ok, Assert.Single(plan.Mons).Status);
        Assert.Contains(plan.Warnings, w => w.Contains("secteur annexe"));
    }

    [Fact]
    public void Secteur_principal_invalide_save_refusee()
    {
        _e.SetBoxSlotAtIndex(Fixtures.LegalMon(_e), 0, 0);
        var path = WriteEmerald();
        var raw = File.ReadAllBytes(path);
        raw[0x0100] ^= 0xFF; // secteur principal, bloc 1
        raw[0xE100] ^= 0xFF; // secteur principal, bloc 2
        File.WriteAllBytes(path, raw);

        var ex = Assert.Throws<SaveLoadException>(() => SaveLoader.LoadGen3(path));
        Assert.Contains("données principales", ex.Message);
    }
}

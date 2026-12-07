using Gen3ToBw.Core;
using PKHeX.Core;

namespace Gen3ToBw.Tests;

/// <summary>
/// Tests sur les vraies saves de ./saves : ignorés automatiquement si les fichiers sont absents
/// (le dépôt n'en contient aucune). Optionnel : ./saves/expected-counts.txt avec une ligne
/// « nom_du_fichier.sav=nombre » par save 3G pour vérifier le nombre de Pokémon lus.
/// </summary>
public class RealSavesTests : IDisposable
{
    private readonly string _tmp = Path.Combine(Path.GetTempPath(), "gen3-to-bw-real", Guid.NewGuid().ToString("N"));
    public void Dispose()
    {
        try { Directory.Delete(_tmp, recursive: true); } catch (IOException) { }
    }

    private static string? RepoRoot()
    {
        var dir = new DirectoryInfo(AppContext.BaseDirectory);
        while (dir is not null && !File.Exists(Path.Combine(dir.FullName, "Gen3ToBw.sln")))
            dir = dir.Parent;
        return dir?.FullName;
    }

    private static (string[] Gen3, string Bw) RequireSaves()
    {
        var root = RepoRoot();
        var gen3Dir = root is null ? "" : Path.Combine(root, "saves", "gen3");
        var bw = root is null ? "" : Path.Combine(root, "saves", "bw.sav");
        var gen3 = Directory.Exists(gen3Dir) ? Directory.GetFiles(gen3Dir, "*.sav") : [];
        Assert.SkipWhen(gen3.Length == 0 || !File.Exists(bw), "Vraies saves absentes de ./saves : test ignoré.");
        return (gen3, bw);
    }

    [Fact]
    public void Saves_reelles_lues_avec_donnees_principales_valides()
    {
        var (gen3, bw) = RequireSaves();
        PkhexSetup.ApplyStrict();

        var expected = ReadExpectedCounts();
        foreach (var path in gen3)
        {
            // LoadGen3 lève une exception si un secteur principal est invalide.
            var save = SaveLoader.LoadGen3(path);
            if (expected.TryGetValue(Path.GetFileName(path), out var count))
                Assert.Equal(count, save.Summary.PokemonCount);
        }
        Assert.True(SaveLoader.LoadBw(bw).Summary.ChecksumsValid);
    }

    [Fact]
    public void Saves_reelles_aller_retour_et_entrees_intactes()
    {
        var (gen3, bw) = RequireSaves();
        var hashes = gen3.Append(bw).ToDictionary(p => p, Hashing.Sha256File);

        var plan = Engine.Plan(new EngineOptions { Gen3Paths = gen3, BwPath = bw });
        Assert.SkipUnless(plan.CanApply, "Pas assez de place dans la save Noir/Blanc pour l'aller-retour.");

        var result = Applier.Apply(plan, Path.Combine(_tmp, "bw_modified.sav"));
        Assert.True(result.Verified, string.Join("\n", result.VerificationErrors));

        foreach (var (path, hash) in hashes)
            Assert.Equal(hash, Hashing.Sha256File(path));

        var after = SaveLoader.LoadBw(result.OutputPath).Sav;
        foreach (var mon in plan.ToTransfer)
        {
            var pk = after.GetBoxSlotAtIndex(mon.Target!.Box - 1, mon.Target.Slot - 1);
            Assert.Equal(mon.Info.Pid, pk.PID);
            Assert.True(new LegalityAnalysis(pk).Valid, mon.Id);
        }
    }

    private static Dictionary<string, int> ReadExpectedCounts()
    {
        var root = RepoRoot();
        var file = root is null ? null : Path.Combine(root, "saves", "expected-counts.txt");
        var map = new Dictionary<string, int>(StringComparer.OrdinalIgnoreCase);
        if (file is null || !File.Exists(file))
            return map;
        foreach (var line in File.ReadAllLines(file))
        {
            var kv = line.Split('=', 2, StringSplitOptions.TrimEntries);
            if (kv.Length == 2 && int.TryParse(kv[1], out var n))
                map[kv[0]] = n;
        }
        return map;
    }
}

using System.Text.Json;
using Gen3ToBw.Cli;
using PKHeX.Core;

namespace Gen3ToBw.Tests;

public class CliTests : IDisposable
{
    private readonly Workspace _ws = new();
    public void Dispose() => _ws.Dispose();

    private void Setup()
    {
        var e = Fixtures.NewEmerald();
        e.SetBoxSlotAtIndex(Fixtures.LegalMon(e, Species.Zigzagoon), 0, 0);
        e.SetBoxSlotAtIndex(Fixtures.LegalMon(e, Species.Wurmple), 0, 1);
        Fixtures.Save(e, Path.Combine(_ws.Gen3Dir, "Emeraude.sav"));
        Fixtures.Save(Fixtures.NewBlack(), _ws.BwPath);
    }

    private string[] Args(params string[] extra) =>
    [
        .. extra,
        "--gen3-dir", _ws.Gen3Dir, "--bw", _ws.BwPath, "--out", _ws.OutDir, "--backups", _ws.BackupsDir,
    ];

    private static (int Code, string Stdout) Run(string[] args)
    {
        var sw = new StringWriter();
        var old = Console.Out;
        Console.SetOut(sw);
        try
        {
            return (Program.Main(args), sw.ToString());
        }
        finally
        {
            Console.SetOut(old);
        }
    }

    [Fact]
    public void Plan_json_stable_et_aucune_save_ecrite()
    {
        Setup();
        var (code, stdout) = Run(Args("plan", "--json"));

        Assert.Equal(0, code);
        using var doc = JsonDocument.Parse(stdout); // stdout = JSON pur
        var root = doc.RootElement;
        Assert.Equal("plan", root.GetProperty("mode").GetString());
        Assert.Equal(1, root.GetProperty("schemaVersion").GetInt32());
        Assert.Equal(2, root.GetProperty("mons").GetArrayLength());
        Assert.Equal("ok", root.GetProperty("mons")[0].GetProperty("status").GetString());
        Assert.Equal("Emeraude:1:1", root.GetProperty("mons")[0].GetProperty("id").GetString());
        Assert.False(File.Exists(_ws.OutputPath));
        Assert.True(File.Exists(Path.Combine(_ws.OutDir, "report.md")));
        Assert.True(File.Exists(Path.Combine(_ws.OutDir, "report.json")));
        Assert.Single(Directory.GetDirectories(_ws.BackupsDir));
    }

    [Fact]
    public void Apply_only_un_seul_pokemon()
    {
        Setup();
        var (code, stdout) = Run(Args("apply", "--only", "Emeraude:1:2", "--yes", "--json"));

        Assert.Equal(0, code);
        using var doc = JsonDocument.Parse(stdout);
        var apply = doc.RootElement.GetProperty("apply");
        Assert.Equal(1, apply.GetProperty("written").GetInt32());
        Assert.True(apply.GetProperty("verified").GetBoolean());
        Assert.True(File.Exists(_ws.OutputPath));
    }

    [Fact]
    public void Apply_json_sans_yes_refuse_en_json()
    {
        Setup();
        var (code, stdout) = Run(Args("apply", "--json"));

        Assert.Equal(Program.ExitUsage, code);
        using var doc = JsonDocument.Parse(stdout);
        Assert.Equal("usage", doc.RootElement.GetProperty("error").GetString());
        Assert.False(File.Exists(_ws.OutputPath));
    }

    [Fact]
    public void Erreur_save_absente_en_json()
    {
        var (code, stdout) = Run(["plan", "--json", "--gen3-dir", _ws.Gen3Dir, "--bw", Path.Combine(_ws.Root, "absent.sav")]);

        Assert.Equal(Program.ExitError, code);
        using var doc = JsonDocument.Parse(stdout);
        Assert.Equal("erreur", doc.RootElement.GetProperty("error").GetString());
    }

    [Fact]
    public void Argument_inconnu_code_usage()
    {
        var (code, _) = Run(["--nimporte"]);
        Assert.Equal(Program.ExitUsage, code);
    }
    [Fact]
    public void List_avec_gen3_et_bw_donne_les_boites_noir_blanc()
    {
        Setup();
        var gen3 = Path.Combine(_ws.Gen3Dir, "Emeraude.sav");
        var (code, stdout) = Run(["list", "--json", "--gen3", gen3, "--bw", _ws.BwPath, "--out", _ws.OutDir, "--backups", _ws.BackupsDir]);

        Assert.Equal(0, code);
        using var doc = JsonDocument.Parse(stdout);
        var root = doc.RootElement;
        Assert.Equal("list", root.GetProperty("mode").GetString());
        Assert.Equal("gen5", root.GetProperty("bwSave").GetProperty("kind").GetString());
        Assert.Equal(24, root.GetProperty("bwBoxes").GetArrayLength());
        Assert.Equal(14, root.GetProperty("gen3Saves")[0].GetProperty("boxNames").GetArrayLength());
        Assert.Equal("inventaire", root.GetProperty("mons")[0].GetProperty("status").GetString());
        Assert.EndsWith("report.md", root.GetProperty("reportPath").GetString());
    }

    [Fact]
    public void Gen3_et_from_ensemble_refuse()
    {
        Setup();
        var gen3 = Path.Combine(_ws.Gen3Dir, "Emeraude.sav");
        var (code, _) = Run(["list", "--json", "--gen3", gen3, "--from", gen3]);
        Assert.Equal(Program.ExitUsage, code);
    }
}

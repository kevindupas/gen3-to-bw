using System.Text.Json;
using System.Text.RegularExpressions;
using Gen3ToBw.Cli;
using Gen3ToBw.Core;
using PKHeX.Core;

namespace Gen3ToBw.Tests;

/// <summary>Six languages: complete catalogues, --lang option, and proof that the language only changes texts.</summary>
public partial class LocalizationTests : IDisposable
{
    private readonly Workspace _ws = new();

    public void Dispose()
    {
        PkhexSetup.Language = Texts.DefaultLanguage;
        EncounterDate.TimeProvider = TimeProvider.System;
        _ws.Dispose();
    }

    public static TheoryData<string> AllLanguages => [.. Texts.Languages];

    [GeneratedRegex(@"\{(\d+)\}")]
    private static partial Regex Placeholder();

    [GeneratedRegex(@"\b(T|N)\(""([a-zA-Z0-9]+\.[a-zA-Z0-9]+)""")]
    private static partial Regex CatalogueCall();

    private static SortedSet<string> Placeholders(string text) => [.. Placeholder().Matches(text).Select(m => m.Groups[1].Value)];

    private static (int Code, string Stdout, string Stderr) Run(params string[] args)
    {
        var (stdout, stderr) = (new StringWriter(), new StringWriter());
        var (oldOut, oldErr) = (Console.Out, Console.Error);
        Console.SetOut(stdout);
        Console.SetError(stderr);
        try
        {
            return (Program.Main(args), stdout.ToString(), stderr.ToString());
        }
        finally
        {
            Console.SetOut(oldOut);
            Console.SetError(oldErr);
        }
    }

    // ---- Catalogue ----

    [Theory, MemberData(nameof(AllLanguages))]
    public void Catalogue_has_the_same_keys_and_placeholders_as_English(string lang)
    {
        var en = Texts.Catalogue("en");
        var other = Texts.Catalogue(lang);

        Assert.Equal(en.Keys.Order(StringComparer.Ordinal), other.Keys.Order(StringComparer.Ordinal));
        foreach (var (key, text) in other)
        {
            var expected = Placeholders(en[key].Other);
            Assert.False(string.IsNullOrEmpty(text.Other), key);
            Assert.True(expected.SetEquals(Placeholders(text.Other)), $"{lang}, {key}: {text.Other}");
            Assert.Equal(en[key].IsPlural, text.IsPlural);
            Assert.Equal(text.IsPlural && lang != "ja", text.One is not null); // Japanese has no singular form
            if (text.One is null)
                continue;
            // The singular may leave out the number ("the first box"), but nothing else.
            var one = Placeholders(text.One);
            one.Add("0");
            expected.Add("0");
            Assert.True(expected.SetEquals(one), $"{lang}, {key}: {text.One}");
        }
    }

    [Fact]
    public void Every_key_used_in_the_code_exists_and_every_key_is_used()
    {
        var root = RealSavesTests.RepoRoot();
        Assert.SkipWhen(root is null, "Source code not found.");
        var calls = Directory.EnumerateFiles(Path.Combine(root!, "src"), "*.cs", SearchOption.AllDirectories)
            .Where(f => !f.Contains($"{Path.DirectorySeparatorChar}obj{Path.DirectorySeparatorChar}"))
            .SelectMany(f => CatalogueCall().Matches(File.ReadAllText(f)))
            .Select(m => (Key: m.Groups[2].Value, Plural: m.Groups[1].Value == "N"))
            .Distinct()
            .ToList();

        var en = Texts.Catalogue("en");
        Assert.Equal(en.Keys.Order(StringComparer.Ordinal), calls.Select(c => c.Key).Distinct().Order(StringComparer.Ordinal));
        Assert.All(calls, c => Assert.Equal(en[c.Key].IsPlural, c.Plural));
    }

    [Theory]
    [InlineData("en", "0 duplicates", "1 duplicate", "2 duplicates")]
    [InlineData("fr", "0 doublon", "1 doublon", "2 doublons")]
    [InlineData("es", "0 duplicados", "1 duplicado", "2 duplicados")]
    [InlineData("de", "0 Duplikate", "1 Duplikat", "2 Duplikate")]
    [InlineData("it", "0 doppioni", "1 doppione", "2 doppioni")]
    [InlineData("ja", "重複 0匹", "重複 1匹", "重複 2匹")]
    public void Plurals(string lang, params string[] expected)
    {
        PkhexSetup.Language = lang;
        Assert.Equal(expected, Enumerable.Range(0, 3).Select(n => Texts.N("count.duplicates", n)));
    }

    [Theory]
    [InlineData("en", "Send 24")]
    [InlineData("fr", "Envoi 24")]
    [InlineData("es", "Envío 24")]
    [InlineData("de", "Paket 24")]
    [InlineData("it", "Invio 24")]
    [InlineData("ja", "そうしん24")]
    public void Box_names_fit_in_the_game_and_survive_a_round_trip(string lang, string expected)
    {
        PkhexSetup.Language = lang;
        Assert.Equal(expected, Transporter.BoxName(24));
        Assert.True(expected.Length <= Transporter.MaxBoxNameLength);

        var bw = Fixtures.NewBlack();
        bw.SetBoxName(3, expected);
        Assert.Equal(expected, bw.GetBoxName(3));
    }

    [Fact]
    public void PKHeX_names_and_legality_messages_follow_the_language()
    {
        var mon = Fixtures.LegalMon(Fixtures.NewEmerald());
        mon.HeldItem = 121; // Orange Mail
        mon.SetMoves([(ushort)Move.HyperBeam]); // cannot be known at this level
        mon.RefreshChecksum();

        var seen = new HashSet<string>();
        foreach (var lang in Texts.Languages)
        {
            PkhexSetup.Language = lang;
            var strings = GameInfo.GetStrings(lang);
            var info = MonDescriber.Describe(mon);
            Assert.Equal(strings.specieslist[mon.Species], info.SpeciesName);
            Assert.Equal(strings.natures[(int)mon.Nature], info.Nature);
            var reason = Assert.Single(Conversion.Convert(mon).Reasons, r => r.Code == ReasonCode.Illegal);
            Assert.True(seen.Add(string.Join("\n", reason.Details!)), $"{lang}: same legality details as another language");
            Assert.True(seen.Add(info.HeldItem!), $"{lang}: same item name as another language");
        }
    }

    // ---- --lang ----

    [Theory]
    [InlineData("en", "Unknown argument: --whatever")]
    [InlineData("fr", "Argument inconnu : --whatever")]
    [InlineData("es", "Argumento desconocido: --whatever")]
    [InlineData("de", "Unbekanntes Argument: --whatever")]
    [InlineData("it", "Argomento sconosciuto: --whatever")]
    [InlineData("ja", "使えない引数です：--whatever")]
    public void Lang_is_applied_before_any_other_argument_error(string lang, string expected)
    {
        var (code, stdout, _) = Run("--whatever", "--json", "--lang", lang);

        Assert.Equal(Program.ExitUsage, code);
        using var doc = JsonDocument.Parse(stdout);
        Assert.Equal("usage", doc.RootElement.GetProperty("error").GetString());
        Assert.Equal(2, doc.RootElement.GetProperty("schemaVersion").GetInt32());
        Assert.Equal(expected, doc.RootElement.GetProperty("message").GetString());
    }

    [Fact]
    public void Default_language_is_English_even_after_a_run_in_another_one()
    {
        Assert.Contains("Cette aide", Run("--help", "--lang", "fr").Stdout);
        Assert.Contains("This help", Run("--help").Stdout);
    }

    [Theory]
    [InlineData("--lang", "pt")]
    [InlineData("--lang")]
    [InlineData("--lang", "--json")]
    public void Unknown_or_missing_language_is_a_usage_error(params string[] args)
    {
        var (code, _, stderr) = Run(["plan", .. args.Where(a => a != "--json"), .. args.Contains("--json") ? new[] { "--yes" } : []]);
        Assert.Equal(Program.ExitUsage, code);
        Assert.Contains("--lang", stderr);
    }

    [Theory, MemberData(nameof(AllLanguages))]
    public void Help_lists_every_option_in_every_language(string lang)
    {
        var help = Run("--help", "--lang", lang).Stdout;
        foreach (var option in new[]
                 {
                     "--gen3-dir", "--gen3 ", "--from", "--bw", "--out ", "--output", "--backups", "--only", "--selection", "--start-box",
                     "--free-box1", "--keep-box-names", "--journal", "--game", "--lang", "--json", "--yes", "--help", "--dry-run", "--apply",
                 })
            Assert.Contains(option, help);
    }

    // ---- The language only changes texts ----

    private sealed class FrozenTime : TimeProvider
    {
        public override DateTimeOffset GetUtcNow() => new(2026, 1, 15, 12, 0, 0, TimeSpan.Zero);
        public override TimeZoneInfo LocalTimeZone => TimeZoneInfo.Utc;
    }

    [Fact]
    public void Same_output_save_statuses_codes_and_targets_in_every_language()
    {
        // The met date is the date of the transfer: freeze it, so that midnight cannot break the comparison.
        EncounterDate.TimeProvider = new FrozenTime();
        var e = Fixtures.NewEmerald();
        int slot = 0;
        void Add(PK3 pk, Action<PK3>? change = null)
        {
            change?.Invoke(pk);
            pk.RefreshChecksum();
            e.SetBoxSlotAtIndex(pk, 0, slot++);
        }
        Add(Fixtures.LegalMon(e, Species.Zigzagoon));
        Add(Fixtures.LegalMon(e, Species.Wurmple), p => p.HeldItem = 139); // Oran Berry
        Add(Fixtures.LegalMon(e, Species.Poochyena), p => p.Move4 = (ushort)Move.Strength); // fixed below
        Add(Fixtures.LegalMon(e, Species.Taillow), p => p.Move4 = (ushort)Move.Fly); // refused: HM
        Add(Fixtures.LegalMon(e, Species.Taillow), p => p.HeldItem = 121); // refused: Mail
        Add(Fixtures.LegalMon(e, Species.Ralts), p => p.IsEgg = true); // refused: Egg
        Add(Fixtures.LegalMon(e, Species.Ralts), p => p.SetMoves([(ushort)Move.HyperBeam])); // refused: illegal
        Add(Fixtures.LegalMon(e, Species.Ralts), p => p.OriginalTrainerName = "AMO"); // refused: filtered name
        Add((PK3)e.GetBoxSlotAtIndex(0, 0)); // duplicate
        Fixtures.Save(e, Path.Combine(_ws.Gen3Dir, "Emerald.sav"));
        var bw = Fixtures.NewBlack();
        bw.SetBoxSlotAtIndex(Conversion.Convert(Fixtures.LegalMon(e, Species.Lotad)).Pk5!, 0, 0);
        Fixtures.Save(bw, _ws.BwPath);
        var selection = Path.Combine(_ws.Root, "selection.json");
        File.WriteAllText(selection, """{ "fixes": { "Emerald:1:3": { "forgetHms": true } } }""");

        byte[]? firstSave = null;
        string? firstResult = null;
        var reports = new HashSet<string>();
        foreach (var lang in Texts.Languages)
        {
            var outDir = Path.Combine(_ws.Root, "out-" + lang);
            var (code, stdout, _) = Run("apply", "--json", "--yes", "--keep-box-names", "--free-box1", "--lang", lang, "--selection", selection,
                "--gen3-dir", _ws.Gen3Dir, "--bw", _ws.BwPath, "--out", outDir, "--backups", _ws.BackupsDir);
            Assert.Equal(Program.ExitOk, code);

            using var doc = JsonDocument.Parse(stdout);
            Assert.True(doc.RootElement.GetProperty("apply").GetProperty("verified").GetBoolean());
            var result = string.Join("\n", doc.RootElement.GetProperty("mons").EnumerateArray().Select(m =>
                $"{m.GetProperty("id")} {m.GetProperty("status")} [{string.Join(",", m.GetProperty("reasons").EnumerateArray().Select(r => r.GetProperty("code")))}] {m.GetProperty("target").GetRawText()} {m.GetProperty("info").GetProperty("nickname")}"));
            var save = File.ReadAllBytes(Path.Combine(outDir, "bw_modified.sav"));
            firstSave ??= save;
            firstResult ??= result;

            Assert.Equal(firstResult, result);
            Assert.True(firstSave.AsSpan().SequenceEqual(save), $"{lang}: the output save is different");
            Assert.True(reports.Add(File.ReadAllText(Path.Combine(outDir, "report.md"))));
        }
        // The scenario really covers the interesting cases.
        foreach (var code in new[] { "[]", ReasonCode.Hm, ReasonCode.Mail, ReasonCode.Egg, ReasonCode.Illegal, ReasonCode.FilteredName, ReasonCode.Duplicate })
            Assert.Contains(code, firstResult);
    }

    // ---- Old spellings and file names ----

    [Theory]
    [InlineData("A:equipe:2", "A:party:2")]
    [InlineData("A:party:2", "A:party:2")]
    [InlineData("equipe:1:2", "equipe:1:2")] // a save named "equipe"
    [InlineData("a:equipe:1:2", "a:equipe:1:2")]
    [InlineData("equipe:equipe:2", "equipe:party:2")]
    public void Old_party_identifiers_are_still_accepted(string given, string expected)
    {
        var path = Path.Combine(_ws.Root, "sel.json");
        File.WriteAllText(path, $$"""{ "only": ["{{given}}"], "fixes": { "{{given}}": { "removeMail": true } } }""");

        Assert.Equal([expected], CliOptions.Parse(["plan", "--only", given]).Only!);
        var o = CliOptions.Parse(["plan", "--selection", path]);
        Assert.Equal([expected], o.Only!);
        Assert.Equal([expected], o.Fixes.Keys);
    }

    [Fact]
    public void Journal_written_by_the_French_version_still_works()
    {
        var e = Fixtures.NewEmerald();
        var mon = Fixtures.LegalMon(e);
        e.SetBoxSlotAtIndex(mon, 0, 0);
        Fixtures.Save(e, Path.Combine(_ws.Gen3Dir, "Emerald.sav"));
        Fixtures.Save(Fixtures.NewBlack(), _ws.BwPath);
        var path = Path.Combine(_ws.Root, "journal.json");
        File.WriteAllText(path, $$"""
            [{ "pid": {{mon.PID}}, "tid": {{mon.TID16}}, "sid": {{mon.SID16}}, "species": 263, "speciesName": "Zigzaton",
               "sourceId": "Emeraude:equipe:1", "transferredAt": "2026-12-10T14:31:07.02259+01:00", "output": "/x.sav", "outputSha256": "aa" }]
            """);

        var r = Assert.Single(Engine.Plan(_ws.Options() with { AlreadyTransferred = Journal.Index(Journal.Load(path)) }).Mons);
        Assert.Equal(ReasonCode.AlreadyTransferred, Assert.Single(r.Reasons).Code);
    }

    [Theory]
    [InlineData("FireRed", GameVersion.FR)]
    [InlineData("Rouge Feu", GameVersion.FR)]
    [InlineData("Rojo Fuego", GameVersion.FR)]
    [InlineData("Feuerrot", GameVersion.FR)]
    [InlineData("Rosso Fuoco", GameVersion.FR)]
    [InlineData("LeafGreen", GameVersion.LG)]
    [InlineData("Vert Feuille", GameVersion.LG)]
    [InlineData("Verde Hoja", GameVersion.LG)]
    [InlineData("Blattgrün", GameVersion.LG)]
    [InlineData("Verde Foglia", GameVersion.LG)]
    public void Game_is_recognised_from_the_file_name_and_from_the_game_option(string title, GameVersion expected)
    {
        var raw = new SAV3FRLG(Fixtures.RawGen3(emerald: false)) { OT = "KEVIN" }.Write().ToArray();
        var named = Path.Combine(_ws.Root, title + ".sav");
        var unnamed = Path.Combine(_ws.Root, "game.sav");
        File.WriteAllBytes(named, raw);
        File.WriteAllBytes(unnamed, raw);

        var save = SaveLoader.LoadGen3(named);
        Assert.Equal(expected, save.Sav.Version);
        Assert.False(save.Summary.GameAmbiguous);
        if (title == "Feuerrot")
            Assert.Equal("German", save.Summary.Language);

        Assert.True(SaveLoader.LoadGen3(unnamed).Summary.GameAmbiguous);
        Assert.Equal(expected, SaveLoader.LoadGen3(unnamed, title).Sav.Version);
    }
}

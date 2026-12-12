using System.Text.Json;
using Gen3ToBw.Core;

namespace Gen3ToBw.Cli;

public static class Program
{
    public const int ExitOk = 0;
    public const int ExitError = 1;
    public const int ExitUsage = 2;
    public const int ExitBlocked = 3; // not enough room, or failed verification

    public static int Main(string[] args)
    {
        Console.OutputEncoding = System.Text.Encoding.UTF8;
        CliOptions o;
        PkhexSetup.Language = Texts.DefaultLanguage;
        try
        {
            // Before anything else, so that every other argument error is already in the right language.
            PkhexSetup.Language = CliOptions.ResolveLanguage(args);
            o = CliOptions.Parse(args);
        }
        catch (UsageException e)
        {
            return Fail(args.Contains("--json"), "usage", e.Message, ExitUsage, showHelp: true);
        }

        if (o.Help)
        {
            Console.WriteLine(CliOptions.HelpText());
            return ExitOk;
        }

        try
        {
            return Run(o);
        }
        catch (Exception e) when (e is SaveLoadException or InvalidOperationException or IOException or UsageException)
        {
            return Fail(o.Json, e is UsageException ? "usage" : "error", e.Message, e is UsageException ? ExitUsage : ExitError);
        }
    }

    private static int Run(CliOptions o)
    {
        if (o.Mode == "vc")
            return RunVc(o);
        if (o.Mode == "sm")
            return RunSm(o);
        if (o.Mode == "info")
            return RunInfo(o);

        var gen3 = o.ResolveGen3Paths();
        bool needsBw = o.Mode != "list" || o.BwExplicit;
        if (needsBw && !File.Exists(o.BwPath))
            throw new SaveLoadException(Texts.T("error.bwNotFound", o.BwPath));

        // Before any processing: timestamped copy of all input saves.
        var inputs = needsBw ? gen3.Append(o.BwPath) : gen3;
        var backupDir = Backup.CopyInputs(o.BackupsDir, inputs);
        Log(o, Texts.T("cli.backup", backupDir));

        var engine = new EngineOptions
        {
            Gen3Paths = gen3,
            BwPath = needsBw ? o.BwPath : null,
            GameOverrides = o.GameOverrides,
            Only = o.Only,
            StartBox = o.StartBox,
            FreeBox1 = o.FreeBox1,
            KeepBoxNames = o.KeepBoxNames,
            Fixes = o.Fixes,
            AlreadyTransferred = o.JournalPath is null ? new Dictionary<(uint, ushort, ushort), JournalEntry>() : Journal.Index(Journal.Load(o.JournalPath)),
        };

        if (o.Mode == "list")
        {
            var doc = Report.Write(Engine.List(engine) with { BackupDir = backupDir }, o.OutDir);
            Emit(o, doc);
            return ExitOk;
        }

        var plan = Engine.Plan(engine);
        if (o.Mode == "plan")
        {
            var doc = Report.Write(Report.FromPlan("plan", plan, backupDir, null), o.OutDir);
            Emit(o, doc);
            return plan.CanApply ? ExitOk : ExitBlocked;
        }

        // apply
        if (!plan.CanApply)
        {
            var doc = Report.Write(Report.FromPlan("plan", plan, backupDir, null), o.OutDir);
            Emit(o, doc);
            Log(o, Texts.N("cli.missingSlots", plan.Missing));
            return ExitBlocked;
        }

        int count = plan.ToTransfer.Count();
        if (!o.Yes)
        {
            if (o.Json)
                throw new UsageException(Texts.T("usage.jsonNeedsYes"));
            PrintSummary(Report.FromPlan("plan", plan, backupDir, null));
            Console.Write("\n" + Texts.T("cli.confirm", count, Path.GetFullPath(o.OutputPath)));
            var answer = Console.ReadLine()?.Trim().ToLowerInvariant();
            if (answer is null || !Texts.T("cli.confirmAnswers").Split('|').Contains(answer))
            {
                Console.WriteLine(Texts.T("cli.cancelled"));
                return ExitOk;
            }
        }

        var result = Applier.Apply(plan, o.OutputPath);
        // Journal: only after a verified write.
        if (result.Verified && o.JournalPath is not null)
        {
            Journal.Append(o.JournalPath, Journal.FromApply(plan, result));
            Log(o, Texts.T("cli.journalUpdated", Path.GetFullPath(o.JournalPath)));
        }
        var final = Report.Write(Report.FromPlan("apply", plan, backupDir, result), o.OutDir);
        Emit(o, final);
        return result.Verified ? ExitOk : ExitBlocked;
    }

    /// <summary>Read-only check of a Gen 1/2 save for Poké Transporter: nothing is written, except the backup.</summary>
    /// <summary>
    /// Reads one save of any game the advanced transfer knows (Gen 1 to 7) and shows its card: game, Trainer,
    /// badges, Pokédex, Pokémon. Read-only: nothing is written, not even a backup.
    /// </summary>
    private static int RunInfo(CliOptions o)
    {
        var path = o.SavePath!;
        if (!File.Exists(path))
            throw new SaveLoadException(Texts.T("error.fileNotFound", path));
        var s = SaveLoader.LoadAny(path).Summary;
        if (o.Json)
        {
            Console.WriteLine(Report.ToJson(new SaveInfoDocument { Save = s }));
            return ExitOk;
        }
        Console.WriteLine("• " + Texts.Pair(s.Id, Texts.Join([s.GameName, $"{s.TrainerName} ({s.Tid:00000})", s.Language, s.PlayTime, Texts.T("count.pokemon", s.PokemonCount)])));
        return ExitOk;
    }

    private static int RunVc(CliOptions o)
    {
        var path = o.SavePath!;
        if (!File.Exists(path))
            throw new SaveLoadException(Texts.T("error.fileNotFound", path));
        var backupDir = Backup.CopyInputs(o.BackupsDir, [path]);
        Log(o, Texts.T("cli.backup", backupDir));

        var doc = VirtualConsole.Check(path) with { BackupDir = backupDir };
        if (o.Json)
        {
            Console.WriteLine(Report.ToJson(doc));
            return ExitOk;
        }

        var s = doc.Save;
        Console.WriteLine("• " + Texts.Pair(s.Id, Texts.Join([s.GameName, $"{s.TrainerName} ({s.Tid:00000})", s.Language, s.PlayTime, Texts.T("count.pokemon", s.PokemonCount)])));
        Console.WriteLine(Texts.T("cli.vcTransferGame", doc.TransferGameName, s.Language));

        var sum = doc.Summary;
        Console.WriteLine("\n" + Texts.Pair(Texts.T("cli.vcBox1"), Texts.Join([Texts.T("count.pokemon", sum.Box1Total), Texts.N("count.transferable", sum.Box1Ok), Texts.N("count.refused", sum.Box1Refused)])));
        foreach (var m in doc.Mons.Where(m => m.InBox1))
            PrintVcMon(m);
        var others = doc.Mons.Where(m => !m.InBox1).ToList();
        if (others.Count > 0)
        {
            Console.WriteLine("\n" + Texts.T("cli.vcOthers"));
            foreach (var m in others)
                PrintVcMon(m);
        }
        Console.WriteLine("\n" + Texts.T("cli.vcNote"));
        foreach (var w in doc.Warnings)
            Console.WriteLine($"\n⚠️  {w}");
        return ExitOk;
    }

    /// <summary>
    /// Advanced transfer: Gen 1/2 → Sun/Moon/Ultra Sun/Ultra Moon, or Gen 3 … 7 → a later game (or a trade within one
    /// generation), along the official route. Without --output: simulation, nothing is written but the backup.
    /// With --output: writes a new Gen 7 save (asks first, unless --yes), then the journal.
    /// </summary>
    private static int RunSm(CliOptions o)
    {
        foreach (var p in new[] { o.SavePath!, o.TargetPath! })
            if (!File.Exists(p))
                throw new SaveLoadException(Texts.T("error.fileNotFound", p));
        var backupDir = Backup.CopyInputs(o.BackupsDir, [o.SavePath!, o.TargetPath!]);
        Log(o, Texts.T("cli.backup", backupDir));

        var journal = o.JournalPath is null ? null : Journal.Index(Journal.Load(o.JournalPath));
        var plan = Hop.Plan(o.SavePath!, o.TargetPath!, journal);
        var doc = plan.Doc with { BackupDir = backupDir };
        if (o.Output is null || !plan.CanApply)
        {
            EmitSm(o, doc);
            return o.Output is null || plan.CanApply ? ExitOk : ExitBlocked;
        }

        if (!o.Yes)
        {
            if (o.Json)
                throw new UsageException(Texts.T("usage.jsonNeedsYes"));
            EmitSm(o, doc);
            Console.Write("\n" + Texts.T("cli.confirm", plan.ToTransfer.Count(), Path.GetFullPath(o.Output)));
            var answer = Console.ReadLine()?.Trim().ToLowerInvariant();
            if (answer is null || !Texts.T("cli.confirmAnswers").Split('|').Contains(answer))
            {
                Console.WriteLine(Texts.T("cli.cancelled"));
                return ExitOk;
            }
        }

        var result = SunMoon.Apply(plan, o.Output);
        if (result.Verified && o.JournalPath is not null)
        {
            Journal.Append(o.JournalPath, SunMoon.JournalEntries(plan, result));
            Log(o, Texts.T("cli.journalUpdated", Path.GetFullPath(o.JournalPath)));
        }
        var final = doc with { Mode = "sm-apply", Apply = result };
        if (o.Json)
            Console.WriteLine(Report.ToJson(final));
        else if (result.Verified)
            Console.WriteLine(Texts.T("cli.smWritten", result.Written, result.OutputPath));
        else
            foreach (var e in result.VerificationErrors)
                Console.WriteLine($"❌ {e}");
        return result.Verified ? ExitOk : ExitBlocked;
    }

    private static void EmitSm(CliOptions o, SmReportDocument doc)
    {
        if (o.Json)
        {
            Console.WriteLine(Report.ToJson(doc));
            return;
        }
        foreach (var s in new[] { doc.Save, doc.Target })
            Console.WriteLine("• " + Texts.Pair(s.Id, Texts.Join([s.GameName, $"{s.TrainerName} ({s.Tid:00000})", s.Language, s.PlayTime, Texts.T("count.pokemon", s.PokemonCount)])));
        if (doc.Save.Kind is "gen1" or "gen2")
            Console.WriteLine(Texts.T("cli.vcTransferGame", doc.TransferGameName, doc.Save.Language));
        Console.WriteLine(Texts.T("cli.smTarget", doc.Target.GameName, doc.Summary.FreeSlots) + "\n");
        foreach (var m in doc.Mons.Where(m => m.Target is not null))
        {
            var t = m.Transported;
            var becomes = t is null ? "" : $"  ({Texts.T("cli.vcBecomes", t.Nature, t.Ability)}{(t.HiddenAbility ? " " + Texts.T("cli.vcHidden") : "")})";
            Console.WriteLine($"     {Pad(m.Id, 22)} {Pad(m.Info.SpeciesName, 12)} {Texts.T("common.level", $"{m.Info.Level,3}")}{(m.Info.IsShiny ? " ✨" : "")}  {Texts.T("cli.smGoes", m.Target)}{becomes}");
        }
        var stays = doc.Mons.Where(m => m.Target is null).ToList();
        if (stays.Count > 0)
        {
            Console.WriteLine("\n" + Texts.T("cli.smStays"));
            foreach (var m in stays)
                PrintVcMon(m);
        }
        foreach (var w in doc.Warnings)
            Console.WriteLine($"\n⚠️  {w}");
    }

    private static void PrintVcMon(VcMon m)
    {
        var badge = m.Status == MonStatus.Refused ? "❌" : "  ";
        var line = $"  {badge} {Pad(m.Id, 22)} {Pad(m.Info.SpeciesName, 12)} {Texts.T("common.level", $"{m.Info.Level,3}")}{(m.Info.IsShiny ? " ✨" : "")}";
        if (m.Reasons.Count > 0)
            line += "  → " + m.Reasons[0].Message;
        else if (m.Transported is { } t)
            line += "  → " + Texts.T("cli.vcBecomes", t.Nature, t.Ability) + (t.HiddenAbility ? " " + Texts.T("cli.vcHidden") : "");
        Console.WriteLine(line);
        foreach (var r in m.Reasons.Skip(1))
            Console.WriteLine($"       → {r.Message}");
    }

    private static void Emit(CliOptions o, ReportDocument doc)
    {
        if (o.Json)
        {
            Console.WriteLine(Report.ToJson(doc));
            return;
        }
        PrintSummary(doc);
        Console.WriteLine("\n" + Texts.T("cli.report", Path.GetFullPath(Path.Combine(o.OutDir, "report.md"))));
    }

    private static void PrintSummary(ReportDocument d)
    {
        foreach (var s in d.Gen3Saves.Append(d.BwSave).OfType<SaveSummary>())
            Console.WriteLine("• " + Texts.Pair(s.Id, Texts.Join([s.GameName, $"{s.TrainerName} ({s.Tid:00000}/{s.Sid:00000})", s.Language, s.PlayTime, Texts.T("count.pokemon", s.PokemonCount)])));
        Console.WriteLine();

        if (d.Mode == "list")
        {
            foreach (var g in d.Mons.Where(m => m.Status != MonStatus.NotSelected).GroupBy(m => m.Source.SaveId))
            {
                Console.WriteLine(Texts.Pair(g.Key, "").TrimEnd());
                foreach (var m in g)
                {
                    var badge = m.Status == MonStatus.Refused ? (m.HmMoves.Count > 0 ? "⚠️ " : "❌") : "  ";
                    Console.WriteLine($"  {badge} {Pad(m.Id, 22)} {Pad(m.Info.SpeciesName, 12)} {Texts.T("common.level", $"{m.Info.Level,3}")}{(m.Info.IsShiny ? " ✨" : "")}{(m.Reasons.Count > 0 ? "  → " + m.Reasons[0].Message : "")}");
                }
            }
        }
        else if (d.Summary is { } sum)
        {
            foreach (var c in sum.PerSave)
                Console.WriteLine(Texts.Pair(c.SaveId, Texts.Join([Texts.N("count.transferable", c.Ok), Texts.N("count.refused", c.Refused), Texts.N("count.duplicates", c.Duplicates)])));
            Console.WriteLine("\n" + Texts.N("cli.total", sum.FreeSlotsBefore, sum.Transferred, sum.FreeSlotsAfter));
            foreach (var m in d.Mons.Where(m => m.Status == MonStatus.Refused))
                Console.WriteLine("  ❌ " + Texts.Pair($"{m.Id} {m.Info.SpeciesName}", string.Join(" / ", m.Reasons.Select(r => r.Message))));
            if (d.TransporterPlan is { PassCount: > 0 } tp)
                Console.WriteLine("\n" + Texts.N("cli.transporter", tp.PassCount, Texts.Join(tp.Passes.Select(p => Texts.T("cli.transporterBox", p.Box, p.BoxName)))));
        }

        foreach (var w in d.Warnings)
            Console.WriteLine($"\n⚠️  {w}");

        if (d.Apply is { } a)
        {
            Console.WriteLine("\n" + Texts.T("cli.saveWritten", a.OutputPath));
            Console.WriteLine(Report.VerificationLine(a));
            foreach (var e in a.VerificationErrors)
                Console.WriteLine($"  - {e}");
        }
    }

    /// <summary>Pads to a number of terminal columns: Japanese characters take two.</summary>
    internal static string Pad(string s, int width) => s + new string(' ', Math.Max(0, width - s.Sum(c => c >= 'ᄀ' ? 2 : 1)));

    private static void Log(CliOptions o, string message)
    {
        if (o.Json)
            Console.Error.WriteLine(message);
        else
            Console.WriteLine(message);
    }

    private static int Fail(bool json, string code, string message, int exit, bool showHelp = false)
    {
        if (json)
        {
            Console.WriteLine(Report.ToJson(new ErrorDocument(code, message)));
        }
        else
        {
            Console.Error.WriteLine(Texts.T("cli.error", message));
            if (showHelp)
                Console.Error.WriteLine("\n" + CliOptions.HelpText());
        }
        return exit;
    }
}

public sealed class UsageException(string message) : Exception(message);

public sealed class CliOptions
{
    public string Mode { get; private set; } = "plan";
    public bool Help { get; private set; }
    public bool Json { get; private set; }
    public bool Yes { get; private set; }
    public string Gen3Dir { get; private set; } = Path.Combine("saves", "gen3");
    public string BwPath { get; private set; } = Path.Combine("saves", "bw.sav");
    public bool BwExplicit { get; private set; }
    public List<string> Gen3Files { get; } = [];
    public string OutDir { get; private set; } = "out";
    public string? Output { get; private set; }
    public string BackupsDir { get; private set; } = "backups";
    public string? From { get; private set; }
    /// <summary>Gen 1/2 save checked by the <c>vc</c> mode.</summary>
    public string? SavePath { get; private set; }
    /// <summary>Sun/Moon save of the <c>sm</c> mode.</summary>
    public string? TargetPath { get; private set; }
    public HashSet<string>? Only { get; private set; }
    public int StartBox { get; private set; } = EngineOptions.DefaultStartBox;
    public bool FreeBox1 { get; private set; }
    public bool KeepBoxNames { get; private set; }
    public string? JournalPath { get; private set; }
    public Dictionary<string, MonFix> Fixes { get; } = new(StringComparer.OrdinalIgnoreCase);
    public Dictionary<string, string> GameOverrides { get; } = new(StringComparer.OrdinalIgnoreCase);

    public string OutputPath => Output ?? Path.Combine(OutDir, "bw_modified.sav");

    private const int HelpColumn = 28;

    /// <summary>Help text in the current language. Continuation lines are aligned with the descriptions.</summary>
    public static string HelpText()
    {
        string file = $"<{Texts.T("help.metaFile")}>", folder = $"<{Texts.T("help.metaFolder")}>", list = $"<{Texts.T("help.metaList")}>";
        (string Syntax, string Description)[] modes =
        [
            ("list", Texts.T("help.list")),
            ("plan", Texts.T("help.plan")),
            ("apply", Texts.T("help.apply")),
            ("vc", Texts.T("help.vc")),
            ("sm", Texts.T("help.sm")),
            ("info", Texts.T("help.info")),
        ];
        (string Syntax, string Description)[] options =
        [
            ($"--gen3-dir {folder}", Texts.T("help.gen3Dir")),
            ($"--gen3 {file}", Texts.T("help.gen3")),
            ($"--from {file}", Texts.T("help.from")),
            ($"--bw {file}", Texts.T("help.bw")),
            ($"--save {file}", Texts.T("help.save")),
            ($"--target {file}", Texts.T("help.target")),
            ($"--out {folder}", Texts.T("help.out")),
            ($"--output {file}", Texts.T("help.output")),
            ($"--backups {folder}", Texts.T("help.backups")),
            ($"--only {list}", Texts.T("help.only")),
            ("--selection <json>", Texts.T("help.selection")),
            ("--start-box <N>", Texts.T("help.startBox")),
            ("--free-box1", Texts.T("help.freeBox1")),
            ("--keep-box-names", Texts.T("help.keepBoxNames", Texts.T("transporter.boxName", 1), Texts.T("transporter.boxName", 2))),
            ($"--journal {file}", Texts.T("help.journal")),
            ($"--game {file}=<{Texts.T("help.metaGame")}>", Texts.T("help.game")),
            ($"--lang <{Texts.T("help.metaLanguage")}>", Texts.T("help.lang", string.Join(", ", Texts.Languages))),
            ("--json", Texts.T("help.json")),
            ("--yes", Texts.T("help.yes")),
            ("-h, --help", Texts.T("help.help")),
        ];

        var lines = new List<string> { Texts.T("help.title"), "", Texts.T("help.usage"), "", Texts.T("help.modes") };
        lines.AddRange(modes.Select(Line));
        lines.AddRange(["", Texts.T("help.options")]);
        lines.AddRange(options.Select(Line));
        return string.Join("\n", lines);

        static string Line((string Syntax, string Description) o)
            => $"  {Program.Pad(o.Syntax, HelpColumn - 1)} {o.Description.Replace("\n", "\n" + new string(' ', HelpColumn + 2))}";
    }

    /// <summary>
    /// Language given by --lang (the last one if repeated), English by default.
    /// Read on its own, before <see cref="Parse"/>: it decides the language of the other argument errors.
    /// </summary>
    public static string ResolveLanguage(string[] args)
    {
        var language = Texts.DefaultLanguage;
        for (int i = 0; i < args.Length; i++)
        {
            if (args[i] != "--lang")
                continue;
            if (i + 1 >= args.Length || args[i + 1].StartsWith("--"))
                throw new UsageException(Texts.T("usage.needsValue", "--lang"));
            var value = args[++i];
            language = Texts.Languages.FirstOrDefault(l => l.Equals(value, StringComparison.OrdinalIgnoreCase))
                ?? throw new UsageException(Texts.T("usage.unknownLanguage", value, string.Join(", ", Texts.Languages)));
        }
        return language;
    }

    public static CliOptions Parse(string[] args)
    {
        var o = new CliOptions();
        bool modeSet = false;
        void SetMode(string m)
        {
            if (modeSet && o.Mode != m)
                throw new UsageException(Texts.T("usage.modes", o.Mode, m));
            o.Mode = m;
            modeSet = true;
        }

        for (int i = 0; i < args.Length; i++)
        {
            var a = args[i];
            string Next()
            {
                if (i + 1 >= args.Length || args[i + 1].StartsWith("--"))
                    throw new UsageException(Texts.T("usage.needsValue", a));
                return args[++i];
            }

            switch (a)
            {
                case "list" or "plan" or "apply" or "vc" or "sm" or "info": SetMode(a); break;
                case "--dry-run": SetMode("plan"); break;
                case "--apply": SetMode("apply"); break;
                case "-h" or "--help": o.Help = true; break;
                case "--lang": Next(); break; // already handled by ResolveLanguage
                case "--json": o.Json = true; break;
                case "--yes" or "-y": o.Yes = true; break;
                case "--gen3-dir": o.Gen3Dir = Next(); break;
                case "--from": o.From = Next(); break;
                case "--bw": o.BwPath = Next(); o.BwExplicit = true; break;
                case "--save": o.SavePath = Next(); break;
                case "--target": o.TargetPath = Next(); break;
                case "--gen3": o.Gen3Files.Add(Next()); break;
                case "--out": o.OutDir = Next(); break;
                case "--journal": o.JournalPath = Next(); break;
                case "--output": o.Output = Next(); break;
                case "--backups": o.BackupsDir = Next(); break;
                case "--only": o.AddOnly(Next().Split(',', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries)); break;
                case "--selection": o.ReadSelection(Next()); break;
                case "--free-box1": o.FreeBox1 = true; break;
                case "--keep-box-names": o.KeepBoxNames = true; break;
                case "--start-box":
                    if (!int.TryParse(Next(), out var box) || box < 1)
                        throw new UsageException(Texts.T("usage.startBox"));
                    o.StartBox = box;
                    break;
                case "--game":
                    var kv = Next().Split('=', 2);
                    if (kv.Length != 2 || kv[0].Length == 0 || kv[1].Length == 0)
                        throw new UsageException(Texts.T("usage.game"));
                    o.GameOverrides[kv[0]] = kv[1];
                    break;
                default:
                    throw new UsageException(Texts.T("usage.unknownArgument", a));
            }
        }
        if (o.Mode == "vc" && o.SavePath is null && !o.Help)
            throw new UsageException(Texts.T("usage.vcNeedsSave"));
        if (o.Mode == "info" && o.SavePath is null && !o.Help)
            throw new UsageException(Texts.T("usage.infoNeedsSave"));
        if (o.Mode == "sm" && (o.SavePath is null || o.TargetPath is null) && !o.Help)
            throw new UsageException(Texts.T("usage.smNeedsSaves"));
        if (o.Mode is not ("vc" or "sm" or "info") && o.SavePath is not null)
            throw new UsageException(Texts.T("usage.saveOnlyVc"));
        if (o.Mode != "sm" && o.TargetPath is not null)
            throw new UsageException(Texts.T("usage.targetOnlySm"));
        return o;
    }

    private void AddOnly(IEnumerable<string> ids)
    {
        Only ??= new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        foreach (var id in ids)
            Only.Add(SlotRef.NormalizeId(id));
    }

    private void ReadSelection(string path)
    {
        if (!File.Exists(path))
            throw new UsageException(Texts.T("usage.selectionNotFound", path));
        try
        {
            using var doc = JsonDocument.Parse(File.ReadAllText(path));
            var root = doc.RootElement;
            var only = root;
            if (root.ValueKind == JsonValueKind.Object)
            {
                if (root.TryGetProperty("fixes", out var fixes))
                    ReadFixes(path, fixes);
                if (!root.TryGetProperty("only", out only))
                    return;
                if (only.ValueKind == JsonValueKind.Null)
                    return;
            }
            if (only.ValueKind != JsonValueKind.Array)
                throw new UsageException(Texts.T("usage.selectionArray", path));
            AddOnly(only.EnumerateArray().Select(e => e.GetString() ?? throw new UsageException(Texts.T("usage.selectionInvalidId", path))).ToList());
        }
        catch (JsonException e)
        {
            throw new UsageException(Texts.T("usage.selectionInvalidJson", path, e.Message));
        }
        catch (InvalidOperationException e)
        {
            throw new UsageException(Texts.T("usage.selectionUnexpectedJson", path, e.Message));
        }
    }

    private void ReadFixes(string path, JsonElement fixes)
    {
        if (fixes.ValueKind != JsonValueKind.Object)
            throw new UsageException(Texts.T("usage.fixesObject", path));
        foreach (var p in fixes.EnumerateObject())
        {
            var f = p.Value;
            if (f.ValueKind != JsonValueKind.Object)
                throw new UsageException(Texts.T("usage.fixInvalid", path, p.Name));
            foreach (var key in f.EnumerateObject().Select(x => x.Name))
                if (key is not ("forgetHms" or "replacement" or "removeMail"))
                    throw new UsageException(Texts.T("usage.fixUnknownField", path, p.Name, key));
            ushort? replacement = null;
            if (f.TryGetProperty("replacement", out var r) && r.ValueKind != JsonValueKind.Null)
            {
                if (!r.TryGetUInt16(out var move) || move == 0)
                    throw new UsageException(Texts.T("usage.fixReplacement", path, p.Name));
                replacement = move;
            }
            Fixes[SlotRef.NormalizeId(p.Name)] = new MonFix
            {
                ForgetHms = f.TryGetProperty("forgetHms", out var h) && h.GetBoolean(),
                RemoveMail = f.TryGetProperty("removeMail", out var m) && m.GetBoolean(),
                Replacement = replacement,
            };
        }
    }

    public List<string> ResolveGen3Paths()
    {
        if (Gen3Files.Count > 0)
        {
            if (From is not null)
                throw new UsageException(Texts.T("usage.gen3AndFrom"));
            var missing = Gen3Files.FirstOrDefault(f => !File.Exists(f));
            if (missing is not null)
                throw new SaveLoadException(Texts.T("error.gen3NotFound", missing));
            return Gen3Files.Distinct().ToList();
        }
        if (From is not null)
        {
            if (!File.Exists(From))
                throw new SaveLoadException(Texts.T("error.gen3NotFound", From));
            return [From];
        }
        if (!Directory.Exists(Gen3Dir))
            throw new SaveLoadException(Texts.T("error.gen3DirNotFound", Gen3Dir));
        var files = Directory.EnumerateFiles(Gen3Dir)
            .Where(f => Path.GetExtension(f).Equals(".sav", StringComparison.OrdinalIgnoreCase))
            .OrderBy(f => f, StringComparer.OrdinalIgnoreCase)
            .ToList();
        if (files.Count == 0)
            throw new SaveLoadException(Texts.T("error.gen3DirEmpty", Gen3Dir));
        return files;
    }
}

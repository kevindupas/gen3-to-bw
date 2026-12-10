using System.Text.Json;
using Gen3ToBw.Core;

namespace Gen3ToBw.Cli;

public static class Program
{
    public const int ExitOk = 0;
    public const int ExitError = 1;
    public const int ExitUsage = 2;
    public const int ExitBlocked = 3; // pas assez de place, ou vérification échouée

    public static int Main(string[] args)
    {
        Console.OutputEncoding = System.Text.Encoding.UTF8;
        CliOptions o;
        try
        {
            o = CliOptions.Parse(args);
        }
        catch (UsageException e)
        {
            return Fail(args.Contains("--json"), "usage", e.Message, ExitUsage, showHelp: true);
        }

        if (o.Help)
        {
            Console.WriteLine(CliOptions.HelpText);
            return ExitOk;
        }

        try
        {
            return Run(o);
        }
        catch (Exception e) when (e is SaveLoadException or InvalidOperationException or IOException or UsageException)
        {
            return Fail(o.Json, e is UsageException ? "usage" : "erreur", e.Message, e is UsageException ? ExitUsage : ExitError);
        }
    }

    private static int Run(CliOptions o)
    {
        var gen3 = o.ResolveGen3Paths();
        bool needsBw = o.Mode != "list" || o.BwExplicit;
        if (needsBw && !File.Exists(o.BwPath))
            throw new SaveLoadException($"{o.BwPath} : save Noir/Blanc introuvable (option --bw).");

        // Avant tout traitement : copie horodatée de toutes les saves d'entrée.
        var inputs = needsBw ? gen3.Append(o.BwPath) : gen3;
        var backupDir = Backup.CopyInputs(o.BackupsDir, inputs);
        Log(o, $"Copie de sauvegarde : {backupDir}");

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
            Log(o, $"Il manque {plan.Missing} emplacement(s) dans Noir/Blanc : rien n'a été écrit.");
            return ExitBlocked;
        }

        int count = plan.ToTransfer.Count();
        if (!o.Yes)
        {
            if (o.Json)
                throw new UsageException("apply avec --json demande --yes (pas de question interactive en mode JSON).");
            PrintSummary(Report.FromPlan("plan", plan, backupDir, null));
            Console.Write($"\nÉcrire {count} Pokémon dans {Path.GetFullPath(o.OutputPath)} ? Tape « oui » pour confirmer : ");
            var answer = Console.ReadLine()?.Trim().ToLowerInvariant();
            if (answer is not ("oui" or "o"))
            {
                Console.WriteLine("Annulé : rien n'a été écrit.");
                return ExitOk;
            }
        }

        var result = Applier.Apply(plan, o.OutputPath);
        // Journal : seulement après une écriture vérifiée.
        if (result.Verified && o.JournalPath is not null)
        {
            Journal.Append(o.JournalPath, Journal.FromApply(plan, result));
            Log(o, $"Journal des transferts mis à jour : {Path.GetFullPath(o.JournalPath)}");
        }
        var final = Report.Write(Report.FromPlan("apply", plan, backupDir, result), o.OutDir);
        Emit(o, final);
        return result.Verified ? ExitOk : ExitBlocked;
    }

    private static void Emit(CliOptions o, ReportDocument doc)
    {
        if (o.Json)
        {
            Console.WriteLine(Report.ToJson(doc));
            return;
        }
        PrintSummary(doc);
        Console.WriteLine($"\nRapport : {Path.GetFullPath(Path.Combine(o.OutDir, "report.md"))}");
    }

    private static void PrintSummary(ReportDocument d)
    {
        foreach (var s in d.Gen3Saves.Append(d.BwSave).OfType<SaveSummary>())
            Console.WriteLine($"• {s.Id} : {s.GameName}, {s.TrainerName} ({s.Tid:00000}/{s.Sid:00000}), {s.Language}, {s.PlayTime}, {s.PokemonCount} Pokémon");
        Console.WriteLine();

        if (d.Mode == "list")
        {
            foreach (var g in d.Mons.Where(m => m.Status != MonStatus.NotSelected).GroupBy(m => m.Source.SaveId))
            {
                Console.WriteLine($"{g.Key} :");
                foreach (var m in g)
                {
                    var badge = m.Status == MonStatus.Refused ? (m.HmMoves.Count > 0 ? "⚠️ " : "❌") : "  ";
                    Console.WriteLine($"  {badge} {m.Id,-22} {m.Info.SpeciesName,-12} niv. {m.Info.Level,3}{(m.Info.IsShiny ? " ✨" : "")}{(m.Reasons.Count > 0 ? "  → " + m.Reasons[0].Message : "")}");
                }
            }
        }
        else if (d.Summary is { } sum)
        {
            foreach (var c in sum.PerSave)
                Console.WriteLine($"{c.SaveId} : {c.Ok} transférables, {c.Refused} refusés, {c.Duplicates} doublons");
            Console.WriteLine($"\nTotal : {sum.Transferred} Pokémon, {sum.FreeSlotsBefore} places libres → {sum.FreeSlotsAfter} après.");
            foreach (var m in d.Mons.Where(m => m.Status == MonStatus.Refused))
                Console.WriteLine($"  ❌ {m.Id} {m.Info.SpeciesName} : {string.Join(" / ", m.Reasons.Select(r => r.Message))}");
            if (d.TransporterPlan is { PassCount: > 0 } tp)
                Console.WriteLine($"\nPoké Transporter : {tp.PassCount} passage(s), boîtes {string.Join(", ", tp.Passes.Select(p => $"{p.Box} « {p.BoxName} »"))}.");
        }

        foreach (var w in d.Warnings)
            Console.WriteLine($"\n⚠️  {w}");

        if (d.Apply is { } a)
        {
            Console.WriteLine($"\nSave écrite : {a.OutputPath}");
            Console.WriteLine(a.Verified ? "Vérification aller-retour : ✅ OK" : "Vérification aller-retour : ❌ ÉCHEC");
            foreach (var e in a.VerificationErrors)
                Console.WriteLine($"  - {e}");
        }
    }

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
            Console.Error.WriteLine($"Erreur : {message}");
            if (showHelp)
                Console.Error.WriteLine("\n" + CliOptions.HelpText);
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
    public HashSet<string>? Only { get; private set; }
    public int StartBox { get; private set; } = EngineOptions.DefaultStartBox;
    public bool FreeBox1 { get; private set; }
    public bool KeepBoxNames { get; private set; }
    public string? JournalPath { get; private set; }
    public Dictionary<string, MonFix> Fixes { get; } = new(StringComparer.OrdinalIgnoreCase);
    public Dictionary<string, string> GameOverrides { get; } = new(StringComparer.OrdinalIgnoreCase);

    public string OutputPath => Output ?? Path.Combine(OutDir, "bw_modified.sav");

    public const string HelpText = """
        gen3-to-bw : transfert des Pokémon 3G (RSE, RFVF) vers Noir/Blanc (1 ou 2)

        Usage : gen3-to-bw [list|plan|apply] [options]

        Modes :
          list                 Inventaire des saves 3G, sans conversion
          plan                 (défaut, ou --dry-run) Conversion + légalité + placement simulé, aucune écriture de save
          apply                (ou --apply) Comme plan, puis écrit la save modifiée (confirmation, sauf --yes)

        Options :
          --gen3-dir <dossier> Saves 3G (défaut : ./saves/gen3)
          --gen3 <fichier>     Save 3G à traiter (répétable ; remplace --gen3-dir)
          --from <fichier>     Ne traiter qu'une seule save 3G
          --bw <fichier>       Save Noir/Blanc (défaut : ./saves/bw.sav), jamais modifiée ; facultative pour list
          --out <dossier>      Dossier de sortie (défaut : ./out)
          --output <fichier>   Save écrite (défaut : ./out/bw_modified.sav)
          --backups <dossier>  Copies de sauvegarde (défaut : ./backups)
          --only <liste>       Sélection : save:boîte:emplacement ou save:equipe:n, séparés par des virgules
          --selection <json>   Sélection depuis un fichier JSON : tableau d'identifiants, ou
                               { "only": [...], "fixes": { "<id>": { "forgetHms": true, "replacement": 33, "removeMail": true } } }
                               (corrections : oublier les CS, réapprendre une attaque de niveau, retirer la Lettre)
          --start-box <N>      Boîte de départ dans Noir/Blanc (défaut : 2, la boîte 1 reste libre pour Poké Transporter)
          --free-box1          Commencer dans la boîte 1 ; si elle est occupée, son contenu est déplacé tel quel
                               dans la dernière boîte vide (prioritaire sur --start-box)
          --keep-box-names     Ne renommer aucune boîte (sinon : « Envoi 1 », « Envoi 2 »…)
          --journal <fichier>  Journal des transferts : les Pokémon déjà transférés sont ignorés,
                               et ceux écrits par apply (vérifiés) y sont ajoutés
          --game <fich>=<jeu>  Préciser le jeu d'une save ambiguë : FR, LG, R ou S (répétable)
          --json               Sortie JSON sur stdout (pour l'interface)
          --yes                Pas de confirmation pour apply
          -h, --help           Cette aide
        """;

    public static CliOptions Parse(string[] args)
    {
        var o = new CliOptions();
        bool modeSet = false;
        void SetMode(string m)
        {
            if (modeSet && o.Mode != m)
                throw new UsageException($"Modes incompatibles : {o.Mode} et {m}.");
            o.Mode = m;
            modeSet = true;
        }

        for (int i = 0; i < args.Length; i++)
        {
            var a = args[i];
            string Next()
            {
                if (i + 1 >= args.Length || args[i + 1].StartsWith("--"))
                    throw new UsageException($"{a} attend une valeur.");
                return args[++i];
            }

            switch (a)
            {
                case "list" or "plan" or "apply": SetMode(a); break;
                case "--dry-run": SetMode("plan"); break;
                case "--apply": SetMode("apply"); break;
                case "-h" or "--help": o.Help = true; break;
                case "--json": o.Json = true; break;
                case "--yes" or "-y": o.Yes = true; break;
                case "--gen3-dir": o.Gen3Dir = Next(); break;
                case "--from": o.From = Next(); break;
                case "--bw": o.BwPath = Next(); o.BwExplicit = true; break;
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
                        throw new UsageException("--start-box attend un numéro de boîte (1 ou plus).");
                    o.StartBox = box;
                    break;
                case "--game":
                    var kv = Next().Split('=', 2);
                    if (kv.Length != 2 || kv[0].Length == 0 || kv[1].Length == 0)
                        throw new UsageException("--game attend <fichier>=<jeu>, par exemple --game rouge.sav=FR.");
                    o.GameOverrides[kv[0]] = kv[1];
                    break;
                default:
                    throw new UsageException($"Argument inconnu : {a}");
            }
        }
        return o;
    }

    private void AddOnly(IEnumerable<string> ids)
    {
        Only ??= new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        foreach (var id in ids)
            Only.Add(id);
    }

    private void ReadSelection(string path)
    {
        if (!File.Exists(path))
            throw new UsageException($"{path} : fichier de sélection introuvable.");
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
                throw new UsageException($"{path} : un tableau d'identifiants est attendu.");
            AddOnly(only.EnumerateArray().Select(e => e.GetString() ?? throw new UsageException($"{path} : identifiant invalide.")).ToList());
        }
        catch (JsonException e)
        {
            throw new UsageException($"{path} : JSON invalide ({e.Message}).");
        }
        catch (InvalidOperationException e)
        {
            throw new UsageException($"{path} : JSON inattendu ({e.Message}).");
        }
    }

    private void ReadFixes(string path, JsonElement fixes)
    {
        if (fixes.ValueKind != JsonValueKind.Object)
            throw new UsageException(path + " : « fixes » doit être un objet (identifiant → correction).");
        foreach (var p in fixes.EnumerateObject())
        {
            var f = p.Value;
            if (f.ValueKind != JsonValueKind.Object)
                throw new UsageException($"{path} : correction de {p.Name} invalide.");
            foreach (var key in f.EnumerateObject().Select(x => x.Name))
                if (key is not ("forgetHms" or "replacement" or "removeMail"))
                    throw new UsageException($"{path} : correction de {p.Name} : champ inconnu « {key} ».");
            ushort? replacement = null;
            if (f.TryGetProperty("replacement", out var r) && r.ValueKind != JsonValueKind.Null)
            {
                if (!r.TryGetUInt16(out var move) || move == 0)
                    throw new UsageException($"{path} : correction de {p.Name} : « replacement » doit être un identifiant d'attaque.");
                replacement = move;
            }
            Fixes[p.Name] = new MonFix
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
                throw new UsageException("--gen3 et --from ne vont pas ensemble.");
            var missing = Gen3Files.FirstOrDefault(f => !File.Exists(f));
            if (missing is not null)
                throw new SaveLoadException($"{missing} : save 3G introuvable.");
            return Gen3Files.Distinct().ToList();
        }
        if (From is not null)
        {
            if (!File.Exists(From))
                throw new SaveLoadException($"{From} : save 3G introuvable.");
            return [From];
        }
        if (!Directory.Exists(Gen3Dir))
            throw new SaveLoadException($"{Gen3Dir} : dossier des saves 3G introuvable.");
        var files = Directory.EnumerateFiles(Gen3Dir)
            .Where(f => Path.GetExtension(f).Equals(".sav", StringComparison.OrdinalIgnoreCase))
            .OrderBy(f => f, StringComparer.OrdinalIgnoreCase)
            .ToList();
        if (files.Count == 0)
            throw new SaveLoadException($"{Gen3Dir} : aucune save .sav trouvée.");
        return files;
    }
}

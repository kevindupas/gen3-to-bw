using System.Text;
using System.Text.Encodings.Web;
using System.Text.Json;
using System.Text.Json.Serialization;

namespace Gen3ToBw.Core;

public sealed record SaveCounts(string SaveId, int Total, int Ok, int Refused, int Duplicates, int NotSelected);

public sealed record ReportSummary(
    IReadOnlyList<SaveCounts> PerSave,
    int Transferred,
    int Refused,
    int Duplicates,
    int FreeSlotsBefore,
    int FreeSlotsAfter,
    int Missing,
    int ItemsRemoved);

/// <summary>Stable document written to report.json, and to stdout with --json.</summary>
public sealed record ReportDocument
{
    public const int CurrentSchemaVersion = 2;

    public int SchemaVersion { get; init; } = CurrentSchemaVersion;
    public required string Mode { get; init; } // list | plan | apply
    public required DateTime GeneratedAt { get; init; }
    public required IReadOnlyList<SaveSummary> Gen3Saves { get; init; }
    public SaveSummary? BwSave { get; init; }
    public required IReadOnlyList<MonResult> Mons { get; init; }
    public ReportSummary? Summary { get; init; }
    public int? StartBox { get; init; }
    public bool? NationalDexUnlocked { get; init; }
    public required IReadOnlyList<string> Warnings { get; init; }
    public string? BackupDir { get; init; }
    public ApplyInfo? Apply { get; init; }
    /// <summary>Black/White boxes before the transfer (occupied slots).</summary>
    public IReadOnlyList<BwBox>? BwBoxes { get; init; }
    /// <summary>Species present in Black/White before the transfer (boxes and party).</summary>
    public IReadOnlyList<int>? BwSpecies { get; init; }
    /// <summary>Absolute path of report.md.</summary>
    public string? ReportPath { get; init; }
    /// <summary>Poké Transporter trips (plan and apply).</summary>
    public TransporterPlan? TransporterPlan { get; init; }
}

public sealed record ApplyInfo(string OutputPath, string Sha256, int Written, bool Verified, IReadOnlyList<string> VerificationErrors);

public sealed record ErrorDocument(string Error, string Message, int SchemaVersion = ReportDocument.CurrentSchemaVersion);

public static class Report
{
    private static readonly UTF8Encoding Utf8NoBom = new(encoderShouldEmitUTF8Identifier: false);

    public static readonly JsonSerializerOptions Json = new()
    {
        PropertyNamingPolicy = JsonNamingPolicy.CamelCase,
        WriteIndented = true,
        Encoder = JavaScriptEncoder.UnsafeRelaxedJsonEscaping,
        DefaultIgnoreCondition = JsonIgnoreCondition.Never,
    };

    public static ReportDocument FromPlan(string mode, PlanResult plan, string? backupDir, ApplyResult? apply)
    {
        var perSave = plan.Gen3Saves.Select(s =>
        {
            var mons = plan.Mons.Where(m => m.Source.SaveId == s.Id).ToList();
            return new SaveCounts(s.Id, mons.Count,
                mons.Count(m => m.Status == MonStatus.Ok),
                mons.Count(m => m.Status == MonStatus.Refused),
                mons.Count(m => m.Status == MonStatus.Duplicate),
                mons.Count(m => m.Status == MonStatus.NotSelected));
        }).ToList();
        int ok = plan.Mons.Count(m => m.Status == MonStatus.Ok);
        var summary = new ReportSummary(perSave, ok,
            plan.Mons.Count(m => m.Status == MonStatus.Refused),
            plan.Mons.Count(m => m.Status == MonStatus.Duplicate),
            plan.FreeSlots,
            Math.Max(0, plan.FreeSlots - ok),
            plan.Missing,
            plan.Mons.Count(m => m.Status == MonStatus.Ok && m.Item is { Kept: false }));

        return new ReportDocument
        {
            Mode = mode,
            GeneratedAt = DateTime.Now,
            Gen3Saves = plan.Gen3Saves,
            BwSave = plan.BwSave,
            Mons = plan.Mons,
            Summary = summary,
            StartBox = plan.StartBox,
            NationalDexUnlocked = plan.NationalDexUnlocked,
            Warnings = plan.Warnings,
            BackupDir = backupDir,
            BwBoxes = SaveLoader.GetBwBoxes(plan.Bw.Sav),
            BwSpecies = SaveLoader.GetSpecies(plan.Bw.Sav),
            TransporterPlan = plan.Transporter,
            Apply = apply is null ? null : new ApplyInfo(apply.OutputPath, apply.Sha256, apply.Written, apply.Verified, apply.VerificationErrors),
        };
    }

    public static string ToJson(object doc) => JsonSerializer.Serialize(doc, doc.GetType(), Json);

    /// <summary>Writes report.json and report.md; returns the document completed with the report path.</summary>
    public static ReportDocument Write(ReportDocument doc, string outDir)
    {
        Directory.CreateDirectory(outDir);
        doc = doc with { ReportPath = Path.GetFullPath(Path.Combine(outDir, "report.md")) };
        File.WriteAllText(Path.Combine(outDir, "report.json"), ToJson(doc), Utf8NoBom);
        File.WriteAllText(Path.Combine(outDir, "report.md"), ToMarkdown(doc), Utf8NoBom);
        return doc;
    }

    public static string ToMarkdown(ReportDocument d)
    {
        var sb = new StringBuilder();
        var title = d.Mode switch
        {
            "apply" => Texts.T("report.titleApply"),
            "plan" => Texts.T("report.titlePlan"),
            _ => Texts.T("report.titleList"),
        };
        sb.AppendLine($"# {Texts.Pair("gen3-to-bw", title)}");
        sb.AppendLine();
        sb.AppendLine(Texts.T("report.generated", Texts.Date(d.GeneratedAt), Texts.Time(d.GeneratedAt)));
        sb.AppendLine();

        if (d.Warnings.Count > 0)
        {
            sb.AppendLine($"## ⚠️ {Texts.T("report.warnings")}");
            sb.AppendLine();
            foreach (var w in d.Warnings)
                sb.AppendLine($"- {w}");
            sb.AppendLine();
        }

        sb.AppendLine($"## {Texts.T("report.saves")}");
        sb.AppendLine();
        Header(sb, Texts.T("col.save"), Texts.T("col.game"), Texts.T("col.trainer"), "TID/SID", Texts.T("col.language"), Texts.T("col.playTime"), Texts.T("col.pokemon"));
        foreach (var s in d.Gen3Saves.Append(d.BwSave).OfType<SaveSummary>())
            sb.AppendLine($"| {Esc(s.Id)} | {s.GameName} | {Esc(s.TrainerName)} | {s.Tid:00000}/{s.Sid:00000} | {s.Language} | {s.PlayTime} | {s.PokemonCount} |");
        sb.AppendLine();

        if (d.Summary is { } sum)
        {
            sb.AppendLine($"## {Texts.T("report.summary")}");
            sb.AppendLine();
            Header(sb, Texts.T("col.save"), Texts.T("col.pokemon"), Texts.T("report.transferable"), Texts.T("report.refused"), Texts.T("col.duplicates"));
            foreach (var c in sum.PerSave)
                sb.AppendLine($"| {Esc(c.SaveId)} | {c.Total} | {c.Ok} | {c.Refused} | {c.Duplicates} |");
            sb.AppendLine();
            sb.AppendLine($"- **{(d.Mode == "apply" ? Texts.T("report.totalApply", sum.Transferred) : Texts.T("report.totalPlan", sum.Transferred))}**");
            sb.AppendLine($"- {Texts.T("report.refusedAndDuplicates", sum.Refused, sum.Duplicates)}");
            sb.AppendLine($"- {Texts.T("report.freeSlots", d.StartBox, sum.FreeSlotsBefore, sum.FreeSlotsAfter)}");
            if (sum.Missing > 0)
                sb.AppendLine($"- ❌ {Texts.N("report.missing", sum.Missing)}");
            if (d.NationalDexUnlocked == false)
                sb.AppendLine($"- ❌ {Texts.T("report.nationalDexLocked")}");
            sb.AppendLine();
        }

        if (d.Apply is { } a)
        {
            sb.AppendLine($"## {Texts.T("report.write")}");
            sb.AppendLine();
            sb.AppendLine($"- {Texts.Pair(Texts.T("report.file"), $"`{a.OutputPath}`")}");
            sb.AppendLine($"- {Texts.Pair("SHA-256", $"`{a.Sha256}`")}");
            sb.AppendLine($"- {Texts.Pair(Texts.T("report.written"), a.Written)}");
            sb.AppendLine($"- {VerificationLine(a)}");
            foreach (var e in a.VerificationErrors)
                sb.AppendLine($"  - {e}");
            sb.AppendLine();
        }
        if (d.BackupDir is not null)
        {
            sb.AppendLine(Texts.Pair(Texts.T("report.backup"), $"`{d.BackupDir}`"));
            sb.AppendLine();
        }

        if (d.TransporterPlan is { PassCount: > 0 } tp)
            TransporterSection(sb, tp, d.Gen3Saves);

        foreach (var save in d.Gen3Saves)
        {
            var mons = d.Mons.Where(m => m.Source.SaveId == save.Id && m.Status != MonStatus.NotSelected).ToList();
            sb.AppendLine($"## {Esc(save.Id)} ({save.GameName})");
            sb.AppendLine();

            if (d.Mode == "list")
            {
                MonTable(sb, mons);
                continue;
            }

            var ok = mons.Where(m => m.Status == MonStatus.Ok).ToList();
            sb.AppendLine($"### ✅ {(d.Mode == "apply" ? Texts.T("report.transferred") : Texts.T("report.transferable"))} ({ok.Count})");
            sb.AppendLine();
            if (ok.Count > 0)
            {
                Header(sb, Texts.T("col.origin"), Texts.T("col.pokemon"), Texts.T("col.level"), Texts.T("col.destination"), Texts.T("col.item"));
                foreach (var m in ok)
                    sb.AppendLine($"| {Where(m.Source)} | {Label(m.Info)} | {m.Info.Level} | {(m.Target is { } t ? t.ToString() : "—")} | {ItemText(m.Item)} |");
                sb.AppendLine();
            }

            var refused = mons.Where(m => m.Status == MonStatus.Refused).ToList();
            sb.AppendLine($"### ❌ {Texts.T("report.refused")} ({refused.Count})");
            sb.AppendLine();
            foreach (var m in refused)
            {
                sb.AppendLine($"- {Texts.Pair($"**{Where(m.Source)}**", Texts.Join([Label(m.Info), Texts.T("common.level", m.Info.Level)]))}");
                foreach (var r in m.Reasons)
                {
                    sb.AppendLine($"  - {r.Message}");
                    if (r.Code != ReasonCode.Hm && r.Details is { Count: > 0 })
                        foreach (var line in r.Details)
                            sb.AppendLine($"    - {line}");
                }
            }
            sb.AppendLine();

            var hms = refused.Where(m => m.HmMoves.Count > 0).ToList();
            if (hms.Count > 0)
            {
                sb.AppendLine($"#### {Texts.T("report.hmsToForget")}");
                sb.AppendLine();
                foreach (var m in hms)
                    sb.AppendLine($"- {Texts.Pair(Where(m.Source), $"{Label(m.Info)} → {Texts.Join(m.HmMoves)}")}");
                sb.AppendLine();
            }

            var fixedMons = mons.Where(m => m.FixesApplied.Count > 0).ToList();
            if (fixedMons.Count > 0)
            {
                sb.AppendLine($"### 🛠️ {Texts.T("report.fixed")} ({fixedMons.Count})");
                sb.AppendLine();
                sb.AppendLine(Texts.T("report.fixedIntro"));
                sb.AppendLine();
                foreach (var m in fixedMons)
                    sb.AppendLine($"- {Texts.Pair(Where(m.Source), $"{Label(m.Info)} → {string.Join(Texts.T("common.clauseSeparator"), m.FixesApplied)}")}");
                sb.AppendLine();
            }

            var dups = mons.Where(m => m.Status == MonStatus.Duplicate).ToList();
            if (dups.Count > 0)
            {
                sb.AppendLine($"### 🔁 {Texts.T("report.duplicatesIgnored")} ({dups.Count})");
                sb.AppendLine();
                foreach (var m in dups)
                    sb.AppendLine($"- {Texts.Pair(Where(m.Source), Texts.Pair(Label(m.Info), m.Reasons.FirstOrDefault()?.Message))}");
                sb.AppendLine();
            }

            var items = ok.Where(m => m.Item is not null).ToList();
            if (items.Count > 0)
            {
                sb.AppendLine($"### 🎒 {Texts.T("report.heldItems")}");
                sb.AppendLine();
                foreach (var m in items)
                    sb.AppendLine($"- {Texts.Pair(Label(m.Info), ItemText(m.Item))}");
                sb.AppendLine();
            }
        }

        return sb.ToString();
    }

    /// <summary>Result of the round-trip check, also used by the console output.</summary>
    public static string VerificationLine(ApplyInfo a) => a.Verified ? Texts.T("report.verifyOk") : Texts.T("report.verifyFailed");

    private static void TransporterSection(StringBuilder sb, TransporterPlan tp, IReadOnlyList<SaveSummary> saves)
    {
        sb.AppendLine($"## 📦 {Texts.T("report.transporterTitle")}");
        sb.AppendLine();
        sb.AppendLine(Texts.N("report.transporterIntro", tp.PassCount));
        sb.AppendLine();
        if (tp.Box1MovedTo is { } moved)
        {
            sb.AppendLine($"> {Texts.N("report.box1Moved", tp.Box1Occupied, moved)}");
            sb.AppendLine();
        }
        else if (tp.Box1Occupied > 0)
        {
            sb.AppendLine($"> ⚠️ {Texts.N("report.box1Occupied", tp.Box1Occupied)}");
            sb.AppendLine();
        }
        sb.AppendLine($"### {Texts.T("report.procedure")}");
        sb.AppendLine();
        for (int i = 0; i < tp.Procedure.Count; i++)
            sb.AppendLine($"{i + 1}. {tp.Procedure[i]}");
        sb.AppendLine();
        var names = saves.ToDictionary(s => s.Id, s => s.GameName);
        foreach (var p in tp.Passes)
        {
            sb.AppendLine($"### {Texts.T("report.pass", p.Pass, tp.PassCount, p.Box, p.BoxName, p.Mons.Count)}");
            sb.AppendLine();
            Header(sb, Texts.T("col.pokemon"), Texts.T("field.nickname"), Texts.T("col.level"), Texts.T("col.originSave"));
            foreach (var m in p.Mons)
                sb.AppendLine($"| {m.SpeciesName}{(m.IsShiny ? " ✨" : "")} | {(m.IsNicknamed ? Esc(m.Nickname) : "")} | {m.Level} | {(names.TryGetValue(m.SaveId, out var g) ? $"{Esc(m.SaveId)} ({g})" : Esc(m.SaveId))} |");
            sb.AppendLine();
        }
    }

    private static void MonTable(StringBuilder sb, List<MonResult> mons)
    {
        Header(sb, Texts.T("col.slot"), Texts.T("col.pokemon"), Texts.T("col.number"), Texts.T("col.level"), Texts.T("field.nature"), "✨",
            Texts.T("col.item"), Texts.T("col.moves"), Texts.T("col.trainer"), "PID");
        foreach (var m in mons)
        {
            var i = m.Info;
            sb.AppendLine($"| {Where(m.Source)} | {Label(i)} | {i.Species:000} | {i.Level} | {i.Nature} | {(i.IsShiny ? "✨" : "")} | {i.HeldItem ?? ""} | {Texts.Join(i.Moves.Select(x => x.Name))} | {Esc(i.OtName)} ({i.Tid:00000}/{i.Sid:00000}) | {i.Pid:X8} |");
        }
        sb.AppendLine();
    }

    private static void Header(StringBuilder sb, params string[] columns)
    {
        sb.AppendLine($"| {string.Join(" | ", columns)} |");
        sb.AppendLine("|" + string.Concat(columns.Select(_ => "---|")));
    }

    private static string Where(SlotRef s) => s.Box is { } b ? Texts.T("place.boxSlotShort", b, s.Slot) : Texts.T("place.party", s.Slot);

    private static string Label(MonInfo i)
    {
        var name = i.IsEgg ? Texts.T("common.egg", i.SpeciesName) : i.IsNicknamed ? $"{Esc(i.Nickname)} ({i.SpeciesName})" : i.SpeciesName;
        return i.IsShiny ? $"{name} ✨" : name;
    }

    private static string ItemText(ItemChange? c) => c switch
    {
        null => "",
        { Kept: true } => Texts.T("report.itemKept", c.From),
        _ => Texts.T("report.itemRemoved", c.From),
    };

    private static string Esc(string s) => s.Replace("|", "\\|");
}

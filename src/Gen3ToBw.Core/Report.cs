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

/// <summary>Document stable écrit dans report.json et sur stdout avec --json.</summary>
public sealed record ReportDocument
{
    public int SchemaVersion { get; init; } = 1;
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
    /// <summary>Boîtes Noir/Blanc avant transfert (emplacements occupés).</summary>
    public IReadOnlyList<BwBox>? BwBoxes { get; init; }
    /// <summary>Espèces présentes dans Noir/Blanc avant transfert (boîtes et équipe).</summary>
    public IReadOnlyList<int>? BwSpecies { get; init; }
    /// <summary>Chemin absolu de report.md.</summary>
    public string? ReportPath { get; init; }
    /// <summary>Passages de Poké Transporter (plan et apply).</summary>
    public TransporterPlan? TransporterPlan { get; init; }
}

public sealed record ApplyInfo(string OutputPath, string Sha256, int Written, bool Verified, IReadOnlyList<string> VerificationErrors);

public sealed record ErrorDocument(string Error, string Message, int SchemaVersion = 1);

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

    /// <summary>Écrit report.json et report.md ; renvoie le document complété du chemin du rapport.</summary>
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
        var title = d.Mode switch { "apply" => "Transfert", "plan" => "Simulation", _ => "Inventaire" };
        sb.AppendLine($"# gen3-to-bw : {title}");
        sb.AppendLine();
        sb.AppendLine($"Généré le {d.GeneratedAt:dd/MM/yyyy à HH:mm:ss}.");
        sb.AppendLine();

        if (d.Warnings.Count > 0)
        {
            sb.AppendLine("## ⚠️ Avertissements");
            sb.AppendLine();
            foreach (var w in d.Warnings)
                sb.AppendLine($"- {w}");
            sb.AppendLine();
        }

        sb.AppendLine("## Saves");
        sb.AppendLine();
        sb.AppendLine("| Save | Jeu | Dresseur | TID/SID | Langue | Temps de jeu | Pokémon |");
        sb.AppendLine("|---|---|---|---|---|---|---|");
        foreach (var s in d.Gen3Saves.Append(d.BwSave).OfType<SaveSummary>())
            sb.AppendLine($"| {Esc(s.Id)} | {s.GameName} | {Esc(s.TrainerName)} | {s.Tid:00000}/{s.Sid:00000} | {s.Language} | {s.PlayTime} | {s.PokemonCount} |");
        sb.AppendLine();

        if (d.Summary is { } sum)
        {
            sb.AppendLine("## Récapitulatif");
            sb.AppendLine();
            sb.AppendLine("| Save | Pokémon | Transférables | Refusés | Doublons |");
            sb.AppendLine("|---|---|---|---|---|");
            foreach (var c in sum.PerSave)
                sb.AppendLine($"| {Esc(c.SaveId)} | {c.Total} | {c.Ok} | {c.Refused} | {c.Duplicates} |");
            sb.AppendLine();
            var verb = d.Mode == "apply" ? "transférés" : "à transférer";
            sb.AppendLine($"- **Total {verb} : {sum.Transferred}**");
            sb.AppendLine($"- Refusés : {sum.Refused}, doublons ignorés : {sum.Duplicates}");
            sb.AppendLine($"- Places libres dans Noir/Blanc (à partir de la boîte {d.StartBox}) : {sum.FreeSlotsBefore} avant, {sum.FreeSlotsAfter} après");
            if (sum.Missing > 0)
                sb.AppendLine($"- ❌ **Il manque {sum.Missing} emplacement(s)** : rien ne sera écrit.");
            if (d.NationalDexUnlocked == false)
                sb.AppendLine("- ❌ **Pokédex National non débloqué** dans Noir/Blanc.");
            sb.AppendLine();
        }

        if (d.Apply is { } a)
        {
            sb.AppendLine("## Écriture");
            sb.AppendLine();
            sb.AppendLine($"- Fichier : `{a.OutputPath}`");
            sb.AppendLine($"- SHA-256 : `{a.Sha256}`");
            sb.AppendLine($"- Pokémon écrits : {a.Written}");
            sb.AppendLine(a.Verified ? "- Vérification aller-retour : ✅ OK" : "- Vérification aller-retour : ❌ ÉCHEC");
            foreach (var e in a.VerificationErrors)
                sb.AppendLine($"  - {e}");
            sb.AppendLine();
        }
        if (d.BackupDir is not null)
        {
            sb.AppendLine($"Copie des saves d'entrée : `{d.BackupDir}`");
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
                MonTable(sb, mons, withTarget: false);
                continue;
            }

            var ok = mons.Where(m => m.Status == MonStatus.Ok).ToList();
            sb.AppendLine($"### ✅ {(d.Mode == "apply" ? "Transférés" : "Transférables")} ({ok.Count})");
            sb.AppendLine();
            if (ok.Count > 0)
            {
                sb.AppendLine("| Origine | Pokémon | Niv. | Destination | Objet |");
                sb.AppendLine("|---|---|---|---|---|");
                foreach (var m in ok)
                    sb.AppendLine($"| {Where(m.Source)} | {Label(m.Info)} | {m.Info.Level} | {(m.Target is { } t ? t.ToString() : "—")} | {ItemText(m.Item)} |");
                sb.AppendLine();
            }

            var refused = mons.Where(m => m.Status == MonStatus.Refused).ToList();
            sb.AppendLine($"### ❌ Refusés ({refused.Count})");
            sb.AppendLine();
            foreach (var m in refused)
            {
                sb.AppendLine($"- **{Where(m.Source)}** : {Label(m.Info)}, niv. {m.Info.Level}");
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
                sb.AppendLine("#### CS à faire oublier");
                sb.AppendLine();
                foreach (var m in hms)
                    sb.AppendLine($"- {Where(m.Source)} : {Label(m.Info)} → {string.Join(", ", m.HmMoves)}");
                sb.AppendLine();
            }

            var fixedMons = mons.Where(m => m.FixesApplied.Count > 0).ToList();
            if (fixedMons.Count > 0)
            {
                sb.AppendLine($"### 🛠️ Corrigés avant transfert ({fixedMons.Count})");
                sb.AppendLine();
                sb.AppendLine("Ce que le jeu 3G permet (Effaceur et Maître des capacités, retrait de la Lettre), appliqué à la copie transférée. La save 3G n'est pas modifiée.");
                sb.AppendLine();
                foreach (var m in fixedMons)
                    sb.AppendLine($"- {Where(m.Source)} : {Label(m.Info)} → {string.Join(" ; ", m.FixesApplied)}");
                sb.AppendLine();
            }

            var dups = mons.Where(m => m.Status == MonStatus.Duplicate).ToList();
            if (dups.Count > 0)
            {
                sb.AppendLine($"### 🔁 Doublons ignorés ({dups.Count})");
                sb.AppendLine();
                foreach (var m in dups)
                    sb.AppendLine($"- {Where(m.Source)} : {Label(m.Info)} : {m.Reasons.FirstOrDefault()?.Message}");
                sb.AppendLine();
            }

            var items = ok.Where(m => m.Item is not null).ToList();
            if (items.Count > 0)
            {
                sb.AppendLine("### 🎒 Objets tenus");
                sb.AppendLine();
                foreach (var m in items)
                    sb.AppendLine($"- {Label(m.Info)} : {ItemText(m.Item)}");
                sb.AppendLine();
            }
        }

        return sb.ToString();
    }

    private static void TransporterSection(StringBuilder sb, TransporterPlan tp, IReadOnlyList<SaveSummary> saves)
    {
        sb.AppendLine("## 📦 Plan Poké Transporter");
        sb.AppendLine();
        sb.AppendLine($"Poké Transporter n'envoie que la **boîte 1** (30 Pokémon maximum). **{tp.PassCount} passage{(tp.PassCount > 1 ? "s" : "")}** nécessaire{(tp.PassCount > 1 ? "s" : "")}.");
        sb.AppendLine();
        if (tp.Box1MovedTo is { } moved)
        {
            sb.AppendLine($"> Les {tp.Box1Occupied} Pokémon de la boîte 1 sont déplacés, inchangés, dans la boîte {moved}.");
            sb.AppendLine();
        }
        else if (tp.Box1Occupied > 0)
        {
            sb.AppendLine($"> ⚠️ La boîte 1 contient déjà {tp.Box1Occupied} Pokémon : vide-la en jeu avant le premier passage, sinon Transporter les enverra aussi.");
            sb.AppendLine();
        }
        sb.AppendLine("### Procédure");
        sb.AppendLine();
        for (int i = 0; i < tp.Procedure.Count; i++)
            sb.AppendLine($"{i + 1}. {tp.Procedure[i]}");
        sb.AppendLine();
        var names = saves.ToDictionary(s => s.Id, s => s.GameName);
        foreach (var p in tp.Passes)
        {
            sb.AppendLine($"### Passage {p.Pass}/{tp.PassCount} : boîte {p.Box} « {p.BoxName} » ({p.Mons.Count} Pokémon)");
            sb.AppendLine();
            sb.AppendLine("| Pokémon | Surnom | Niv. | Save d'origine |");
            sb.AppendLine("|---|---|---|---|");
            foreach (var m in p.Mons)
                sb.AppendLine($"| {m.SpeciesName}{(m.IsShiny ? " ✨" : "")} | {(m.IsNicknamed ? Esc(m.Nickname) : "")} | {m.Level} | {(names.TryGetValue(m.SaveId, out var g) ? $"{Esc(m.SaveId)} ({g})" : Esc(m.SaveId))} |");
            sb.AppendLine();
        }
    }

    private static void MonTable(StringBuilder sb, List<MonResult> mons, bool withTarget)
    {
        sb.AppendLine("| Emplacement | Pokémon | N° | Niv. | Nature | ✨ | Objet | Capacités | Dresseur | PID |");
        sb.AppendLine("|---|---|---|---|---|---|---|---|---|---|");
        foreach (var m in mons)
        {
            var i = m.Info;
            sb.AppendLine($"| {Where(m.Source)} | {Label(i)} | {i.Species:000} | {i.Level} | {i.Nature} | {(i.IsShiny ? "✨" : "")} | {i.HeldItem ?? ""} | {string.Join(", ", i.Moves.Select(x => x.Name))} | {Esc(i.OtName)} ({i.Tid:00000}/{i.Sid:00000}) | {i.Pid:X8} |");
        }
        sb.AppendLine();
    }

    private static string Where(SlotRef s) => s.Box is { } b ? $"Boîte {b}, empl. {s.Slot}" : $"Équipe {s.Slot}";

    private static string Label(MonInfo i)
    {
        var name = i.IsEgg ? $"Œuf ({i.SpeciesName})" : i.IsNicknamed ? $"{Esc(i.Nickname)} ({i.SpeciesName})" : i.SpeciesName;
        return i.IsShiny ? $"{name} ✨" : name;
    }

    private static string ItemText(ItemChange? c) => c switch
    {
        null => "",
        { Kept: true } => $"{c.From} (conservé)",
        _ => $"{c.From} (retiré)",
    };

    private static string Esc(string s) => s.Replace("|", "\\|");
}

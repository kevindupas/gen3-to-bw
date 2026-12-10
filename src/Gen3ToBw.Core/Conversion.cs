using PKHeX.Core;

namespace Gen3ToBw.Core;

public sealed record ConversionOutcome(PK5? Pk5, List<Reason> Reasons, ItemChange? Item);

/// <summary>
/// Simulated official conversion PK3 → PK4 (Pal Park) → PK5 (Poké Transfer), then legality.
/// </summary>
public static class Conversion
{
    public static ConversionOutcome Convert(PK3 pk3)
    {
        var reasons = new List<Reason>();
        var converted = EntityConverter.ConvertToType(pk3, typeof(PK5), out var result);
        // Only "Success" is accepted: never SuccessIncompatible*.
        if (converted is not PK5 pk5 || result != EntityConverterResult.Success)
        {
            reasons.Add(new Reason(ReasonCode.Conversion, Texts.T("reason.conversionFailed", result)));
            return new ConversionOutcome(null, reasons, null);
        }

        var item = GetItemChange(pk3, pk5);

        var anomalies = FindAnomalies(pk3, pk5);
        if (anomalies.Count > 0)
            reasons.Add(new Reason(ReasonCode.Anomaly, Texts.T("reason.conversionAnomaly"), anomalies));

        var la = new LegalityAnalysis(pk5);
        if (!la.Valid)
        {
            var invalid = la.Results.Where(r => !r.Valid).ToList();
            var names = invalid.Where(IsNameFilter).ToList();
            foreach (var r in names)
                reasons.Add(new Reason(ReasonCode.FilteredName, FilteredNameMessage(r.Identifier, pk5)));
            // Any other cause (or no cause listed): the full PKHeX report.
            if (names.Count == 0 || names.Count < invalid.Count)
            {
                var report = la.Report(PkhexSetup.Language, verbose: false);
                var lines = report.Split('\n', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries).ToList();
                reasons.Add(new Reason(ReasonCode.Illegal, Texts.T("reason.illegal"), lines));
            }
        }

        return new ConversionOutcome(pk5, reasons, item);
    }

    private static bool IsNameFilter(CheckResult r)
        => r.Result is LegalityCheckResultCode.WordFilterFlaggedPattern_01 or LegalityCheckResultCode.WordFilterTooManyNumbers_0;

    /// <summary>Plain explanation of a name refused by the word filter (nickname or Original Trainer).</summary>
    private static string FilteredNameMessage(CheckIdentifier id, PK5 pk) => id switch
    {
        CheckIdentifier.Trainer => Texts.T("reason.filteredTrainer", pk.OriginalTrainerName),
        CheckIdentifier.Nickname => Texts.T("reason.filteredNickname", pk.Nickname),
        _ => Texts.T("reason.filteredName"),
    };

    private static ItemChange? GetItemChange(PK3 pk3, PK5 pk5)
    {
        if (pk3.HeldItem == 0)
            return null;
        var (fromId, from) = MonDescriber.GetHeldItem(pk3);
        if (pk5.HeldItem == 0)
            return new ItemChange(fromId, from, null, null, Kept: false);
        var (toId, to) = MonDescriber.GetHeldItem(pk5);
        return new ItemChange(fromId, from, toId, to, Kept: true);
    }

    /// <summary>
    /// Checks that the conversion kept: species, PID, nature, IVs, EVs, Original Trainer,
    /// language, nickname, shininess, ribbons.
    /// </summary>
    public static List<string> FindAnomalies(PK3 a, PK5 b)
    {
        var diffs = new List<string>();
        void Check<T>(string label, T x, T y, Func<T, string>? show = null)
        {
            if (!EqualityComparer<T>.Default.Equals(x, y))
                diffs.Add(Texts.Pair(label, $"{show?.Invoke(x) ?? $"{x}"} → {show?.Invoke(y) ?? $"{y}"}"));
        }
        static string YesNo(bool v) => v ? Texts.T("common.yes") : Texts.T("common.no");
        void CheckRibbon(string name, bool x, bool y) => Check(Texts.T("field.ribbon", name), x, y, YesNo);
        void CheckContest(string name, byte x, byte y) => Check(Texts.T("field.contestRibbons", name), x, y);

        Check(Texts.T("field.species"), a.Species, b.Species, s => MonDescriber.SpeciesName(s));
        Check("PID", a.PID, b.PID);
        Check(Texts.T("field.nature"), a.Nature, b.Nature, MonDescriber.NatureName);
        for (int i = 0; i < 6; i++)
        {
            Check($"IV[{i}]", a.GetIV(i), b.GetIV(i));
            Check($"EV[{i}]", a.GetEV(i), b.GetEV(i));
        }
        Check(Texts.T("field.otName"), a.OriginalTrainerName, b.OriginalTrainerName);
        Check("TID", a.TID16, b.TID16);
        Check("SID", a.SID16, b.SID16);
        Check(Texts.T("field.otGender"), a.OriginalTrainerGender, b.OriginalTrainerGender);
        Check(Texts.T("field.language"), a.Language, b.Language, Languages.Name);
        Check(Texts.T("field.isNicknamed"), a.IsNicknamed, b.IsNicknamed, YesNo);
        // Without a nickname, Gen 3 stores the name in capitals and Gen 5 keeps it as is. Exact comparison in all cases.
        Check(Texts.T("field.nickname"), a.Nickname, b.Nickname);
        Check(Texts.T("field.shiny"), a.IsShiny, b.IsShiny, YesNo);
        Check(Texts.T("field.originGame"), a.Version, b.Version, GameNames.Get);
        Check("Ball", a.Ball, b.Ball);
        Check(Texts.T("field.fatefulEncounter"), a.FatefulEncounter, b.FatefulEncounter, YesNo);

        // Gen 3 ribbons
        CheckRibbon(Texts.T("ribbon.champion"), a.RibbonChampionG3, b.RibbonChampionG3);
        CheckRibbon(Texts.T("ribbon.winning"), a.RibbonWinning, b.RibbonWinning);
        CheckRibbon(Texts.T("ribbon.victory"), a.RibbonVictory, b.RibbonVictory);
        CheckRibbon(Texts.T("ribbon.artist"), a.RibbonArtist, b.RibbonArtist);
        CheckRibbon(Texts.T("ribbon.effort"), a.RibbonEffort, b.RibbonEffort);
        CheckRibbon(Texts.T("ribbon.battleChampion"), a.RibbonChampionBattle, b.RibbonChampionBattle);
        CheckRibbon(Texts.T("ribbon.regionalChampion"), a.RibbonChampionRegional, b.RibbonChampionRegional);
        CheckRibbon(Texts.T("ribbon.nationalChampion"), a.RibbonChampionNational, b.RibbonChampionNational);
        CheckRibbon(Texts.T("ribbon.country"), a.RibbonCountry, b.RibbonCountry);
        CheckRibbon(Texts.T("ribbon.national"), a.RibbonNational, b.RibbonNational);
        CheckRibbon(Texts.T("ribbon.earth"), a.RibbonEarth, b.RibbonEarth);
        CheckRibbon(Texts.T("ribbon.world"), a.RibbonWorld, b.RibbonWorld);
        CheckContest(Texts.T("contest.cool"), a.RibbonCountG3Cool, Count(b.RibbonG3Cool, b.RibbonG3CoolSuper, b.RibbonG3CoolHyper, b.RibbonG3CoolMaster));
        CheckContest(Texts.T("contest.beauty"), a.RibbonCountG3Beauty, Count(b.RibbonG3Beauty, b.RibbonG3BeautySuper, b.RibbonG3BeautyHyper, b.RibbonG3BeautyMaster));
        CheckContest(Texts.T("contest.cute"), a.RibbonCountG3Cute, Count(b.RibbonG3Cute, b.RibbonG3CuteSuper, b.RibbonG3CuteHyper, b.RibbonG3CuteMaster));
        CheckContest(Texts.T("contest.smart"), a.RibbonCountG3Smart, Count(b.RibbonG3Smart, b.RibbonG3SmartSuper, b.RibbonG3SmartHyper, b.RibbonG3SmartMaster));
        CheckContest(Texts.T("contest.tough"), a.RibbonCountG3Tough, Count(b.RibbonG3Tough, b.RibbonG3ToughSuper, b.RibbonG3ToughHyper, b.RibbonG3ToughMaster));
        return diffs;
    }

    private static byte Count(params bool[] flags) => (byte)flags.Count(f => f);
}

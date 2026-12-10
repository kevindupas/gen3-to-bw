using PKHeX.Core;

namespace Gen3ToBw.Core;

public sealed record ConversionOutcome(PK5? Pk5, List<Reason> Reasons, ItemChange? Item);

/// <summary>
/// Conversion officielle simulée PK3 → PK4 (Parc des Amis) → PK5 (Poké Transfert), puis légalité.
/// </summary>
public static class Conversion
{
    public static ConversionOutcome Convert(PK3 pk3)
    {
        var reasons = new List<Reason>();
        var converted = EntityConverter.ConvertToType(pk3, typeof(PK5), out var result);
        // Seul « Success » est accepté : jamais de SuccessIncompatible*.
        if (converted is not PK5 pk5 || result != EntityConverterResult.Success)
        {
            reasons.Add(new Reason(ReasonCode.Conversion, $"PKHeX.Core refuse la conversion vers la 5G ({result})."));
            return new ConversionOutcome(null, reasons, null);
        }

        var item = GetItemChange(pk3, pk5);

        var anomalies = FindAnomalies(pk3, pk5);
        if (anomalies.Count > 0)
            reasons.Add(new Reason(ReasonCode.Anomaly, "Données d'origine non conservées après conversion.", anomalies));

        var la = new LegalityAnalysis(pk5);
        if (!la.Valid)
        {
            var invalid = la.Results.Where(r => !r.Valid).ToList();
            var names = invalid.Where(IsNameFilter).ToList();
            foreach (var r in names)
                reasons.Add(new Reason(ReasonCode.FilteredName, FilteredNameMessage(r.Identifier, pk5)));
            // Toute autre cause (ou aucune cause listée) : le rapport complet de PKHeX.
            if (names.Count == 0 || names.Count < invalid.Count)
            {
                var report = la.Report(PkhexSetup.Language, verbose: false);
                var lines = report.Split('\n', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries).ToList();
                reasons.Add(new Reason(ReasonCode.Illegal, "Refusé par le contrôle de légalité (PKHeX) : après conversion, quelque chose ne correspond pas à un Pokémon obtenu normalement. Détail :", lines));
            }
        }

        return new ConversionOutcome(pk5, reasons, item);
    }

    private static bool IsNameFilter(CheckResult r)
        => r.Result is LegalityCheckResultCode.WordFilterFlaggedPattern_01 or LegalityCheckResultCode.WordFilterTooManyNumbers_0;

    /// <summary>Explication en clair d'un nom refusé par le filtre de mots (surnom ou dresseur d'origine).</summary>
    private static string FilteredNameMessage(CheckIdentifier id, PK5 pk) => id switch
    {
        CheckIdentifier.Trainer =>
            $"Le nom de son dresseur d'origine, « {pk.OriginalTrainerName} », est bloqué par le filtre de noms interdits de Nintendo. Un nom de dresseur ne peut pas être changé en jeu : ce Pokémon reste dans ta save 3G.",
        CheckIdentifier.Nickname =>
            $"Son surnom, « {pk.Nickname} », est bloqué par le filtre de noms interdits de Nintendo. Change-le dans le jeu 3G (possible seulement si tu es son dresseur d'origine), sauvegarde, puis recharge ta save ici.",
        _ => "Un de ses noms est bloqué par le filtre de noms interdits de Nintendo.",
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
    /// Vérifie que la conversion a conservé : espèce, PID, nature, IV, EV, dresseur d'origine,
    /// langue, surnom, chromatique, rubans.
    /// </summary>
    public static List<string> FindAnomalies(PK3 a, PK5 b)
    {
        var diffs = new List<string>();
        void Check<T>(string label, T x, T y)
        {
            if (!EqualityComparer<T>.Default.Equals(x, y))
                diffs.Add($"{label} : {x} → {y}");
        }

        Check("Espèce", a.Species, b.Species);
        Check("PID", a.PID, b.PID);
        Check("Nature", a.Nature, b.Nature);
        for (int i = 0; i < 6; i++)
        {
            Check($"IV[{i}]", a.GetIV(i), b.GetIV(i));
            Check($"EV[{i}]", a.GetEV(i), b.GetEV(i));
        }
        Check("Nom du dresseur", a.OriginalTrainerName, b.OriginalTrainerName);
        Check("TID", a.TID16, b.TID16);
        Check("SID", a.SID16, b.SID16);
        Check("Sexe du dresseur", a.OriginalTrainerGender, b.OriginalTrainerGender);
        Check("Langue", a.Language, b.Language);
        Check("Surnommé", a.IsNicknamed, b.IsNicknamed);
        // Sans surnom, la 3G stocke le nom en majuscules : la 5G le garde tel quel. Comparaison exacte dans tous les cas.
        Check("Surnom", a.Nickname, b.Nickname);
        Check("Chromatique", a.IsShiny, b.IsShiny);
        Check("Jeu d'origine", a.Version, b.Version);
        Check("Ball", a.Ball, b.Ball);
        Check("Rencontre fatidique", a.FatefulEncounter, b.FatefulEncounter);

        // Rubans 3G
        Check("Ruban Champion", a.RibbonChampionG3, b.RibbonChampionG3);
        Check("Ruban Gagnant", a.RibbonWinning, b.RibbonWinning);
        Check("Ruban Victoire", a.RibbonVictory, b.RibbonVictory);
        Check("Ruban Artiste", a.RibbonArtist, b.RibbonArtist);
        Check("Ruban Effort", a.RibbonEffort, b.RibbonEffort);
        Check("Ruban Combat", a.RibbonChampionBattle, b.RibbonChampionBattle);
        Check("Ruban Régional", a.RibbonChampionRegional, b.RibbonChampionRegional);
        Check("Ruban National (champion)", a.RibbonChampionNational, b.RibbonChampionNational);
        Check("Ruban Pays", a.RibbonCountry, b.RibbonCountry);
        Check("Ruban National", a.RibbonNational, b.RibbonNational);
        Check("Ruban Terre", a.RibbonEarth, b.RibbonEarth);
        Check("Ruban Monde", a.RibbonWorld, b.RibbonWorld);
        Check("Rubans Concours Sang-froid", a.RibbonCountG3Cool, Count(b.RibbonG3Cool, b.RibbonG3CoolSuper, b.RibbonG3CoolHyper, b.RibbonG3CoolMaster));
        Check("Rubans Concours Beauté", a.RibbonCountG3Beauty, Count(b.RibbonG3Beauty, b.RibbonG3BeautySuper, b.RibbonG3BeautyHyper, b.RibbonG3BeautyMaster));
        Check("Rubans Concours Grâce", a.RibbonCountG3Cute, Count(b.RibbonG3Cute, b.RibbonG3CuteSuper, b.RibbonG3CuteHyper, b.RibbonG3CuteMaster));
        Check("Rubans Concours Intelligence", a.RibbonCountG3Smart, Count(b.RibbonG3Smart, b.RibbonG3SmartSuper, b.RibbonG3SmartHyper, b.RibbonG3SmartMaster));
        Check("Rubans Concours Robustesse", a.RibbonCountG3Tough, Count(b.RibbonG3Tough, b.RibbonG3ToughSuper, b.RibbonG3ToughHyper, b.RibbonG3ToughMaster));
        return diffs;
    }

    private static byte Count(params bool[] flags) => (byte)flags.Count(f => f);
}

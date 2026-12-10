using PKHeX.Core;

namespace Gen3ToBw.Core;

/// <summary>
/// Global PKHeX.Core settings, explicitly set to the strictest mode.
/// </summary>
public static class PkhexSetup
{
    private static readonly object Gate = new();

    /// <summary>
    /// Language of all texts: our own (<see cref="Texts"/>), PKHeX names (species, moves, items, natures) and legality messages.
    /// Text only: PKHeX's global language (GameInfo.CurrentLanguage) is left alone, and neither the conversion
    /// nor the legality checks read it. They use the language stored in each Pokémon.
    /// </summary>
    public static string Language
    {
        get => Texts.Language;
        set => Texts.Use(value);
    }

    /// <summary>PKHeX names in the current language (PKHeX caches them per language).</summary>
    public static GameStrings Strings => GameInfo.GetStrings(Language);

    public static void ApplyStrict()
    {
        lock (Gate)
        {
            // No "incompatible" conversion: only the simulated official route is allowed.
            EntityConverter.AllowIncompatibleConversion = EntityCompatibilitySetting.DisallowIncompatible;
            // No data made up after conversion (PKHeX default: MissingDataHOME).
            EntityConverter.RejuvenateHOME = EntityRejuvenationSetting.None;
            // No shortcut through the Switch Virtual Console: go through Gen 4, like Pal Park.
            EntityConverter.IsPreferredTransferVirtualHOME = false;
            // Poké Transfer: the met date becomes the transfer date (official behaviour).
            EntityConverter.RetainMetDateTransfer45 = false;

            // Legality context: original GBA cartridges, not the Switch Virtual Console.
            ParseSettings.AllowEraCartGBA = true;
            ParseSettings.AllowEraSwitchGBA = false;
        }
    }
}

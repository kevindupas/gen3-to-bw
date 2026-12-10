using System.Globalization;
using System.Text.Json;

namespace Gen3ToBw.Core;

/// <summary>
/// Catalogue of every user-facing text: one embedded JSON file per language (Localization/*.json),
/// with the same keys and the same placeholders everywhere (checked by the tests).
/// A value is either a string, or an object of plural forms: <c>{ "one": …, "other": … }</c>.
/// </summary>
public static class Texts
{
    public const string DefaultLanguage = "en";

    /// <summary>Supported languages. The codes are also valid PKHeX.Core language codes.</summary>
    public static IReadOnlyList<string> Languages { get; } = ["en", "fr", "es", "de", "it", "ja"];

    private static readonly Dictionary<string, Lazy<IReadOnlyDictionary<string, TextEntry>>> Catalogues =
        Languages.ToDictionary(l => l, l => new Lazy<IReadOnlyDictionary<string, TextEntry>>(() => Read(l)));

    /// <summary>Current language. Texts are produced in this language at the time they are built.</summary>
    public static string Language { get; private set; } = DefaultLanguage;

    public static void Use(string language)
    {
        if (!Languages.Contains(language))
            throw new ArgumentException($"Unsupported language: {language}", nameof(language));
        Language = language;
    }

    public static IReadOnlyDictionary<string, TextEntry> Catalogue(string language) => Catalogues[language].Value;

    /// <summary>Text without plural forms. Placeholders: <c>{0}</c>, <c>{1}</c>…</summary>
    public static string T(string key, params object?[] args) => Format(Catalogue(Language)[key].Other, args);

    /// <summary>Text with plural forms, chosen from <paramref name="count"/>, which is also <c>{0}</c>.</summary>
    public static string N(string key, int count, params object?[] args)
    {
        var entry = Catalogue(Language)[key];
        var form = entry.One is not null && IsOne(Language, count) ? entry.One : entry.Other;
        return Format(form, [count, .. args]);
    }

    /// <summary>French uses the singular for 0 and 1, Japanese has no plural, the others use it for 1 only.</summary>
    private static bool IsOne(string language, int count) => language switch
    {
        "ja" => false,
        "fr" => count is 0 or 1,
        _ => count == 1,
    };

    /// <summary>"label: value", with the punctuation of the language.</summary>
    public static string Pair(object? label, object? value) => T("common.pair", label, value);

    public static string Join(IEnumerable<string> items) => string.Join(T("common.listSeparator"), items);

    public static string Date(DateTime date) => date.ToString(T("common.dateFormat"), CultureInfo.InvariantCulture);

    public static string Time(DateTime date) => date.ToString("HH:mm:ss", CultureInfo.InvariantCulture);

    private static string Format(string text, object?[] args)
        => args.Length == 0 ? text : string.Format(CultureInfo.InvariantCulture, text, args);

    private static Dictionary<string, TextEntry> Read(string language)
    {
        using var stream = typeof(Texts).Assembly.GetManifestResourceStream($"texts.{language}.json")
            ?? throw new InvalidOperationException($"Missing text catalogue: {language}");
        using var doc = JsonDocument.Parse(stream);
        var map = new Dictionary<string, TextEntry>(StringComparer.Ordinal);
        foreach (var p in doc.RootElement.EnumerateObject())
        {
            var entry = p.Value.ValueKind == JsonValueKind.Object
                ? new TextEntry(p.Value.GetProperty("other").GetString()!, p.Value.TryGetProperty("one", out var one) ? one.GetString() : null, IsPlural: true)
                : new TextEntry(p.Value.GetString()!, null, IsPlural: false);
            map.Add(p.Name, entry); // throws on a duplicate key
        }
        return map;
    }
}

/// <summary>A catalogue text. <see cref="One"/> is only set for plural texts, in languages that have a singular.</summary>
public sealed record TextEntry(string Other, string? One, bool IsPlural);

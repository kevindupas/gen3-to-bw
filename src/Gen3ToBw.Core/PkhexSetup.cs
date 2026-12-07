using PKHeX.Core;

namespace Gen3ToBw.Core;

/// <summary>
/// Réglages globaux de PKHeX.Core, fixés explicitement au mode le plus strict.
/// </summary>
public static class PkhexSetup
{
    private static readonly object Gate = new();
    private static bool _done;

    /// <summary>Langue des textes (noms d'espèces, capacités, objets, messages de légalité).</summary>
    public const string Language = "fr";

    public static GameStrings Strings { get; private set; } = null!;

    public static void ApplyStrict()
    {
        lock (Gate)
        {
            // Aucune conversion « incompatible » : seule la voie officielle simulée est autorisée.
            EntityConverter.AllowIncompatibleConversion = EntityCompatibilitySetting.DisallowIncompatible;
            // Aucune reconstitution de données après conversion (défaut PKHeX : MissingDataHOME).
            EntityConverter.RejuvenateHOME = EntityRejuvenationSetting.None;
            // Pas de raccourci par la console virtuelle Switch : on passe par la 4G comme le Parc des Amis.
            EntityConverter.IsPreferredTransferVirtualHOME = false;
            // Poké Transfert : la date de rencontre devient celle du transfert (comportement officiel).
            EntityConverter.RetainMetDateTransfer45 = false;

            // Contexte de légalité : cartouches GBA d'époque, pas la console virtuelle Switch.
            ParseSettings.AllowEraCartGBA = true;
            ParseSettings.AllowEraSwitchGBA = false;

            if (!_done)
            {
                Strings = GameInfo.GetStrings(Language);
                _done = true;
            }
        }
    }
}

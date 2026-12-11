using PKHeX.Core;

namespace Gen3ToBw.Core;

/// <summary>
/// Advanced transfer from Gen 3 on: Pokémon go straight from one save into another, along the official route,
/// one step at a time: Pal Park (Gen 3 → 4), Poké Transfer (4 → 5), Poké Transporter and Pokémon Bank (5 → 6),
/// Pokémon Bank (6 → 7), or a trade within one generation. Each step applies the rules of Nintendo's tool, then the
/// Pokémon must be legal in the target game (PKHeX). Gen 1/2 saves go to <see cref="SunMoon"/>.
/// The Pokémon stay in the source save: the journal keeps them from being sent twice.
/// </summary>
public static class Hop
{
    /// <summary>
    /// Reach of the official route: Gen 1/2 → Gen 7 only (Poké Transporter), Gen 3 → Gen 4 to 7, Gen 4 → 5 to 7,
    /// Gen 5 → 6 and 7, Gen 6 → 7, plus trades within one generation (from Gen 3 on).
    /// </summary>
    public static bool CanReach(int from, int to) => from <= 2 ? to == 7 : to >= from && to <= 7;

    /// <summary>Plans the transfer, whatever the two saves. Nothing is written.</summary>
    public static SmPlan Plan(string sourcePath, string targetPath, IReadOnlyDictionary<(uint, ushort, ushort), JournalEntry>? journal = null)
    {
        PkhexSetup.ApplyStrict();
        var source = SaveLoader.LoadAny(sourcePath);
        var target = SaveLoader.LoadAny(targetPath);
        var src = source.Sav;
        var tgt = target.Sav;
        if (!CanReach(src.Generation, tgt.Generation))
            throw new SaveLoadException(Texts.T("error.hopRoute", GameNames.Get(src.Version), GameNames.Get(tgt.Version)));
        if (src.Generation <= 2)
            return SunMoon.Plan(sourcePath, targetPath, journal);
        CheckGames(src, tgt);

        // Free slots of the target save, in order: box 1 slot 1, box 1 slot 2…
        var free = new Queue<TargetSlot>();
        for (int b = 0; b < tgt.BoxCount; b++)
            for (int s = 0; s < tgt.BoxSlotCount; s++)
                if (tgt.GetBoxSlotAtIndex(b, s).Species == 0 && !tgt.IsBoxSlotOverwriteProtected(b, s))
                    free.Enqueue(new TargetSlot(b + 1, s + 1));
        int freeSlots = free.Count;

        var mons = new List<VcMon>();
        var converted = new Dictionary<string, PKM>();
        string saveId = source.Summary.Id;
        void Add(PKM pk, SlotRef slot)
        {
            var m = CheckMon(pk, slot, src, tgt, out var arrived);
            if (journal is not null && journal.TryGetValue(Journal.Key(pk.PID, pk.TID16, pk.SID16), out var done))
                m = m with
                {
                    Status = MonStatus.Refused,
                    Reasons = [.. m.Reasons, new Reason(ReasonCode.AlreadyTransferred, Texts.T("reason.alreadyTransferred", Texts.Date(done.TransferredAt)))],
                };
            if (m.Status == MonStatus.Ok && arrived is not null && free.TryDequeue(out var t))
            {
                m = m with { Target = t };
                converted[m.Id] = arrived;
            }
            mons.Add(m);
        }
        for (int s = 0; s < src.PartyCount; s++)
            Add(src.GetPartySlotAtIndex(s), new SlotRef(saveId, SlotRef.Party, null, s + 1));
        for (int b = 0; b < src.BoxCount; b++)
            for (int s = 0; s < src.BoxSlotCount; s++)
            {
                var pk = src.GetBoxSlotAtIndex(b, s);
                if (pk.Species != 0)
                    Add(pk, new SlotRef(saveId, SlotRef.InBox, b + 1, s + 1));
            }

        int ok = mons.Count(m => m.Status == MonStatus.Ok);
        int missing = Math.Max(0, ok - freeSlots);
        var warnings = source.Summary.Warnings.Concat(target.Summary.Warnings).ToList();
        if (missing > 0)
            warnings.Add(Texts.N("warning.notEnoughRoom", missing));

        var doc = new SmReportDocument
        {
            Mode = "sm",
            GeneratedAt = DateTime.Now,
            Save = source.Summary,
            Target = target.Summary,
            TransferGame = src.Version.ToString(),
            TransferGameName = GameNames.Get(src.Version),
            TransferLanguage = VirtualConsole.LanguageCode(src.Language),
            Mons = mons,
            Summary = new SmSummary(mons.Count, ok, mons.Count - ok, freeSlots, missing),
            Warnings = warnings,
        };
        return new SmPlan(doc, source, target, converted);
    }

    /// <summary>Rules on the two games themselves: the Pokédex the official route needs.</summary>
    private static void CheckGames(SaveFile src, SaveFile tgt)
    {
        // Ruby/Sapphire/Emerald and FireRed/LeafGreen only trade once both have the National Pokédex.
        if (src is SAV3 a && tgt is SAV3 b && IsKanto(a) != IsKanto(b) && !(a.NationalDex && b.NationalDex))
            throw new SaveLoadException(Texts.T("error.hopNationalDex3"));
        // Pal Park opens once the National Pokédex is obtained.
        if (src.Generation == 3 && tgt is SAV4 { NationalDex: false })
            throw new SaveLoadException(Texts.T("error.hopPalPark"));
    }

    private static bool IsKanto(SAV3 sav) => sav is SAV3FRLG;

    /// <summary>
    /// One Pokémon along the route. <paramref name="arrived"/>: the Pokémon as it lands in the target save,
    /// null if it cannot go.
    /// </summary>
    internal static VcMon CheckMon(PKM pk, SlotRef slot, SaveFile src, SaveFile tgt, out PKM? arrived)
    {
        arrived = null;
        var reasons = new List<Reason>();
        ItemChange? item = null;

        if (pk.IsEgg)
            reasons.Add(new Reason(ReasonCode.Egg, Texts.T("reason.hopEgg")));
        else if (!pk.ChecksumValid)
            reasons.Add(new Reason(ReasonCode.BadChecksum, Texts.T("reason.invalidChecksum")));
        else
        {
            // 1. Legal in its own game.
            ParseSettings.InitFromSaveFileData(src);
            var original = new LegalityAnalysis(pk);
            if (!original.Valid)
                reasons.Add(new Reason(ReasonCode.Illegal, Texts.T("reason.hopIllegalSource"), VirtualConsole.ReportLines(original)));

            // 2. Each step of the route, received by the trainer of the target save.
            ParseSettings.InitFromSaveFileData(tgt);
            RecentTrainerCache.SetRecentTrainer(tgt);
            PKM current = pk.Clone();
            while (reasons.Count == 0 && current.Format < tgt.Generation)
            {
                int next = current.Format + 1;
                reasons.AddRange(StepRules(current, next));
                if (reasons.Count > 0)
                    break;
                var moved = EntityConverter.ConvertToType(current, tgt.PKMType.Assembly.GetType($"PKHeX.Core.PK{next}")!, out var result);
                // Only "Success" is accepted: never SuccessIncompatible*.
                if (moved is null || result != EntityConverterResult.Success)
                {
                    reasons.Add(new Reason(ReasonCode.Conversion, Texts.T("reason.hopConversionFailed", result)));
                    break;
                }
                // Poké Transfer, Poké Transporter and Pokémon Bank never carry a held item: it stays behind.
                if (next >= 5 && moved.HeldItem != 0)
                {
                    moved.HeldItem = 0;
                    moved.RefreshChecksum();
                }
                current = moved;
            }

            if (reasons.Count == 0)
            {
                // 3. The trainer of the target save now holds it (trade or withdrawal from Pokémon Bank).
                if (current is IHandlerUpdate h)
                    h.UpdateHandler(tgt);
                current.RefreshChecksum();

                var errata = tgt.EvaluateCompatibility(current, PkhexSetup.Language);
                if (errata.Count > 0)
                    reasons.Add(new Reason(ReasonCode.Incompatible, Texts.T("reason.hopIncompatible", GameNames.Get(tgt.Version)), errata.ToList()));

                // 4. Legal once arrived.
                var la = new LegalityAnalysis(current);
                if (!la.Valid)
                    reasons.Add(new Reason(ReasonCode.Illegal, Texts.T("reason.hopIllegal"), VirtualConsole.ReportLines(la)));
                if (current.Species != pk.Species)
                    reasons.Add(new Reason(ReasonCode.Anomaly, Texts.T("reason.conversionAnomaly")));

                if (pk.HeldItem != 0)
                {
                    var (fromId, from) = MonDescriber.GetHeldItem(pk);
                    item = current.HeldItem == 0
                        ? new ItemChange(fromId, from, null, null, Kept: false)
                        : new ItemChange(fromId, from, current.HeldItem, MonDescriber.GetHeldItem(current).Name, Kept: true);
                }
                if (reasons.Count == 0)
                    arrived = current;
            }
        }

        return new VcMon
        {
            Id = slot.Id,
            Source = slot,
            Info = MonDescriber.Describe(pk),
            Status = reasons.Count == 0 ? MonStatus.Ok : MonStatus.Refused,
            Reasons = reasons,
            InBox1 = false,
            Item = item,
        };
    }

    /// <summary>Rules of the official tool that moves a Pokémon into generation <paramref name="next"/>.</summary>
    private static List<Reason> StepRules(PKM pk, int next)
    {
        var reasons = new List<Reason>();
        switch (next)
        {
            case 4 when pk is PK3 pk3:
                // Pal Park: no HM move, no Mail.
                reasons.AddRange(TransferRules.CheckBeforeConversion(pk3, out _));
                break;
            case 5:
                // Poké Transfer: no HM move of the Gen 4 games, no Giratina in its Origin Forme (it needs the Griseous Orb).
                var hms = pk.Moves.Where(m => m != 0 && (PersonalInfo4.MachineMovesHiddenDPPt.Contains(m) || PersonalInfo4.MachineMovesHiddenHGSS.Contains(m)))
                    .Distinct().Select(m => MonDescriber.MoveName(m)).ToList();
                if (hms.Count > 0)
                    reasons.Add(new Reason(ReasonCode.Hm, Texts.N("reason.hopHm4", hms.Count, Texts.Join(hms)), hms));
                if (pk is { Species: (int)Species.Giratina, Form: not 0 })
                    reasons.Add(new Reason(ReasonCode.Route, Texts.T("reason.hopGiratina")));
                break;
            case 6 or 7:
                // Pokémon Bank: no fused Kyurem, no Pikachu in costume.
                if (pk is { Species: (int)Species.Kyurem, Form: not 0 })
                    reasons.Add(new Reason(ReasonCode.Route, Texts.T("reason.hopKyurem")));
                if (pk is PK6 { Species: (int)Species.Pikachu, Form: not 0 })
                    reasons.Add(new Reason(ReasonCode.Route, Texts.T("reason.hopCosplay")));
                break;
        }
        return reasons;
    }
}

using System.Text;
using System.Text.Json;

namespace Gen3ToBw.Core;

/// <summary>Pokémon already transferred (written to a verified Black/White save).</summary>
public sealed record JournalEntry(
    uint Pid,
    int Tid,
    int Sid,
    int Species,
    string SpeciesName,
    string SourceId,
    DateTime TransferredAt,
    string Output,
    string OutputSha256);

/// <summary>
/// Local transfer journal. Gen 3 saves are never modified, so the journal is what prevents a later run
/// from transferring again a Pokémon that has already left for Pokémon Bank.
/// Key: PID + Original Trainer (TID/SID), as for duplicates. The other fields are informational: entries written
/// by older versions keep their old source identifiers and their species names in another language.
/// </summary>
public static class Journal
{
    public static (uint, ushort, ushort) Key(uint pid, int tid, int sid) => (pid, (ushort)tid, (ushort)sid);

    public static List<JournalEntry> Load(string path)
    {
        if (!File.Exists(path))
            return [];
        try
        {
            return JsonSerializer.Deserialize<List<JournalEntry>>(File.ReadAllText(path), Report.Json) ?? [];
        }
        catch (JsonException e)
        {
            throw new SaveLoadException(Texts.T("error.journalUnreadable", path, e.Message));
        }
    }

    public static Dictionary<(uint, ushort, ushort), JournalEntry> Index(IEnumerable<JournalEntry> entries)
    {
        var map = new Dictionary<(uint, ushort, ushort), JournalEntry>();
        foreach (var e in entries)
            map.TryAdd(Key(e.Pid, e.Tid, e.Sid), e);
        return map;
    }

    /// <summary>Adds the Pokémon of a verified write (atomic write).</summary>
    public static void Append(string path, IEnumerable<JournalEntry> added)
    {
        var all = Load(path);
        all.AddRange(added);
        var dir = Path.GetDirectoryName(Path.GetFullPath(path))!;
        Directory.CreateDirectory(dir);
        var tmp = path + ".tmp";
        File.WriteAllText(tmp, JsonSerializer.Serialize(all, Report.Json), new UTF8Encoding(false));
        File.Move(tmp, path, overwrite: true);
    }

    public static IEnumerable<JournalEntry> FromApply(PlanResult plan, ApplyResult result)
    {
        var now = DateTime.Now;
        foreach (var m in plan.ToTransfer)
        {
            var pk = plan.Converted[m.Id];
            yield return new JournalEntry(pk.PID, pk.TID16, pk.SID16, m.Info.Species, m.Info.SpeciesName, m.Id, now, result.OutputPath, result.Sha256);
        }
    }
}

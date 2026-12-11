using System.Buffers.Binary;
using PKHeX.Core;

// Fake saves for the documentation screenshots, all generated with PKHeX.Core from real encounters.
// Usage: dotnet run --project tools/DemoSaves -- <output folder>
// The folder must not exist yet or be empty: nothing is ever written over an existing file.

if (args.Length != 1)
{
    Console.Error.WriteLine("Usage: DemoSaves <output folder>");
    return 1;
}
var dir = Path.GetFullPath(args[0]);
Directory.CreateDirectory(dir);
if (Directory.EnumerateFileSystemEntries(dir).Any())
{
    Console.Error.WriteLine($"{dir} is not empty.");
    return 1;
}

const string Trainer = "HOP";

// Emerald: a full box 1 and a few in box 2. Wingull knows Fly (an HM, to show the fix),
// Zigzagoon holds a Potion.
var emerald = new SAV3E(RawGen3(emerald: true)) { OT = Trainer, TID16 = 24680, SID16 = 13579, Language = (int)LanguageID.English };
Fill(emerald, GameVersion.E, 0,
    Species.Treecko, Species.Zigzagoon, Species.Wurmple, Species.Poochyena, Species.Taillow, Species.Lotad,
    Species.Seedot, Species.Ralts, Species.Wingull, Species.Shroomish, Species.Makuhita, Species.Nosepass,
    Species.Skitty, Species.Aron, Species.Electrike, Species.Roselia, Species.Gulpin, Species.Carvanha,
    Species.Numel, Species.Spoink, Species.Trapinch, Species.Swablu, Species.Zangoose, Species.Seviper,
    Species.Barboach, Species.Corphish, Species.Baltoy, Species.Feebas, Species.Kecleon, Species.Absol);
Fill(emerald, GameVersion.E, 1, Species.Marill, Species.Geodude, Species.Tentacool, Species.Magikarp, Species.Spheal);
Edit(emerald, Species.Zigzagoon, pk => pk.HeldItem = 13);
Edit(emerald, Species.Wingull, pk => { pk.SetMove(Array.IndexOf(pk.Moves, (ushort)0), (ushort)Move.Fly); pk.HealPP(); });
Played(emerald, 61, 873_210);
Save(emerald, "Emerald.sav");

// FireRed: Kanto Pokémon in box 1.
var fireRed = new SAV3FRLG(RawGen3(emerald: false)) { OT = Trainer, TID16 = 24680, SID16 = 13579, Language = (int)LanguageID.English };
fireRed.Version = GameVersion.FR;
Fill(fireRed, GameVersion.FR, 0,
    Species.Charmander, Species.Pidgey, Species.Rattata, Species.Caterpie, Species.Pikachu, Species.Oddish,
    Species.Psyduck, Species.Growlithe, Species.Abra, Species.Geodude, Species.Ponyta, Species.Magnemite);
Played(fireRed, 38, 245_600);
Save(fireRed, "FireRed.sav");

// Black: box 1 already holds a few Pokémon (to show that they are never overwritten).
var black = new SAV5BW { OT = Trainer, TID16 = 11223, SID16 = 44556, Language = (int)LanguageID.English, Version = GameVersion.B };
black.Zukan.IsNationalDexUnlocked = true;
Fill(black, GameVersion.B, 0, Species.Snivy, Species.Patrat, Species.Lillipup, Species.Purrloin);
Played(black, 27, 158_400);
Save(black, "Black.sav");

// Crystal: box 1 of the current box (the one Poké Transporter reads).
var crystal = new SAV2(LanguageID.English, GameVersion.C) { OT = Trainer, TID16 = 24680 };
Fill(crystal, GameVersion.C, -1, Species.Cyndaquil);
Fill(crystal, GameVersion.C, 0,
    Species.Sentret, Species.Hoothoot, Species.Ledyba, Species.Spinarak, Species.Mareep, Species.Togepi,
    Species.Geodude, Species.Zubat, Species.Bellsprout, Species.Wooper);
Played(crystal, 44, 312_500);
Save(crystal, "Crystal.sav");

// Ultra Sun and X: empty boxes, as arrival games.
var ultraSun = new SAV7USUM { OT = "Hop", TID16 = 42424, SID16 = 1717, Language = 2, ConsoleRegion = 1, Country = 49, Region = 5 };
ultraSun.Version = GameVersion.US;
Beef(ultraSun);
Save(ultraSun, "UltraSun.sav");
var x = new SAV6XY { OT = "Hop", TID16 = 51515, SID16 = 15151, Language = 2, ConsoleRegion = 1, Country = 49, Region = 5 };
x.Version = GameVersion.X;
Beef(x);
Save(x, "X.sav");

Console.WriteLine($"Demo saves written to {dir}");
return 0;

// Fills a box (or the party with box -1) with legal Pokémon of these species, from the game's own encounters.
static void Fill(SaveFile sav, GameVersion version, int box, params Species[] species)
{
    ParseSettings.InitFromSaveFileData(sav);
    for (int i = 0; i < species.Length; i++)
    {
        var pk = Legal(sav, species[i], version);
        if (box < 0)
        {
            sav.SetPartySlotAtIndex(pk, i);
        }
        else
        {
            sav.SetBoxSlotAtIndex(pk, box, i);
        }
    }
}

static void Played(SaveFile sav, int hours, uint money)
{
    sav.PlayedHours = hours;
    sav.PlayedMinutes = 17;
    sav.Money = money;
}

static PKM Legal(SaveFile sav, Species species, GameVersion version)
{
    var template = sav.BlankPKM;
    template.Species = (ushort)species;
    foreach (var enc in EncounterMovesetGenerator.GenerateEncounters(template, sav, ReadOnlyMemory<ushort>.Empty, version))
    {
        if (enc is not IEncounterConvertible conv)
            continue;
        var pk = conv.ConvertToPKM(sav);
        if (pk.GetType() != sav.PKMType || pk.Species != (ushort)species || pk.IsEgg)
            continue;
        pk.RefreshChecksum();
        if (new LegalityAnalysis(pk).Valid)
            return pk;
    }
    throw new InvalidOperationException($"No legal {species} found in {version}.");
}

static void Edit(SaveFile sav, Species species, Action<PKM> change)
{
    for (int box = 0; box < sav.BoxCount; box++)
        for (int slot = 0; slot < sav.BoxSlotCount; slot++)
        {
            var pk = sav.GetBoxSlotAtIndex(box, slot);
            if (pk.Species != (ushort)species)
                continue;
            change(pk);
            pk.RefreshChecksum();
            sav.SetBoxSlotAtIndex(pk, box, slot);
            return;
        }
}

// A blank 3DS save has no BEEF footer yet (a real one does): without it PKHeX would not recognise the file.
static void Beef(SaveFile sav) =>
    BinaryPrimitives.WriteUInt32LittleEndian(sav.Data[(sav.Data.Length - 0x1F0)..], 0x42454546);

void Save(SaveFile sav, string name) => File.WriteAllBytes(Path.Combine(dir, name), sav.Write().ToArray());

// Raw 128 KB Gen 3 save: two blocks of 14 sectors with their footers. 0xAC: 1 = FireRed/LeafGreen,
// anything else but 0 = Emerald security key. An empty trainer name (0xFF) marks an international save.
static byte[] RawGen3(bool emerald)
{
    var raw = new byte[0x20000];
    for (int slot = 0; slot < 2; slot++)
        for (int i = 0; i < 14; i++)
        {
            var sector = raw.AsSpan((slot * 14 + i) * 0x1000, 0x1000);
            BinaryPrimitives.WriteInt16LittleEndian(sector[0xFF4..], (short)i);
            BinaryPrimitives.WriteUInt32LittleEndian(sector[0xFF8..], 0x08012025);
            BinaryPrimitives.WriteUInt32LittleEndian(sector[0xFFC..], (uint)slot);
            if (i == 0)
            {
                BinaryPrimitives.WriteUInt32LittleEndian(sector[0xAC..], emerald ? 0x5EC0_2E7A : 1u);
                sector[0x900] = (byte)(emerald ? 1 : 0);
                sector[..8].Fill(0xFF);
            }
        }
    return raw;
}

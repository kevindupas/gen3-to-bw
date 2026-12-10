import type { ErrorKey } from '../bindings/ErrorKey'
import { numbers } from './lang'

/*
 * English texts, and the type of every other language (see index.ts).
 * `<b>…</b>` and `<c>…</c>` (bold, code) are only allowed in texts shown by the Rich component.
 */

const n = numbers('en')
const pl = (x: number, one: string, many: string) => (x === 1 ? one : many)
/** Values sent with an error by the Rust side. */
export type ErrorParams = Record<string, string>
const which = (p: ErrorParams) => (p.save === 'gen3' ? 'Gen 3 save' : 'Black/White save')

const en = {
  common: {
    close: 'Close',
    cancel: 'Cancel',
    blackWhite: 'Black/White',
    yourGame: 'your game',
    unknownGame: 'Unknown game',
    shiny: 'Shiny',
    egg: 'Egg',
    eggOf: (species: string) => `Egg (${species})`,
    /** Short level, on sprites and in tooltips. */
    lv: (x: number) => `Lv. ${x}`,
    level: (x: number) => `Level ${x}`,
    pokemon: (x: number) => `${n(x)} Pokémon`,
    box: (x: number) => `Box ${x}`,
    party: 'Party',
    quote: (s: string) => `“${s}”`,
    comma: ', ',
    showInFinder: 'Show in Finder',
  },

  games: {
    R: { name: 'Ruby' },
    S: { name: 'Sapphire' },
    RS: { name: 'Ruby/Sapphire' },
    E: { name: 'Emerald' },
    FR: { name: 'FireRed' },
    LG: { name: 'LeafGreen' },
    FRLG: { name: 'FireRed/LeafGreen' },
    B: { name: 'Black' },
    W: { name: 'White' },
    B2: { name: 'Black 2' },
    W2: { name: 'White 2' },
  },

  busy: {
    reading: 'Reading the saves…',
    analysing: 'Analysis: converting and checking every Pokémon…',
    fixing: 'Checking the fixes…',
    simulating: 'Simulating…',
    writing: 'Writing and checking the save…',
    language: 'Changing the language…',
  },

  badges: {
    ok: {
      label: 'Transferable',
      short: 'Transferable',
      count: (x: number) => `${n(x)} transferable`,
    },
    fixable: {
      label: 'Fixable (HM or Mail)',
      short: 'Fixable',
      count: (x: number) => `${n(x)} fixable`,
    },
    refused: { label: 'Refused', short: 'Refused', count: (x: number) => `${n(x)} refused` },
    duplicate: {
      label: 'Duplicate',
      short: 'Duplicates',
      count: (x: number) => `${n(x)} ${pl(x, 'duplicate', 'duplicates')}`,
    },
    pending: {
      label: 'To check (add the Black/White save)',
      short: 'To check',
      count: (x: number) => `${n(x)} to check`,
    },
    other: {
      label: 'Not selected',
      short: 'Not selected',
      count: (x: number) => `${n(x)} not selected`,
    },
  },

  nav: {
    transfer: 'Transfer',
    plugins: 'Plugins',
    report: 'Report',
    help: 'Help',
    settings: 'Settings',
    steps: {
      saves: { label: 'Saves', hint: 'Pick the files' },
      pokemon: { label: 'Gen 3 Pokémon', hint: 'Sort and fix' },
      bw: { label: 'Black/White', hint: 'Place in the boxes' },
      transfer: { label: 'Transfer', hint: 'Simulate and write' },
    },
    gen3Games: (x: number) => `${x} Gen 3 games`,
  },

  help: {
    title: 'How it works',
    steps: [
      'Add your Gen 3 saves and the Black/White save you extracted with Checkpoint.',
      'Tick the Pokémon to transfer; fix the ones that know an HM move or hold Mail.',
      'Check the preview: one box per batch of 30. There you can free box 1 and keep your box names.',
      'Simulate, then write the save. Your original saves are never changed.',
      'Put the save back on the cartridge with Checkpoint (Restore).',
      'That’s it: your Pokémon are in the game. Later, if you want to send them further: put them in box 1, save, then start Poké Transporter. After that, Pokémon Bank → HOME → Scarlet/Violet.',
    ],
  },

  settings: {
    title: 'Settings',
    language: 'Language',
    languageHint: 'Also used for the names of Pokémon, moves and items, and for the report.',
    sprites: 'Show sprites (PokeAPI)',
    spritesHint:
      'Black/White sprites, downloaded when needed from PokeAPI’s GitHub repository, then kept in a cache. It’s the only time the app uses the Internet. Offline, the number and the name are shown instead.',
    spritesOn: 'Sprites on.',
    spritesOff: 'Sprites off.',
    sounds: 'Sounds',
    soundsHint: 'Short sounds during the transfer, when the Pokémon arrive and when sending to the 3DS.',
    soundsOn: 'Sounds on.',
    soundsOff: 'Sounds off.',
    journal: 'Transfer journal',
    journalLoading: 'Loading…',
    journalEmpty: 'No Pokémon transferred yet.',
    journalCount: (x: number) =>
      `${n(x)} Pokémon already written to a checked Black/White save: ${pl(x, 'it is', 'they are')} marked “already transferred” and no longer offered.`,
    journalConfirm: 'These Pokémon will be offered again. The old journal is kept.',
    journalClear: 'Clear the journal',
    journalCleared: 'Journal cleared: the old one is archived next to it.',
  },

  saves: {
    gen3Title: 'Gen 3 saves',
    gen3Hint: 'Ruby, Sapphire, Emerald, FireRed, LeafGreen (128 KB)',
    gen3Drop: 'Drop your Gen 3 saves here',
    addSave: 'Add a save',
    pickSaves: 'Pick saves',
    bwTitle: 'Black/White save',
    bwHint: 'Black, White, Black 2, White 2 (512 KB)',
    bwDrop: 'Drop your Black/White save here',
    from3ds: 'From the 3DS',
    change: 'Change',
    pickSave: 'Pick the save',
    orButton: 'or use the button at the top right',
    fileFilter: 'Saves',
    transfer: 'Transfer',
    /** Toast when one save has been read. */
    added: (game: string, trainer: string) => `${game} added${trainer ? ` · ${trainer}` : ''}`,
    addedMany: (games: string[]) => `${games.length} saves added: ${games.join(', ')}`,
    dropBwOnLeft: (file: string) => `“${file}” is a Black/White save: placed on the right.`,
    dropGen3OnRight: (files: string[]) =>
      `${files.join(', ')}: Gen 3 ${pl(files.length, 'save', 'saves')}, placed on the left.`,
    dropOneBw: (file: string) => `Only one Black/White save at a time: “${file}” is kept.`,
    dropUnknown: (files: string[]) =>
      `Neither a Gen 3 save (128 KB) nor a Black/White save (512 KB): ${files.join(', ')}`,
    alreadyListed: 'This save is already in the list.',
    alreadyLoaded: 'This save is already loaded.',
    gameSet: 'Game set for this save.',
    removed: 'Save removed from the list (the file is untouched).',
    bwRemoved: 'Black/White save removed (the file is untouched).',
    noBackup: 'no copy was made',
    backupDone: (x: number) => `Backup created and checked: ${x} ${pl(x, 'save', 'saves')} copied.`,
    backupFailed: (why: string) => `Backup failed: ${why}`,
    lastBackup: (time: string) => `Last backup created at ${time}.`,
    neverModified: 'Your saves are never changed: a backup is made every time they are read.',
    backupTip: 'Copies the loaded saves to a dated folder on the Mac',
    createBackup: 'Create a backup',
    seePokemon: 'See the Pokémon',
    fetched: (backup: string) => `Save fetched from the 3DS: “${backup}”.`,
  },

  card: {
    destination: 'Destination',
    gen3Save: 'Gen 3 save',
    loading: 'Loading…',
    loadingLong: 'Reading the save…',
    readWithGen3: 'Read together with the Gen 3 saves.',
    hide: 'Hide',
    details: 'Details',
    remove: 'Remove',
    ids: (tid: string, sid: string) => `ID ${tid} · secret ${sid}`,
    badges: 'Badges',
    pokedex: 'Pokédex',
    seen: (x: number) => `${n(x)} seen`,
    money: 'Money',
    moneyValue: (x: number) => `₽${n(x)}`,
    moneyUnit: 'Poké Dollars',
    playTime: 'Play time',
    playTimeUnit: 'hours played',
    nationalDexOk: 'National Pokédex unlocked: the Poké Transfer Lab is open.',
    nationalDexMissing: 'National Pokédex not unlocked: the Poké Transfer Lab is closed in the game.',
    whichGame: 'Which game is it?',
    choose: 'Choose…',
    warnings: (x: number) => `${x} ${pl(x, 'warning', 'warnings')} (not blocking)`,
    contents: 'Contents',
    species: (x: number) => `${n(x)} species`,
    shinies: (x: number) => `${n(x)} Shiny`,
    eggs: (x: number) => `${n(x)} ${pl(x, 'Egg', 'Eggs')}`,
    boxesTitle: 'Boxes',
    freeSlots: (x: number) => `${n(x)} free ${pl(x, 'slot', 'slots')}`,
    boxes: (x: number) => `${x} boxes`,
    boxFill: (box: string, used: number, slots: number) => `${box}: ${used}/${slots}`,
    girl: 'Girl',
    boy: 'Boy',
  },

  console: {
    title: 'Get the save from the 3DS',
    use: 'Use this backup',
    intro:
      'On the 3DS: back up your cartridge with <b>Checkpoint</b>, then start <b>ftpd</b>. The address is shown at the top of the ftpd screen.',
    placeholder: '3ds-ftpd.local or 192.168.1.12:5000',
    address: '3DS address',
    connect: 'Connect',
    none: 'No Black/White backup found in Checkpoint. Back up the cartridge first (Checkpoint → your game → Backup).',
    game: (name: string) => `Pokémon ${name}`,
    note: 'The save is copied to the Mac (Documents/gen3-to-bw/3ds). Nothing is changed on the 3DS at this step.',
  },

  fix: {
    title: 'Fix this Pokémon',
    undo: 'Remove the fix',
    update: 'Update the fix',
    edit: 'Edit the fix',
    forget: 'Forget the HM moves',
    forgetHint: 'The Move Deleter of the Gen 3 game',
    relearnRequired: 'Relearn a move (required)',
    relearnOptional: 'Relearn a move (optional)',
    relearnRequiredHint: 'It only knows HM moves: the game refuses to delete its last move.',
    relearnOptionalHint: 'Move Reminder: a level-up move it can already know at its level.',
    pickMove: 'Pick a move…',
    noMove: 'None, keep the other moves',
    takeMail: 'Take the Mail back',
    takeMailHint: 'It stays in your Gen 3 save.',
    before: 'Before',
    after: 'After',
    noMoves: 'No moves',
    note: 'The fix applies to the transferred copy: your Gen 3 save is not changed. The Pokémon is then converted and goes through the legality check, like the others. If it doesn’t pass, it stays refused.',
    bulk: (x: number) => `Fix ${n(x)} Pokémon`,
    bulkTip: 'HM moves to forget or Mail to take back, on a copy: your Gen 3 save doesn’t change.',
    bulkTitle: (x: number) => `Fix ${n(x)} Pokémon?`,
    bulkConfirm: (x: number) => `Fix the ${n(x)} Pokémon`,
    bulkText:
      'Exactly what you would do in the Gen 3 game: the Move Deleter for HM moves, and the Mail taken back. Every Pokémon is then converted again and goes through the legality check again, like the others. Your Gen 3 save is never changed.',
    forgets: (moves: string[]) => `forgets ${moves.join(', ')}`,
    removes: (mail: string) => `gives back ${mail}`,
    done: (x: number) => `${n(x)} Pokémon fixed: now transferable.`,
    stillRefused: (x: number) => `${n(x)} Pokémon fixed, but still not transferable.`,
    undone: 'Fix removed.',
  },

  pokemon: {
    addSaves: 'Add your saves first.',
    all: 'All',
    search: 'Species, nickname or number…',
    previousBox: 'Previous box',
    nextBox: 'Next box',
    shinyOnly: 'Show only Shiny Pokémon',
    shinies: 'Shiny',
    tickAll: 'Tick all',
    untickAll: 'Untick all',
    tick: 'Tick',
    untick: 'Untick',
    allUnticked: 'All Pokémon are unticked.',
    ticked: (x: number, total: number) =>
      x < total ? `${n(x)} of ${n(total)} Pokémon ticked: every slot is taken.` : `${n(x)} Pokémon ticked.`,
    missingOnly: 'The ones I’m missing',
    missingTip: 'A single Pokémon for each species your Black/White save doesn’t have (boxes and party)',
    missingTicked: (x: number, total: number) =>
      x === 0
        ? 'No missing species among the transferable Pokémon.'
        : x < total
          ? `${n(x)} of ${n(total)} missing species ticked: every slot is taken.`
          : `${n(x)} missing species ticked.`,
    missingFixable: (x: number) => `${n(x)} more if you fix the blocked Pokémon.`,
    slotsInBw: 'slots in Black/White',
    tickedCount: (ok: number | null) =>
      `Pokémon ticked${ok === null ? '' : `, including ${n(ok)} transferable`}`,
    noEmptyBox: 'No empty box: empty a whole box in the game.',
    tooMany: (x: number) => `Untick ${n(x)} Pokémon: there isn’t enough room.`,
    keepForLater: (x: number) => `No room left: ${n(x)} Pokémon to keep for a later transfer.`,
    full: 'Every slot is taken.',
    slotsLeft: (x: number) => `${n(x)} free ${pl(x, 'slot', 'slots')} left (completely empty boxes).`,
    preview: 'Black/White preview',
    noRoom: 'No room left in Black/White',
    fixedBefore: 'Fixed before the transfer',
    toFix: (x: number) => `${x} to fix`,
    refused: (x: number) => `${x} refused`,
    clickOne: 'Click a Pokémon to see its details and the reason for its status.',
    include: 'Include in the transfer',
    moves: 'Moves',
    location: 'Location',
    inBox: (box: number, slot: number) => `Box ${box}, no. ${slot}`,
    inParty: (slot: number) => `Party, no. ${slot}`,
    item: 'Item',
    itemKept: '(kept)',
    itemRemoved: '(removed by the transfer)',
    trainer: 'Trainer',
    origin: 'Origin',
    language: 'Language',
    duplicateOf: 'Duplicate of',
  },

  bw: {
    addSave: 'Add the Black/White save first.',
    receives: 'Gets your Pokémon',
    noneTicked: 'No Pokémon ticked: go back to the Gen 3 Pokémon step.',
    placed: (x: number, boxes: number, range: string) =>
      `<b>${n(x)} Pokémon</b> placed in <b>${boxes} empty ${pl(boxes, 'box', 'boxes')}</b> (${range}).`,
    computing: 'Working out the placement…',
    boxesNone: 'no box',
    boxesOne: (x: number) => `box ${x}`,
    boxesRange: (a: number, b: number) => `boxes ${a} to ${b}`,
    boxesList: (head: number[], last: number) => `boxes ${head.join(', ')} and ${last}`,
    box1Moves: (x: number, to: number) =>
      `Your ${n(x)} Pokémon in box 1 go to box ${to}, unchanged. The others don’t move.`,
    nothingMoves: (game: string) => `The Pokémon you already have in ${game} don’t move.`,
    freeBox1: 'Free box 1',
    startInBox1: 'Start in box 1',
    freeBox1Moved: (x: number, to: number) => `Optional. Its ${n(x)} Pokémon go to box ${to}.`,
    freeBox1Hint: (x: number) =>
      `Optional. Moves its ${n(x)} Pokémon to an empty box: handy if you go on to Pokémon Bank later.`,
    startInBox1Hint: 'Optional. Handy if you go on to Pokémon Bank later.',
    keepNames: 'Keep my box names',
    keepNamesOn: 'No box is renamed.',
    keepNamesOff: 'Otherwise, the filled boxes become “Send 1”, “Send 2”…',
    notEnough: (x: number) =>
      `<b>Not enough empty boxes:</b> there is no room for ${n(x)} Pokémon. Only completely empty boxes are used: empty some boxes in the game, or untick some Pokémon.`,
    oldBox1: '← Old box 1',
    locked: 'Locked',
    occupied: 'Already in use',
    free: (x: number) => `${x} free`,
    present: (who: string) => `Already there: ${who}`,
    incoming: (who: string) => `New: ${who}`,
    placedCount: (boxes: number | null) =>
      `Pokémon placed${boxes === null ? '' : ` in ${boxes} ${pl(boxes, 'box', 'boxes')}`}`,
    toSimulate: 'Pokémon selected, simulation to run',
    again: 'Simulate again',
    simulate: 'Simulate the placement',
    transfer: 'Transfer',
  },

  transfer: {
    saveTitle: 'Save the modified Black/White save',
    fileFilter: 'Save',
    isOriginal: 'This is your original save: pick another name, it must never be overwritten.',
    heading: (game: string) => `Transfer to ${game}`,
    ready: 'Pokémon ready',
    toSimulate: 'Simulation to run',
    readyText: (x: number) => `${n(x)} Pokémon converted and checked.`,
    toSimulateText: 'It checks your Pokémon, without writing anything.',
    noRoom: 'Not enough room',
    room: 'Room in the boxes',
    roomLater: 'Checked during the simulation.',
    roomMissing: (x: number) =>
      `${n(x)} ${pl(x, 'slot is', 'slots are')} missing: untick some Pokémon, or empty whole boxes in the game.`,
    roomBox1: (x: number, to: number) =>
      `There is enough room. Your ${n(x)} Pokémon in box 1 go to box ${to}.`,
    roomOk: (game: string) => `There is enough room. The Pokémon you already have in ${game} don’t move.`,
    safe: 'Your saves are protected',
    safeText: 'The app writes a new file and checks it. Your original saves don’t change.',
    again: 'Simulate again',
    start: 'Run the simulation',
    write: 'Write the Black/White save…',
    simulateFirst: 'Simulate first to unlock writing.',
    nextHeading: 'What’s next: on to Pokémon Bank',
    nextText: (game: string) =>
      `Optional, once your Pokémon are in ${game}. It changes nothing about the transfer.`,
    box1: 'Box 1',
    box1Ready: 'Ready: it will only hold transferred Pokémon. Poké Transporter sends everything in box 1.',
    box1Used: (x: number) =>
      `It already holds ${n(x)} Pokémon, and Poké Transporter sends everything in box 1. When the time comes, move them elsewhere in the game, or turn on “Free box 1” at step 3.`,
    box1Empty: 'Empty: that’s where you’ll put the Pokémon to send with Poké Transporter.',
    nationalDex: 'National Pokédex',
    nationalDexOk: 'Unlocked.',
    nationalDexMissing: 'Not unlocked yet: remember to unlock it in the game.',
    from: (saves: number) => (saves > 1 ? `From ${saves} Gen 3 saves` : 'From the Gen 3 save'),
    to: 'To',
    readyToGo: 'Pokémon ready to go',
    selected: 'Pokémon selected',
    gen3: 'Gen 3',
    gen4: 'Gen 4',
    gen5: 'Gen 5',
    palPark: 'Pal Park',
    pokeTransfer: 'Poké Transfer',
    official: 'Official conversion simulated, legality checked',
    simulating: 'Simulation running…',
    readyToSimulate: 'Ready for the simulation',
    explain: (x: number) =>
      `Each of the ${n(x)} ticked Pokémon is converted as Pal Park and then Poké Transfer would do it, goes through the legality check, then is placed in an empty slot of your Black/White save. Nothing is written.`,
  },

  results: {
    toTransfer: 'To transfer',
    fixedCount: (x: number) => `including ${n(x)} fixed`,
    shinies: 'Shiny',
    refused: 'Refused',
    duplicates: 'Duplicates',
    itemsRemoved: 'Items removed',
    boxesFilled: 'Boxes filled',
    perBox: '30 max. per box',
    unlockedBoxes: (unlocked: number, total: number) =>
      `Only the first ${unlocked} boxes are unlocked in your Black/White save: boxes ${unlocked + 1} to ${total} are not used.`,
    perSave: 'By save',
    ok: 'transferred',
    duplicatesPart: 'duplicates',
    refusedPart: 'refused',
    notTicked: 'not ticked',
    where: 'Where they arrive',
    emptyBoxes: (x: number) => `${x} empty ${pl(x, 'box', 'boxes')}`,
    namesKept: 'names kept',
    renamed: 'renamed “Send 1”…',
    boxSuffix: (x: number) => `box ${x}`,
    present: (who: string) => `Already there: ${who}`,
  },

  confirm: {
    title: 'Write the Black/White save?',
    write: (x: number) => `Write ${n(x)} Pokémon`,
    added: (x: number, boxes: number, first: number) =>
      `<b>${n(x)} Pokémon</b> added to ${boxes} empty ${pl(boxes, 'box', 'boxes')}, starting from box ${first}. No existing Pokémon is changed.`,
    namesKept: 'Your box names are kept.',
    renamed: (names: string[]) =>
      names.length > 2
        ? `These boxes are renamed <b>“${names[0]}” to “${names[names.length - 1]}”</b>.`
        : `${pl(names.length, 'This box is', 'These boxes are')} renamed <b>${names.map((s) => `“${s}”`).join(' and ')}</b>.`,
    box1Moved: (x: number, to: number) => `The ${n(x)} Pokémon in box 1 are moved, unchanged, to box ${to}.`,
    dex: 'Pokédex updated (seen + caught), as the official way would do. Nothing else changes.',
    original: 'Your original save is not changed; a backup is made first.',
    verified: 'The written save is read back and checked Pokémon by Pokémon.',
    file: 'File written:',
  },

  done: {
    written: (x: number) => `${n(x)} Pokémon written and checked`,
    failed: 'The check failed',
    openReport: 'Open the report',
    showSave: 'Show the save in Finder',
    backup: 'Backup',
    dontUse: 'Don’t use this file. Details:',
    sentTitle: 'Save sent to the 3DS',
    sentText: (backup: string) =>
      `New Checkpoint backup <c>${backup}</c>, checked byte by byte. The old one is untouched.`,
    copyTitle: 'Copy it to the SD card',
    copyText: (file: string) =>
      `Put <c>${file}</c> in your cartridge’s Checkpoint folder, under the name of the original save.`,
    restoreTitle: 'Restore in Checkpoint',
    restoreSent: (game: string, backup: string) => `Checkpoint → ${game} → <c>${backup}</c> → Restore.`,
    restoreText: 'Select this folder, then Restore to the cartridge.',
    checkTitle: 'Check in the game',
    checkText: (game: string) =>
      `Start the game and look at your boxes: your Gen 3 Pokémon are in ${game}. The transfer is complete.`,
    laterTitle: 'Later, if you want: Scarlet/Violet',
    laterText: 'Poké Transporter (see below), then Pokémon Bank → HOME → Scarlet/Violet.',
    on3ds: 'Save placed on the 3DS',
    sendBack: 'Your save comes from the 3DS: send it straight back',
    on3dsText: (game: string, backup: string) =>
      `In Checkpoint: ${game} → <c>${backup}</c> → Restore. SHA-256 checked after sending.`,
    sendBackText: (backup: string) =>
      `Placed in a <b>new</b> Checkpoint backup (gen3-to-bw-…), next to <c>${backup}</c>, which stays untouched. ftpd must be running.`,
    send: 'Send to the 3DS',
    sentToast: (backup: string) => `Save sent to the 3DS and checked: “${backup}” in Checkpoint.`,
    now: 'What now',
    step: (x: number) => `STEP ${x}`,
  },

  transporter: {
    heading: 'Later, if you want: send to Pokémon Bank',
    text: 'Nothing to do with the transfer, which is already complete. Poké Transporter only sends box 1: one run per filled box.',
    count: (x: number, total: number) => `${x}/${total} done`,
    box1Moved: (x: number, to: number) => `The ${n(x)} Pokémon from your old box 1 are now in box ${to}.`,
    box1Used: (x: number) =>
      `<b>Before you start Poké Transporter:</b> in the game, move the ${n(x)} Pokémon in your box 1 to other boxes. Otherwise they will leave too.`,
    run: (x: number, total: number, mons: number) => `Run ${x}/${total} · ${n(mons)} Pokémon`,
    inBox1: 'Already in box 1: start Poké Transporter right away.',
    move: (name: string, box: number) =>
      `In the game, move the box “${name}” (box ${box}) to box 1, save, then start Poké Transporter.`,
    allDone: 'Every run is done: on to Pokémon Bank, then HOME!',
  },

  show: {
    label: 'Transfer in progress',
    running: 'Transfer in progress…',
    arrived: (x: number, game: string) => `${n(x)} Pokémon ${pl(x, 'has', 'have')} arrived in ${game}!`,
    verified: 'Save written, read back and checked Pokémon by Pokémon.',
    writing: 'Writing and checking the save',
    next: 'See what’s next',
  },

  report: {
    intro: 'Report of the last run (contents, analysis, simulation, writing).',
    download: 'Download the report',
    saveTitle: 'Save the report',
    fileName: 'gen3-to-bw-report.md',
    saved: (path: string) => `Report saved: ${path}`,
    loading: 'Loading the report…',
  },

  plugins: {
    on: 'On',
    off: 'Off',
    needs: 'YOU NEED',
    onceOn: 'ONCE IT’S ON',
    console: {
      name: 'Wireless 3DS',
      summary:
        'Gets the Black/White save straight from the 3DS and sends the modified save back, without taking out the SD card.',
      needs: ['3DS with Luma3DS', 'Checkpoint', 'ftpd running, on the same Wi-Fi as the Mac'],
      steps: [
        'Saves: “From the 3DS” button to pick a Checkpoint backup of your cartridge.',
        'Transfer: “Send to the 3DS” button. The save goes to a new Checkpoint backup, checked after sending; the old one is never overwritten.',
        'On the 3DS: Checkpoint → your game → the new backup → Restore.',
      ],
      enabled: '“Wireless 3DS” plugin on.',
      disabled: '“Wireless 3DS” plugin off.',
    },
  },

  toasts: {
    analysed: (x: number, slots: number) =>
      `Analysis done: ${n(x)} transferable Pokémon, ${n(slots)} slots in Black/White.`,
    box1Freed: (x: number, to: number) =>
      `Box 1 freed in the preview: its ${n(x)} Pokémon will go to box ${to}.`,
    box1NotFreed: 'Box 1 can’t be freed: not enough empty boxes.',
    box1First: 'The first batch will go straight to box 1.',
    missing: (x: number) => `${n(x)} ${pl(x, 'slot is', 'slots are')} missing in Black/White.`,
    simulated: (x: number, boxes: number) =>
      `Simulation successful: ${n(x)} Pokémon placed in ${boxes} ${pl(boxes, 'box', 'boxes')}.`,
    written: (x: number, box1MovedTo: number | null) =>
      `Save written and checked: ${n(x)} Pokémon added${box1MovedTo ? `, old box 1 moved to box ${box1MovedTo}` : ''}.`,
    checkFailed: 'The written save didn’t pass the check: don’t use it.',
    notWritten: 'Nothing was written: not enough room in Black/White.',
    namesKept: 'Your box names will be kept.',
    namesChanged: 'The filled boxes will be renamed “Send 1”, “Send 2”…',
  },

  /** Errors from the Rust side (the CLI's own errors are already in the right language). */
  errors: {
    unknown_language: (p) => `Unknown language: ${p.lang}`,
    journal_unreadable: (p) => `The transfer journal can’t be read: ${p.detail}`,
    already_exists: (p) => `${p.path} already exists.`,
    save_path_not_absolute: (p) => `${which(p)}: absolute path expected (${p.path}).`,
    save_not_found: (p) => `${which(p)} not found: ${p.path}`,
    save_not_a_file: (p) => `${which(p)}: this is not a file (${p.path}).`,
    save_too_big: (p) => `${which(p)}: this file is too big to be a save (${p.path}).`,
    no_gen3_save: () => 'Add at least one Gen 3 save.',
    no_bw_save: () => 'Add the Black/White save.',
    same_save_twice: () => 'The same save is given as Gen 3 and as Black/White.',
    unknown_game: (p) => `Unknown game: ${p.game}`,
    invalid_save_path: () => 'Invalid save path.',
    equals_in_file_name: () => 'The file name must not contain “=”.',
    invalid_start_box: (p) => `Invalid starting box: ${p.box}.`,
    output_not_absolute: () => 'Absolute output path expected.',
    output_folder_not_found: () => 'Output folder not found.',
    output_is_input: () => 'Refused: the output file is one of the input saves. Pick another name.',
    invalid_mon_id: (p) => `Invalid Pokémon id: ${p.id}`,
    invalid_replacement: (p) => `${p.id}: invalid replacement move.`,
    cli_no_output: (p) => `The CLI returned nothing (code ${p.code}). ${p.detail}`.trim(),
    cli_error_unreadable: (p) => `The CLI error can’t be read: ${p.detail}`,
    cli_output_unreadable: (p) => `The CLI output can’t be read: ${p.detail}`,
    schema_mismatch: (p) => `Unexpected schema version: ${p.found} (expected ${p.expected}).`,
    cli_not_found: (p) => `CLI not found: ${p.detail}`,
    cli_launch_failed: (p) => `The CLI can’t be started: ${p.detail}`,
    documents_not_found: (p) => `Documents folder not found: ${p.detail}`,
    no_report: () => 'No report yet.',
    no_report_yet: () => 'No report yet: run a simulation first.',
    path_not_absolute: () => 'Absolute path expected.',
    report_not_md: () => 'The report is saved as a .md file.',
    not_found: (p) => `Not found: ${p.path}`,
    only_sav_files: () => 'Only a .sav file can be sent.',
    console_error: (p) => `3DS: ${p.detail}`,
    console_address_empty: () => 'The 3DS address is empty.',
    console_address_not_found: (p) =>
      `Address not found: ${p.address}. Check that ftpd is running on the 3DS and that the Mac is on the same Wi-Fi.`,
    console_address_unresolved: (p) => `Address not found: ${p.address}`,
    console_no_answer: (p) =>
      `No answer from the 3DS (${p.address}): start ftpd and check the Wi-Fi. (${p.detail})`,
    checkpoint_not_found: (p) => `Folder ${p.folder} not found on the 3DS: is Checkpoint installed?`,
    name_refused: (p) => `Name refused: ${p.name}`,
    downloaded_save_size: (p) => `This save is ${p.size} bytes: a Black/White save is 512 KB.`,
    uploaded_save_size: (p) => `This file is ${p.size} bytes: a Black/White save is 512 KB. Nothing is sent.`,
    console_folder_exists: (p) => `The folder ${p.backup} already exists on the 3DS: nothing is overwritten.`,
    read_back_mismatch: (p) =>
      `The save read back from the 3DS differs from the one sent (${p.read} instead of ${p.sent}). Don’t use the backup ${p.backup} in Checkpoint.`,
  } satisfies Record<ErrorKey, (p: ErrorParams) => string> as Record<ErrorKey, (p: ErrorParams) => string>,
}

export default en
export type Dict = typeof en

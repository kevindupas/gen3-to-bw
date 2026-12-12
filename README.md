<p align="center">
  <img src="app/src-tauri/icons/app-icon.svg" alt="PokeHop" width="128" height="128">
</p>

<h1 align="center">PokeHop</h1>

<p align="center">
  <b>Move your Pokémon from old saves to newer games, in one hop.</b><br>
  Every Pokémon goes through the official conversions, then through PKHeX's legality check.
</p>

<p align="center">
  <a href="https://github.com/kevindupas/pokehop/releases/latest"><img alt="Latest release" src="https://img.shields.io/github/v/release/kevindupas/pokehop?include_prereleases&style=flat-square&color=4fc3f7&label=release"></a>
  <a href="https://github.com/kevindupas/pokehop/releases"><img alt="Downloads" src="https://img.shields.io/github/downloads/kevindupas/pokehop/total?style=flat-square&color=66bb6a"></a>
  <img alt="macOS, Windows, Linux" src="https://img.shields.io/badge/macOS%20·%20Windows%20·%20Linux-1b2233?style=flat-square">
  <img alt=".NET 10" src="https://img.shields.io/badge/.NET-10-512bd4?style=flat-square&logo=dotnet&logoColor=white">
  <img alt="Tauri 2" src="https://img.shields.io/badge/Tauri-2-24c8db?style=flat-square&logo=tauri&logoColor=white">
  <img alt="PKHeX.Core" src="https://img.shields.io/badge/PKHeX.Core-26.12-e53935?style=flat-square">
  <img alt="6 languages" src="https://img.shields.io/badge/languages-EN%20FR%20ES%20DE%20IT%20JA-ffb300?style=flat-square">
</p>

<p align="center">
  <a href="https://github.com/kevindupas/pokehop/releases/latest"><img src="docs/assets/icons/download.svg" width="18" height="18" align="top"> <b>Download</b></a>
  &nbsp;·&nbsp;
  <a href="https://kevindupas.github.io/pokehop/"><img src="docs/assets/icons/book.svg" width="18" height="18" align="top"> <b>Documentation</b></a>
  &nbsp;·&nbsp;
  <a href="https://kevindupas.github.io/pokehop/faq.html"><b>FAQ</b></a>
</p>

<p align="center">
  <img src="docs/assets/shots/home.webp" alt="The PokeHop home screen" width="900">
</p>

## Why PokeHop?

Moving a Gen 3 team to Black and White the official way takes a DS with a Game Boy Advance slot,
Pal Park (six Pokémon a day), then Poké Transfer between two DS systems. PokeHop does the whole trip
on your computer, for hundreds of Pokémon at once, and gives you **exactly what the official tools
would have given you**. From there, your Pokémon continue on the real route: Poké Transporter →
Pokémon Bank → Pokémon HOME.

|   |   |   |
|---|---|---|
| <img src="docs/assets/icons/shield.svg" width="18" height="18" align="top"> | **Legitimate only** | The same conversions as Pal Park, Poké Transfer and Poké Transporter, then PKHeX's `LegalityAnalysis`. No "force" mode. |
| <img src="docs/assets/icons/folder.svg" width="18" height="18" align="top"> | **Your saves are safe** | Input saves are never changed. A dated backup comes first, and the new save is a separate file, checked by reading it back. |
| <img src="docs/assets/icons/box.svg" width="18" height="18" align="top"> | **In bulk** | Several saves in one trip, boxes filled 30 at a time, and nothing already in your save is ever overwritten. |
| <img src="docs/assets/icons/wrench.svg" width="18" height="18" align="top"> | **Fixes, if you want** | A Pokémon that knows an HM or holds Mail can be fixed the way the game allows: Move Deleter, Move Reminder, Mail taken back. |
| <img src="docs/assets/icons/cloud.svg" width="18" height="18" align="top"> | **Wireless 3DS** | Fetch the save from Checkpoint and send the new one back over Wi-Fi, with ftpd. |
| <img src="docs/assets/icons/book.svg" width="18" height="18" align="top"> | **Built-in documentation** | Every step explained with screenshots, right inside the app. Works offline. |
| <img src="docs/assets/icons/globe.svg" width="18" height="18" align="top"> | **6 languages** | English, French, Spanish, German, Italian and Japanese. The language never changes the Pokémon written. |

## Where can my Pokémon go?

| Route | From | To |
|---|---|---|
| <img src="docs/assets/icons/swap.svg" width="18" height="18" align="top"> **Gen 3 → Black/White** | Ruby, Sapphire, Emerald, FireRed, LeafGreen | Black, White, Black 2, White 2 |
| <img src="docs/assets/icons/gameboy.svg" width="18" height="18" align="top"> **Gen 1/2 → Virtual Console** | Red, Blue, Yellow, Gold, Silver, Crystal | The 3DS Virtual Console game, for Poké Transporter |
| <img src="docs/assets/icons/globe.svg" width="18" height="18" align="top"> **Advanced transfer** | Any save from Gen 1 to Gen 6 | Any later game, up to Ultra Sun and Ultra Moon |

The first two follow Nintendo's steps exactly. The advanced transfer is a shortcut that skips the
consoles in between, but each Pokémon still goes through every official conversion on the way.

## Screenshots

<table>
  <tr>
    <td><img src="docs/assets/shots/gen3-pokemon.webp" alt="Picking the Gen 3 Pokémon"></td>
    <td><img src="docs/assets/shots/gen3-bw.webp" alt="Black/White preview"></td>
  </tr>
  <tr>
    <td align="center"><sub>Pick the Pokémon, box by box</sub></td>
    <td align="center"><sub>See where they land in Black/White</sub></td>
  </tr>
  <tr>
    <td><img src="docs/assets/shots/adv-board.webp" alt="Advanced transfer"></td>
    <td><img src="docs/assets/shots/docs.webp" alt="Built-in documentation"></td>
  </tr>
  <tr>
    <td align="center"><sub>Advanced transfer, up to Ultra Sun and Ultra Moon</sub></td>
    <td align="center"><sub>The documentation, inside the app</sub></td>
  </tr>
</table>

## Download

Get the installer for your system from the
**[latest release](https://github.com/kevindupas/pokehop/releases/latest)**.

| System | File | First launch |
|---|---|---|
| <img src="docs/assets/icons/apple.svg" width="18" height="18" align="top"> **macOS** (Apple Silicon) | `.dmg` | Drag PokeHop to Applications. The app isn't signed by Apple yet: the first time, right-click it and choose **Open**. |
| <img src="docs/assets/icons/windows.svg" width="18" height="18" align="top"> **Windows** | `-setup.exe` | If SmartScreen stops it, click **More info**, then **Run anyway**. |
| <img src="docs/assets/icons/linux.svg" width="18" height="18" align="top"> **Linux** | `.AppImage` or `.deb` | `chmod +x` the AppImage and run it, or install the `.deb`. |

> [!NOTE]
> The Windows and Linux versions are new. If something doesn't work, please
> [open an issue](https://github.com/kevindupas/pokehop/issues).

Then follow **[Before you start](https://kevindupas.github.io/pokehop/getting-started.html)**:
what you need, and how to get your saves out of your games.

## Command line

Everything the app does is also available as a command line tool, `pokehop`:

```bash
pokehop list                         # what's in your Gen 3 saves
pokehop plan                         # full simulation, nothing written
pokehop apply                        # writes a new Black/White save
pokehop vc --save Crystal.sav        # Gen 1/2: what Poké Transporter will send
```

See the [command line guide](https://kevindupas.github.io/pokehop/cli.html) for every option.

## Build from source

You need the [.NET 10 SDK](https://dotnet.microsoft.com/download), Node.js and Rust.

```bash
git clone https://github.com/kevindupas/pokehop.git
cd pokehop
dotnet test                    # .NET tests
scripts/build-sidecar.sh       # the command line tool the app runs
cd app
npm install
npm run tauri dev              # the app, in development
npm run tauri build            # the installer for your system
```

More in [Development](https://kevindupas.github.io/pokehop/development.html): project layout,
screenshots, releases.

## Credits

- [PKHeX.Core](https://github.com/kwsch/PKHeX) by Kaphotics and contributors: conversions and legality
  checks.
- [Checkpoint](https://github.com/BernardoGiordano/Checkpoint) and
  [ftpd](https://github.com/mtheall/ftpd), on the 3DS side.
- Built with [Tauri](https://tauri.app), [React](https://react.dev) and [.NET](https://dotnet.microsoft.com).

---

<p align="center">
  <sub>Pokémon is a trademark of Nintendo, Creatures Inc. and GAME FREAK inc. PokeHop is not affiliated with them.</sub>
</p>

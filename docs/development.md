---
title: Development
nav_order: 11
---

# Development
{: .no_toc }

1. TOC
{:toc}

## Layout

| Folder | What's inside |
|---|---|
| `src/Gen3ToBw.Core` | Conversion, legality, placement, journal, report (C#, PKHeX.Core). |
| `src/Gen3ToBw.Cli` | The `pokehop` command line tool. |
| `tests/Gen3ToBw.Tests` | xUnit tests, on saves generated with PKHeX.Core. |
| `app` | The Mac app: Tauri (Rust) and React. It runs the command line tool as a sidecar. |
| `tools/DemoSaves` | Writes the fake saves used for the documentation. |
| `tools/doc-shots` | Takes the documentation screenshots. |
| `docs` | This site. |

## Build and test

```bash
dotnet test                      # .NET tests
scripts/build-sidecar.sh         # the command line tool, for the app
cd app && npm install
npm run tauri dev                # the app, in development
cd src-tauri && cargo test       # Rust tests
```

## Screenshots

Every screenshot on this site comes from the real app, in English, with fake saves. To take them
again after a change in the app:

```bash
scripts/build-sidecar.sh
cd tools/doc-shots
npm install
npm run shots                    # every page
npm run shots -- gen3 adv        # only some flows: home, gen3, console, vc, adv, advGb, plugins
```

The script writes fake saves with `tools/DemoSaves` (Emerald, FireRed, Black, Crystal, Ultra Sun and
X, all made of legal Pokémon), starts the app in Google Chrome, and answers each of its calls with
the real command line tool on those saves. Only the 3DS is pretend. The screenshots go to
`docs/assets/shots`, at twice the screen resolution.

## This site

The site uses [Just the Docs](https://just-the-docs.com) on GitHub Pages, from the `docs` folder of
the `main` branch.

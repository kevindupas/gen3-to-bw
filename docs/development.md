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
| `app` | The app (macOS, Windows, Linux): Tauri (Rust) and React. It runs the command line tool as a sidecar. |
| `tools/DemoSaves` | Writes the fake saves used for the documentation. |
| `tools/doc-shots` | Takes the documentation screenshots. |
| `docs` | This documentation: the website, also bundled into the app. |
| `.github/workflows` | Builds the installers when a version tag is pushed. |

## Build and test

```bash
dotnet test                      # .NET tests
scripts/build-sidecar.sh         # the command line tool, for the app
cd app && npm install
npm run tauri dev                # the app, in development
cd src-tauri && cargo test       # Rust tests
```

`dotnet test` also runs two tests on your own saves in `./saves`, skipped if the files are missing:
valid checksums when reading, a full round trip, and unchanged SHA-256 of the inputs. To check the
number of Pokémon read, create `saves/expected-counts.txt`:

```
Emerald.sav=187
FireRed.sav=94
```

Saves (`*.sav`) are never committed (see `.gitignore`).

## Screenshots

Every screenshot on this site comes from the real app, in English, with fake saves. To take them
again after a change in the app:

```bash
scripts/build-sidecar.sh
cd tools/doc-shots
npm install
npm run shots                    # every page
npm run shots -- gen3 adv        # only some flows: docs, home, gen3, console, vc, adv, advGb, plugins
```

The script writes fake saves with `tools/DemoSaves` (Emerald, FireRed, Black, Crystal, Ultra Sun and
X, all made of legal Pokémon), starts the app in Google Chrome, and answers each of its calls with
the real command line tool on those saves. Only the 3DS is pretend. The screenshots go to
`docs/assets/shots`, as 1920×1200 WebP images (taken at twice the screen resolution, then scaled
down). Converting them needs `cwebp` (`brew install webp`).

## This documentation

The same Markdown files make the website and the **Documentation** page of the app. The website uses
[Just the Docs](https://just-the-docs.com) on GitHub Pages, from the `docs` folder of the `main`
branch. The app bundles the pages and their screenshots, so it works offline.

## Release

Push a version tag, for example `v0.2.0`, after setting the same version in
`app/src-tauri/tauri.conf.json`:

```bash
git tag v0.2.0 && git push origin v0.2.0
```

GitHub Actions builds the macOS (Apple Silicon), Windows and Linux installers and attaches them to a
draft release. Check it, then publish it.

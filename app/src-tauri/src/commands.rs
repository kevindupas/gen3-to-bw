//! Commands called by the front end. The .NET sidecar always gets arguments built on this side.

use std::path::{Path, PathBuf};

use base64::Engine as _;
use tauri::{AppHandle, Manager};
use tauri_plugin_opener::OpenerExt;
use tauri_plugin_shell::ShellExt;

use crate::cli::{self, Workdirs};
use crate::console;
use crate::model::{
    AppError, ClassifiedSave, ErrorKey, JournalInfo, ReportDocument, SavesInput, SmReportDocument,
    TransferInput, VcReportDocument,
};

/// Working folder: `~/Documents/PokeHop/`, or `~/Documents/gen3-to-bw/` (the app's former name) if it
/// exists: the journal and the backups are there.
fn root_dir(app: &AppHandle) -> Result<PathBuf, AppError> {
    let docs = app.path().document_dir().map_err(|e| {
        AppError::keyed(
            "io",
            ErrorKey::DocumentsNotFound,
            &[("detail", &e)],
            format!("Documents folder not found: {e}"),
        )
    })?;
    let former = docs.join("gen3-to-bw");
    Ok(if former.is_dir() {
        former
    } else {
        docs.join("PokeHop")
    })
}

fn workdirs(app: &AppHandle) -> Result<Workdirs, AppError> {
    let root = root_dir(app)?;
    let dirs = Workdirs {
        out: root.join("out"),
        backups: root.join("backups"),
        journal: root.join("journal.json"),
    };
    for d in [&dirs.out, &dirs.backups] {
        std::fs::create_dir_all(d).map_err(|e| AppError::new("io", e.to_string()))?;
    }
    Ok(dirs)
}

/// Same folders, but with `keep_report` the CLI writes its report in the app cache: the report of the
/// last write stays readable when the data is only re-read in another language.
fn read_dirs(app: &AppHandle, keep_report: Option<bool>) -> Result<Workdirs, AppError> {
    let mut dirs = workdirs(app)?;
    if keep_report == Some(true) {
        dirs.out = app
            .path()
            .app_cache_dir()
            .map_err(|e| AppError::new("io", e.to_string()))?
            .join("out");
        std::fs::create_dir_all(&dirs.out).map_err(|e| AppError::new("io", e.to_string()))?;
    }
    Ok(dirs)
}

async fn run_sidecar(app: &AppHandle, args: Vec<String>) -> Result<ReportDocument, AppError> {
    let (code, stdout, stderr) = run_cli(app, args).await?;
    cli::parse_output(code, &stdout, &stderr)
}

/// Runs the CLI: exit code, stdout, stderr.
async fn run_cli(
    app: &AppHandle,
    args: Vec<String>,
) -> Result<(Option<i32>, String, String), AppError> {
    let cmd = app
        .shell()
        .sidecar(cli::SIDECAR)
        .map_err(|e| {
            AppError::keyed(
                "sidecar",
                ErrorKey::CliNotFound,
                &[("detail", &e)],
                format!("CLI not found: {e}"),
            )
        })?
        .args(args);
    let out = cmd.output().await.map_err(|e| {
        AppError::keyed(
            "sidecar",
            ErrorKey::CliLaunchFailed,
            &[("detail", &e)],
            format!("The CLI can't be started: {e}"),
        )
    })?;
    Ok((
        out.status.code(),
        String::from_utf8_lossy(&out.stdout).into_owned(),
        String::from_utf8_lossy(&out.stderr).into_owned(),
    ))
}

fn selection_file(app: &AppHandle, input: &TransferInput) -> Result<Option<PathBuf>, AppError> {
    if input.only.is_none() && input.fixes.is_empty() {
        return Ok(None);
    }
    let dir = app
        .path()
        .app_cache_dir()
        .map_err(|e| AppError::new("io", e.to_string()))?;
    cli::write_selection(&dir, input.only.as_deref(), &input.fixes).map(Some)
}

/// Drag and drop: sorts the dropped files (Gen 3, Black/White or unknown) by size.
#[tauri::command]
pub fn classify_saves(paths: Vec<String>) -> Vec<ClassifiedSave> {
    paths
        .into_iter()
        .map(|path| {
            let kind = std::fs::metadata(&path)
                .ok()
                .filter(|m| m.is_file())
                .map_or("unknown", |m| cli::classify_size(m.len()));
            ClassifiedSave {
                path,
                kind: kind.to_string(),
            }
        })
        .collect()
}

/// Gen 1/2 page: a Red, Blue, Yellow, Gold, Silver or Crystal save checked for Poké Transporter.
/// Read only: the CLI only makes its backup.
#[tauri::command]
pub async fn check_vc(
    app: AppHandle,
    save: String,
    lang: String,
) -> Result<VcReportDocument, AppError> {
    let dirs = workdirs(&app)?;
    let (code, stdout, stderr) = run_cli(&app, cli::vc_args(&save, &dirs, &lang)?).await?;
    cli::parse_vc_output(code, &stdout, &stderr)
}

/// Advanced transfer: a Gen 1/2 save checked against a Sun/Moon/Ultra save. Nothing is written but
/// the backups: each Pokémon gets the free slot it would go to.
#[tauri::command]
pub async fn plan_sm(
    app: AppHandle,
    save: String,
    target: String,
    lang: String,
) -> Result<SmReportDocument, AppError> {
    let dirs = workdirs(&app)?;
    let (code, stdout, stderr) =
        run_cli(&app, cli::sm_args(&save, &target, &dirs, &lang, None)?).await?;
    cli::parse_sm_output(code, &stdout, &stderr)
}

/// Advanced transfer: writes a new Sun/Moon/Ultra save in `out/` (the two inputs are never changed),
/// reads it back, and records the Pokémon in the journal.
#[tauri::command]
pub async fn apply_sm(
    app: AppHandle,
    save: String,
    target: String,
    lang: String,
) -> Result<SmReportDocument, AppError> {
    let dirs = workdirs(&app)?;
    let stem = Path::new(&target)
        .file_stem()
        .and_then(|s| s.to_str())
        .filter(|s| !s.is_empty())
        .unwrap_or("main");
    let output = dirs.out.join(format!("{stem}-pokehop-{}.sav", stamp()));
    let (code, stdout, stderr) = run_cli(
        &app,
        cli::sm_args(&save, &target, &dirs, &lang, Some(&output))?,
    )
    .await?;
    cli::parse_sm_output(code, &stdout, &stderr)
}

/// "Saves" screen: contents of the Gen 3 saves, and Black/White boxes if that save is given.
#[tauri::command]
pub async fn load_saves(
    app: AppHandle,
    saves: SavesInput,
    lang: String,
    keep_report: Option<bool>,
) -> Result<ReportDocument, AppError> {
    let dirs = read_dirs(&app, keep_report)?;
    run_sidecar(&app, cli::list_args(&saves, &dirs, &lang)?).await
}

/// Simulation: conversion, legality, duplicates, placement. No save is written.
#[tauri::command]
pub async fn plan(
    app: AppHandle,
    input: TransferInput,
    lang: String,
    keep_report: Option<bool>,
) -> Result<ReportDocument, AppError> {
    let dirs = read_dirs(&app, keep_report)?;
    let sel = selection_file(&app, &input)?;
    run_sidecar(
        &app,
        cli::plan_args(
            &input.saves,
            &dirs,
            &lang,
            sel.as_deref(),
            input.start_box,
            input.keep_box_names,
        )?,
    )
    .await
}

/// Writes the modified Black/White save to `output` (never an input file).
#[tauri::command]
pub async fn apply(
    app: AppHandle,
    input: TransferInput,
    output: String,
    lang: String,
) -> Result<ReportDocument, AppError> {
    let dirs = workdirs(&app)?;
    let sel = selection_file(&app, &input)?;
    let output = PathBuf::from(output);
    run_sidecar(
        &app,
        cli::apply_args(
            &input.saves,
            &dirs,
            &lang,
            sel.as_deref(),
            input.start_box,
            input.keep_box_names,
            &output,
        )?,
    )
    .await
}

/// Settings: where the transfer log is and how many Pokémon it holds.
#[tauri::command]
pub fn journal_info(app: AppHandle) -> Result<JournalInfo, AppError> {
    let path = workdirs(&app)?.journal;
    Ok(JournalInfo {
        count: cli::journal_count(&path)?,
        path: path.to_string_lossy().into_owned(),
    })
}

/// Settings: clears the log (the old one is kept next to it, renamed with a timestamp).
#[tauri::command]
pub fn clear_journal(app: AppHandle) -> Result<JournalInfo, AppError> {
    let path = workdirs(&app)?.journal;
    let stamp = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map_or(0, |d| d.as_secs());
    cli::archive_journal(&path, &stamp.to_string())?;
    journal_info(app)
}

/// Default path for the written save: next to the original, under another name.
#[tauri::command]
pub fn default_output_path(app: AppHandle, bw: String) -> Result<String, AppError> {
    let bw = Path::new(&bw);
    let stem = bw.file_stem().and_then(|s| s.to_str()).unwrap_or("bw");
    let dir = match bw.parent() {
        Some(p) if p.is_dir() => p.to_path_buf(),
        _ => root_dir(&app)?.join("out"),
    };
    Ok(dir
        .join(format!("{stem}_modified.sav"))
        .to_string_lossy()
        .into_owned())
}

/// Opens report.md with the default app. Only the report in the working folder is allowed.
#[tauri::command]
pub fn open_report(app: AppHandle) -> Result<(), AppError> {
    let path = workdirs(&app)?.out.join("report.md");
    if !path.is_file() {
        return Err(AppError::keyed(
            "error",
            ErrorKey::NoReport,
            &[],
            "No report yet.",
        ));
    }
    app.opener()
        .open_path(path.to_string_lossy(), None::<&str>)
        .map_err(|e| AppError::new("io", e.to_string()))
}

/// The documentation website. A fixed address: the front end can't open any other URL.
const DOCS_URL: &str = "https://kevindupas.github.io/pokehop/";

/// Opens the documentation in the default browser.
#[tauri::command]
pub fn open_docs(app: AppHandle) -> Result<(), AppError> {
    app.opener()
        .open_url(DOCS_URL, None::<&str>)
        .map_err(|e| AppError::new("io", e.to_string()))
}

/// Contents of report.md (last run), to show it in the app.
#[tauri::command]
pub fn read_report(app: AppHandle) -> Result<String, AppError> {
    let path = workdirs(&app)?.out.join("report.md");
    std::fs::read_to_string(&path).map_err(|_| {
        AppError::keyed(
            "error",
            ErrorKey::NoReportYet,
            &[],
            "No report yet: run a simulation first.",
        )
    })
}

/// Copies report.md to `dest` (picked in the save dialog). Never overwrites a save.
#[tauri::command]
pub fn export_report(app: AppHandle, dest: String) -> Result<(), AppError> {
    let src = workdirs(&app)?.out.join("report.md");
    let dest = PathBuf::from(&dest);
    if !dest.is_absolute() {
        return Err(AppError::keyed(
            "security",
            ErrorKey::PathNotAbsolute,
            &[],
            "Absolute path expected.",
        ));
    }
    if dest
        .extension()
        .is_none_or(|e| !e.eq_ignore_ascii_case("md"))
    {
        return Err(AppError::keyed(
            "security",
            ErrorKey::ReportNotMd,
            &[],
            "The report is saved as a .md file.",
        ));
    }
    std::fs::copy(&src, &dest).map_err(|e| AppError::new("io", e.to_string()))?;
    Ok(())
}

/// Shows a file (written save, backup) in the Finder.
#[tauri::command]
pub fn reveal(app: AppHandle, path: String) -> Result<(), AppError> {
    let p = PathBuf::from(&path);
    if !p.is_absolute() || !p.exists() {
        return Err(AppError::keyed(
            "error",
            ErrorKey::NotFound,
            &[("path", &path)],
            format!("Not found: {path}"),
        ));
    }
    app.opener()
        .reveal_item_in_dir(p)
        .map_err(|e| AppError::new("io", e.to_string()))
}

/// The app's only Internet source: PokeAPI's Black/White sprites (GitHub repository).
const SPRITE_BASE: &str = "https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/versions/generation-v/black-white";

/// Sprite as a data URL, with a local cache. `None` if offline or not found (the front end shows text).
/// `animated`: animated GIF from Black/White (detail panel), otherwise a still PNG.
#[tauri::command]
pub async fn sprite(
    app: AppHandle,
    species: u32,
    shiny: bool,
    animated: Option<bool>,
) -> Result<Option<String>, AppError> {
    // Black/White: National Pokédex 1 to 649 (game emblems included).
    if !(1..=649).contains(&species) {
        return Ok(None);
    }
    let animated = animated.unwrap_or(false);
    let (ext, mime, magic): (&str, &str, &[u8]) = if animated {
        ("gif", "image/gif", b"GIF8")
    } else {
        ("png", "image/png", b"\x89PNG")
    };
    let cache = app
        .path()
        .app_cache_dir()
        .map_err(|e| AppError::new("io", e.to_string()))?
        .join("sprites");
    let file = cache.join(format!(
        "{}{}{species}.{ext}",
        if animated { "anim-" } else { "" },
        if shiny { "shiny-" } else { "" }
    ));

    let bytes = if let Ok(b) = std::fs::read(&file) {
        b
    } else {
        let url = format!(
            "{SPRITE_BASE}/{}{}{species}.{ext}",
            if animated { "animated/" } else { "" },
            if shiny { "shiny/" } else { "" }
        );
        let Ok(resp) = reqwest::get(&url).await else {
            return Ok(None);
        };
        if !resp.status().is_success() {
            return Ok(None);
        }
        let Ok(b) = resp.bytes().await else {
            return Ok(None);
        };
        if b.len() > 512 * 1024 || !b.starts_with(magic) {
            return Ok(None);
        }
        let _ = std::fs::create_dir_all(&cache);
        let _ = std::fs::write(&file, &b);
        b.to_vec()
    };
    let b64 = base64::engine::general_purpose::STANDARD.encode(bytes);
    Ok(Some(format!("data:{mime};base64,{b64}")))
}

// ---- 3DS (ftpd + Checkpoint) ----

fn stamp() -> String {
    chrono::Local::now().format("%Y%m%d-%H%M%S").to_string()
}

async fn blocking<T: Send + 'static>(
    f: impl FnOnce() -> Result<T, AppError> + Send + 'static,
) -> Result<T, AppError> {
    tauri::async_runtime::spawn_blocking(f)
        .await
        .map_err(|e| AppError::new("error", e.to_string()))?
}

/// Checkpoint backups of the Black/White games on the 3DS.
#[tauri::command]
pub async fn console_list(address: String) -> Result<Vec<console::ConsoleGame>, AppError> {
    blocking(move || console::list(&address)).await
}

/// Downloads a backup to `3ds/` in the working folder.
#[tauri::command]
pub async fn console_download(
    app: AppHandle,
    origin: console::ConsoleOrigin,
) -> Result<console::ConsoleDownload, AppError> {
    let dir = root_dir(&app)?.join("3ds");
    blocking(move || console::download(&origin, &dir, &stamp())).await
}

/// Puts the written save in a new Checkpoint backup folder, then checks it.
#[tauri::command]
pub async fn console_upload(
    origin: console::ConsoleOrigin,
    path: String,
) -> Result<console::ConsoleUpload, AppError> {
    let p = PathBuf::from(&path);
    if !p.is_absolute() || p.extension().and_then(|e| e.to_str()) != Some("sav") {
        return Err(AppError::keyed(
            "security",
            ErrorKey::OnlySavFiles,
            &[],
            "Only a .sav file can be sent.",
        ));
    }
    blocking(move || console::upload(&origin, &p, &stamp())).await
}

/// Checkpoint backups of the Gen 1/2 Virtual Console games on the 3DS.
#[tauri::command]
pub async fn console_list_vc(address: String) -> Result<Vec<console::ConsoleGame>, AppError> {
    blocking(move || console::list_vc(&address)).await
}

/// Downloads the save of a Virtual Console backup to `3ds/` in the working folder.
#[tauri::command]
pub async fn console_download_vc(
    app: AppHandle,
    origin: console::ConsoleOrigin,
) -> Result<console::ConsoleDownload, AppError> {
    let dir = root_dir(&app)?.join("3ds");
    blocking(move || console::download_vc(&origin, &dir, &stamp())).await
}

/// Puts a checked Gen 1/2 save into a Virtual Console game: a copy of one of its Checkpoint
/// backups, in a new folder, its save replaced, then read back.
#[tauri::command]
pub async fn console_upload_vc(
    origin: console::ConsoleOrigin,
    path: String,
    game: String,
    language: String,
) -> Result<console::ConsoleUpload, AppError> {
    let p = PathBuf::from(&path);
    if !p.is_absolute() || !p.is_file() {
        return Err(AppError::keyed(
            "usage",
            ErrorKey::NotFound,
            &[("path", &path)],
            format!("Not found: {path}"),
        ));
    }
    blocking(move || console::upload_vc(&origin, &p, &game, &language, &stamp())).await
}

/// Checkpoint backups of Sun, Moon, Ultra Sun and Ultra Moon on the 3DS.
#[tauri::command]
pub async fn console_list_gen7(address: String) -> Result<Vec<console::ConsoleGame>, AppError> {
    blocking(move || console::list_gen7(&address)).await
}

/// Downloads the save of a Sun/Moon/Ultra backup to `3ds/` in the working folder.
#[tauri::command]
pub async fn console_download_gen7(
    app: AppHandle,
    origin: console::ConsoleOrigin,
) -> Result<console::ConsoleDownload, AppError> {
    let dir = root_dir(&app)?.join("3ds");
    blocking(move || console::download_gen7(&origin, &dir, &stamp())).await
}

/// Puts a Sun/Moon/Ultra save written by PokeHop into its game: a copy of one of its Checkpoint
/// backups, in a new folder, its save replaced, then read back. Only the saves PokeHop wrote, in
/// `out/`, can be sent.
#[tauri::command]
pub async fn console_upload_gen7(
    app: AppHandle,
    origin: console::ConsoleOrigin,
    path: String,
    game: String,
) -> Result<console::ConsoleUpload, AppError> {
    let p = PathBuf::from(&path);
    let out = workdirs(&app)?.out;
    let inside = p
        .canonicalize()
        .ok()
        .zip(out.canonicalize().ok())
        .is_some_and(|(f, o)| f.starts_with(o));
    if !p.is_absolute() || !p.is_file() || !inside {
        return Err(AppError::keyed(
            "security",
            ErrorKey::OnlySavFiles,
            &[],
            "Only a save written by PokeHop can be sent.",
        ));
    }
    blocking(move || console::upload_gen7(&origin, &p, &game, &stamp())).await
}

//! Commandes appelées par le front. Chacune lance le sidecar .NET avec des arguments construits ici.

use std::path::{Path, PathBuf};

use base64::Engine as _;
use tauri::{AppHandle, Manager};
use tauri_plugin_opener::OpenerExt;
use tauri_plugin_shell::ShellExt;

use crate::cli::{self, Workdirs};
use crate::model::{AppError, ClassifiedSave, ReportDocument, SavesInput, TransferInput};

/// Dossier de travail : `~/Documents/gen3-to-bw/`.
fn root_dir(app: &AppHandle) -> Result<PathBuf, AppError> {
    let docs = app
        .path()
        .document_dir()
        .map_err(|e| AppError::new("io", format!("Dossier Documents introuvable : {e}")))?;
    Ok(docs.join("gen3-to-bw"))
}

fn workdirs(app: &AppHandle) -> Result<Workdirs, AppError> {
    let root = root_dir(app)?;
    let dirs = Workdirs {
        out: root.join("out"),
        backups: root.join("backups"),
    };
    for d in [&dirs.out, &dirs.backups] {
        std::fs::create_dir_all(d).map_err(|e| AppError::new("io", e.to_string()))?;
    }
    Ok(dirs)
}

async fn run_sidecar(app: &AppHandle, args: Vec<String>) -> Result<ReportDocument, AppError> {
    let cmd = app
        .shell()
        .sidecar(cli::SIDECAR)
        .map_err(|e| AppError::new("sidecar", format!("CLI introuvable : {e}")))?
        .args(args);
    let out = cmd
        .output()
        .await
        .map_err(|e| AppError::new("sidecar", format!("Impossible de lancer le CLI : {e}")))?;
    let stdout = String::from_utf8_lossy(&out.stdout);
    let stderr = String::from_utf8_lossy(&out.stderr);
    cli::parse_output(out.status.code(), &stdout, &stderr)
}

fn selection_file(
    app: &AppHandle,
    only: &Option<Vec<String>>,
) -> Result<Option<PathBuf>, AppError> {
    match only {
        None => Ok(None),
        Some(ids) => {
            let dir = app
                .path()
                .app_cache_dir()
                .map_err(|e| AppError::new("io", e.to_string()))?;
            cli::write_selection(&dir, ids).map(Some)
        }
    }
}

/// Glisser-déposer : classe les fichiers déposés (3G, Noir/Blanc ou inconnu) d'après leur taille.
#[tauri::command]
pub fn classify_saves(paths: Vec<String>) -> Vec<ClassifiedSave> {
    paths
        .into_iter()
        .map(|path| {
            let kind = std::fs::metadata(&path)
                .ok()
                .filter(|m| m.is_file())
                .map_or("inconnu", |m| cli::classify_size(m.len()));
            ClassifiedSave {
                path,
                kind: kind.to_string(),
            }
        })
        .collect()
}

/// Écran « Saves » : inventaire des saves 3G, et boîtes Noir/Blanc si la save est donnée.
#[tauri::command]
pub async fn load_saves(app: AppHandle, saves: SavesInput) -> Result<ReportDocument, AppError> {
    let dirs = workdirs(&app)?;
    run_sidecar(&app, cli::list_args(&saves, &dirs)?).await
}

/// Simulation : conversion, légalité, doublons, placement. Aucune save écrite.
#[tauri::command]
pub async fn plan(app: AppHandle, input: TransferInput) -> Result<ReportDocument, AppError> {
    let dirs = workdirs(&app)?;
    let sel = selection_file(&app, &input.only)?;
    run_sidecar(
        &app,
        cli::plan_args(&input.saves, &dirs, sel.as_deref(), input.start_box)?,
    )
    .await
}

/// Écriture de la save Noir/Blanc modifiée dans `output` (jamais un fichier d'entrée).
#[tauri::command]
pub async fn apply(
    app: AppHandle,
    input: TransferInput,
    output: String,
) -> Result<ReportDocument, AppError> {
    let dirs = workdirs(&app)?;
    let sel = selection_file(&app, &input.only)?;
    let output = PathBuf::from(output);
    run_sidecar(
        &app,
        cli::apply_args(
            &input.saves,
            &dirs,
            sel.as_deref(),
            input.start_box,
            &output,
        )?,
    )
    .await
}

/// Chemin proposé par défaut pour la save écrite : à côté de l'original, nom différent.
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

/// Ouvre report.md avec l'appli par défaut. Seuls les rapports du dossier de travail sont autorisés.
#[tauri::command]
pub fn open_report(app: AppHandle) -> Result<(), AppError> {
    let path = workdirs(&app)?.out.join("report.md");
    if !path.is_file() {
        return Err(AppError::new("erreur", "Aucun rapport pour l'instant."));
    }
    app.opener()
        .open_path(path.to_string_lossy(), None::<&str>)
        .map_err(|e| AppError::new("io", e.to_string()))
}

/// Montre un fichier (save écrite, copie de sauvegarde) dans le Finder.
#[tauri::command]
pub fn reveal(app: AppHandle, path: String) -> Result<(), AppError> {
    let p = PathBuf::from(&path);
    if !p.is_absolute() || !p.exists() {
        return Err(AppError::new("erreur", format!("Introuvable : {path}")));
    }
    app.opener()
        .reveal_item_in_dir(p)
        .map_err(|e| AppError::new("io", e.to_string()))
}

/// Seule source réseau de l'appli : les sprites Noir/Blanc de PokeAPI (dépôt GitHub).
const SPRITE_BASE: &str = "https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/versions/generation-v/black-white";

/// Sprite en data URL, avec cache local. `None` si hors ligne ou introuvable (le front affiche le texte).
#[tauri::command]
pub async fn sprite(app: AppHandle, species: u32, shiny: bool) -> Result<Option<String>, AppError> {
    if !(1..=386).contains(&species) {
        return Ok(None);
    }
    let cache = app
        .path()
        .app_cache_dir()
        .map_err(|e| AppError::new("io", e.to_string()))?
        .join("sprites");
    let file = cache.join(format!(
        "{}{species}.png",
        if shiny { "shiny-" } else { "" }
    ));

    let bytes = if let Ok(b) = std::fs::read(&file) {
        b
    } else {
        let url = format!(
            "{SPRITE_BASE}/{}{species}.png",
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
        if b.len() > 256 * 1024 || !b.starts_with(b"\x89PNG") {
            return Ok(None);
        }
        let _ = std::fs::create_dir_all(&cache);
        let _ = std::fs::write(&file, &b);
        b.to_vec()
    };
    let b64 = base64::engine::general_purpose::STANDARD.encode(bytes);
    Ok(Some(format!("data:image/png;base64,{b64}")))
}

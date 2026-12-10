//! Construction et validation des arguments du CLI .NET, et lecture de sa sortie JSON.
//! Le front ne passe jamais d'arguments bruts : seul ce module les construit.

use std::collections::{BTreeMap, HashSet};
use std::path::{Path, PathBuf};

use crate::model::{AppError, ErrorDocument, MonFix, ReportDocument, SCHEMA_VERSION, SavesInput};

pub const SIDECAR: &str = "gen3-to-bw-cli";
pub const MAX_BOX: u32 = 24;

impl AppError {
    pub fn new(kind: &str, message: impl Into<String>) -> Self {
        Self {
            kind: kind.to_string(),
            message: message.into(),
        }
    }
}

impl std::fmt::Display for AppError {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        write!(f, "{} : {}", self.kind, self.message)
    }
}

impl std::error::Error for AppError {}

/// Dossiers de travail de l'appli (copies de sauvegarde, rapports, sélection).
#[derive(Debug, Clone)]
pub struct Workdirs {
    pub out: PathBuf,
    pub backups: PathBuf,
    /// Journal des Pokémon déjà transférés (`--journal`).
    pub journal: PathBuf,
}

/// Nombre d'entrées du journal des transferts (0 s'il n'existe pas encore).
pub fn journal_count(path: &Path) -> Result<u32, AppError> {
    let Ok(text) = std::fs::read_to_string(path) else {
        return Ok(0);
    };
    let entries: Vec<serde_json::Value> = serde_json::from_str(&text)
        .map_err(|e| AppError::new("json", format!("Journal des transferts illisible : {e}")))?;
    Ok(u32::try_from(entries.len()).unwrap_or(u32::MAX))
}

/// Vider le journal : il est renommé (`journal-<horodatage>.json`), jamais supprimé.
pub fn archive_journal(path: &Path, stamp: &str) -> Result<Option<PathBuf>, AppError> {
    if !path.is_file() {
        return Ok(None);
    }
    let stem = path
        .file_stem()
        .and_then(|s| s.to_str())
        .unwrap_or("journal");
    let dest = path.with_file_name(format!("{stem}-{stamp}.json"));
    if dest.exists() {
        return Err(AppError::new(
            "io",
            format!("{} existe déjà.", dest.display()),
        ));
    }
    std::fs::rename(path, &dest).map_err(|e| AppError::new("io", e.to_string()))?;
    Ok(Some(dest))
}

/// Une save doit exister, être un fichier, et ne pas dépasser 1 Mo (une save DS fait 512 Ko).
fn check_save_path(p: &str, what: &str) -> Result<PathBuf, AppError> {
    let path = PathBuf::from(p);
    if !path.is_absolute() {
        return Err(AppError::new(
            "securite",
            format!("{what} : chemin absolu attendu ({p})."),
        ));
    }
    let meta = std::fs::metadata(&path)
        .map_err(|_| AppError::new("erreur", format!("{what} introuvable : {p}")))?;
    if !meta.is_file() {
        return Err(AppError::new(
            "erreur",
            format!("{what} : ce n'est pas un fichier ({p})."),
        ));
    }
    if meta.len() > 1024 * 1024 {
        return Err(AppError::new(
            "erreur",
            format!("{what} : fichier trop gros pour une save ({p})."),
        ));
    }
    Ok(path)
}

/// Type de save d'après sa taille : 128 Ko (ou 64 Ko) → 3G, 512 Ko (+ pied de page .dsv) → Noir/Blanc.
pub fn classify_size(len: u64) -> &'static str {
    match len {
        0x10000 | 0x20000 => "gen3",
        0x80000 | 0x8007A => "bw",
        _ => "inconnu",
    }
}

/// Identifiant de Pokémon : `save:boîte:emplacement` ou `save:equipe:n`.
pub fn is_valid_mon_id(id: &str) -> bool {
    let mut parts = id.rsplitn(3, ':');
    let (Some(slot), Some(loc), Some(save)) = (parts.next(), parts.next(), parts.next()) else {
        return false;
    };
    let slot_ok = slot.parse::<u32>().is_ok_and(|n| (1..=30).contains(&n));
    let loc_ok = loc == "equipe" || loc.parse::<u32>().is_ok_and(|n| (1..=14).contains(&n));
    !save.is_empty() && !save.contains('\n') && slot_ok && loc_ok
}

/// Arguments communs : saves, jeux précisés, dossiers de travail.
fn saves_args(
    saves: &SavesInput,
    dirs: &Workdirs,
    require_bw: bool,
) -> Result<Vec<String>, AppError> {
    if saves.gen3.is_empty() {
        return Err(AppError::new("usage", "Ajoute au moins une save 3G."));
    }
    let mut args = Vec::new();
    let mut seen = HashSet::new();
    for p in &saves.gen3 {
        let path = check_save_path(p, "Save 3G")?;
        if seen.insert(path.clone()) {
            args.push("--gen3".to_string());
            args.push(path.to_string_lossy().into_owned());
        }
    }
    match (&saves.bw, require_bw) {
        (Some(bw), _) => {
            let path = check_save_path(bw, "Save Noir/Blanc")?;
            if seen.contains(&path) {
                return Err(AppError::new(
                    "usage",
                    "La même save est donnée en 3G et en Noir/Blanc.",
                ));
            }
            args.push("--bw".to_string());
            args.push(path.to_string_lossy().into_owned());
        }
        (None, true) => return Err(AppError::new("usage", "Ajoute la save Noir/Blanc.")),
        (None, false) => {}
    }
    for g in &saves.games {
        if !matches!(g.game.as_str(), "FR" | "LG" | "R" | "S") {
            return Err(AppError::new("usage", format!("Jeu inconnu : {}", g.game)));
        }
        let name = Path::new(&g.path)
            .file_name()
            .and_then(|n| n.to_str())
            .ok_or_else(|| AppError::new("usage", "Chemin de save invalide."))?;
        if name.contains('=') {
            return Err(AppError::new(
                "usage",
                "Le nom du fichier ne doit pas contenir « = ».",
            ));
        }
        args.push("--game".to_string());
        args.push(format!("{name}={}", g.game));
    }
    args.push("--out".to_string());
    args.push(dirs.out.to_string_lossy().into_owned());
    args.push("--backups".to_string());
    args.push(dirs.backups.to_string_lossy().into_owned());
    args.push("--json".to_string());
    Ok(args)
}

pub fn list_args(saves: &SavesInput, dirs: &Workdirs) -> Result<Vec<String>, AppError> {
    let mut args = vec!["list".to_string()];
    args.extend(saves_args(saves, dirs, false)?);
    Ok(args)
}

/// `selection` : fichier JSON déjà écrit par l'appelant (voir [`write_selection`]).
pub fn plan_args(
    saves: &SavesInput,
    dirs: &Workdirs,
    selection: Option<&Path>,
    start_box: u32,
    keep_box_names: bool,
) -> Result<Vec<String>, AppError> {
    if !(1..=MAX_BOX).contains(&start_box) {
        return Err(AppError::new(
            "usage",
            format!("Boîte de départ invalide : {start_box}."),
        ));
    }
    let mut args = vec!["plan".to_string()];
    args.extend(saves_args(saves, dirs, true)?);
    if let Some(sel) = selection {
        args.push("--selection".to_string());
        args.push(sel.to_string_lossy().into_owned());
    }
    args.push("--start-box".to_string());
    args.push(start_box.to_string());
    if start_box == 1 {
        // Boîte 1 occupée : son contenu part, inchangé, dans une boîte vide.
        args.push("--free-box1".to_string());
    }
    if keep_box_names {
        args.push("--keep-box-names".to_string());
    }
    args.push("--journal".to_string());
    args.push(dirs.journal.to_string_lossy().into_owned());
    Ok(args)
}

pub fn apply_args(
    saves: &SavesInput,
    dirs: &Workdirs,
    selection: Option<&Path>,
    start_box: u32,
    keep_box_names: bool,
    output: &Path,
) -> Result<Vec<String>, AppError> {
    check_output_path(saves, output)?;
    let mut args = plan_args(saves, dirs, selection, start_box, keep_box_names)?;
    args[0] = "apply".to_string();
    args.push("--yes".to_string());
    args.push("--output".to_string());
    args.push(output.to_string_lossy().into_owned());
    Ok(args)
}

/// Chemin canonique, même si le fichier n'existe pas encore (dossier parent canonisé).
fn canonical(p: &Path) -> Option<PathBuf> {
    if let Ok(c) = p.canonicalize() {
        return Some(c);
    }
    let parent = p.parent()?.canonicalize().ok()?;
    Some(parent.join(p.file_name()?))
}

/// `apply` ne doit jamais écrire sur un fichier d'entrée (le CLI le vérifie aussi).
pub fn check_output_path(saves: &SavesInput, output: &Path) -> Result<(), AppError> {
    if !output.is_absolute() {
        return Err(AppError::new(
            "securite",
            "Chemin de sortie absolu attendu.",
        ));
    }
    let out = canonical(output)
        .ok_or_else(|| AppError::new("securite", "Dossier de sortie introuvable."))?;
    let inputs = saves.gen3.iter().chain(saves.bw.iter());
    for input in inputs {
        if let Some(c) = canonical(Path::new(input))
            && (c == out
                || c.to_string_lossy()
                    .eq_ignore_ascii_case(&out.to_string_lossy()))
        {
            return Err(AppError::new(
                "securite",
                "Refus : le fichier de sortie est une save d'entrée. Choisis un autre nom.",
            ));
        }
    }
    Ok(())
}

/// Écrit la sélection dans un fichier JSON pour `--selection`.
pub fn write_selection(
    dir: &Path,
    only: Option<&[String]>,
    fixes: &BTreeMap<String, MonFix>,
) -> Result<PathBuf, AppError> {
    let ids = only.unwrap_or_default().iter().chain(fixes.keys());
    if let Some(bad) = ids.into_iter().find(|id| !is_valid_mon_id(id)) {
        return Err(AppError::new(
            "usage",
            format!("Identifiant de Pokémon invalide : {bad}"),
        ));
    }
    // Attaques 3G : 1 à 354.
    if let Some((id, _)) = fixes
        .iter()
        .find(|(_, f)| f.replacement.is_some_and(|m| !(1..=354).contains(&m)))
    {
        return Err(AppError::new(
            "usage",
            format!("{id} : attaque de remplacement invalide."),
        ));
    }
    std::fs::create_dir_all(dir).map_err(|e| AppError::new("io", e.to_string()))?;
    let path = dir.join("selection.json");
    let doc = serde_json::json!({ "only": only, "fixes": fixes });
    let json = serde_json::to_string(&doc).map_err(|e| AppError::new("json", e.to_string()))?;
    std::fs::write(&path, json).map_err(|e| AppError::new("io", e.to_string()))?;
    Ok(path)
}

/// Interprète la sortie du CLI : un `ReportDocument` (codes 0 et 3) ou un `ErrorDocument`.
pub fn parse_output(
    code: Option<i32>,
    stdout: &str,
    stderr: &str,
) -> Result<ReportDocument, AppError> {
    let text = stdout.trim();
    if text.is_empty() {
        let detail = stderr.trim();
        return Err(AppError::new(
            "sidecar",
            format!(
                "Le CLI n'a rien renvoyé (code {}).{}",
                code.map_or("?".to_string(), |c| c.to_string()),
                if detail.is_empty() {
                    String::new()
                } else {
                    format!(" {detail}")
                }
            ),
        ));
    }
    if code.is_some_and(|c| c == 1 || c == 2) {
        let err: ErrorDocument = serde_json::from_str(text)
            .map_err(|e| AppError::new("json", format!("Erreur du CLI illisible : {e}")))?;
        return Err(AppError::new(&err.error, err.message));
    }
    let doc: ReportDocument = serde_json::from_str(text)
        .map_err(|e| AppError::new("json", format!("Sortie du CLI illisible : {e}")))?;
    if doc.schema_version != SCHEMA_VERSION {
        return Err(AppError::new(
            "json",
            format!(
                "Version de schéma inattendue : {} (attendu {SCHEMA_VERSION}).",
                doc.schema_version
            ),
        ));
    }
    Ok(doc)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::model::{GameOverride, MonStatus};

    fn fixture(name: &str) -> String {
        std::fs::read_to_string(format!(
            "{}/tests/fixtures/{name}",
            env!("CARGO_MANIFEST_DIR")
        ))
        .unwrap()
    }

    fn dirs() -> Workdirs {
        Workdirs {
            out: PathBuf::from("/tmp/g3bw/out"),
            backups: PathBuf::from("/tmp/g3bw/backups"),
            journal: PathBuf::from("/tmp/g3bw/journal.json"),
        }
    }

    fn temp_save(name: &str) -> String {
        let dir = std::env::temp_dir().join(format!("g3bw-rs-{}", std::process::id()));
        std::fs::create_dir_all(&dir).unwrap();
        let p = dir.join(name);
        std::fs::write(&p, [0u8; 16]).unwrap();
        p.to_string_lossy().into_owned()
    }

    #[test]
    fn parse_plan_fixture() {
        let doc = parse_output(Some(0), &fixture("plan.json"), "").unwrap();
        assert_eq!(doc.mode, crate::model::Mode::Plan);
        assert!(doc.bw_save.is_some());
        assert_eq!(doc.bw_boxes.as_ref().unwrap().len(), 24);
        assert!(
            doc.mons
                .iter()
                .any(|m| m.status == MonStatus::Ok && m.target.is_some())
        );
        assert!(
            doc.mons
                .iter()
                .any(|m| m.status == MonStatus::Refuse && !m.hm_moves.is_empty())
        );
        assert!(doc.mons.iter().any(|m| m.status == MonStatus::Doublon));
    }

    #[test]
    fn parse_list_fixture() {
        let doc = parse_output(Some(0), &fixture("list.json"), "").unwrap();
        assert_eq!(doc.mode, crate::model::Mode::List);
        assert!(doc.summary.is_none());
        assert!(doc.mons.iter().all(|m| m.target.is_none()));
    }

    #[test]
    fn parse_apply_fixture() {
        let doc = parse_output(Some(0), &fixture("apply.json"), "").unwrap();
        let apply = doc.apply.unwrap();
        assert!(apply.verified);
        assert!(apply.written > 0);
    }

    #[test]
    fn plan_bloque_code_3_reste_un_rapport() {
        let doc = parse_output(Some(3), &fixture("plan.json"), "").unwrap();
        assert_eq!(doc.mode, crate::model::Mode::Plan);
    }

    #[test]
    fn parse_error_fixture() {
        let err = parse_output(Some(1), &fixture("error.json"), "").unwrap_err();
        assert_eq!(err.kind, "erreur");
        assert!(err.message.contains("introuvable"));
    }

    #[test]
    fn sortie_vide_erreur_sidecar() {
        let err = parse_output(Some(134), "", "crash").unwrap_err();
        assert_eq!(err.kind, "sidecar");
        assert!(err.message.contains("crash"));
    }

    #[test]
    fn mauvaise_version_de_schema_refusee() {
        let text =
            fixture("list.json").replacen("\"schemaVersion\": 1", "\"schemaVersion\": 99", 1);
        assert_eq!(parse_output(Some(0), &text, "").unwrap_err().kind, "json");
    }

    #[test]
    fn classement_par_taille() {
        assert_eq!(classify_size(131_072), "gen3");
        assert_eq!(classify_size(524_288), "bw");
        assert_eq!(classify_size(1234), "inconnu");
    }

    #[test]
    fn ids_valides_et_invalides() {
        assert!(is_valid_mon_id("Rouge Feu:3:12"));
        assert!(is_valid_mon_id("Emeraude:equipe:6"));
        assert!(is_valid_mon_id("a:b:c:1:1")); // le nom de save peut contenir « : »
        assert!(!is_valid_mon_id("Emeraude:15:1"));
        assert!(!is_valid_mon_id("Emeraude:1:31"));
        assert!(!is_valid_mon_id(":1:1"));
        assert!(!is_valid_mon_id("--yes"));
    }

    #[test]
    fn arguments_construits_par_rust() {
        let g = temp_save("Emeraude.sav");
        let bw = temp_save("bw.sav");
        let saves = SavesInput {
            gen3: vec![g.clone()],
            bw: Some(bw.clone()),
            games: vec![GameOverride {
                path: g.clone(),
                game: "FR".into(),
            }],
        };
        let args = plan_args(&saves, &dirs(), None, 3, false).unwrap();
        assert_eq!(args[0], "plan");
        assert!(args.windows(2).any(|w| w[0] == "--gen3" && w[1] == g));
        assert!(args.windows(2).any(|w| w[0] == "--bw" && w[1] == bw));
        assert!(
            args.windows(2)
                .any(|w| w[0] == "--game" && w[1] == "Emeraude.sav=FR")
        );
        assert!(
            args.windows(2)
                .any(|w| w[0] == "--start-box" && w[1] == "3")
        );
        assert!(
            args.windows(2)
                .any(|w| w[0] == "--journal" && w[1] == "/tmp/g3bw/journal.json")
        );
        assert!(args.contains(&"--json".to_string()));
    }

    #[test]
    fn plan_poke_transporter_lu() {
        let doc = parse_output(Some(0), &fixture("plan.json"), "").unwrap();
        let tp = doc.transporter_plan.unwrap();
        assert_eq!(tp.pass_count as usize, tp.passes.len());
        assert_eq!(tp.passes[0].box_name, "Envoi 1");
        assert!(tp.passes.iter().all(|p| p.mons.len() <= 30));
        assert!(!tp.procedure.is_empty());
        // Ancienne sortie sans plan : toujours lisible.
        let list = parse_output(Some(0), &fixture("list.json"), "").unwrap();
        assert!(list.transporter_plan.is_none());
    }

    #[test]
    fn journal_compte_et_archive_sans_supprimer() {
        let dir = std::env::temp_dir().join(format!("g3bw-journal-{}", std::process::id()));
        std::fs::create_dir_all(&dir).unwrap();
        let path = dir.join("journal.json");
        let _ = std::fs::remove_file(&path);
        assert_eq!(journal_count(&path).unwrap(), 0);
        assert!(archive_journal(&path, "1").unwrap().is_none());

        std::fs::write(&path, r#"[{"pid":1},{"pid":2}]"#).unwrap();
        assert_eq!(journal_count(&path).unwrap(), 2);
        let archived = archive_journal(&path, "42").unwrap().unwrap();
        assert!(!path.exists());
        assert_eq!(
            std::fs::read_to_string(&archived).unwrap(),
            r#"[{"pid":1},{"pid":2}]"#
        );
        assert_eq!(journal_count(&path).unwrap(), 0);
        std::fs::remove_dir_all(&dir).unwrap();

        std::fs::create_dir_all(&dir).unwrap();
        std::fs::write(&path, "pas du json").unwrap();
        assert!(journal_count(&path).is_err());
        std::fs::remove_dir_all(&dir).unwrap();
    }

    #[test]
    fn jeu_inconnu_ou_boite_invalide_refuses() {
        let g = temp_save("E2.sav");
        let bw = temp_save("bw2.sav");
        let mut saves = SavesInput {
            gen3: vec![g.clone()],
            bw: Some(bw),
            games: vec![],
        };
        assert!(plan_args(&saves, &dirs(), None, 25, false).is_err());
        saves.games.push(GameOverride {
            path: g,
            game: "--yes".into(),
        });
        assert!(plan_args(&saves, &dirs(), None, 1, false).is_err());
    }

    #[test]
    fn chemins_relatifs_refuses() {
        let saves = SavesInput {
            gen3: vec!["saves/a.sav".into()],
            bw: None,
            games: vec![],
        };
        assert_eq!(list_args(&saves, &dirs()).unwrap_err().kind, "securite");
    }

    #[test]
    fn apply_refuse_d_ecrire_sur_une_entree() {
        let g = temp_save("E3.sav");
        let bw = temp_save("bw3.sav");
        let saves = SavesInput {
            gen3: vec![g],
            bw: Some(bw.clone()),
            games: vec![],
        };
        let err = apply_args(&saves, &dirs(), None, 1, false, Path::new(&bw)).unwrap_err();
        assert_eq!(err.kind, "securite");
        let ok_out = Path::new(&bw).with_file_name("bw_modified.sav");
        assert!(apply_args(&saves, &dirs(), None, 1, false, &ok_out).is_ok());
    }

    #[test]
    fn meme_fichier_en_3g_et_en_bw_refuse() {
        let g = temp_save("same.sav");
        let saves = SavesInput {
            gen3: vec![g.clone()],
            bw: Some(g),
            games: vec![],
        };
        assert!(list_args(&saves, &dirs()).is_err());
    }

    #[test]
    fn fichier_de_selection_avec_corrections() {
        let dir = std::env::temp_dir().join(format!("g2b-sel-{}", std::process::id()));
        let only = vec!["E:1:1".to_string()];
        let mut fixes = BTreeMap::new();
        fixes.insert(
            "E:1:2".to_string(),
            MonFix {
                forget_hms: true,
                replacement: Some(33),
                remove_mail: false,
            },
        );
        let path = write_selection(&dir, Some(&only), &fixes).unwrap();
        let v: serde_json::Value =
            serde_json::from_str(&std::fs::read_to_string(path).unwrap()).unwrap();
        assert_eq!(v["only"][0], "E:1:1");
        assert_eq!(v["fixes"]["E:1:2"]["forgetHms"], true);
        assert_eq!(v["fixes"]["E:1:2"]["replacement"], 33);

        fixes.insert("pas un id".to_string(), MonFix::default());
        assert!(write_selection(&dir, None, &fixes).is_err());
        fixes.remove("pas un id");
        fixes.get_mut("E:1:2").unwrap().replacement = Some(999);
        assert!(write_selection(&dir, None, &fixes).is_err());
    }
}

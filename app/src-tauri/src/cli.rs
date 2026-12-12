//! Builds and validates the arguments of the .NET CLI, and reads its JSON output.
//! The front end never passes raw arguments: only this module builds them.

use std::collections::{BTreeMap, HashSet};
use std::path::{Path, PathBuf};

use crate::model::{
    AppError, ErrorDocument, ErrorKey, MonFix, ReportDocument, SCHEMA_VERSION, SaveInfoDocument,
    SavesInput, SmReportDocument, VcReportDocument,
};

pub const SIDECAR: &str = "pokehop-cli";
pub const MAX_BOX: u32 = 24;
/// Languages known by the CLI (`--lang`) and by the UI.
pub const LANGS: [&str; 6] = ["en", "fr", "es", "de", "it", "ja"];

impl AppError {
    pub fn new(kind: &str, message: impl Into<String>) -> Self {
        Self {
            kind: kind.to_string(),
            key: None,
            params: BTreeMap::new(),
            message: message.into(),
        }
    }

    /// Error the front end can localise: `key` and `params` pick its text, `message` is the English fallback.
    pub fn keyed(
        kind: &str,
        key: ErrorKey,
        params: &[(&str, &dyn std::fmt::Display)],
        message: impl Into<String>,
    ) -> Self {
        Self {
            key: Some(key),
            params: params
                .iter()
                .map(|(k, v)| ((*k).to_string(), v.to_string()))
                .collect(),
            ..Self::new(kind, message)
        }
    }
}

impl std::fmt::Display for AppError {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        write!(f, "{}: {}", self.kind, self.message)
    }
}

impl std::error::Error for AppError {}

/// The app's working folders (backups, reports, selection).
#[derive(Debug, Clone)]
pub struct Workdirs {
    pub out: PathBuf,
    pub backups: PathBuf,
    /// Log of the Pokémon already transferred (`--journal`).
    pub journal: PathBuf,
}

/// Number of entries in the transfer log (0 if it does not exist yet).
pub fn journal_count(path: &Path) -> Result<u32, AppError> {
    let Ok(text) = std::fs::read_to_string(path) else {
        return Ok(0);
    };
    let entries: Vec<serde_json::Value> = serde_json::from_str(&text).map_err(|e| {
        AppError::keyed(
            "json",
            ErrorKey::JournalUnreadable,
            &[("detail", &e)],
            format!("The transfer log can't be read: {e}"),
        )
    })?;
    Ok(u32::try_from(entries.len()).unwrap_or(u32::MAX))
}

/// Clears the log: it is renamed (`journal-<timestamp>.json`), never deleted.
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
        return Err(already_exists(&dest));
    }
    std::fs::rename(path, &dest).map_err(|e| AppError::new("io", e.to_string()))?;
    Ok(Some(dest))
}

pub fn already_exists(path: &Path) -> AppError {
    let path = path.display();
    AppError::keyed(
        "io",
        ErrorKey::AlreadyExists,
        &[("path", &path)],
        format!("{path} already exists."),
    )
}

/// Language code sent by the front end, checked against the whitelist.
pub fn check_lang(lang: &str) -> Result<&'static str, AppError> {
    LANGS.into_iter().find(|l| *l == lang).ok_or_else(|| {
        AppError::keyed(
            "usage",
            ErrorKey::UnknownLanguage,
            &[("lang", &lang)],
            format!("Unknown language: {lang}"),
        )
    })
}

/// A save must exist, be a file, and not exceed 1 MB (a DS save is 512 KB).
/// `save`: `gen3` or `bw`, so that the front end can name it.
fn check_save_path(p: &str, save: &str) -> Result<PathBuf, AppError> {
    let what = match save {
        "gen3" => "Gen 3 save",
        "gb" => "Gen 1/2 save",
        "source" => "Source save",
        "target" => "Target save",
        _ => "Black/White save",
    };
    let err = |kind: &str, key: ErrorKey, message: String| {
        AppError::keyed(kind, key, &[("save", &save), ("path", &p)], message)
    };
    let path = PathBuf::from(p);
    if !path.is_absolute() {
        return Err(err(
            "security",
            ErrorKey::SavePathNotAbsolute,
            format!("{what}: absolute path expected ({p})."),
        ));
    }
    let meta = std::fs::metadata(&path).map_err(|_| {
        err(
            "error",
            ErrorKey::SaveNotFound,
            format!("{what} not found: {p}"),
        )
    })?;
    if !meta.is_file() {
        return Err(err(
            "error",
            ErrorKey::SaveNotAFile,
            format!("{what}: this is not a file ({p})."),
        ));
    }
    if meta.len() > 1024 * 1024 {
        return Err(err(
            "error",
            ErrorKey::SaveTooBig,
            format!("{what}: this file is too big to be a save ({p})."),
        ));
    }
    Ok(path)
}

/// Save type from its size: 128 KB (or 64 KB) → Gen 3, 512 KB (+ .dsv footer) → Black/White.
pub fn classify_size(len: u64) -> &'static str {
    match len {
        0x10000 | 0x20000 => "gen3",
        0x80000 | 0x8007A => "bw",
        _ => "unknown",
    }
}

/// Pokémon id: `save:box:slot` or `save:party:slot`.
pub fn is_valid_mon_id(id: &str) -> bool {
    let mut parts = id.rsplitn(3, ':');
    let (Some(slot), Some(loc), Some(save)) = (parts.next(), parts.next(), parts.next()) else {
        return false;
    };
    let slot_ok = slot.parse::<u32>().is_ok_and(|n| (1..=30).contains(&n));
    let loc_ok = loc == "party" || loc.parse::<u32>().is_ok_and(|n| (1..=14).contains(&n));
    !save.is_empty() && !save.contains('\n') && slot_ok && loc_ok
}

/// Common arguments: saves, chosen games, working folders, language.
fn saves_args(
    saves: &SavesInput,
    dirs: &Workdirs,
    lang: &str,
    require_bw: bool,
) -> Result<Vec<String>, AppError> {
    let lang = check_lang(lang)?;
    if saves.gen3.is_empty() {
        return Err(AppError::keyed(
            "usage",
            ErrorKey::NoGen3Save,
            &[],
            "Add at least one Gen 3 save.",
        ));
    }
    let mut args = Vec::new();
    let mut seen = HashSet::new();
    for p in &saves.gen3 {
        let path = check_save_path(p, "gen3")?;
        if seen.insert(path.clone()) {
            args.push("--gen3".to_string());
            args.push(path.to_string_lossy().into_owned());
        }
    }
    match (&saves.bw, require_bw) {
        (Some(bw), _) => {
            let path = check_save_path(bw, "bw")?;
            if seen.contains(&path) {
                return Err(AppError::keyed(
                    "usage",
                    ErrorKey::SameSaveTwice,
                    &[],
                    "The same save is given as Gen 3 and as Black/White.",
                ));
            }
            args.push("--bw".to_string());
            args.push(path.to_string_lossy().into_owned());
        }
        (None, true) => {
            return Err(AppError::keyed(
                "usage",
                ErrorKey::NoBwSave,
                &[],
                "Add the Black/White save.",
            ));
        }
        (None, false) => {}
    }
    for g in &saves.games {
        if !matches!(g.game.as_str(), "FR" | "LG" | "R" | "S") {
            return Err(AppError::keyed(
                "usage",
                ErrorKey::UnknownGame,
                &[("game", &g.game)],
                format!("Unknown game: {}", g.game),
            ));
        }
        let name = Path::new(&g.path)
            .file_name()
            .and_then(|n| n.to_str())
            .ok_or_else(|| {
                AppError::keyed(
                    "usage",
                    ErrorKey::InvalidSavePath,
                    &[],
                    "Invalid save path.",
                )
            })?;
        if name.contains('=') {
            return Err(AppError::keyed(
                "usage",
                ErrorKey::EqualsInFileName,
                &[],
                "The file name must not contain \"=\".",
            ));
        }
        args.push("--game".to_string());
        args.push(format!("{name}={}", g.game));
    }
    args.push("--out".to_string());
    args.push(dirs.out.to_string_lossy().into_owned());
    args.push("--backups".to_string());
    args.push(dirs.backups.to_string_lossy().into_owned());
    args.push("--lang".to_string());
    args.push(lang.to_string());
    args.push("--json".to_string());
    Ok(args)
}

pub fn list_args(saves: &SavesInput, dirs: &Workdirs, lang: &str) -> Result<Vec<String>, AppError> {
    let mut args = vec!["list".to_string()];
    args.extend(saves_args(saves, dirs, lang, false)?);
    Ok(args)
}

/// `vc` mode: one Gen 1/2 save, read only (only the backup is written).
pub fn vc_args(save: &str, dirs: &Workdirs, lang: &str) -> Result<Vec<String>, AppError> {
    let lang = check_lang(lang)?;
    let path = check_save_path(save, "gb")?;
    Ok(vec![
        "vc".to_string(),
        "--save".to_string(),
        path.to_string_lossy().into_owned(),
        "--backups".to_string(),
        dirs.backups.to_string_lossy().into_owned(),
        "--lang".to_string(),
        lang.to_string(),
        "--json".to_string(),
    ])
}

/// `info` mode: the card of one save, any game from Gen 1 to 7. Read only: no backup, nothing written.
pub fn info_args(save: &str, lang: &str) -> Result<Vec<String>, AppError> {
    let lang = check_lang(lang)?;
    let path = check_save_path(save, "source")?;
    Ok(vec![
        "info".to_string(),
        "--save".to_string(),
        path.to_string_lossy().into_owned(),
        "--lang".to_string(),
        lang.to_string(),
        "--json".to_string(),
    ])
}

/// `sm` mode: a Gen 1/2 save into a Sun/Moon/Ultra save. Without `output`: simulation (only the
/// backup is written). With `output`: a new Gen 7 save, which must not exist yet.
pub fn sm_args(
    save: &str,
    target: &str,
    dirs: &Workdirs,
    lang: &str,
    output: Option<&Path>,
) -> Result<Vec<String>, AppError> {
    let lang = check_lang(lang)?;
    let save = check_save_path(save, "source")?;
    let target = check_save_path(target, "target")?;
    if canonical(&save) == canonical(&target) {
        return Err(AppError::keyed(
            "usage",
            ErrorKey::SameSaveTwice,
            &[],
            "The same file is given twice.",
        ));
    }
    let mut args: Vec<String> = vec![
        "sm".into(),
        "--save".into(),
        save.to_string_lossy().into_owned(),
        "--target".into(),
        target.to_string_lossy().into_owned(),
        "--backups".into(),
        dirs.backups.to_string_lossy().into_owned(),
        "--journal".into(),
        dirs.journal.to_string_lossy().into_owned(),
        "--lang".into(),
        lang.into(),
        "--json".into(),
    ];
    if let Some(out) = output {
        let inputs = SavesInput {
            gen3: vec![save.to_string_lossy().into_owned()],
            bw: Some(target.to_string_lossy().into_owned()),
            games: vec![],
        };
        check_output_path(&inputs, out)?;
        if out.exists() {
            return Err(already_exists(out));
        }
        args.extend([
            "--yes".into(),
            "--output".into(),
            out.to_string_lossy().into_owned(),
        ]);
    }
    Ok(args)
}

/// `selection`: JSON file already written by the caller (see [`write_selection`]).
pub fn plan_args(
    saves: &SavesInput,
    dirs: &Workdirs,
    lang: &str,
    selection: Option<&Path>,
    start_box: u32,
    keep_box_names: bool,
) -> Result<Vec<String>, AppError> {
    if !(1..=MAX_BOX).contains(&start_box) {
        return Err(AppError::keyed(
            "usage",
            ErrorKey::InvalidStartBox,
            &[("box", &start_box)],
            format!("Invalid starting box: {start_box}."),
        ));
    }
    let mut args = vec!["plan".to_string()];
    args.extend(saves_args(saves, dirs, lang, true)?);
    if let Some(sel) = selection {
        args.push("--selection".to_string());
        args.push(sel.to_string_lossy().into_owned());
    }
    args.push("--start-box".to_string());
    args.push(start_box.to_string());
    if start_box == 1 {
        // Box 1 in use: its contents move, unchanged, to an empty box.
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
    lang: &str,
    selection: Option<&Path>,
    start_box: u32,
    keep_box_names: bool,
    output: &Path,
) -> Result<Vec<String>, AppError> {
    check_output_path(saves, output)?;
    let mut args = plan_args(saves, dirs, lang, selection, start_box, keep_box_names)?;
    args[0] = "apply".to_string();
    args.push("--yes".to_string());
    args.push("--output".to_string());
    args.push(output.to_string_lossy().into_owned());
    Ok(args)
}

/// Canonical path, even if the file does not exist yet (its parent folder is canonicalised).
fn canonical(p: &Path) -> Option<PathBuf> {
    if let Ok(c) = p.canonicalize() {
        return Some(c);
    }
    let parent = p.parent()?.canonicalize().ok()?;
    Some(parent.join(p.file_name()?))
}

/// `apply` must never write over an input file (the CLI checks it too).
pub fn check_output_path(saves: &SavesInput, output: &Path) -> Result<(), AppError> {
    if !output.is_absolute() {
        return Err(AppError::keyed(
            "security",
            ErrorKey::OutputNotAbsolute,
            &[],
            "Absolute output path expected.",
        ));
    }
    let out = canonical(output).ok_or_else(|| {
        AppError::keyed(
            "security",
            ErrorKey::OutputFolderNotFound,
            &[],
            "Output folder not found.",
        )
    })?;
    let inputs = saves.gen3.iter().chain(saves.bw.iter());
    for input in inputs {
        if let Some(c) = canonical(Path::new(input))
            && (c == out
                || c.to_string_lossy()
                    .eq_ignore_ascii_case(&out.to_string_lossy()))
        {
            return Err(AppError::keyed(
                "security",
                ErrorKey::OutputIsInput,
                &[],
                "Refused: the output file is one of the input saves. Pick another name.",
            ));
        }
    }
    Ok(())
}

/// Writes the selection to a JSON file for `--selection`.
pub fn write_selection(
    dir: &Path,
    only: Option<&[String]>,
    fixes: &BTreeMap<String, MonFix>,
) -> Result<PathBuf, AppError> {
    let ids = only.unwrap_or_default().iter().chain(fixes.keys());
    if let Some(bad) = ids.into_iter().find(|id| !is_valid_mon_id(id)) {
        return Err(AppError::keyed(
            "usage",
            ErrorKey::InvalidMonId,
            &[("id", bad)],
            format!("Invalid Pokémon id: {bad}"),
        ));
    }
    // Gen 3 moves: 1 to 354.
    if let Some((id, _)) = fixes
        .iter()
        .find(|(_, f)| f.replacement.is_some_and(|m| !(1..=354).contains(&m)))
    {
        return Err(AppError::keyed(
            "usage",
            ErrorKey::InvalidReplacement,
            &[("id", id)],
            format!("{id}: invalid replacement move."),
        ));
    }
    std::fs::create_dir_all(dir).map_err(|e| AppError::new("io", e.to_string()))?;
    let path = dir.join("selection.json");
    let doc = serde_json::json!({ "only": only, "fixes": fixes });
    let json = serde_json::to_string(&doc).map_err(|e| AppError::new("json", e.to_string()))?;
    std::fs::write(&path, json).map_err(|e| AppError::new("io", e.to_string()))?;
    Ok(path)
}

/// Reads the CLI output: a `ReportDocument` (codes 0 and 3) or an `ErrorDocument`.
pub fn parse_output(
    code: Option<i32>,
    stdout: &str,
    stderr: &str,
) -> Result<ReportDocument, AppError> {
    parse_json(code, stdout, stderr, |d: &ReportDocument| d.schema_version)
}

/// Output of the `vc` mode.
pub fn parse_vc_output(
    code: Option<i32>,
    stdout: &str,
    stderr: &str,
) -> Result<VcReportDocument, AppError> {
    parse_json(code, stdout, stderr, |d: &VcReportDocument| {
        d.schema_version
    })
}

/// Output of the `info` mode.
pub fn parse_info_output(
    code: Option<i32>,
    stdout: &str,
    stderr: &str,
) -> Result<SaveInfoDocument, AppError> {
    parse_json(code, stdout, stderr, |d: &SaveInfoDocument| {
        d.schema_version
    })
}

/// Output of the `sm` mode.
pub fn parse_sm_output(
    code: Option<i32>,
    stdout: &str,
    stderr: &str,
) -> Result<SmReportDocument, AppError> {
    parse_json(code, stdout, stderr, |d: &SmReportDocument| {
        d.schema_version
    })
}

/// JSON document on stdout, or the CLI error (exit codes 1 and 2), with the schema version checked.
fn parse_json<T: serde::de::DeserializeOwned>(
    code: Option<i32>,
    stdout: &str,
    stderr: &str,
    schema: impl Fn(&T) -> u32,
) -> Result<T, AppError> {
    let text = stdout.trim();
    if text.is_empty() {
        let detail = stderr.trim();
        let code = code.map_or("?".to_string(), |c| c.to_string());
        return Err(AppError::keyed(
            "sidecar",
            ErrorKey::CliNoOutput,
            &[("code", &code), ("detail", &detail)],
            format!("The CLI returned nothing (code {code}). {detail}").trim_end(),
        ));
    }
    if code.is_some_and(|c| c == 1 || c == 2) {
        let err: ErrorDocument = serde_json::from_str(text).map_err(|e| {
            AppError::keyed(
                "json",
                ErrorKey::CliErrorUnreadable,
                &[("detail", &e)],
                format!("The CLI error can't be read: {e}"),
            )
        })?;
        return Err(AppError::new(&err.error, err.message));
    }
    let doc: T = serde_json::from_str(text).map_err(|e| {
        AppError::keyed(
            "json",
            ErrorKey::CliOutputUnreadable,
            &[("detail", &e)],
            format!("The CLI output can't be read: {e}"),
        )
    })?;
    if schema(&doc) != SCHEMA_VERSION {
        let found = schema(&doc);
        return Err(AppError::keyed(
            "json",
            ErrorKey::SchemaMismatch,
            &[("found", &found), ("expected", &SCHEMA_VERSION)],
            format!("Unexpected schema version: {found} (expected {SCHEMA_VERSION})."),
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
                .any(|m| m.status == MonStatus::Refused && !m.hm_moves.is_empty())
        );
        assert!(doc.mons.iter().any(|m| m.status == MonStatus::Duplicate));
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
    fn blocked_plan_code_3_is_still_a_report() {
        let doc = parse_output(Some(3), &fixture("plan.json"), "").unwrap();
        assert_eq!(doc.mode, crate::model::Mode::Plan);
    }

    #[test]
    fn parse_error_fixture() {
        let err = parse_output(Some(1), &fixture("error.json"), "").unwrap_err();
        assert_eq!(err.kind, "error");
        // Already localised by the CLI: no key, the message is shown as is.
        assert!(err.key.is_none());
        assert!(err.message.contains("not found"));
    }

    #[test]
    fn empty_output_is_a_sidecar_error() {
        let err = parse_output(Some(134), "", "crash").unwrap_err();
        assert_eq!(err.kind, "sidecar");
        assert_eq!(err.key, Some(ErrorKey::CliNoOutput));
        assert_eq!(err.params["code"], "134");
        assert!(err.message.contains("crash"));
    }

    #[test]
    fn wrong_schema_version_refused() {
        let text = fixture("list.json").replacen("\"schemaVersion\": 2", "\"schemaVersion\": 1", 1);
        assert_eq!(parse_output(Some(0), &text, "").unwrap_err().kind, "json");
    }

    #[test]
    fn classified_by_size() {
        assert_eq!(classify_size(131_072), "gen3");
        assert_eq!(classify_size(524_288), "bw");
        assert_eq!(classify_size(1234), "unknown");
    }

    #[test]
    fn valid_and_invalid_ids() {
        assert!(is_valid_mon_id("FireRed:3:12"));
        assert!(is_valid_mon_id("Emerald:party:6"));
        assert!(is_valid_mon_id("a:b:c:1:1")); // a save name may contain ":"
        assert!(!is_valid_mon_id("Emerald:team:6"));
        assert!(!is_valid_mon_id("Emerald:15:1"));
        assert!(!is_valid_mon_id("Emerald:1:31"));
        assert!(!is_valid_mon_id(":1:1"));
        assert!(!is_valid_mon_id("--yes"));
    }

    #[test]
    fn arguments_built_by_rust() {
        let g = temp_save("Emerald.sav");
        let bw = temp_save("bw.sav");
        let saves = SavesInput {
            gen3: vec![g.clone()],
            bw: Some(bw.clone()),
            games: vec![GameOverride {
                path: g.clone(),
                game: "FR".into(),
            }],
        };
        let args = plan_args(&saves, &dirs(), "de", None, 3, false).unwrap();
        assert_eq!(args[0], "plan");
        assert!(args.windows(2).any(|w| w[0] == "--gen3" && w[1] == g));
        assert!(args.windows(2).any(|w| w[0] == "--bw" && w[1] == bw));
        assert!(
            args.windows(2)
                .any(|w| w[0] == "--game" && w[1] == "Emerald.sav=FR")
        );
        assert!(
            args.windows(2)
                .any(|w| w[0] == "--start-box" && w[1] == "3")
        );
        assert!(
            args.windows(2)
                .any(|w| w[0] == "--journal" && w[1] == "/tmp/g3bw/journal.json")
        );
        assert!(args.windows(2).any(|w| w[0] == "--lang" && w[1] == "de"));
        assert!(args.contains(&"--json".to_string()));
    }

    #[test]
    fn only_known_languages_reach_the_cli() {
        let saves = SavesInput {
            gen3: vec![temp_save("lang.sav")],
            bw: None,
            games: vec![],
        };
        for lang in LANGS {
            let args = list_args(&saves, &dirs(), lang).unwrap();
            assert!(args.windows(2).any(|w| w[0] == "--lang" && w[1] == lang));
        }
        for bad in ["", "EN", "pt", "--yes"] {
            let err = list_args(&saves, &dirs(), bad).unwrap_err();
            assert_eq!(err.key, Some(ErrorKey::UnknownLanguage));
        }
    }

    #[test]
    fn rust_errors_have_a_key_and_params() {
        let saves = SavesInput {
            gen3: vec!["/nowhere/a.sav".into()],
            bw: None,
            games: vec![],
        };
        let err = list_args(&saves, &dirs(), "en").unwrap_err();
        let v = serde_json::to_value(&err).unwrap();
        assert_eq!(v["key"], "save_not_found");
        assert_eq!(v["params"]["save"], "gen3");
        assert_eq!(v["params"]["path"], "/nowhere/a.sav");
        assert_eq!(v["message"], "Gen 3 save not found: /nowhere/a.sav");
    }

    #[test]
    fn poke_transporter_plan_read() {
        let doc = parse_output(Some(0), &fixture("plan.json"), "").unwrap();
        let tp = doc.transporter_plan.unwrap();
        assert_eq!(tp.pass_count as usize, tp.passes.len());
        assert_eq!(tp.passes[0].box_name, "Send 1");
        assert!(tp.passes.iter().all(|p| p.mons.len() <= 30));
        assert!(!tp.procedure.is_empty());
        // Output without a plan: still readable.
        let list = parse_output(Some(0), &fixture("list.json"), "").unwrap();
        assert!(list.transporter_plan.is_none());
    }

    #[test]
    fn journal_counted_and_archived_without_deleting() {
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
        std::fs::write(&path, "not json").unwrap();
        assert!(journal_count(&path).is_err());
        std::fs::remove_dir_all(&dir).unwrap();
    }

    #[test]
    fn unknown_game_or_invalid_box_refused() {
        let g = temp_save("E2.sav");
        let bw = temp_save("bw2.sav");
        let mut saves = SavesInput {
            gen3: vec![g.clone()],
            bw: Some(bw),
            games: vec![],
        };
        assert!(plan_args(&saves, &dirs(), "en", None, 25, false).is_err());
        saves.games.push(GameOverride {
            path: g,
            game: "--yes".into(),
        });
        assert!(plan_args(&saves, &dirs(), "en", None, 1, false).is_err());
    }

    #[test]
    fn relative_paths_refused() {
        let saves = SavesInput {
            gen3: vec!["saves/a.sav".into()],
            bw: None,
            games: vec![],
        };
        assert_eq!(
            list_args(&saves, &dirs(), "en").unwrap_err().kind,
            "security"
        );
    }

    #[test]
    fn apply_refuses_to_write_over_an_input() {
        let g = temp_save("E3.sav");
        let bw = temp_save("bw3.sav");
        let saves = SavesInput {
            gen3: vec![g],
            bw: Some(bw.clone()),
            games: vec![],
        };
        let err = apply_args(&saves, &dirs(), "en", None, 1, false, Path::new(&bw)).unwrap_err();
        assert_eq!(err.kind, "security");
        let ok_out = Path::new(&bw).with_file_name("bw_modified.sav");
        assert!(apply_args(&saves, &dirs(), "en", None, 1, false, &ok_out).is_ok());
    }

    #[test]
    fn same_file_as_gen3_and_bw_refused() {
        let g = temp_save("same.sav");
        let saves = SavesInput {
            gen3: vec![g.clone()],
            bw: Some(g),
            games: vec![],
        };
        assert!(list_args(&saves, &dirs(), "en").is_err());
    }

    #[test]
    fn selection_file_with_fixes() {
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

        fixes.insert("not an id".to_string(), MonFix::default());
        assert!(write_selection(&dir, None, &fixes).is_err());
        fixes.remove("not an id");
        fixes.get_mut("E:1:2").unwrap().replacement = Some(999);
        assert!(write_selection(&dir, None, &fixes).is_err());
    }

    #[test]
    fn parse_vc_fixture() {
        let doc = parse_vc_output(Some(0), &fixture("vc.json"), "").unwrap();
        assert_eq!(doc.save.kind, "gen2");
        assert_eq!(doc.transfer_game, "C");
        assert_eq!(doc.summary.box1_total, 3);
        let refused: Vec<_> = doc
            .mons
            .iter()
            .filter(|m| m.status == MonStatus::Refused)
            .collect();
        assert_eq!(refused.len(), 1);
        assert_eq!(refused[0].reasons[0].code, "held_item");
        assert!(refused[0].in_box1);
        let party = doc
            .mons
            .iter()
            .find(|m| m.source.location == "party")
            .unwrap();
        assert!(!party.in_box1);
        assert!(party.transported.as_ref().unwrap().hidden_ability);
    }

    #[test]
    fn parse_vc_error() {
        let err = parse_vc_output(Some(1), &fixture("error.json"), "").unwrap_err();
        assert_eq!(err.kind, "error");
    }

    #[test]
    fn vc_args_read_only() {
        let save = temp_save("Crystal.sav");
        let args = vc_args(&save, &dirs(), "fr").unwrap();
        assert_eq!(
            args,
            [
                "vc",
                "--save",
                save.as_str(),
                "--backups",
                "/tmp/g3bw/backups",
                "--lang",
                "fr",
                "--json"
            ]
        );
        // Never anything that writes a save.
        assert!(
            !args
                .iter()
                .any(|a| a == "apply" || a == "--yes" || a == "--output")
        );
    }

    #[test]
    fn vc_args_checks_the_path_and_language() {
        let err = vc_args("Crystal.sav", &dirs(), "fr").unwrap_err();
        assert_eq!(err.key, Some(ErrorKey::SavePathNotAbsolute));
        assert_eq!(err.params["save"], "gb");
        let save = temp_save("Gold.sav");
        assert_eq!(
            vc_args(&save, &dirs(), "xx").unwrap_err().key,
            Some(ErrorKey::UnknownLanguage)
        );
    }

    #[test]
    fn info_args_read_only() {
        let save = temp_save("Emerald.sav");
        let args = info_args(&save, "fr").unwrap();
        assert_eq!(
            args,
            ["info", "--save", save.as_str(), "--lang", "fr", "--json"]
        );
        assert_eq!(
            info_args("Emerald.sav", "fr").unwrap_err().key,
            Some(ErrorKey::SavePathNotAbsolute)
        );
    }

    #[test]
    fn parse_info_document() {
        let json = r#"{"schemaVersion":2,"mode":"info","save":{"id":"X","path":"/s/X.sav","kind":"gen6","game":"X","gameName":"X","gameAmbiguous":false,"trainerName":"Hop","tid":51515,"sid":0,"language":"English","languageDetected":true,"playTime":"0h00","pokemonCount":0,"checksumsValid":true,"sha256":null,"boxCount":31,"boxSlotCount":30,"boxNames":[],"trainerGender":0,"money":0,"badges":0,"dexSeen":0,"dexCaught":0,"dexMax":721,"nationalDex":null,"warnings":[]}}"#;
        let doc = parse_info_output(Some(0), json, "").unwrap();
        assert_eq!(doc.save.game_name, "X");
        assert_eq!(doc.save.kind, "gen6");
    }

    #[test]
    fn parse_sm_fixture() {
        let doc = parse_sm_output(Some(0), &fixture("sm.json"), "").unwrap();
        assert_eq!(doc.mode, "sm");
        assert_eq!(doc.target.kind, "gen7");
        assert_eq!(doc.summary.ok, 12);
        assert_eq!(doc.summary.missing, 0);
        let going: Vec<_> = doc.mons.iter().filter(|m| m.target.is_some()).collect();
        assert_eq!(going.len(), 12);
        assert!(going.iter().all(|m| m.status == MonStatus::Ok));
        assert!(doc.apply.is_none());
    }

    #[test]
    fn sm_args_simulation_then_new_output_only() {
        let save = temp_save("Crystal-sm.sav");
        let target = temp_save("Moon-sm.sav");
        let args = sm_args(&save, &target, &dirs(), "fr", None).unwrap();
        assert_eq!(args[0], "sm");
        assert!(args.contains(&"--target".to_string()));
        assert!(args.contains(&"--journal".to_string()));
        assert!(!args.contains(&"--output".to_string()));
        assert!(!args.contains(&"--yes".to_string()));

        let out = std::env::temp_dir().join("pokehop-sm-new-output.sav");
        let _ = std::fs::remove_file(&out);
        let args = sm_args(&save, &target, &dirs(), "fr", Some(&out)).unwrap();
        assert!(args.ends_with(&[
            "--yes".into(),
            "--output".into(),
            out.to_string_lossy().into_owned()
        ]));

        // Never over an input, never over an existing file, never the same save twice.
        let err = sm_args(&save, &target, &dirs(), "fr", Some(Path::new(&target))).unwrap_err();
        assert_eq!(err.key, Some(ErrorKey::OutputIsInput));
        let existing = temp_save("Existing-sm.sav");
        let err = sm_args(&save, &target, &dirs(), "fr", Some(Path::new(&existing))).unwrap_err();
        assert_eq!(err.key, Some(ErrorKey::AlreadyExists));
        let err = sm_args(&save, &save, &dirs(), "fr", None).unwrap_err();
        assert_eq!(err.key, Some(ErrorKey::SameSaveTwice));
        assert_eq!(
            sm_args("Moon.sav", &target, &dirs(), "fr", None)
                .unwrap_err()
                .params["save"],
            "source"
        );
        assert_eq!(
            sm_args(&save, "Moon.sav", &dirs(), "fr", None)
                .unwrap_err()
                .params["save"],
            "target"
        );
    }
}

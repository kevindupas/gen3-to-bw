//! Black/White saves on the 3DS, through ftpd (FTP) and Checkpoint's backups.
//!
//! - Reading: lists the Checkpoint backups of Black/White and Black 2/White 2, and downloads one
//!   to `3ds/` in the working folder, `~/Documents/PokeHop/`.
//! - Sending: the modified save goes to a **new** Checkpoint backup folder
//!   (`pokehop-YYYYMMDD-HHMMSS`). Nothing is ever overwritten or deleted on the 3DS. The file is
//!   read back and compared (SHA-256). All that is left is "Restore" in Checkpoint.

use std::io::Cursor;
use std::net::{SocketAddr, ToSocketAddrs};
use std::path::Path;
use std::str::FromStr;
use std::time::Duration;

use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use suppaftp::list::File;
use suppaftp::types::FileType;
use suppaftp::{FtpError, FtpStream, Status};
use ts_rs::TS;

use crate::cli::already_exists;
use crate::model::{AppError, ErrorKey};

/// Checkpoint's backup folder on the SD card.
const SAVES_DIR: &str = "/3ds/Checkpoint/saves";
/// Size of a Black/White or Black 2/White 2 save.
const SAVE_SIZE: usize = 0x80000;
pub const DEFAULT_PORT: u16 = 5000;
/// The save of a Game Boy Virtual Console game, in its save archive.
const VC_SAVE: &str = "sav.dat";

/// A Checkpoint backup (a folder holding the `.sav`).
#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub struct ConsoleBackup {
    /// Name of the backup folder (often a date).
    pub name: String,
    /// Name of the `.sav` file inside.
    pub file: String,
    pub size: u32,
}

/// A game found in the Checkpoint backups.
#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub struct ConsoleGame {
    /// Checkpoint folder of the game, for example `IRBF POKEMON B` or `0x01728 Pokémon Crystal`.
    pub folder: String,
    /// Game code (`IRBF`, or the Virtual Console title's unique id `0x01728`) and game (`B`, `W`,
    /// `B2`, `W2`, or `RD`, `GN`, `BU`, `YW`, `GD`, `SI`, `C`).
    pub code: String,
    pub game: String,
    /// Language of a Virtual Console game (`ja`, `en`, `fr`, `de`, `it`, `es`, `ko`). `None` for
    /// a cartridge: its save says it.
    #[ts(optional)]
    #[serde(skip_serializing_if = "Option::is_none", default)]
    pub language: Option<String>,
    /// Backups, newest first.
    pub backups: Vec<ConsoleBackup>,
}

/// Where a downloaded save comes from, to send the modified save back there.
#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub struct ConsoleOrigin {
    pub address: String,
    pub folder: String,
    pub backup: String,
    pub file: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub struct ConsoleDownload {
    pub path: String,
    pub sha256: String,
    pub origin: ConsoleOrigin,
}

#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub struct ConsoleUpload {
    /// Name of the new backup folder, to pick in Checkpoint.
    pub backup: String,
    pub remote_path: String,
    pub sha256: String,
}

fn net(e: impl std::fmt::Display) -> AppError {
    AppError::keyed(
        "network",
        ErrorKey::ConsoleError,
        &[("detail", &e)],
        format!("3DS: {e}"),
    )
}

pub fn sha256(data: &[u8]) -> String {
    Sha256::digest(data)
        .iter()
        .map(|b| format!("{b:02x}"))
        .collect()
}

/// Black/White game from its code (`IRBx` Black, `IRAx` White, `IREx` Black 2, `IRDx` White 2).
pub fn bw_game(code: &str) -> Option<&'static str> {
    match code.get(..3)? {
        "IRB" => Some("B"),
        "IRA" => Some("W"),
        "IRE" => Some("B2"),
        "IRD" => Some("W2"),
        _ => None,
    }
}

/// Gen 1/2 Virtual Console titles: unique id (title id `00040000_00XXXX00`), game, language.
const VC_TITLES: &[(u32, &str, &str)] = &[
    (0x170C, "RD", "ja"),
    (0x170D, "GN", "ja"),
    (0x170E, "BU", "ja"),
    (0x170F, "YW", "ja"),
    (0x1710, "RD", "en"),
    (0x1711, "BU", "en"),
    (0x1712, "YW", "en"),
    (0x1713, "RD", "de"),
    (0x1714, "BU", "de"),
    (0x1715, "YW", "de"),
    (0x1716, "RD", "fr"),
    (0x1717, "BU", "fr"),
    (0x1718, "YW", "fr"),
    (0x1719, "RD", "es"),
    (0x171A, "BU", "es"),
    (0x171B, "YW", "es"),
    (0x171C, "RD", "it"),
    (0x171D, "BU", "it"),
    (0x171E, "YW", "it"),
    (0x1723, "GD", "ja"),
    (0x1724, "SI", "ja"),
    (0x1725, "C", "ja"),
    (0x1726, "GD", "en"),
    (0x1727, "SI", "en"),
    (0x1728, "C", "en"),
    (0x1729, "GD", "de"),
    (0x172A, "SI", "de"),
    (0x172B, "C", "de"),
    (0x172C, "GD", "fr"),
    (0x172D, "SI", "fr"),
    (0x172E, "C", "fr"),
    (0x172F, "GD", "es"),
    (0x1730, "SI", "es"),
    (0x1731, "C", "es"),
    (0x1732, "GD", "it"),
    (0x1733, "SI", "it"),
    (0x1734, "C", "it"),
    (0x1735, "GD", "ko"),
    (0x1736, "SI", "ko"),
];

/// Gen 1/2 Virtual Console game from its Checkpoint folder, `0x01728 Pokémon Crystal`
/// (Checkpoint writes `0x%05X `, the unique id): (code `0x01728`, game, language).
pub fn vc_game(folder: &str) -> Option<(&str, &'static str, &'static str)> {
    let code = folder.get(..7)?;
    if !code.starts_with("0x") || folder.as_bytes().get(7) != Some(&b' ') {
        return None;
    }
    let id = u32::from_str_radix(&code[2..], 16).ok()?;
    VC_TITLES
        .iter()
        .find(|(u, _, _)| *u == id)
        .map(|(_, g, l)| (code, *g, *l))
}

/// Sun, Moon, Ultra Sun and Ultra Moon: unique id (title id `00040000_00XXXX00`, same in every
/// region), game, size of the save file `main`.
const GEN7_TITLES: &[(u32, &str, usize)] = &[
    (0x1648, "SN", 0x6BE00),
    (0x1649, "MN", 0x6BE00),
    (0x1B50, "US", 0x6CC00),
    (0x1B51, "UM", 0x6CC00),
];
/// The save of Sun/Moon/Ultra Sun/Ultra Moon, in its save archive.
const GEN7_SAVE: &str = "main";

/// Unique id of a Checkpoint 3DS folder, `0x01648 Pokémon Sun` (Checkpoint writes `0x%05X `).
fn unique_id(folder: &str) -> Option<(&str, u32)> {
    let code = folder.get(..7)?;
    if !code.starts_with("0x") || folder.as_bytes().get(7) != Some(&b' ') {
        return None;
    }
    Some((code, u32::from_str_radix(&code[2..], 16).ok()?))
}

/// Sun/Moon/Ultra game from its Checkpoint folder: (code `0x01648`, game, save size).
pub fn gen7_game(folder: &str) -> Option<(&str, &'static str, usize)> {
    let (code, id) = unique_id(folder)?;
    GEN7_TITLES
        .iter()
        .find(|(u, _, _)| *u == id)
        .map(|(_, g, n)| (code, *g, *n))
}

/// Can a save whose Poké Transporter game is `save_game` go into the Virtual Console game
/// `title_game`? Red, Green and Blue share one save format, so do Gold and Silver; Yellow and
/// Crystal only go into themselves. Japanese saves only go into Japanese games, and the others
/// only into the others (the layouts differ). Korean games are refused, like their saves.
pub fn vc_compatible(title_game: &str, title_lang: &str, save_game: &str, save_lang: &str) -> bool {
    let group = |g: &str| match g {
        "RD" | "GN" | "BU" => 1,
        "YW" => 2,
        "GD" | "SI" => 3,
        "C" => 4,
        _ => 0,
    };
    title_lang != "ko"
        && (title_lang == "ja") == (save_lang == "ja")
        && group(title_game) != 0
        && group(title_game) == group(save_game)
}

/// Size of a Game Boy save without what an emulator or the Virtual Console adds at the end
/// (real-time clock data, up to 0x30 bytes): 32 KB, or 64 KB for Japanese Gold/Silver/Crystal.
fn gb_main_size(len: usize) -> Option<usize> {
    let main = len & !0x3F;
    let extra = len - main;
    ([0x8000, 0x10000].contains(&main)
        && (extra == 0 || (0x0C..=0x30).contains(&extra) || extra == 0x07))
        .then_some(main)
}

fn vc_size_error(len: usize, sent: bool) -> AppError {
    AppError::keyed(
        "security",
        ErrorKey::VcSaveSize,
        &[("size", &len)],
        format!(
            "This file is {len} bytes: a Game Boy save is 32 KB (64 KB for Japanese Gold, Silver and Crystal).{}",
            if sent { " Nothing is sent." } else { "" }
        ),
    )
}

/// `host` or `host:port` (port 5000 by default, ftpd's own). IPv4 preferred.
pub fn resolve(address: &str) -> Result<SocketAddr, AppError> {
    let a = address.trim();
    if a.is_empty() {
        return Err(AppError::keyed(
            "usage",
            ErrorKey::ConsoleAddressEmpty,
            &[],
            "The 3DS address is empty.",
        ));
    }
    let with_port = if a
        .rsplit_once(':')
        .is_some_and(|(_, p)| p.parse::<u16>().is_ok())
    {
        a.to_string()
    } else {
        format!("{a}:{DEFAULT_PORT}")
    };
    let addrs: Vec<SocketAddr> = with_port
        .to_socket_addrs()
        .map_err(|_| {
            AppError::keyed(
                "network",
                ErrorKey::ConsoleAddressNotFound,
                &[("address", &a)],
                format!("Address not found: {a}. Check that ftpd is running on the 3DS and that the Mac is on the same Wi-Fi."),
            )
        })?
        .collect();
    addrs
        .iter()
        .find(|s| s.is_ipv4())
        .or(addrs.first())
        .copied()
        .ok_or_else(|| {
            AppError::keyed(
                "network",
                ErrorKey::ConsoleAddressUnresolved,
                &[("address", &a)],
                format!("Address not found: {a}"),
            )
        })
}

fn connect(address: &str) -> Result<FtpStream, AppError> {
    let addr = resolve(address)?;
    let mut ftp = FtpStream::connect_timeout(addr, Duration::from_secs(5)).map_err(|e| {
        AppError::keyed(
            "network",
            ErrorKey::ConsoleNoAnswer,
            &[("address", &addr), ("detail", &e)],
            format!("No answer from the 3DS ({addr}): start ftpd and check the Wi-Fi. ({e})"),
        )
    })?;
    ftp.get_ref()
        .set_read_timeout(Some(Duration::from_secs(20)))
        .ok();
    ftp.login("anonymous", "anonymous").map_err(net)?;
    ftp.transfer_type(FileType::Binary).map_err(net)?;
    Ok(ftp)
}

/// Last part of a path (ftpd sometimes returns full paths).
fn base(name: &str) -> &str {
    name.trim_end_matches('/')
        .rsplit('/')
        .next()
        .unwrap_or(name)
}

/// Contents of a folder: (name, is a folder, size).
fn entries(ftp: &mut FtpStream, dir: &str) -> Result<Vec<(String, bool, usize)>, AppError> {
    let lines = ftp.list(Some(dir)).map_err(net)?;
    Ok(lines
        .iter()
        .filter_map(|l| File::from_str(l).ok())
        .map(|f| (base(f.name()).to_string(), f.is_directory(), f.size()))
        .filter(|(n, _, _)| n != "." && n != "..")
        .collect())
}

/// Black/White games and their Checkpoint backups.
pub fn list(address: &str) -> Result<Vec<ConsoleGame>, AppError> {
    let found = list_games(
        address,
        |folder| {
            let code: String = folder.chars().take(4).collect();
            bw_game(&code).map(|g| (code, g, None))
        },
        |f| f.to_lowercase().ends_with(".sav"),
    )?;
    Ok(found)
}

/// Sun/Moon/Ultra Sun/Ultra Moon games and their Checkpoint backups.
pub fn list_gen7(address: &str) -> Result<Vec<ConsoleGame>, AppError> {
    list_games(
        address,
        |folder| gen7_game(folder).map(|(code, game, _)| (code.to_string(), game, None)),
        |f| f == GEN7_SAVE,
    )
}

/// Gen 1/2 Virtual Console games and their Checkpoint backups.
pub fn list_vc(address: &str) -> Result<Vec<ConsoleGame>, AppError> {
    list_games(
        address,
        |folder| vc_game(folder).map(|(code, game, lang)| (code.to_string(), game, Some(lang))),
        |f| f.eq_ignore_ascii_case(VC_SAVE),
    )
}

/// Games of `SAVES_DIR` that `game` recognises (code, game, language), with their backups that
/// hold a file `is_save` accepts.
fn list_games(
    address: &str,
    game: impl Fn(&str) -> Option<(String, &'static str, Option<&'static str>)>,
    is_save: impl Fn(&str) -> bool,
) -> Result<Vec<ConsoleGame>, AppError> {
    let mut ftp = connect(address)?;
    let games = entries(&mut ftp, SAVES_DIR).map_err(|_| {
        AppError::keyed(
            "network",
            ErrorKey::CheckpointNotFound,
            &[("folder", &SAVES_DIR)],
            format!("Folder {SAVES_DIR} not found on the 3DS: is Checkpoint installed?"),
        )
    })?;
    let mut out = Vec::new();
    for (folder, is_dir, _) in games {
        let Some((code, game, language)) = game(&folder).filter(|_| is_dir) else {
            continue;
        };
        let mut backups = Vec::new();
        for (name, is_dir, _) in entries(&mut ftp, &format!("{SAVES_DIR}/{folder}"))? {
            if !is_dir {
                continue;
            }
            let files = entries(&mut ftp, &format!("{SAVES_DIR}/{folder}/{name}"))?;
            if let Some((file, _, size)) = files.into_iter().find(|(f, d, _)| !d && is_save(f)) {
                backups.push(ConsoleBackup {
                    name,
                    file,
                    size: size as u32,
                });
            }
        }
        backups.sort_by(|a, b| b.name.cmp(&a.name));
        out.push(ConsoleGame {
            folder,
            code,
            game: game.to_string(),
            language: language.map(str::to_string),
            backups,
        });
    }
    ftp.quit().ok();
    Ok(out)
}

fn remote(folder: &str, backup: &str, file: &str) -> String {
    format!("{SAVES_DIR}/{folder}/{backup}/{file}")
}

fn check_name(s: &str) -> Result<(), AppError> {
    if s.is_empty() || s.contains('/') || s.contains("..") {
        return Err(AppError::keyed(
            "security",
            ErrorKey::NameRefused,
            &[("name", &s)],
            format!("Name refused: {s}"),
        ));
    }
    Ok(())
}

/// Downloads a backup to `dest_dir` (new timestamped file, nothing overwritten).
pub fn download(
    origin: &ConsoleOrigin,
    dest_dir: &Path,
    stamp: &str,
) -> Result<ConsoleDownload, AppError> {
    for s in [&origin.folder, &origin.backup, &origin.file] {
        check_name(s)?;
    }
    let mut ftp = connect(&origin.address)?;
    let data = ftp
        .retr_as_buffer(&remote(&origin.folder, &origin.backup, &origin.file))
        .map_err(net)?
        .into_inner();
    ftp.quit().ok();
    if data.len() != SAVE_SIZE {
        return Err(AppError::keyed(
            "error",
            ErrorKey::DownloadedSaveSize,
            &[("size", &data.len())],
            format!(
                "This save is {} bytes: a Black/White save is 512 KB.",
                data.len()
            ),
        ));
    }
    std::fs::create_dir_all(dest_dir).map_err(|e| AppError::new("io", e.to_string()))?;
    let code: String = origin.folder.chars().take(4).collect();
    let dest = dest_dir.join(format!("{stamp} {code} {}.sav", origin.backup));
    if dest.exists() {
        return Err(already_exists(&dest));
    }
    std::fs::write(&dest, &data).map_err(|e| AppError::new("io", e.to_string()))?;
    Ok(ConsoleDownload {
        path: dest.to_string_lossy().into_owned(),
        sha256: sha256(&data),
        origin: origin.clone(),
    })
}

/// Creates a folder. Some versions of ftpd answer "250 OK" instead of the standard 257:
/// the folder is created all right, it is not an error.
fn create_dir(ftp: &mut FtpStream, dir: &str) -> Result<(), AppError> {
    match ftp.mkdir(dir) {
        Err(FtpError::UnexpectedResponse(r)) if r.status == Status::RequestedFileActionOk => Ok(()),
        other => other.map_err(net),
    }
}

/// Puts `local` in a new Checkpoint backup folder, then reads it back and compares.
pub fn upload(
    origin: &ConsoleOrigin,
    local: &Path,
    stamp: &str,
) -> Result<ConsoleUpload, AppError> {
    check_name(&origin.folder)?;
    check_name(&origin.file)?;
    let data = std::fs::read(local).map_err(|e| AppError::new("io", e.to_string()))?;
    if data.len() != SAVE_SIZE {
        return Err(AppError::keyed(
            "security",
            ErrorKey::UploadedSaveSize,
            &[("size", &data.len())],
            format!(
                "This file is {} bytes: a Black/White save is 512 KB. Nothing is sent.",
                data.len()
            ),
        ));
    }
    let mut ftp = connect(&origin.address)?;
    let game_dir = format!("{SAVES_DIR}/{}", origin.folder);
    let backup = format!("pokehop-{stamp}");
    let existing = entries(&mut ftp, &game_dir)?;
    if existing.iter().any(|(n, _, _)| *n == backup) {
        return Err(AppError::keyed(
            "security",
            ErrorKey::ConsoleFolderExists,
            &[("backup", &backup)],
            format!("The folder {backup} already exists on the 3DS: nothing is overwritten."),
        ));
    }
    let dir = format!("{game_dir}/{backup}");
    create_dir(&mut ftp, &dir)?;
    let path = format!("{dir}/{}", origin.file);
    ftp.put_file(&path, &mut Cursor::new(&data)).map_err(net)?;
    // Read back: the file on the SD card must be identical, byte for byte.
    let back = ftp.retr_as_buffer(&path).map_err(net)?.into_inner();
    ftp.quit().ok();
    let (sent, read) = (sha256(&data), sha256(&back));
    if sent != read {
        return Err(AppError::keyed(
            "security",
            ErrorKey::ReadBackMismatch,
            &[("read", &read), ("sent", &sent), ("backup", &backup)],
            format!(
                "The save read back from the 3DS differs from the one sent ({read} instead of {sent}). Don't use the backup {backup} in Checkpoint."
            ),
        ));
    }
    Ok(ConsoleUpload {
        backup,
        remote_path: path,
        sha256: sent,
    })
}

/// Downloads `path` twice: both reads must be identical (golden rule, also over Wi-Fi).
fn retr_twice(ftp: &mut FtpStream, path: &str) -> Result<Vec<u8>, AppError> {
    let a = ftp.retr_as_buffer(path).map_err(net)?.into_inner();
    let b = ftp.retr_as_buffer(path).map_err(net)?.into_inner();
    if a != b {
        return Err(AppError::keyed(
            "security",
            ErrorKey::ReadsDiffer,
            &[("path", &path)],
            format!("Two reads of {path} differ: check the Wi-Fi and try again."),
        ));
    }
    Ok(a)
}

/// Downloads the `sav.dat` of a Virtual Console backup to `dest_dir` (read twice, new timestamped
/// file, nothing overwritten).
pub fn download_vc(
    origin: &ConsoleOrigin,
    dest_dir: &Path,
    stamp: &str,
) -> Result<ConsoleDownload, AppError> {
    for s in [&origin.folder, &origin.backup, &origin.file] {
        check_name(s)?;
    }
    let (code, _, _) = vc_game(&origin.folder).ok_or_else(|| not_vc(&origin.folder))?;
    let mut ftp = connect(&origin.address)?;
    let data = retr_twice(
        &mut ftp,
        &remote(&origin.folder, &origin.backup, &origin.file),
    )?;
    ftp.quit().ok();
    gb_main_size(data.len()).ok_or_else(|| vc_size_error(data.len(), false))?;
    std::fs::create_dir_all(dest_dir).map_err(|e| AppError::new("io", e.to_string()))?;
    let dest = dest_dir.join(format!("{stamp} {code} {}.sav", origin.backup));
    if dest.exists() {
        return Err(already_exists(&dest));
    }
    std::fs::write(&dest, &data).map_err(|e| AppError::new("io", e.to_string()))?;
    Ok(ConsoleDownload {
        path: dest.to_string_lossy().into_owned(),
        sha256: sha256(&data),
        origin: origin.clone(),
    })
}

fn not_gen7(folder: &str) -> AppError {
    AppError::keyed(
        "security",
        ErrorKey::NotGen7Game,
        &[("folder", &folder)],
        format!("{folder} is not Sun, Moon, Ultra Sun or Ultra Moon."),
    )
}

fn gen7_size_error(len: usize) -> AppError {
    AppError::keyed(
        "security",
        ErrorKey::Gen7SaveSize,
        &[("size", &len)],
        format!("This file is {len} bytes: it is not the save of this game. Nothing is done."),
    )
}

/// Downloads the `main` of a Sun/Moon/Ultra backup to `dest_dir` (read twice, new timestamped
/// file, nothing overwritten).
pub fn download_gen7(
    origin: &ConsoleOrigin,
    dest_dir: &Path,
    stamp: &str,
) -> Result<ConsoleDownload, AppError> {
    for s in [&origin.folder, &origin.backup, &origin.file] {
        check_name(s)?;
    }
    let (code, game, size) = gen7_game(&origin.folder).ok_or_else(|| not_gen7(&origin.folder))?;
    let mut ftp = connect(&origin.address)?;
    let data = retr_twice(
        &mut ftp,
        &remote(&origin.folder, &origin.backup, &origin.file),
    )?;
    ftp.quit().ok();
    if data.len() != size {
        return Err(gen7_size_error(data.len()));
    }
    std::fs::create_dir_all(dest_dir).map_err(|e| AppError::new("io", e.to_string()))?;
    let dest = dest_dir.join(format!("{stamp} {code} {game} {}.sav", origin.backup));
    if dest.exists() {
        return Err(already_exists(&dest));
    }
    std::fs::write(&dest, &data).map_err(|e| AppError::new("io", e.to_string()))?;
    Ok(ConsoleDownload {
        path: dest.to_string_lossy().into_owned(),
        sha256: sha256(&data),
        origin: origin.clone(),
    })
}

/// Puts a Sun/Moon/Ultra save written by PokeHop into its game on the 3DS: a copy of the backup
/// `origin.backup` in a new Checkpoint folder, its `main` replaced by `local`, then read back.
/// `save_game` is the game of `local` (`SN`, `MN`, `US`, `UM`): it must be the game of the folder.
pub fn upload_gen7(
    origin: &ConsoleOrigin,
    local: &Path,
    save_game: &str,
    stamp: &str,
) -> Result<ConsoleUpload, AppError> {
    for s in [&origin.folder, &origin.backup, &origin.file] {
        check_name(s)?;
    }
    let (_, title_game, size) =
        gen7_game(&origin.folder).ok_or_else(|| not_gen7(&origin.folder))?;
    if title_game != save_game || origin.file != GEN7_SAVE {
        return Err(AppError::keyed(
            "security",
            ErrorKey::Gen7GameMismatch,
            &[("game", &title_game), ("save", &save_game)],
            format!(
                "This save ({save_game}) does not go into this game ({title_game}). Nothing is sent."
            ),
        ));
    }
    let data = std::fs::read(local).map_err(|e| AppError::new("io", e.to_string()))?;
    if data.len() != size {
        return Err(gen7_size_error(data.len()));
    }
    clone_backup(origin, stamp, |remote| {
        if remote.len() != size {
            return Err(gen7_size_error(remote.len()));
        }
        Ok(data.clone())
    })
}

fn not_vc(folder: &str) -> AppError {
    AppError::keyed(
        "security",
        ErrorKey::NotVcGame,
        &[("folder", &folder)],
        format!("{folder} is not a Gen 1/2 Virtual Console game."),
    )
}

/// The `sav.dat` to send: the save's own data, then the end of the backup's `sav.dat` (what the
/// Virtual Console keeps after the save, if anything), so the file keeps the size the game knows.
fn vc_merge(local: &[u8], remote: &[u8]) -> Result<Vec<u8>, AppError> {
    let main = gb_main_size(local.len()).ok_or_else(|| vc_size_error(local.len(), true))?;
    let remote_main =
        gb_main_size(remote.len()).ok_or_else(|| vc_size_error(remote.len(), true))?;
    if main != remote_main {
        return Err(vc_size_error(local.len(), true));
    }
    let mut out = local[..main].to_vec();
    out.extend_from_slice(&remote[main..]);
    Ok(out)
}

/// Puts a Gen 1/2 save into a Virtual Console game: copies the backup `origin.backup` of that game
/// to a **new** Checkpoint backup folder (`pokehop-YYYYMMDD-HHMMSS`), its `sav.dat` replaced by
/// `local`, then reads every file back and compares. Nothing is overwritten or deleted on the 3DS.
/// `save_game` and `save_lang` are the game and language Poké Transporter would see for `local`.
pub fn upload_vc(
    origin: &ConsoleOrigin,
    local: &Path,
    save_game: &str,
    save_lang: &str,
    stamp: &str,
) -> Result<ConsoleUpload, AppError> {
    for s in [&origin.folder, &origin.backup, &origin.file] {
        check_name(s)?;
    }
    let (_, title_game, title_lang) =
        vc_game(&origin.folder).ok_or_else(|| not_vc(&origin.folder))?;
    if !vc_compatible(title_game, title_lang, save_game, save_lang) {
        return Err(AppError::keyed(
            "security",
            ErrorKey::VcGameMismatch,
            &[("game", &title_game), ("save", &save_game)],
            format!(
                "This save ({save_game}) does not go into this game ({title_game}). Nothing is sent."
            ),
        ));
    }
    let data = std::fs::read(local).map_err(|e| AppError::new("io", e.to_string()))?;
    gb_main_size(data.len()).ok_or_else(|| vc_size_error(data.len(), true))?;

    clone_backup(origin, stamp, |remote| vc_merge(&data, remote))
}

/// Copies the Checkpoint backup `origin.backup` to a **new** folder (`pokehop-YYYYMMDD-HHMMSS`),
/// its save file `origin.file` replaced by `save(old save)`, then reads every file back and
/// compares. Every file of the backup is read twice first. Nothing is overwritten or deleted.
fn clone_backup(
    origin: &ConsoleOrigin,
    stamp: &str,
    save: impl Fn(&[u8]) -> Result<Vec<u8>, AppError>,
) -> Result<ConsoleUpload, AppError> {
    let mut ftp = connect(&origin.address)?;
    let game_dir = format!("{SAVES_DIR}/{}", origin.folder);
    let src_dir = format!("{game_dir}/{}", origin.backup);
    // The backup to copy: plain files only, the save among them.
    let files = entries(&mut ftp, &src_dir)?;
    if files.iter().any(|(_, d, _)| *d) || !files.iter().any(|(f, _, _)| *f == origin.file) {
        return Err(AppError::keyed(
            "security",
            ErrorKey::VcBackupUnexpected,
            &[("backup", &origin.backup)],
            format!(
                "The backup {} is not a plain save backup. Nothing is sent.",
                origin.backup
            ),
        ));
    }
    let mut out: Vec<(String, Vec<u8>)> = Vec::new();
    for (name, _, _) in &files {
        check_name(name)?;
        let bytes = retr_twice(&mut ftp, &format!("{src_dir}/{name}"))?;
        let bytes = if *name == origin.file {
            save(&bytes)?
        } else {
            bytes
        };
        out.push((name.clone(), bytes));
    }

    let backup = format!("pokehop-{stamp}");
    let existing = entries(&mut ftp, &game_dir)?;
    if existing.iter().any(|(n, _, _)| *n == backup) {
        return Err(AppError::keyed(
            "security",
            ErrorKey::ConsoleFolderExists,
            &[("backup", &backup)],
            format!("The folder {backup} already exists on the 3DS: nothing is overwritten."),
        ));
    }
    let dir = format!("{game_dir}/{backup}");
    create_dir(&mut ftp, &dir)?;
    for (name, bytes) in &out {
        ftp.put_file(format!("{dir}/{name}"), &mut Cursor::new(bytes))
            .map_err(net)?;
    }
    // Read back: every file on the SD card must be identical, byte for byte.
    for (name, bytes) in &out {
        let back = ftp
            .retr_as_buffer(&format!("{dir}/{name}"))
            .map_err(net)?
            .into_inner();
        let (sent, read) = (sha256(bytes), sha256(&back));
        if sent != read {
            ftp.quit().ok();
            return Err(AppError::keyed(
                "security",
                ErrorKey::ReadBackMismatch,
                &[("read", &read), ("sent", &sent), ("backup", &backup)],
                format!(
                    "The save read back from the 3DS differs from the one sent ({read} instead of {sent}). Don't use the backup {backup} in Checkpoint."
                ),
            ));
        }
    }
    ftp.quit().ok();
    let save = out
        .iter()
        .find(|(n, _)| *n == origin.file)
        .map(|(_, b)| sha256(b))
        .unwrap_or_default();
    Ok(ConsoleUpload {
        remote_path: format!("{dir}/{}", origin.file),
        backup,
        sha256: save,
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn black_white_codes() {
        assert_eq!(bw_game("IRBF"), Some("B"));
        assert_eq!(bw_game("IRAO"), Some("W"));
        assert_eq!(bw_game("IREF"), Some("B2"));
        assert_eq!(bw_game("IRDJ"), Some("W2"));
        assert_eq!(bw_game("IPKF"), None);
        assert_eq!(bw_game("IR"), None);
    }

    #[test]
    fn virtual_console_folders() {
        assert_eq!(
            vc_game("0x01728 Pokémon Crystal"),
            Some(("0x01728", "C", "en"))
        );
        assert_eq!(
            vc_game("0x0170C ポケットモンスター 赤"),
            Some(("0x0170C", "RD", "ja"))
        );
        assert_eq!(
            vc_game("0x01718 Pokémon Jaune"),
            Some(("0x01718", "YW", "fr"))
        );
        assert_eq!(vc_game("0x00055 Pokémon Sun"), None);
        assert_eq!(vc_game("IRBF POKEMON B"), None);
        assert_eq!(vc_game("0x01728"), None);
    }

    #[test]
    fn virtual_console_compatibility() {
        assert!(vc_compatible("BU", "en", "RD", "en"));
        assert!(vc_compatible("SI", "fr", "GD", "fr"));
        assert!(vc_compatible("C", "de", "C", "en"));
        assert!(!vc_compatible("RD", "en", "YW", "en"));
        assert!(!vc_compatible("C", "en", "GD", "en"));
        assert!(!vc_compatible("RD", "ja", "RD", "en"));
        assert!(!vc_compatible("RD", "en", "RD", "ja"));
        assert!(!vc_compatible("GD", "ko", "GD", "en"));
    }

    #[test]
    fn virtual_console_sizes() {
        assert_eq!(gb_main_size(0x8000), Some(0x8000));
        assert_eq!(gb_main_size(0x8010), Some(0x8000));
        assert_eq!(gb_main_size(0x10000), Some(0x10000));
        assert_eq!(gb_main_size(0x80000), None);
        assert_eq!(gb_main_size(0x8001), None);
        // The save's data, the end of the 3DS file.
        let local = vec![1u8; 0x8000];
        let mut remote = vec![2u8; 0x8010];
        remote[0x8000..].fill(9);
        let merged = vc_merge(&local, &remote).unwrap();
        assert_eq!(merged.len(), 0x8010);
        assert!(merged[..0x8000].iter().all(|&b| b == 1));
        assert!(merged[0x8000..].iter().all(|&b| b == 9));
        assert!(vc_merge(&vec![0u8; 0x10000], &remote).is_err());
    }

    #[test]
    fn dangerous_names_refused() {
        assert!(check_name("../x").is_err());
        assert!(check_name("a/b").is_err());
        assert!(check_name("").is_err());
        assert!(check_name("BW-20120521-102441").is_ok());
    }

    #[test]
    fn ftpd_paths() {
        assert_eq!(
            base("/3ds/Checkpoint/saves/IRBF POKEMON B/"),
            "IRBF POKEMON B"
        );
        assert_eq!(base("POKEMON B.sav"), "POKEMON B.sav");
    }

    #[test]
    fn address_with_or_without_port() {
        assert_eq!(resolve("127.0.0.1").unwrap().port(), DEFAULT_PORT);
        assert_eq!(resolve("127.0.0.1:2121").unwrap().port(), 2121);
        assert!(resolve("").is_err());
    }

    /// Fake 3DS: answers like ftpd, with "250 OK" when a folder is created.
    fn fake_ftpd() -> SocketAddr {
        fake_ftpd_with(Vec::new())
    }

    /// Fake 3DS holding `initial` files (full paths); LIST shows the files and folders of a folder.
    fn fake_ftpd_with(initial: Vec<(String, Vec<u8>)>) -> SocketAddr {
        use std::collections::HashMap;
        use std::io::{BufRead, BufReader, Read, Write};
        use std::net::TcpListener;

        let server = TcpListener::bind("127.0.0.1:0").unwrap();
        let addr = server.local_addr().unwrap();
        std::thread::spawn(move || {
            let (mut ctl, _) = server.accept().unwrap();
            let mut lines = BufReader::new(ctl.try_clone().unwrap()).lines();
            let mut files: HashMap<String, Vec<u8>> = initial.into_iter().collect();
            let mut dirs: Vec<String> = Vec::new();
            let mut data: Option<TcpListener> = None;
            ctl.write_all(b"220 Hello!\r\n").unwrap();
            while let Some(Ok(line)) = lines.next() {
                let (cmd, arg) = line.split_once(' ').unwrap_or((&line, ""));
                let reply = match cmd {
                    "USER" | "PASS" => "230 OK".to_string(),
                    "TYPE" => "200 OK".to_string(),
                    "PASV" => {
                        let l = TcpListener::bind("127.0.0.1:0").unwrap();
                        let p = l.local_addr().unwrap().port();
                        data = Some(l);
                        format!(
                            "227 Entering Passive Mode (127,0,0,1,{},{})",
                            p >> 8,
                            p & 255
                        )
                    }
                    "MKD" => {
                        dirs.push(arg.to_string());
                        "250 OK".to_string()
                    }
                    "LIST" | "STOR" | "RETR" => {
                        let (mut d, _) = data.take().unwrap().accept().unwrap();
                        ctl.write_all(b"150 Ready\r\n").unwrap();
                        if cmd == "STOR" {
                            let parent = arg.rsplit_once('/').unwrap().0;
                            assert!(dirs.iter().any(|x| x == parent), "folder not created");
                            let mut buf = Vec::new();
                            d.read_to_end(&mut buf).unwrap();
                            files.insert(arg.to_string(), buf);
                        } else if cmd == "RETR" {
                            d.write_all(&files[arg]).unwrap();
                        } else {
                            let dir = arg.trim_end_matches('/');
                            let mut seen: Vec<String> = Vec::new();
                            let paths = files.keys().cloned().chain(dirs.iter().cloned());
                            for path in paths.collect::<Vec<_>>() {
                                let Some(rest) = path.strip_prefix(&format!("{dir}/")) else {
                                    continue;
                                };
                                let (name, is_dir) = match rest.split_once('/') {
                                    Some((n, _)) => (n.to_string(), true),
                                    None => (rest.to_string(), dirs.contains(&path)),
                                };
                                if seen.contains(&name) {
                                    continue;
                                }
                                seen.push(name.clone());
                                let size = files.get(&path).map_or(0, Vec::len);
                                let kind = if is_dir { 'd' } else { '-' };
                                let line = format!(
                                    "{kind}rw-r--r-- 1 3ds 3ds {size} Jan 01 00:00 {name}\r\n"
                                );
                                d.write_all(line.as_bytes()).unwrap();
                            }
                        }
                        "226 OK".to_string()
                    }
                    "QUIT" => "221 Bye".to_string(),
                    _ => "502 Not implemented".to_string(),
                };
                ctl.write_all(format!("{reply}\r\n").as_bytes()).unwrap();
            }
        });
        addr
    }

    #[test]
    fn upload_accepts_ftpd_250() {
        let local = std::env::temp_dir().join(format!("gen3-ftpd-{}.sav", std::process::id()));
        let data: Vec<u8> = (0..SAVE_SIZE).map(|i| (i % 251) as u8).collect();
        std::fs::write(&local, &data).unwrap();
        let origin = ConsoleOrigin {
            address: fake_ftpd().to_string(),
            folder: "IRAF POKEMON W".into(),
            backup: "before".into(),
            file: "POKEMON W.sav".into(),
        };
        let up = upload(&origin, &local, "20261210-150000");
        std::fs::remove_file(&local).ok();
        let up = up.unwrap();
        assert_eq!(up.backup, "pokehop-20261210-150000");
        assert_eq!(up.sha256, sha256(&data));
    }

    #[test]
    fn sun_moon_folders() {
        assert_eq!(
            gen7_game("0x01648 Pokémon Sun"),
            Some(("0x01648", "SN", 0x6BE00))
        );
        assert_eq!(
            gen7_game("0x01B51 Pokémon Ultra Moon"),
            Some(("0x01B51", "UM", 0x6CC00))
        );
        assert_eq!(gen7_game("0x01728 Pokémon Crystal"), None);
        assert_eq!(gen7_game("IRAF POKEMON W"), None);
    }

    #[test]
    fn gen7_upload_clones_the_backup_with_the_new_main() {
        let folder = "0x01B50 Pokémon Ultra Sun";
        let dir = format!("{SAVES_DIR}/{folder}/20261201-100000");
        let old: Vec<u8> = vec![7; 0x6CC00];
        let new: Vec<u8> = (0..0x6CC00).map(|i| (i % 253) as u8).collect();
        let local = std::env::temp_dir().join(format!("pokehop-us-{}.sav", std::process::id()));
        std::fs::write(&local, &new).unwrap();
        let origin = |addr: SocketAddr| ConsoleOrigin {
            address: addr.to_string(),
            folder: folder.into(),
            backup: "20261201-100000".into(),
            file: "main".into(),
        };

        // Wrong game: nothing is sent (no connection even needed).
        let err = upload_gen7(&origin(fake_ftpd()), &local, "SN", "20261211-120000").unwrap_err();
        assert_eq!(err.key, Some(ErrorKey::Gen7GameMismatch));

        let addr = fake_ftpd_with(vec![(format!("{dir}/main"), old)]);
        let up = upload_gen7(&origin(addr), &local, "US", "20261211-120000");
        std::fs::remove_file(&local).ok();
        let up = up.unwrap();
        assert_eq!(up.backup, "pokehop-20261211-120000");
        assert_eq!(up.sha256, sha256(&new));
        assert!(
            up.remote_path
                .ends_with(&format!("{folder}/pokehop-20261211-120000/main"))
        );
    }

    #[test]
    fn vc_upload_still_clones_every_file() {
        let (id, _, _) = VC_TITLES
            .iter()
            .find(|(_, g, l)| *g == "C" && *l == "en")
            .unwrap();
        let folder = format!("0x{id:05X} Pokémon Crystal");
        let dir = format!("{SAVES_DIR}/{folder}/before");
        let new: Vec<u8> = (0..0x8000).map(|i| (i % 249) as u8).collect();
        let local = std::env::temp_dir().join(format!("pokehop-c-{}.sav", std::process::id()));
        std::fs::write(&local, &new).unwrap();
        let addr = fake_ftpd_with(vec![
            (format!("{dir}/sav.dat"), vec![1; 0x8010]),
            (format!("{dir}/other.bin"), vec![2; 16]),
        ]);
        let origin = ConsoleOrigin {
            address: addr.to_string(),
            folder,
            backup: "before".into(),
            file: "sav.dat".into(),
        };
        let up = upload_vc(&origin, &local, "C", "en", "20261211-130000");
        std::fs::remove_file(&local).ok();
        let mut expected = new.clone();
        expected.extend_from_slice(&[1; 0x10]);
        assert_eq!(up.unwrap().sha256, sha256(&expected));
    }

    /// Real test, read-only: `GEN3_3DS=192.168.1.12 cargo test console -- --ignored`.
    #[test]
    #[ignore]
    fn list_real_3ds() {
        let addr = std::env::var("GEN3_3DS").expect("GEN3_3DS");
        for g in list(&addr).unwrap() {
            println!("{} ({}): {:?}", g.folder, g.game, g.backups);
        }
    }
}

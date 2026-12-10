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

/// A Black/White game found in the Checkpoint backups.
#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub struct ConsoleGame {
    /// Checkpoint folder of the game, for example `IRBF POKEMON B`.
    pub folder: String,
    /// Game code (`IRBF`) and game (`B`, `W`, `B2`, `W2`).
    pub code: String,
    pub game: String,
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
        let code: String = folder.chars().take(4).collect();
        let Some(game) = bw_game(&code).filter(|_| is_dir) else {
            continue;
        };
        let mut backups = Vec::new();
        for (name, is_dir, _) in entries(&mut ftp, &format!("{SAVES_DIR}/{folder}"))? {
            if !is_dir {
                continue;
            }
            let files = entries(&mut ftp, &format!("{SAVES_DIR}/{folder}/{name}"))?;
            if let Some((file, _, size)) = files
                .into_iter()
                .find(|(f, d, _)| !d && f.to_lowercase().ends_with(".sav"))
            {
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
        use std::collections::HashMap;
        use std::io::{BufRead, BufReader, Read, Write};
        use std::net::TcpListener;

        let server = TcpListener::bind("127.0.0.1:0").unwrap();
        let addr = server.local_addr().unwrap();
        std::thread::spawn(move || {
            let (mut ctl, _) = server.accept().unwrap();
            let mut lines = BufReader::new(ctl.try_clone().unwrap()).lines();
            let mut files: HashMap<String, Vec<u8>> = HashMap::new();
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

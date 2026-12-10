//! Saves Noir/Blanc sur la 3DS, via ftpd (FTP) et les sauvegardes de Checkpoint.
//!
//! - Lecture : liste les sauvegardes Checkpoint des jeux Noir/Blanc et Noir 2/Blanc 2, et en
//!   télécharge une dans `~/Documents/gen3-to-bw/3ds/`.
//! - Dépôt : la save modifiée part dans un **nouveau** dossier de sauvegarde Checkpoint
//!   (`gen3-to-bw-AAAAMMJJ-HHMMSS`). Rien n'est jamais écrasé ni supprimé sur la 3DS. Le fichier
//!   déposé est relu et comparé (SHA-256). Il ne reste qu'à faire « Restore » dans Checkpoint.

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

use crate::model::AppError;

/// Dossier des sauvegardes de Checkpoint sur la carte SD.
const SAVES_DIR: &str = "/3ds/Checkpoint/saves";
/// Taille d'une save Noir/Blanc ou Noir 2/Blanc 2.
const SAVE_SIZE: usize = 0x80000;
pub const DEFAULT_PORT: u16 = 5000;

/// Une sauvegarde Checkpoint (un dossier contenant le `.sav`).
#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub struct ConsoleBackup {
    /// Nom du dossier de sauvegarde (souvent une date).
    pub name: String,
    /// Nom du fichier `.sav` dedans.
    pub file: String,
    pub size: u32,
}

/// Un jeu Noir/Blanc vu dans les sauvegardes Checkpoint.
#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub struct ConsoleGame {
    /// Dossier Checkpoint du jeu, par exemple `IRBF POKEMON B`.
    pub folder: String,
    /// Code de jeu (`IRBF`) et jeu (`B`, `W`, `B2`, `W2`).
    pub code: String,
    pub game: String,
    /// Sauvegardes, la plus récente en premier.
    pub backups: Vec<ConsoleBackup>,
}

/// D'où vient une save téléchargée : pour y renvoyer la save modifiée.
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
    /// Nom du nouveau dossier de sauvegarde, à choisir dans Checkpoint.
    pub backup: String,
    pub remote_path: String,
    pub sha256: String,
}

fn net(e: impl std::fmt::Display) -> AppError {
    AppError::new("reseau", format!("3DS : {e}"))
}

pub fn sha256(data: &[u8]) -> String {
    Sha256::digest(data)
        .iter()
        .map(|b| format!("{b:02x}"))
        .collect()
}

/// Jeu Noir/Blanc d'après le code (`IRBx` Noir, `IRAx` Blanc, `IREx` Noir 2, `IRDx` Blanc 2).
pub fn bw_game(code: &str) -> Option<&'static str> {
    match code.get(..3)? {
        "IRB" => Some("B"),
        "IRA" => Some("W"),
        "IRE" => Some("B2"),
        "IRD" => Some("W2"),
        _ => None,
    }
}

/// `hôte` ou `hôte:port` (port 5000 par défaut, celui de ftpd). IPv4 de préférence.
pub fn resolve(address: &str) -> Result<SocketAddr, AppError> {
    let a = address.trim();
    if a.is_empty() {
        return Err(AppError::new("usage", "Adresse de la 3DS vide."));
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
        .map_err(|_| AppError::new("reseau", format!("Adresse introuvable : {a}. Vérifie que ftpd tourne sur la 3DS et que le Mac est sur le même Wi-Fi.")))?
        .collect();
    addrs
        .iter()
        .find(|s| s.is_ipv4())
        .or(addrs.first())
        .copied()
        .ok_or_else(|| AppError::new("reseau", format!("Adresse introuvable : {a}")))
}

fn connect(address: &str) -> Result<FtpStream, AppError> {
    let addr = resolve(address)?;
    let mut ftp = FtpStream::connect_timeout(addr, Duration::from_secs(5)).map_err(|e| {
        AppError::new(
            "reseau",
            format!("Pas de réponse de la 3DS ({addr}) : lance ftpd et vérifie le Wi-Fi. ({e})"),
        )
    })?;
    ftp.get_ref()
        .set_read_timeout(Some(Duration::from_secs(20)))
        .ok();
    ftp.login("anonymous", "anonymous").map_err(net)?;
    ftp.transfer_type(FileType::Binary).map_err(net)?;
    Ok(ftp)
}

/// Dernier élément d'un chemin (ftpd renvoie parfois des chemins complets).
fn base(name: &str) -> &str {
    name.trim_end_matches('/')
        .rsplit('/')
        .next()
        .unwrap_or(name)
}

/// Contenu d'un dossier : (nom, dossier ?, taille).
fn entries(ftp: &mut FtpStream, dir: &str) -> Result<Vec<(String, bool, usize)>, AppError> {
    let lines = ftp.list(Some(dir)).map_err(net)?;
    Ok(lines
        .iter()
        .filter_map(|l| File::from_str(l).ok())
        .map(|f| (base(f.name()).to_string(), f.is_directory(), f.size()))
        .filter(|(n, _, _)| n != "." && n != "..")
        .collect())
}

/// Jeux Noir/Blanc et leurs sauvegardes Checkpoint.
pub fn list(address: &str) -> Result<Vec<ConsoleGame>, AppError> {
    let mut ftp = connect(address)?;
    let games = entries(&mut ftp, SAVES_DIR).map_err(|_| {
        AppError::new(
            "reseau",
            format!("Dossier {SAVES_DIR} introuvable sur la 3DS : Checkpoint est-il installé ?"),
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
        return Err(AppError::new("securite", format!("Nom refusé : {s}")));
    }
    Ok(())
}

/// Télécharge une sauvegarde dans `dest_dir` (nouveau fichier horodaté, jamais d'écrasement).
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
        return Err(AppError::new(
            "erreur",
            format!(
                "Save de {} octets : une save Noir/Blanc fait 512 Ko.",
                data.len()
            ),
        ));
    }
    std::fs::create_dir_all(dest_dir).map_err(|e| AppError::new("io", e.to_string()))?;
    let code: String = origin.folder.chars().take(4).collect();
    let dest = dest_dir.join(format!("{stamp} {code} {}.sav", origin.backup));
    if dest.exists() {
        return Err(AppError::new(
            "io",
            format!("{} existe déjà.", dest.display()),
        ));
    }
    std::fs::write(&dest, &data).map_err(|e| AppError::new("io", e.to_string()))?;
    Ok(ConsoleDownload {
        path: dest.to_string_lossy().into_owned(),
        sha256: sha256(&data),
        origin: origin.clone(),
    })
}

/// Crée un dossier. Certaines versions de ftpd répondent « 250 OK » au lieu du 257 de la norme :
/// le dossier est bien créé, ce n'est pas une erreur.
fn create_dir(ftp: &mut FtpStream, dir: &str) -> Result<(), AppError> {
    match ftp.mkdir(dir) {
        Err(FtpError::UnexpectedResponse(r)) if r.status == Status::RequestedFileActionOk => Ok(()),
        other => other.map_err(net),
    }
}

/// Dépose `local` dans un nouveau dossier de sauvegarde Checkpoint, puis relit et compare.
pub fn upload(
    origin: &ConsoleOrigin,
    local: &Path,
    stamp: &str,
) -> Result<ConsoleUpload, AppError> {
    check_name(&origin.folder)?;
    check_name(&origin.file)?;
    let data = std::fs::read(local).map_err(|e| AppError::new("io", e.to_string()))?;
    if data.len() != SAVE_SIZE {
        return Err(AppError::new(
            "securite",
            format!(
                "Fichier de {} octets : une save Noir/Blanc fait 512 Ko. Rien n'est envoyé.",
                data.len()
            ),
        ));
    }
    let mut ftp = connect(&origin.address)?;
    let game_dir = format!("{SAVES_DIR}/{}", origin.folder);
    let backup = format!("gen3-to-bw-{stamp}");
    let existing = entries(&mut ftp, &game_dir)?;
    if existing.iter().any(|(n, _, _)| *n == backup) {
        return Err(AppError::new(
            "securite",
            format!("Le dossier {backup} existe déjà sur la 3DS : rien n'est écrasé."),
        ));
    }
    let dir = format!("{game_dir}/{backup}");
    create_dir(&mut ftp, &dir)?;
    let path = format!("{dir}/{}", origin.file);
    ftp.put_file(&path, &mut Cursor::new(&data)).map_err(net)?;
    // Relecture : le fichier sur la carte SD doit être identique, octet pour octet.
    let back = ftp.retr_as_buffer(&path).map_err(net)?.into_inner();
    ftp.quit().ok();
    let (sent, read) = (sha256(&data), sha256(&back));
    if sent != read {
        return Err(AppError::new(
            "securite",
            format!(
                "La save relue sur la 3DS diffère de celle envoyée ({read} au lieu de {sent}). N'utilise pas la sauvegarde {backup} dans Checkpoint."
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
    fn codes_noir_blanc() {
        assert_eq!(bw_game("IRBF"), Some("B"));
        assert_eq!(bw_game("IRAO"), Some("W"));
        assert_eq!(bw_game("IREF"), Some("B2"));
        assert_eq!(bw_game("IRDJ"), Some("W2"));
        assert_eq!(bw_game("IPKF"), None);
        assert_eq!(bw_game("IR"), None);
    }

    #[test]
    fn noms_dangereux_refuses() {
        assert!(check_name("../x").is_err());
        assert!(check_name("a/b").is_err());
        assert!(check_name("").is_err());
        assert!(check_name("BW-20120521-102441").is_ok());
    }

    #[test]
    fn chemins_ftpd() {
        assert_eq!(
            base("/3ds/Checkpoint/saves/IRBF POKEMON B/"),
            "IRBF POKEMON B"
        );
        assert_eq!(base("POKEMON B.sav"), "POKEMON B.sav");
    }

    #[test]
    fn adresse_avec_ou_sans_port() {
        assert_eq!(resolve("127.0.0.1").unwrap().port(), DEFAULT_PORT);
        assert_eq!(resolve("127.0.0.1:2121").unwrap().port(), 2121);
        assert!(resolve("").is_err());
    }

    /// Fausse 3DS : répond comme ftpd, avec « 250 OK » à la création d'un dossier.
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
                            assert!(dirs.iter().any(|x| x == parent), "dossier non créé");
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
    fn envoi_accepte_le_250_de_ftpd() {
        let local = std::env::temp_dir().join(format!("gen3-ftpd-{}.sav", std::process::id()));
        let data: Vec<u8> = (0..SAVE_SIZE).map(|i| (i % 251) as u8).collect();
        std::fs::write(&local, &data).unwrap();
        let origin = ConsoleOrigin {
            address: fake_ftpd().to_string(),
            folder: "IRAF POKEMON W".into(),
            backup: "avant".into(),
            file: "POKEMON W.sav".into(),
        };
        let up = upload(&origin, &local, "20261210-150000");
        std::fs::remove_file(&local).ok();
        let up = up.unwrap();
        assert_eq!(up.backup, "gen3-to-bw-20261210-150000");
        assert_eq!(up.sha256, sha256(&data));
    }

    /// Test réel, en lecture seule : `GEN3_3DS=192.168.1.12 cargo test console -- --ignored`.
    #[test]
    #[ignore]
    fn liste_reelle_3ds() {
        let addr = std::env::var("GEN3_3DS").expect("GEN3_3DS");
        for g in list(&addr).unwrap() {
            println!("{} ({}) : {:?}", g.folder, g.game, g.backups);
        }
    }
}

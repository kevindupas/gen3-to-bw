//! Types de la sortie JSON du CLI (voir `docs/json-schema.md`, schéma version 1).
//! Les types TypeScript sont générés par ts-rs dans `app/src/bindings/` (`cargo test`).

use std::collections::BTreeMap;

use serde::{Deserialize, Serialize};
use ts_rs::TS;

/// Version du schéma JSON attendue.
pub const SCHEMA_VERSION: u32 = 1;

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, TS)]
#[ts(export)]
pub enum Mode {
    #[serde(rename = "list")]
    List,
    #[serde(rename = "plan")]
    Plan,
    #[serde(rename = "apply")]
    Apply,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, TS)]
#[ts(export)]
pub enum MonStatus {
    #[serde(rename = "ok")]
    Ok,
    #[serde(rename = "refuse")]
    Refuse,
    #[serde(rename = "doublon")]
    Doublon,
    #[serde(rename = "inventaire")]
    Inventaire,
    #[serde(rename = "non_selectionne")]
    NonSelectionne,
}

#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub struct ReportDocument {
    pub schema_version: u32,
    pub mode: Mode,
    pub generated_at: String,
    pub gen3_saves: Vec<SaveSummary>,
    pub bw_save: Option<SaveSummary>,
    pub mons: Vec<MonResult>,
    pub summary: Option<ReportSummary>,
    pub start_box: Option<u32>,
    pub national_dex_unlocked: Option<bool>,
    pub warnings: Vec<String>,
    pub backup_dir: Option<String>,
    pub apply: Option<ApplyInfo>,
    pub bw_boxes: Option<Vec<BwBox>>,
    /// Espèces présentes dans Noir/Blanc avant transfert (boîtes et équipe).
    #[serde(default)]
    pub bw_species: Option<Vec<u32>>,
    pub report_path: Option<String>,
    /// Plan Poké Transporter (plan et apply).
    #[serde(default)]
    pub transporter_plan: Option<TransporterPlan>,
}

/// Pokémon d'un passage de Poké Transporter.
#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub struct TransporterMon {
    pub id: String,
    pub save_id: String,
    pub species: u32,
    pub species_name: String,
    pub nickname: String,
    pub is_nicknamed: bool,
    pub level: u32,
    pub is_shiny: bool,
}

/// Un passage : la boîte « Envoi N » à déplacer vers la boîte 1, puis Poké Transporter.
#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub struct TransporterPass {
    pub pass: u32,
    pub r#box: u32,
    pub box_name: String,
    pub mons: Vec<TransporterMon>,
}

/// Transporter n'envoie que la boîte 1 (30 Pokémon) : un passage par boîte de fournée.
#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub struct TransporterPlan {
    pub pass_count: u32,
    pub passes: Vec<TransporterPass>,
    /// Pokémon déjà dans la boîte 1 (Transporter les enverrait aussi).
    pub box1_occupied: u32,
    /// Boîte où le contenu de la boîte 1 est déplacé à l'écriture ; `None` : elle ne bouge pas.
    #[serde(default)]
    pub box1_moved_to: Option<u32>,
    /// Aucune boîte renommée à l'écriture.
    #[serde(default)]
    pub keep_box_names: bool,
    pub unlocked_boxes: u32,
    /// Boîtes sautées car déjà occupées.
    pub skipped_boxes: Vec<u32>,
    pub procedure: Vec<String>,
}

/// Journal local des Pokémon déjà transférés (Réglages).
#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub struct JournalInfo {
    pub path: String,
    pub count: u32,
}

#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub struct ErrorDocument {
    pub error: String,
    pub message: String,
    pub schema_version: u32,
}

#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub struct SaveSummary {
    pub id: String,
    pub path: String,
    /// `gen3` ou `gen5`
    pub kind: String,
    pub game: String,
    pub game_name: String,
    pub game_ambiguous: bool,
    pub trainer_name: String,
    pub tid: u32,
    pub sid: u32,
    pub language: String,
    pub language_detected: bool,
    pub play_time: String,
    pub pokemon_count: u32,
    pub checksums_valid: bool,
    pub sha256: Option<String>,
    pub box_count: u32,
    pub box_slot_count: u32,
    pub box_names: Vec<String>,
    /// 0 = garçon, 1 = fille.
    #[serde(default)]
    pub trainer_gender: u32,
    #[serde(default)]
    pub money: u32,
    /// Badges obtenus (sur 8).
    #[serde(default)]
    pub badges: u32,
    #[serde(default)]
    pub dex_seen: u32,
    #[serde(default)]
    pub dex_caught: u32,
    /// Taille du Pokédex National du jeu (386 en 3G, 649 en 5G).
    #[serde(default)]
    pub dex_max: u32,
    #[serde(default)]
    pub national_dex: Option<bool>,
    pub warnings: Vec<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub struct SlotRef {
    pub save_id: String,
    /// `equipe` ou `boite`
    pub location: String,
    pub r#box: Option<u32>,
    pub slot: u32,
    pub id: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub struct MoveInfo {
    pub id: u32,
    pub name: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub struct MonInfo {
    pub species: u32,
    pub species_name: String,
    pub nickname: String,
    pub is_nicknamed: bool,
    pub is_egg: bool,
    pub level: u32,
    pub nature: String,
    pub is_shiny: bool,
    pub held_item_id: u32,
    pub held_item: Option<String>,
    pub moves: Vec<MoveInfo>,
    pub ot_name: String,
    pub tid: u32,
    pub sid: u32,
    pub pid: u32,
    pub origin_game: String,
    pub language: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub struct Reason {
    pub code: String,
    pub message: String,
    pub details: Option<Vec<String>>,
}

#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub struct ItemChange {
    pub from_id: Option<u32>,
    pub from: Option<String>,
    pub to_id: Option<u32>,
    pub to: Option<String>,
    pub kept: bool,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub struct TargetSlot {
    pub r#box: u32,
    pub slot: u32,
}

#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub struct MonResult {
    pub id: String,
    pub source: SlotRef,
    pub info: MonInfo,
    pub status: MonStatus,
    pub reasons: Vec<Reason>,
    pub hm_moves: Vec<String>,
    pub item: Option<ItemChange>,
    pub duplicate_of: Option<String>,
    pub target: Option<TargetSlot>,
    /// Corrections possibles (CS, Lettre) ; `None` si rien n'est corrigeable.
    #[serde(default)]
    pub fixable: Option<FixOptions>,
    /// Corrections appliquées à la copie transférée.
    #[serde(default)]
    pub fixes_applied: Vec<String>,
}

/// Ce qu'on peut corriger sur un Pokémon refusé.
#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub struct FixOptions {
    /// CS à faire oublier (toutes).
    pub hms: Vec<MoveInfo>,
    /// Lettre tenue, à retirer.
    pub mail: Option<String>,
    /// Le Pokémon ne connaît que des CS : une attaque de remplacement est obligatoire.
    pub replacement_required: bool,
    /// Attaques de niveau réapprenables à son niveau actuel.
    pub replacements: Vec<MoveInfo>,
}

/// Correction demandée pour un Pokémon (front → CLI, via le fichier de sélection).
#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub struct MonFix {
    pub forget_hms: bool,
    pub replacement: Option<u16>,
    pub remove_mail: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub struct SaveCounts {
    pub save_id: String,
    pub total: u32,
    pub ok: u32,
    pub refused: u32,
    pub duplicates: u32,
    pub not_selected: u32,
}

#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub struct ReportSummary {
    pub per_save: Vec<SaveCounts>,
    pub transferred: u32,
    pub refused: u32,
    pub duplicates: u32,
    pub free_slots_before: u32,
    pub free_slots_after: u32,
    pub missing: u32,
    pub items_removed: u32,
}

#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub struct ApplyInfo {
    pub output_path: String,
    pub sha256: String,
    pub written: u32,
    pub verified: bool,
    pub verification_errors: Vec<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub struct BwSlotInfo {
    pub r#box: u32,
    pub slot: u32,
    pub species: u32,
    pub species_name: String,
    pub nickname: String,
    pub level: u32,
    pub is_shiny: bool,
    pub is_egg: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub struct BwBox {
    pub r#box: u32,
    pub name: String,
    pub occupied: Vec<BwSlotInfo>,
}

// ---- Entrées des commandes (front → Rust) ----

/// Saves choisies dans l'interface.
#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub struct SavesInput {
    pub gen3: Vec<String>,
    pub bw: Option<String>,
    /// Jeu précisé pour une save ambiguë : chemin de la save → `FR`, `LG`, `R` ou `S`.
    pub games: Vec<GameOverride>,
}

#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub struct GameOverride {
    pub path: String,
    pub game: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub struct TransferInput {
    pub saves: SavesInput,
    /// Identifiants sélectionnés ; `None` = tout.
    pub only: Option<Vec<String>>,
    pub start_box: u32,
    /// Ne renommer aucune boîte (sinon « Envoi 1 », « Envoi 2 »…).
    #[serde(default)]
    pub keep_box_names: bool,
    /// Corrections par identifiant de Pokémon.
    #[serde(default)]
    pub fixes: BTreeMap<String, MonFix>,
}

/// Erreur renvoyée au front.
#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub struct AppError {
    /// `usage`, `erreur`, `sidecar`, `json`, `securite`, `reseau`, `io`
    pub kind: String,
    pub message: String,
}

/// Type de save deviné d'après la taille du fichier (glisser-déposer).
#[derive(Debug, Clone, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub struct ClassifiedSave {
    pub path: String,
    /// `gen3`, `bw` ou `inconnu`
    pub kind: String,
}

import { invoke } from '@tauri-apps/api/core'
import type { AppError } from './bindings/AppError'
import type { ClassifiedSave } from './bindings/ClassifiedSave'
import type { JournalInfo } from './bindings/JournalInfo'
import type { ReportDocument } from './bindings/ReportDocument'
import type { SaveInfoDocument } from './bindings/SaveInfoDocument'
import type { SavesInput } from './bindings/SavesInput'
import type { SmReportDocument } from './bindings/SmReportDocument'
import type { TransferInput } from './bindings/TransferInput'
import type { VcReportDocument } from './bindings/VcReportDocument'
import type { Dict, Lang } from './i18n'

/**
 * Readable message for an error returned by Rust (AppError) or an unexpected one. Keep the raw error in
 * state and call this when rendering, so that the message follows the language.
 */
export function errorMessage(e: unknown, t: Dict): string {
  if (!e || typeof e !== 'object' || !('message' in e)) return String(e)
  const { key, params, message } = e as Partial<AppError>
  return (key && t.errors[key]?.(params ?? {})) || String(message)
}

import type { ConsoleDownload } from './bindings/ConsoleDownload'
import type { ConsoleGame } from './bindings/ConsoleGame'
import type { ConsoleOrigin } from './bindings/ConsoleOrigin'
import type { ConsoleUpload } from './bindings/ConsoleUpload'

export const api = {
  classifySaves: (paths: string[]) => invoke<ClassifiedSave[]>('classify_saves', { paths }),
  // `keepReport`: the report of the last write stays in place (texts read again in another language).
  loadSaves: (saves: SavesInput, lang: Lang, keepReport = false) =>
    invoke<ReportDocument>('load_saves', { saves, lang, keepReport }),
  /** Gen 1/2 save checked for Poké Transporter (read only). */
  checkVc: (save: string, lang: Lang) => invoke<VcReportDocument>('check_vc', { save, lang }),
  /** Card of one save, any game from Gen 1 to 7 (read only). */
  saveInfo: (save: string, lang: Lang) => invoke<SaveInfoDocument>('save_info', { save, lang }),
  // Advanced transfer, Gen 1/2 → Sun/Moon/Ultra: simulation, then a new save written in `out/`.
  planSm: (save: string, target: string, lang: Lang) =>
    invoke<SmReportDocument>('plan_sm', { save, target, lang }),
  applySm: (save: string, target: string, lang: Lang) =>
    invoke<SmReportDocument>('apply_sm', { save, target, lang }),
  plan: (input: TransferInput, lang: Lang, keepReport = false) =>
    invoke<ReportDocument>('plan', { input, lang, keepReport }),
  apply: (input: TransferInput, output: string, lang: Lang) =>
    invoke<ReportDocument>('apply', { input, output, lang }),
  defaultOutputPath: (bw: string) => invoke<string>('default_output_path', { bw }),
  openReport: () => invoke<void>('open_report'),
  readReport: () => invoke<string>('read_report'),
  exportReport: (dest: string) => invoke<void>('export_report', { dest }),
  reveal: (path: string) => invoke<void>('reveal', { path }),
  journalInfo: () => invoke<JournalInfo>('journal_info'),
  clearJournal: () => invoke<JournalInfo>('clear_journal'),
  consoleList: (address: string) => invoke<ConsoleGame[]>('console_list', { address }),
  consoleDownload: (origin: ConsoleOrigin) => invoke<ConsoleDownload>('console_download', { origin }),
  consoleUpload: (origin: ConsoleOrigin, path: string) =>
    invoke<ConsoleUpload>('console_upload', { origin, path }),
  consoleListVc: (address: string) => invoke<ConsoleGame[]>('console_list_vc', { address }),
  consoleListGen7: (address: string) => invoke<ConsoleGame[]>('console_list_gen7', { address }),
  consoleDownloadGen7: (origin: ConsoleOrigin) =>
    invoke<ConsoleDownload>('console_download_gen7', { origin }),
  /** `path`: a save PokeHop wrote (in `out/`); `game`: its game (`SN`, `MN`, `US`, `UM`). */
  consoleUploadGen7: (origin: ConsoleOrigin, path: string, game: string) =>
    invoke<ConsoleUpload>('console_upload_gen7', { origin, path, game }),
  consoleDownloadVc: (origin: ConsoleOrigin) => invoke<ConsoleDownload>('console_download_vc', { origin }),
  /** `game` and `language`: Poké Transporter's game and language for the save (from its check). */
  consoleUploadVc: (origin: ConsoleOrigin, path: string, game: string, language: string) =>
    invoke<ConsoleUpload>('console_upload_vc', { origin, path, game, language }),
  sprite: (species: number, shiny: boolean, animated = false) =>
    invoke<string | null>('sprite', { species, shiny, animated }),
}

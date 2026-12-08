import { invoke } from '@tauri-apps/api/core'
import type { AppError } from './bindings/AppError'
import type { ClassifiedSave } from './bindings/ClassifiedSave'
import type { JournalInfo } from './bindings/JournalInfo'
import type { ReportDocument } from './bindings/ReportDocument'
import type { SavesInput } from './bindings/SavesInput'
import type { TransferInput } from './bindings/TransferInput'

/** Message lisible pour une erreur renvoyée par Rust (AppError) ou inattendue. */
export function errorMessage(e: unknown): string {
  if (e && typeof e === 'object' && 'message' in e) return String((e as AppError).message)
  return String(e)
}

import type { ConsoleDownload } from './bindings/ConsoleDownload'
import type { ConsoleGame } from './bindings/ConsoleGame'
import type { ConsoleOrigin } from './bindings/ConsoleOrigin'
import type { ConsoleUpload } from './bindings/ConsoleUpload'

export const api = {
  classifySaves: (paths: string[]) => invoke<ClassifiedSave[]>('classify_saves', { paths }),
  loadSaves: (saves: SavesInput) => invoke<ReportDocument>('load_saves', { saves }),
  plan: (input: TransferInput) => invoke<ReportDocument>('plan', { input }),
  apply: (input: TransferInput, output: string) => invoke<ReportDocument>('apply', { input, output }),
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
  sprite: (species: number, shiny: boolean, animated = false) =>
    invoke<string | null>('sprite', { species, shiny, animated }),
}

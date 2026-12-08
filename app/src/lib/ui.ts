import type { MonResult } from '../bindings/MonResult'
import type { IconName } from '../components/Icon'

export type Badge = 'ok' | 'corrigeable' | 'refuse' | 'doublon' | 'attente' | 'hors'

/** Filtre de l'écran Pokémon 3G. */
export type Filter = 'tous' | Badge
export const FILTERS: Filter[] = ['tous', 'ok', 'corrigeable', 'refuse', 'doublon', 'attente']

/** Refus que l'interface sait corriger (CS, Lettre), ou correction à revoir. */
const FIXABLE_CODES = new Set(['cs', 'lettre', 'correction_invalide'])

export function badgeOf(m: MonResult): Badge {
  switch (m.status) {
    case 'ok':
      return 'ok'
    case 'doublon':
      return 'doublon'
    case 'refuse':
      return m.fixable && m.reasons.every((r) => FIXABLE_CODES.has(r.code)) ? 'corrigeable' : 'refuse'
    case 'inventaire':
      return 'attente'
    default:
      return 'hors'
  }
}

export const BADGES: Record<Badge, { icon: IconName; label: string; short: string; color: string }> = {
  ok: { icon: 'check', label: 'Transférable', short: 'Transférables', color: 'var(--color-ok)' },
  corrigeable: {
    icon: 'wrench',
    label: 'Corrigeable (CS ou Lettre)',
    short: 'Corrigeables',
    color: 'var(--color-warn)',
  },
  refuse: { icon: 'x', label: 'Refusé', short: 'Refusés', color: 'var(--color-bad)' },
  doublon: { icon: 'swap', label: 'Doublon', short: 'Doublons', color: 'var(--color-dup)' },
  attente: {
    icon: 'hourglass',
    label: 'À vérifier (ajoute la save Noir/Blanc)',
    short: 'À vérifier',
    color: 'var(--color-ink-300)',
  },
  hors: { icon: 'dot', label: 'Non sélectionné', short: 'Hors sélection', color: 'var(--color-ink-500)' },
}

export const pad3 = (n: number) => String(n).padStart(3, '0')
export const pad5 = (n: number) => String(n).padStart(5, '0')

export function monLabel(m: MonResult): string {
  const i = m.info
  if (i.isEgg) return `Œuf (${i.speciesName})`
  return i.isNicknamed ? `${i.nickname} (${i.speciesName})` : i.speciesName
}

export function fileName(path: string): string {
  return path.split(/[\\/]/).pop() ?? path
}

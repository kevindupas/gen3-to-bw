import type { MonResult } from '../bindings/MonResult'
import type { IconName } from '../components/Icon'
import type { Dict } from '../i18n'

export type Badge = 'ok' | 'fixable' | 'refused' | 'duplicate' | 'pending' | 'other'

/** Filter of the Gen 3 Pokémon screen. */
export type Filter = 'all' | Badge
export const FILTERS: Filter[] = ['all', 'ok', 'fixable', 'refused', 'duplicate', 'pending']

/** Refusals the app can fix (HM moves, Mail), or a fix to review. */
const FIXABLE_CODES = new Set(['hm', 'mail', 'invalid_fix'])

export function badgeOf(m: MonResult): Badge {
  switch (m.status) {
    case 'ok':
      return 'ok'
    case 'duplicate':
      return 'duplicate'
    case 'refused':
      return m.fixable && m.reasons.every((r) => FIXABLE_CODES.has(r.code)) ? 'fixable' : 'refused'
    case 'listed':
      return 'pending'
    default:
      return 'other'
  }
}

/** Look of each badge; its texts are in i18n (`badges`). */
export const BADGES: Record<Badge, { icon: IconName; color: string }> = {
  ok: { icon: 'check', color: 'var(--color-ok)' },
  fixable: { icon: 'wrench', color: 'var(--color-warn)' },
  refused: { icon: 'x', color: 'var(--color-bad)' },
  duplicate: { icon: 'swap', color: 'var(--color-dup)' },
  pending: { icon: 'hourglass', color: 'var(--color-ink-300)' },
  other: { icon: 'dot', color: 'var(--color-ink-500)' },
}

export const pad3 = (n: number) => String(n).padStart(3, '0')
export const pad5 = (n: number) => String(n).padStart(5, '0')

export function monLabel(m: MonResult, t: Dict): string {
  const i = m.info
  if (i.isEgg) return t.common.eggOf(i.speciesName)
  return i.isNicknamed ? `${i.nickname} (${i.speciesName})` : i.speciesName
}

export function fileName(path: string): string {
  return path.split(/[\\/]/).pop() ?? path
}

import type { MonResult } from '../bindings/MonResult'

/** Couleur d'un jeu (code du CLI : R, S, E, FR, LG, RS, FRLG, B, W, B2, W2). */
export function gameColor(game: string): { bg: string; fg: string } {
  switch (game) {
    case 'R':
      return { bg: 'var(--color-game-r)', fg: '#fff' }
    case 'S':
      return { bg: 'var(--color-game-s)', fg: '#fff' }
    case 'RS':
      return { bg: 'linear-gradient(135deg, var(--color-game-r) 50%, var(--color-game-s) 50%)', fg: '#fff' }
    case 'E':
      return { bg: 'var(--color-game-e)', fg: '#fff' }
    case 'FR':
      return { bg: 'var(--color-game-fr)', fg: '#fff' }
    case 'LG':
      return { bg: 'var(--color-game-lg)', fg: '#10210a' }
    case 'FRLG':
      return { bg: 'linear-gradient(135deg, var(--color-game-fr) 50%, var(--color-game-lg) 50%)', fg: '#fff' }
    case 'B':
    case 'B2':
      return { bg: 'var(--color-game-b)', fg: '#f2f4f8' }
    case 'W':
    case 'W2':
      return { bg: 'var(--color-game-w)', fg: '#14161b' }
    default:
      return { bg: 'var(--color-ink-600)', fg: '#fff' }
  }
}

export type Badge = 'ok' | 'cs' | 'refuse' | 'doublon' | 'attente' | 'hors'

export function badgeOf(m: MonResult): Badge {
  switch (m.status) {
    case 'ok':
      return 'ok'
    case 'doublon':
      return 'doublon'
    case 'refuse':
      return m.hmMoves.length > 0 && m.reasons.every((r) => r.code === 'cs') ? 'cs' : 'refuse'
    case 'inventaire':
      return 'attente'
    default:
      return 'hors'
  }
}

export const BADGES: Record<Badge, { icon: string; label: string; color: string }> = {
  ok: { icon: '✅', label: 'Transférable', color: 'var(--color-ok)' },
  cs: { icon: '⚠️', label: 'CS à oublier', color: 'var(--color-warn)' },
  refuse: { icon: '❌', label: 'Refusé', color: 'var(--color-bad)' },
  doublon: { icon: '🔁', label: 'Doublon', color: 'var(--color-dup)' },
  attente: { icon: '⏳', label: 'À vérifier (ajoute la save Noir/Blanc)', color: 'var(--color-ink-300)' },
  hors: { icon: '·', label: 'Non sélectionné', color: 'var(--color-ink-500)' },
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

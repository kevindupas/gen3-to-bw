import type { ReactNode } from 'react'
import type { BwBox } from '../bindings/BwBox'
import type { MonResult } from '../bindings/MonResult'
import type { SaveSummary } from '../bindings/SaveSummary'
import { BADGES, badgeOf, fileName, monLabel, pad5 } from '../lib/ui'
import { GameEmblem } from './GameEmblem'
import { Icon, type IconName } from './Icon'
import { EggBadge, Sprite } from './Sprite'

const GAME_NAMES: Record<string, string> = { R: 'Rubis', S: 'Saphir', FR: 'Rouge Feu', LG: 'Vert Feuille' }

/** Carte d'une save, façon Carte Dresseur : dresseur, badges, Pokédex, équipe, contenu. */
export function SaveCard({
  path,
  summary,
  bw = false,
  mons = [],
  boxes = null,
  game,
  onGame,
  onRemove,
  open = true,
  onToggle,
}: {
  path: string
  summary?: SaveSummary
  bw?: boolean
  /** Pokémon de cette save (3G). */
  mons?: MonResult[]
  /** Boîtes Noir/Blanc (occupation). */
  boxes?: BwBox[] | null
  game?: string
  onGame?: (g: string) => void
  onRemove: () => void
  /** Détails affichés (cartes repliables quand il y a plusieurs saves). */
  open?: boolean
  /** Présent : la carte est repliable, avec un bouton « Détails ». */
  onToggle?: () => void
}) {
  const code = summary?.game ?? (bw ? 'B' : '')
  const ambiguous = summary?.gameAmbiguous || !!game
  const options = summary?.game === 'RS' || game === 'R' || game === 'S' ? ['R', 'S'] : ['FR', 'LG']

  return (
    <article className="rise @container overflow-hidden rounded-xl border border-ink-700 bg-ink-900">
      {/* En-tête sobre : seule l'emblème porte la couleur du jeu */}
      <header
        className={`relative flex items-center gap-4 px-5 py-4 ${open ? 'border-b border-ink-700' : ''}`}
      >
        <GameEmblem game={code} size={72} />
        <div className="relative min-w-0 flex-1">
          <div className="text-[12px] text-ink-300">{bw ? 'Destination' : 'Save 3G'}</div>
          <div className="truncate text-xl font-semibold">
            {summary?.gameName ?? (bw ? 'Noir/Blanc' : 'Lecture…')}
          </div>
          <div className="truncate font-mono text-[11px] text-ink-300" title={path}>
            {fileName(path)}
          </div>
          {!open && summary && (
            <div className="mt-0.5 truncate text-[13px] text-ink-200">
              {summary.trainerName || '—'} ·{' '}
              {bw ? `${summary.pokemonCount} Pokémon` : `${mons.length} Pokémon`}
            </div>
          )}
        </div>
        {onToggle && (
          <button
            type="button"
            onClick={onToggle}
            aria-expanded={open}
            className="relative flex min-h-[34px] items-center gap-1.5 rounded-lg bg-ink-800 px-3 text-[13px] font-medium text-ink-200 transition hover:bg-ink-700"
          >
            {open ? 'Masquer' : 'Détails'}
            <Icon name="chevron-down" size={15} className={`transition ${open ? 'rotate-180' : ''}`} />
          </button>
        )}
        <button
          type="button"
          onClick={onRemove}
          className="relative flex min-h-[34px] items-center gap-1.5 rounded-lg bg-ink-800 px-3 text-[13px] font-medium text-ink-200 transition hover:bg-ink-700"
        >
          <Icon name="x" size={14} strokeWidth={2.4} />
          Retirer
        </button>
      </header>

      {!open ? null : !summary ? (
        <p className="px-5 py-6 text-[13px] text-ink-300">
          {bw ? 'Lue avec les saves 3G.' : 'Lecture en cours…'}
        </p>
      ) : (
        <div className="space-y-4 p-5">
          {/* Dresseur */}
          <div className="flex items-center gap-4">
            <TrainerAvatar gender={summary.trainerGender} />
            <div className="min-w-0 flex-1">
              <div className="truncate text-xl font-bold">{summary.trainerName || '—'}</div>
              <div className="font-mono text-[12px] text-ink-300">
                ID {pad5(summary.tid)} · secret {pad5(summary.sid)}
              </div>
            </div>
            <Chip icon="globe">{summary.language}</Chip>
          </div>

          {/* Badges, Pokédex, argent, temps de jeu : quatre tuiles de même gabarit */}
          <div className="grid grid-cols-2 gap-2.5 @[560px]:grid-cols-4">
            <Tile icon="medal" label="Badges" value={`${summary.badges}/8`}>
              <div className="flex gap-[3px] pl-0.5">
                {Array.from({ length: 8 }, (_, i) => (
                  <span
                    key={i}
                    className={`h-2 w-2 rotate-45 rounded-[2px] ${
                      i < summary.badges ? 'bg-warn' : 'bg-ink-700'
                    }`}
                  />
                ))}
              </div>
            </Tile>
            <Tile
              icon="book"
              label="Pokédex"
              value={
                <>
                  {summary.dexCaught}
                  <span className="text-[12px] font-medium text-ink-300"> / {summary.dexMax}</span>
                </>
              }
            >
              <div className="h-1.5 overflow-hidden rounded-full bg-ink-700" title={`${summary.dexSeen} vus`}>
                <div
                  className="h-full rounded-full bg-accent"
                  style={{ width: `${summary.dexMax ? (100 * summary.dexCaught) / summary.dexMax : 0}%` }}
                />
              </div>
            </Tile>
            <Tile icon="coin" label="Argent" value={`${summary.money.toLocaleString('fr-FR')} ₽`}>
              <span className="text-[11px] text-ink-300">Poké Dollars</span>
            </Tile>
            <Tile icon="clock" label="Temps de jeu" value={summary.playTime}>
              <span className="text-[11px] text-ink-300">heures de jeu</span>
            </Tile>
          </div>

          {/* Pokédex National (requis pour le Labo de Poké Transfert) */}
          {bw && summary.nationalDex !== null && (
            <div
              className={`flex items-center gap-2 rounded-lg px-3 py-2 text-[13px] ${
                summary.nationalDex ? 'bg-ok/10 text-ok' : 'bg-bad/10 text-bad'
              }`}
            >
              <Icon name={summary.nationalDex ? 'check' : 'x'} size={16} strokeWidth={2.6} />
              {summary.nationalDex
                ? 'Pokédex National débloqué : le Labo de Poké Transfert est accessible.'
                : 'Pokédex National non débloqué : le Labo de Poké Transfert est fermé en jeu.'}
            </div>
          )}

          {bw ? <BwContent summary={summary} boxes={boxes} /> : <Gen3Content mons={mons} />}

          {!bw && ambiguous && onGame && (
            <label className="flex items-center justify-between gap-3 rounded-lg bg-warn/10 px-3 py-2">
              <span className="text-[13px] text-warn">Jeu à préciser</span>
              <select className="field w-44" value={game ?? ''} onChange={(e) => onGame(e.target.value)}>
                <option value="" disabled>
                  Choisir…
                </option>
                {options.map((o) => (
                  <option key={o} value={o}>
                    {GAME_NAMES[o]}
                  </option>
                ))}
              </select>
            </label>
          )}

          {summary.warnings.length > 0 && (
            <details className="group rounded-lg border border-warn/30 bg-warn/5 text-[12px]">
              <summary className="flex min-h-[34px] cursor-pointer list-none items-center gap-2 px-3 text-warn">
                <Icon name="warning" size={16} />
                {summary.warnings.length} avertissement{summary.warnings.length > 1 ? 's' : ''} (non bloquant)
                <Icon name="chevron-down" size={16} className="ml-auto transition group-open:rotate-180" />
              </summary>
              <ul className="space-y-1.5 px-3 pb-3 leading-relaxed text-ink-200">
                {summary.warnings.map((w) => (
                  <li key={w}>{w}</li>
                ))}
              </ul>
            </details>
          )}
        </div>
      )}
      {!bw && ambiguous && onGame && (!open || !summary) && (
        <div className="px-5 pb-4">
          <label className="flex items-center justify-between gap-3 rounded-lg bg-warn/10 px-3 py-2">
            <span className="text-[13px] text-warn">Jeu à préciser</span>
            <select className="field w-44" value={game ?? ''} onChange={(e) => onGame(e.target.value)}>
              <option value="" disabled>
                Choisir…
              </option>
              {options.map((o) => (
                <option key={o} value={o}>
                  {GAME_NAMES[o]}
                </option>
              ))}
            </select>
          </label>
        </div>
      )}
    </article>
  )
}

function Gen3Content({ mons }: { mons: MonResult[] }) {
  const party = mons.filter((m) => m.source.box === null).sort((a, b) => a.source.slot - b.source.slot)
  const shiny = mons.filter((m) => m.info.isShiny).length
  const eggs = mons.filter((m) => m.info.isEgg).length
  const species = new Set(mons.filter((m) => !m.info.isEgg).map((m) => m.info.species)).size
  const counts = { ok: 0, corrigeable: 0, refuse: 0, doublon: 0, attente: 0, hors: 0 }
  for (const m of mons) counts[badgeOf(m)]++
  const analysed = counts.attente === 0 && mons.length > 0
  const segments = (['ok', 'corrigeable', 'doublon', 'refuse'] as const).filter((k) => counts[k] > 0)

  return (
    <>
      <div>
        <SectionTitle>Équipe</SectionTitle>
        <div className="grid grid-cols-6 gap-2">
          {Array.from({ length: 6 }, (_, i) => {
            const m = party[i]
            return (
              <div
                key={i}
                title={m ? `${monLabel(m)} · N.${m.info.level}` : undefined}
                className="relative flex aspect-square items-center justify-center rounded-full bg-ink-850 ring-1 ring-ink-700"
              >
                {m && (
                  <>
                    <Sprite
                      species={m.info.species}
                      shiny={m.info.isShiny}
                      name={m.info.speciesName}
                      size={52}
                    />
                    {m.info.isEgg && <EggBadge size={18} />}
                    <span className="absolute -bottom-1 rounded-full bg-ink-700 px-1.5 text-[10px] font-semibold">
                      {m.info.level}
                    </span>
                  </>
                )}
              </div>
            )
          })}
        </div>
      </div>

      <div>
        <SectionTitle>Contenu</SectionTitle>
        <div className="flex flex-wrap gap-2">
          <Chip strong>{mons.length} Pokémon</Chip>
          <Chip>{species} espèces</Chip>
          {shiny > 0 && (
            <Chip>
              <Icon name="sparkle" size={13} className="text-yellow-300" />
              {shiny} chromatique{shiny > 1 ? 's' : ''}
            </Chip>
          )}
          {eggs > 0 && (
            <Chip>
              <Icon name="egg" size={13} />
              {eggs} œuf{eggs > 1 ? 's' : ''}
            </Chip>
          )}
        </div>
        {analysed && (
          <div className="mt-3">
            <div className="flex h-2 overflow-hidden rounded-full bg-ink-700">
              {segments.map((k) => (
                <div
                  key={k}
                  style={{ width: `${(100 * counts[k]) / mons.length}%`, background: BADGES[k].color }}
                />
              ))}
            </div>
            <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[12px]">
              {segments.map((k) => (
                <span key={k} className="flex items-center gap-1.5 text-ink-200">
                  <span className="h-2 w-2 rounded-full" style={{ background: BADGES[k].color }} />
                  {counts[k]} {BADGES[k].short.toLowerCase()}
                </span>
              ))}
            </div>
          </div>
        )}
      </div>
    </>
  )
}

function BwContent({ summary, boxes }: { summary: SaveSummary; boxes: BwBox[] | null }) {
  const slots = summary.boxSlotCount || 30
  const total = summary.boxCount * slots
  const used = boxes ? boxes.reduce((n, b) => n + b.occupied.length, 0) : null
  const free = used === null ? null : total - used
  return (
    <div>
      <SectionTitle>Boîtes</SectionTitle>
      <div className="flex flex-wrap gap-2">
        <Chip strong>{summary.pokemonCount} Pokémon</Chip>
        {free !== null && <Chip>{free} places libres</Chip>}
        <Chip>{summary.boxCount} boîtes</Chip>
      </div>
      {boxes && (
        <div className="mt-3 grid grid-cols-12 gap-1">
          {boxes.map((b) => (
            <div
              key={b.box}
              title={`${b.name} : ${b.occupied.length}/${slots}`}
              className="h-6 overflow-hidden rounded bg-ink-800 ring-1 ring-ink-700"
            >
              <div
                className="w-full bg-accent/70"
                style={{ height: `${(100 * b.occupied.length) / slots}%` }}
              />
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

function TrainerAvatar({ gender }: { gender: number }) {
  const girl = gender === 1
  return (
    <div
      className={`flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl ring-2 ${
        girl ? 'bg-pink-500/15 text-pink-300 ring-pink-400/40' : 'bg-sky-500/15 text-sky-300 ring-sky-400/40'
      }`}
      title={girl ? 'Dresseuse' : 'Dresseur'}
    >
      <Icon name={girl ? 'female' : 'male'} size={28} strokeWidth={2.2} />
    </div>
  )
}

function Tile({
  icon,
  label,
  value,
  children,
}: {
  icon: IconName
  label: string
  value: ReactNode
  children: ReactNode
}) {
  return (
    <div className="flex h-[88px] min-w-0 flex-col rounded-xl bg-ink-850 px-3 py-2.5 ring-1 ring-ink-700">
      <div className="flex items-center gap-1.5 truncate text-[13px] font-semibold text-ink-200">
        <Icon name={icon} size={14} className="text-ink-200" />
        {label}
      </div>
      <div className="mt-1.5 truncate text-[18px] leading-tight font-bold tabular-nums">{value}</div>
      <div className="mt-auto">{children}</div>
    </div>
  )
}

function Chip({
  children,
  strong = false,
  icon,
}: {
  children: ReactNode
  strong?: boolean
  icon?: IconName
}) {
  return (
    <span
      className={`inline-flex h-7 items-center gap-1.5 rounded-full px-3 text-[12px] ${
        strong ? 'bg-accent/15 font-semibold text-accent' : 'bg-ink-800 text-ink-200'
      }`}
    >
      {icon && <Icon name={icon} size={14} />}
      {children}
    </span>
  )
}

function SectionTitle({ children }: { children: ReactNode }) {
  return <h4 className="mb-2 text-[13px] font-semibold text-ink-200">{children}</h4>
}

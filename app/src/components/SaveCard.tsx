import type { ReactNode } from 'react'
import type { BwBox } from '../bindings/BwBox'
import type { MonResult } from '../bindings/MonResult'
import type { SaveSummary } from '../bindings/SaveSummary'
import { gameGradient, gameInfo } from '../lib/games'
import { BADGES, badgeOf, fileName, monLabel, pad5 } from '../lib/ui'
import { GameEmblem } from './GameEmblem'
import { Sprite } from './Sprite'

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
}) {
  const code = summary?.game ?? (bw ? 'B' : '')
  const g = gameInfo(code)
  const ambiguous = summary?.gameAmbiguous || !!game
  const options = summary?.game === 'RS' || game === 'R' || game === 'S' ? ['R', 'S'] : ['FR', 'LG']

  return (
    <article className="rise overflow-hidden rounded-2xl border border-ink-700 bg-ink-900 shadow-xl">
      {/* En-tête aux couleurs du jeu */}
      <header
        className="relative flex items-center gap-4 px-5 py-4"
        style={{ background: gameGradient(g, 110), color: g.fg }}
      >
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_85%_-20%,rgba(255,255,255,0.25),transparent_55%)]" />
        <GameEmblem game={code} size={72} />
        <div className="relative min-w-0 flex-1">
          <div className="text-[11px] font-semibold tracking-[0.14em] uppercase opacity-75">
            {bw ? 'Destination' : 'Save 3G'}
          </div>
          <div className="truncate text-2xl font-extrabold drop-shadow-sm">
            {summary?.gameName ?? (bw ? 'Noir/Blanc' : 'Lecture…')}
          </div>
          <div className="truncate font-mono text-[11px] opacity-75" title={path}>
            {fileName(path)}
          </div>
        </div>
        <button
          type="button"
          onClick={onRemove}
          className="relative flex min-h-[34px] items-center gap-1.5 rounded-lg bg-black/20 px-3 text-[13px] font-medium transition hover:bg-black/35"
        >
          <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true">
            <path d="M2.5 2.5l7 7m0-7l-7 7" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
          </svg>
          Retirer
        </button>
      </header>

      {!summary ? (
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
            <div className="flex flex-col items-end gap-1.5">
              <Chip>🌐 {summary.language}</Chip>
              <Chip>⏱ {summary.playTime}</Chip>
            </div>
          </div>

          {/* Badges, Pokédex, argent */}
          <div className="grid grid-cols-3 gap-2.5">
            <Tile label="Badges">
              <div className="flex items-center gap-2">
                <span className="text-lg font-bold tabular-nums">{summary.badges}/8</span>
                <div className="flex gap-[3px]">
                  {Array.from({ length: 8 }, (_, i) => (
                    <span
                      key={i}
                      className={`h-2.5 w-2.5 rotate-45 rounded-[2px] ${
                        i < summary.badges ? 'bg-gradient-to-br from-yellow-200 to-amber-500' : 'bg-ink-700'
                      }`}
                    />
                  ))}
                </div>
              </div>
            </Tile>
            <Tile label="Pokédex">
              <div className="text-lg font-bold tabular-nums">
                {summary.dexCaught}
                <span className="text-[12px] font-normal text-ink-300"> / {summary.dexMax}</span>
              </div>
              <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-ink-700">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-ok to-accent"
                  style={{ width: `${summary.dexMax ? (100 * summary.dexCaught) / summary.dexMax : 0}%` }}
                />
              </div>
              <div className="mt-1 text-[11px] text-ink-300">{summary.dexSeen} vus</div>
            </Tile>
            <Tile label="Argent">
              <div className="text-lg font-bold tabular-nums">{summary.money.toLocaleString('fr-FR')} ₽</div>
            </Tile>
          </div>

          {/* Pokédex National (requis pour le Labo de Poké Transfert) */}
          {bw && summary.nationalDex !== null && (
            <div
              className={`flex items-center gap-2 rounded-lg px-3 py-2 text-[13px] ${
                summary.nationalDex ? 'bg-ok/10 text-ok' : 'bg-bad/10 text-bad'
              }`}
            >
              <span>{summary.nationalDex ? '✓' : '✕'}</span>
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
                <span>⚠</span>
                {summary.warnings.length} avertissement{summary.warnings.length > 1 ? 's' : ''} (non bloquant)
                <svg
                  width="14"
                  height="14"
                  viewBox="0 0 14 14"
                  aria-hidden="true"
                  className="ml-auto transition group-open:rotate-180"
                >
                  <path
                    d="M3 5.5l4 4 4-4"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.8"
                    strokeLinecap="round"
                  />
                </svg>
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
              ✨ {shiny} chromatique{shiny > 1 ? 's' : ''}
            </Chip>
          )}
          {eggs > 0 && (
            <Chip>
              🥚 {eggs} œuf{eggs > 1 ? 's' : ''}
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
      className={`flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl text-2xl font-bold ring-2 ${
        girl ? 'bg-pink-500/15 text-pink-300 ring-pink-400/40' : 'bg-sky-500/15 text-sky-300 ring-sky-400/40'
      }`}
      title={girl ? 'Dresseuse' : 'Dresseur'}
    >
      {girl ? '♀' : '♂'}
    </div>
  )
}

function Tile({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="rounded-xl bg-ink-850 px-3 py-2.5 ring-1 ring-ink-700">
      <div className="mb-1 text-[10px] font-semibold tracking-wider text-ink-300 uppercase">{label}</div>
      {children}
    </div>
  )
}

function Chip({ children, strong = false }: { children: ReactNode; strong?: boolean }) {
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[12px] ${
        strong ? 'bg-accent/15 font-semibold text-accent' : 'bg-ink-800 text-ink-200'
      }`}
    >
      {children}
    </span>
  )
}

function SectionTitle({ children }: { children: ReactNode }) {
  return <h4 className="mb-2 text-[11px] font-semibold tracking-wider text-ink-300 uppercase">{children}</h4>
}

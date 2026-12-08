import type { ReactNode } from 'react'
import type { MonResult } from '../bindings/MonResult'
import type { SaveSummary } from '../bindings/SaveSummary'
import { BADGES, badgeOf, FILTERS, type Filter } from '../lib/ui'
import type { AppState, Screen } from '../state'
import { GameEmblem } from './GameEmblem'
import { Icon, type IconName } from './Icon'
import { Logo } from './Logo'

/** Rail d'icônes (actions globales), façon barre latérale d'appli de bureau. */
export function Rail({
  onReport,
  onHelp,
  onSettings,
}: {
  onReport: () => void
  onHelp: () => void
  onSettings: () => void
}) {
  return (
    <nav className="flex w-[76px] shrink-0 flex-col items-center gap-1 rounded-2xl border border-ink-700 bg-ink-900/85 py-3">
      <div className="mb-3">
        <Logo size={36} />
      </div>
      <RailItem icon="swap" label="Transfert" active />
      <RailItem icon="file" label="Rapport" onClick={onReport} />
      <RailItem icon="book" label="Aide" onClick={onHelp} />
      <div className="flex-1" />
      <RailItem icon="gear" label="Réglages" onClick={onSettings} />
    </nav>
  )
}

function RailItem({
  icon,
  label,
  active = false,
  onClick,
}: {
  icon: IconName
  label: string
  active?: boolean
  onClick?: () => void
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-current={active ? 'page' : undefined}
      className={`flex w-[62px] flex-col items-center gap-1 rounded-xl py-2.5 text-[12px] leading-tight transition ${
        active ? 'bg-ink-800 text-accent' : 'text-ink-300 hover:bg-ink-850 hover:text-ink-100'
      }`}
    >
      <Icon name={icon} size={22} strokeWidth={1.7} />
      <span className={active ? 'text-ink-100' : ''}>{label}</span>
    </button>
  )
}

/** Liste des saves : les saves 3G (une par jeu), puis la save Noir/Blanc de destination. */
export function SavesList({
  app,
  screen,
  onOpen,
}: {
  app: AppState
  screen: Screen
  onOpen: (screen: Screen) => void
}) {
  const gen3 = app.inventory?.gen3Saves ?? []
  const bw = app.inventory?.bwSave ?? null
  const current = Math.min(app.currentSave, Math.max(0, gen3.length - 1))

  return (
    <aside className="flex w-[264px] shrink-0 flex-col rounded-2xl border border-ink-700 bg-ink-900/85">
      <h2 className="px-5 pt-4 pb-2 text-[17px] font-semibold">Saves</h2>
      <div className="min-h-0 flex-1 space-y-4 overflow-auto px-3 pb-3">
        <Group title="Saves 3G">
          {gen3.length === 0 && <Empty>Aucune save 3G.</Empty>}
          {gen3.map((s, i) => {
            const mons = app.mons.filter((m) => m.source.saveId === s.id)
            const open = screen === 'pokemon' && i === current
            return (
              <div key={s.id}>
                <SaveItem
                  save={s}
                  mons={mons}
                  active={open}
                  onClick={() => {
                    app.setCurrentSave(i)
                    onOpen('pokemon')
                  }}
                />
                {open && (
                  <FilterList mons={mons} filter={app.pokemonFilter} onFilter={app.setPokemonFilter} />
                )}
              </div>
            )
          })}
        </Group>
        <Group title="Destination">
          {bw ? (
            <SaveItem save={bw} active={screen === 'bw'} onClick={() => onOpen('bw')} />
          ) : (
            <Empty>Pas encore de save Noir/Blanc.</Empty>
          )}
        </Group>
      </div>
      <div className="border-t border-ink-700 p-3">
        <button
          type="button"
          onClick={() => onOpen('saves')}
          className={`flex min-h-[40px] w-full items-center gap-2.5 rounded-xl px-3 text-[14px] transition ${
            screen === 'saves' ? 'bg-ink-800 text-ink-100' : 'text-ink-200 hover:bg-ink-850'
          }`}
        >
          <Icon name="folder" size={18} strokeWidth={1.8} className="text-ink-300" />
          Gérer les saves
        </button>
      </div>
    </aside>
  )
}

function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section>
      <h3 className="px-2 pb-1.5 text-[13px] text-ink-300">{title}</h3>
      <div className="space-y-1">{children}</div>
    </section>
  )
}

function Empty({ children }: { children: ReactNode }) {
  return <p className="px-2 py-1 text-[13px] text-ink-300">{children}</p>
}

function SaveItem({
  save,
  mons,
  active,
  onClick,
}: {
  save: SaveSummary
  mons?: MonResult[]
  active: boolean
  onClick: () => void
}) {
  const ok = mons?.filter((m) => m.status === 'ok').length ?? 0
  const fix = mons?.filter((m) => badgeOf(m) === 'corrigeable').length ?? 0
  return (
    <button
      type="button"
      onClick={onClick}
      className={`flex w-full items-center gap-3 rounded-xl px-2 py-2 text-left transition ${
        active ? 'bg-ink-800' : 'hover:bg-ink-850'
      }`}
    >
      <GameEmblem game={save.game} size={38} />
      <div className="min-w-0 flex-1">
        <div className={`truncate text-[15px] ${active ? 'font-semibold text-ink-100' : 'text-ink-100'}`}>
          {save.gameName}
        </div>
        <div className="flex items-center gap-2 truncate text-[13px] text-ink-300">
          <span className="truncate">{save.trainerName}</span>
          {mons && <span>· {mons.length}</span>}
          {ok > 0 && <span className="text-ok">{ok}</span>}
          {fix > 0 && <span className="text-warn">{fix}</span>}
        </div>
      </div>
    </button>
  )
}

/** Filtres de la save affichée, en sous-éléments sous la save (comme un sous-menu). */
function FilterList({
  mons,
  filter,
  onFilter,
}: {
  mons: MonResult[]
  filter: Filter
  onFilter: (f: Filter) => void
}) {
  const counts = new Map<Filter, number>([['tous', mons.length]])
  for (const m of mons) {
    const b = badgeOf(m)
    counts.set(b, (counts.get(b) ?? 0) + 1)
  }
  return (
    <div className="mt-1 mb-2 ml-[26px] space-y-0.5 border-l border-ink-700 pl-3">
      {FILTERS.filter((f) => f === 'tous' || (counts.get(f) ?? 0) > 0).map((f) => {
        const b = f === 'tous' ? null : BADGES[f]
        const active = filter === f
        return (
          <button
            key={f}
            type="button"
            onClick={() => onFilter(f)}
            className={`flex min-h-[34px] w-full items-center gap-2.5 rounded-lg px-2.5 text-[14px] transition ${
              active ? 'bg-ink-800 text-ink-100' : 'text-ink-300 hover:bg-ink-850 hover:text-ink-100'
            }`}
          >
            <span style={{ color: b?.color ?? 'var(--color-accent)' }}>
              <Icon name={b?.icon ?? 'all'} size={15} strokeWidth={2.4} />
            </span>
            <span className="flex-1 text-left">{b?.short ?? 'Tous'}</span>
            <span className="text-[13px] tabular-nums text-ink-300">{counts.get(f) ?? 0}</span>
          </button>
        )
      })}
    </div>
  )
}

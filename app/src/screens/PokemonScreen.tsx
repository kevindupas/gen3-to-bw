import { useMemo, useState } from 'react'
import type { MonFix } from '../bindings/MonFix'
import type { MonResult } from '../bindings/MonResult'
import type { SaveSummary } from '../bindings/SaveSummary'
import { FixDialog } from '../components/FixDialog'
import { GameEmblem } from '../components/GameEmblem'
import { Icon } from '../components/Icon'
import { Sprite } from '../components/Sprite'
import { Button, Modal } from '../components/ui'
import { gameGradient, gameInfo } from '../lib/games'
import { BADGES, badgeOf, monLabel, pad3, pad5, type Badge } from '../lib/ui'
import type { AppState } from '../state'

type Filter = 'tous' | Badge
const FILTERS: Filter[] = ['tous', 'ok', 'corrigeable', 'refuse', 'doublon', 'attente']
/** Boîte affichée : numéro (1-indexé) ou équipe. */
type View = number | 'equipe'

const selectable = (m: MonResult) => m.status === 'ok' || m.status === 'inventaire'

/** Correction « simple » : CS à oublier sans attaque à choisir, et/ou Lettre à retirer. */
function easyFix(m: MonResult): MonFix | null {
  const f = m.fixable
  if (!f || badgeOf(m) !== 'corrigeable' || f.replacementRequired) return null
  return { forgetHms: f.hms.length > 0, replacement: null, removeMail: f.mail !== null }
}

export function PokemonScreen({ app, onNext }: { app: AppState; onNext: () => void }) {
  const saves = app.inventory?.gen3Saves ?? []
  const [saveIdx, setSaveIdx] = useState(0)
  const [view, setView] = useState<View>(1)
  const [filter, setFilter] = useState<Filter>('tous')
  const [shinyOnly, setShinyOnly] = useState(false)
  const [query, setQuery] = useState('')
  const [focusId, setFocusId] = useState<string | null>(null)
  const [fixing, setFixing] = useState<MonResult | null>(null)
  const [bulk, setBulk] = useState(false)

  const current = saves[Math.min(saveIdx, saves.length - 1)]
  const { mons, selected, setSelection } = app

  const matches = useMemo(() => {
    const q = query.trim().toLowerCase()
    return (m: MonResult) =>
      (filter === 'tous' || badgeOf(m) === filter) &&
      (!shinyOnly || m.info.isShiny) &&
      (!q ||
        m.info.speciesName.toLowerCase().includes(q) ||
        m.info.nickname.toLowerCase().includes(q) ||
        pad3(m.info.species).includes(q))
  }, [filter, shinyOnly, query])

  const saveMons = useMemo(() => mons.filter((m) => m.source.saveId === current?.id), [mons, current])
  const counts = useMemo(() => {
    const c: Record<Filter, number> = {
      tous: 0,
      ok: 0,
      corrigeable: 0,
      refuse: 0,
      doublon: 0,
      attente: 0,
      hors: 0,
    }
    for (const m of saveMons) {
      c.tous++
      c[badgeOf(m)]++
    }
    return c
  }, [saveMons])
  const easy = useMemo(() => {
    const list: [MonResult, MonFix][] = []
    for (const m of mons) {
      const f = app.fixes[m.id] ? null : easyFix(m)
      if (f) list.push([m, f])
    }
    return list
  }, [mons, app.fixes])
  const totals = useMemo(() => {
    const sel = mons.filter((m) => selected.has(m.id))
    return { selected: sel.length, ok: sel.filter((m) => m.status === 'ok').length }
  }, [mons, selected])

  const toggle = (list: MonResult[], on: boolean) =>
    setSelection((s) => {
      for (const m of list) {
        if (!selectable(m)) continue
        if (on) s.add(m.id)
        else s.delete(m.id)
      }
      return s
    })

  if (!current) return <p className="p-10 text-ink-300">Ajoute d'abord tes saves.</p>

  const party = saveMons.filter((m) => m.source.box === null)
  const boxes = Array.from({ length: current.boxCount }, (_, b) => ({
    index: b + 1,
    name: current.boxNames[b] ?? `Boîte ${b + 1}`,
    mons: saveMons.filter((m) => m.source.box === b + 1),
  }))
  const shown = view === 'equipe' ? party : (boxes[view - 1]?.mons ?? [])
  const slots = view === 'equipe' ? 6 : current.boxSlotCount || 30
  const title = view === 'equipe' ? 'Équipe' : (boxes[view - 1]?.name ?? `Boîte ${view}`)
  const focus = mons.find((m) => m.id === focusId) ?? null
  const shownSelectable = shown.filter(selectable)
  const allOn = shownSelectable.length > 0 && shownSelectable.every((m) => selected.has(m.id))
  const boxNumbers = boxes.map((b) => b.index)
  const step = (d: number) => {
    if (view === 'equipe') return setView(d > 0 ? 1 : boxNumbers.length)
    const n = view + d
    setView(n < 1 ? 'equipe' : n > boxNumbers.length ? 'equipe' : n)
  }

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="grid min-h-0 flex-1 grid-cols-[250px_minmax(0,1fr)_320px] gap-4 p-4 min-[1500px]:grid-cols-[290px_minmax(0,1fr)_360px] min-[1500px]:gap-5 min-[1500px]:p-5">
        {/* ---- Colonne gauche : saves, filtres ---- */}
        <aside className="flex min-h-0 flex-col gap-5 overflow-auto pr-1">
          <section className="space-y-2">
            <h3 className="px-1 text-[11px] font-semibold tracking-wider text-ink-300 uppercase">Saves 3G</h3>
            {saves.map((s, i) => (
              <SaveButton
                key={s.id}
                save={s}
                active={s === current}
                mons={mons.filter((m) => m.source.saveId === s.id)}
                onClick={() => {
                  setSaveIdx(i)
                  setView(1)
                }}
              />
            ))}
          </section>

          <section className="space-y-2">
            <h3 className="px-1 text-[11px] font-semibold tracking-wider text-ink-300 uppercase">Filtrer</h3>
            <div className="flex flex-col gap-1">
              {FILTERS.filter((f) => f === 'tous' || counts[f] > 0).map((f) => (
                <FilterChip
                  key={f}
                  filter={f}
                  count={counts[f]}
                  active={filter === f}
                  onClick={() => setFilter(f)}
                />
              ))}
            </div>
            <input
              className="field w-full pr-3"
              placeholder="Espèce, surnom ou n°…"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
            <label className="flex min-h-[34px] cursor-pointer items-center gap-2 rounded-lg px-2 text-[13px] text-ink-200 hover:bg-ink-850">
              <input type="checkbox" checked={shinyOnly} onChange={(e) => setShinyOnly(e.target.checked)} />
              Chromatiques uniquement
              <Icon name="sparkle" size={14} className="text-yellow-300" />
            </label>
          </section>

          {easy.length > 0 && app.inventory?.bwSave && (
            <section className="rise rounded-xl border border-warn/40 bg-warn/10 p-4">
              <div className="flex items-center gap-1.5 text-[13px] font-semibold text-warn">
                <Icon name="wrench" size={15} /> {easy.length} correction{easy.length > 1 ? 's' : ''} en un
                clic
              </div>
              <p className="mt-1 text-[12px] leading-relaxed text-ink-200">
                CS à oublier ou Lettre à retirer, sans choix à faire. Comme dans le jeu, sur une copie : ta
                save 3G ne bouge pas.
              </p>
              <Button className="mt-3 w-full" onClick={() => setBulk(true)} disabled={!!app.busy}>
                Corriger les {easy.length} Pokémon
              </Button>
            </section>
          )}
        </aside>

        {/* ---- Centre : la boîte ---- */}
        <main className="flex min-h-0 flex-col gap-3">
          <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-2xl border border-ink-700/80 bg-ink-900/70 backdrop-blur-md">
            <header
              className="flex shrink-0 items-center gap-4 px-4 py-2"
              style={{ background: `${gameGradient(gameInfo(current.game), 90)}` }}
            >
              <NavButton label="Boîte précédente" dir="left" onClick={() => step(-1)} />
              <div className="min-w-0 flex-1 text-center" style={{ color: gameInfo(current.game).fg }}>
                <div className="truncate text-xl font-bold drop-shadow">{title}</div>
                <div className="text-[12px] opacity-80">
                  {view === 'equipe' ? 'Équipe' : `Boîte ${view} sur ${boxes.length}`} · {shown.length}{' '}
                  Pokémon
                </div>
              </div>
              <NavButton label="Boîte suivante" dir="right" onClick={() => step(1)} />
            </header>
            <div className="flex shrink-0 items-center justify-between border-b border-ink-700 px-5 py-1.5 text-[12px] text-ink-300">
              <span>Clique sur un Pokémon pour sa fiche, sur la pastille pour le cocher.</span>
              <label className="flex min-h-[30px] cursor-pointer items-center gap-2 text-ink-200">
                <input
                  type="checkbox"
                  checked={allOn}
                  disabled={shownSelectable.length === 0}
                  onChange={(e) => toggle(shown, e.target.checked)}
                />
                Tout cocher dans {view === 'equipe' ? "l'équipe" : 'cette boîte'}
              </label>
            </div>
            <div className="box-bg grid min-h-0 flex-1 grid-cols-6 grid-rows-5 gap-2 p-3">
              {Array.from({ length: slots }, (_, i) => {
                const m = shown.find((x) => x.source.slot === i + 1)
                if (!m) return <div key={i} className="min-h-0 rounded-xl bg-ink-950/50" />
                return (
                  <MonCell
                    key={m.id}
                    mon={m}
                    dim={!matches(m)}
                    checked={selected.has(m.id)}
                    focused={focusId === m.id}
                    fixed={app.fixes[m.id] !== undefined}
                    onFocus={() => setFocusId(m.id)}
                    onToggle={(on) => toggle([m], on)}
                  />
                )
              })}
            </div>
          </div>

          {/* Toutes les boîtes en miniature */}
          <div className="flex shrink-0 gap-2 overflow-x-auto pb-1">
            {party.length > 0 && (
              <BoxThumb
                name="Équipe"
                slots={6}
                mons={party}
                active={view === 'equipe'}
                matches={matches}
                selected={selected}
                onClick={() => setView('equipe')}
              />
            )}
            {boxes.map((b) => (
              <BoxThumb
                key={b.index}
                name={b.name}
                slots={current.boxSlotCount || 30}
                mons={b.mons}
                active={view === b.index}
                matches={matches}
                selected={selected}
                onClick={() => setView(b.index)}
              />
            ))}
          </div>
        </main>

        {/* ---- Droite : fiche ---- */}
        <DetailPanel
          mon={focus}
          checked={focus ? selected.has(focus.id) : false}
          fixed={focus ? app.fixes[focus.id] !== undefined : false}
          canFix={!!app.inventory?.bwSave && !app.busy}
          onToggle={(on) => focus && toggle([focus], on)}
          onFix={() => focus && setFixing(focus)}
        />
      </div>

      {/* ---- Barre du bas ---- */}
      <footer className="flex items-center gap-4 border-t border-ink-700/80 bg-ink-950/60 px-6 py-3 backdrop-blur-md">
        <div className="flex items-baseline gap-2">
          <span className="text-2xl font-bold text-accent tabular-nums">{totals.selected}</span>
          <span className="text-[13px] text-ink-300">
            Pokémon cochés{app.analysis ? `, dont ${totals.ok} transférables` : ''}
          </span>
        </div>
        <div className="ml-auto flex items-center gap-2">
          <Button variant="ghost" onClick={() => toggle(mons, true)}>
            Tout cocher
          </Button>
          <Button variant="ghost" onClick={() => toggle(mons, false)}>
            Tout décocher
          </Button>
          <Button variant="primary" disabled={totals.selected === 0} onClick={onNext}>
            Aperçu Noir/Blanc <Icon name="arrow-right" size={16} strokeWidth={2.4} />
          </Button>
        </div>
      </footer>

      {fixing && (
        <FixDialog
          mon={fixing}
          current={app.fixes[fixing.id] ?? null}
          busy={!!app.busy}
          onCancel={() => setFixing(null)}
          onApply={(fix) => {
            setFixing(null)
            void app.setFixes({ [fixing.id]: fix })
          }}
        />
      )}

      {bulk && (
        <Modal
          title={`Corriger ${easy.length} Pokémon ?`}
          onClose={() => setBulk(false)}
          footer={
            <>
              <Button variant="ghost" onClick={() => setBulk(false)}>
                Annuler
              </Button>
              <Button
                variant="primary"
                onClick={() => {
                  setBulk(false)
                  void app.setFixes(Object.fromEntries(easy.map(([m, f]) => [m.id, f])))
                }}
              >
                Corriger les {easy.length} Pokémon
              </Button>
            </>
          }
        >
          <p className="mb-3 text-[13px] text-ink-200">
            Exactement ce que tu ferais dans le jeu 3G : l'Effaceur de capacités pour les CS, et la Lettre
            reprise. Chaque Pokémon est ensuite reconverti et revérifié par l'analyse de légalité, comme les
            autres. Ta save 3G n'est jamais modifiée.
          </p>
          <ul className="divide-y divide-ink-800 rounded-lg border border-ink-700 text-[13px]">
            {easy.map(([m, f]) => (
              <li key={m.id} className="flex items-center gap-3 px-3 py-1.5">
                <Sprite species={m.info.species} shiny={m.info.isShiny} name={m.info.speciesName} size={32} />
                <span className="min-w-0 flex-1 truncate">{monLabel(m)}</span>
                <span className="shrink-0 text-ink-300">
                  {[
                    f.forgetHms && `oublie ${m.fixable!.hms.map((h) => h.name).join(', ')}`,
                    f.removeMail && `retire ${m.fixable!.mail}`,
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </span>
              </li>
            ))}
          </ul>
        </Modal>
      )}
    </div>
  )
}

function SaveButton({
  save,
  active,
  mons,
  onClick,
}: {
  save: SaveSummary
  active: boolean
  mons: MonResult[]
  onClick: () => void
}) {
  const ok = mons.filter((m) => m.status === 'ok').length
  const fix = mons.filter((m) => badgeOf(m) === 'corrigeable').length
  return (
    <button
      type="button"
      onClick={onClick}
      className={`flex w-full items-center gap-3 rounded-xl border p-2.5 text-left transition ${
        active ? 'border-accent bg-accent/10' : 'border-ink-700 bg-ink-900 hover:border-ink-500'
      }`}
    >
      <GameEmblem game={save.game} size={48} />
      <div className="min-w-0 flex-1">
        <div className="truncate font-semibold">{save.gameName}</div>
        <div className="truncate text-[12px] text-ink-300">
          {save.trainerName} · {pad5(save.tid)}
        </div>
        <div className="mt-1 flex gap-2 text-[11px]">
          <span className="text-ink-200">{mons.length} Pokémon</span>
          {ok > 0 && (
            <span className="flex items-center gap-1 text-ok">
              <Icon name="check" size={11} strokeWidth={3} /> {ok}
            </span>
          )}
          {fix > 0 && (
            <span className="flex items-center gap-1 text-warn">
              <Icon name="wrench" size={11} /> {fix}
            </span>
          )}
        </div>
      </div>
    </button>
  )
}

function FilterChip({
  filter,
  count,
  active,
  onClick,
}: {
  filter: Filter
  count: number
  active: boolean
  onClick: () => void
}) {
  const b = filter === 'tous' ? null : BADGES[filter]
  return (
    <button
      type="button"
      onClick={onClick}
      className={`flex min-h-[34px] items-center gap-2.5 rounded-lg px-3 text-[13px] transition ${
        active ? 'bg-ink-700 text-ink-100' : 'text-ink-200 hover:bg-ink-850'
      }`}
    >
      <span
        className="flex h-5 w-5 items-center justify-center rounded-full text-[10px] font-bold text-ink-950"
        style={{ background: b?.color ?? 'var(--color-accent)' }}
      >
        <Icon name={b?.icon ?? 'all'} size={12} strokeWidth={3} />
      </span>
      <span className="flex-1 text-left">{b?.short ?? 'Tous'}</span>
      <span className="text-ink-300 tabular-nums">{count}</span>
    </button>
  )
}

function NavButton({ label, dir, onClick }: { label: string; dir: 'left' | 'right'; onClick: () => void }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-black/25 text-white transition hover:bg-black/40"
    >
      <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true">
        <path
          d={dir === 'left' ? 'M11 3.5 5.5 9l5.5 5.5' : 'M7 3.5 12.5 9 7 14.5'}
          fill="none"
          stroke="currentColor"
          strokeWidth="2.4"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </button>
  )
}

function MonCell({
  mon,
  dim,
  checked,
  focused,
  fixed,
  onFocus,
  onToggle,
}: {
  mon: MonResult
  dim: boolean
  checked: boolean
  focused: boolean
  fixed: boolean
  onFocus: () => void
  onToggle: (on: boolean) => void
}) {
  const badge = badgeOf(mon)
  const b = BADGES[badge]
  const canSelect = selectable(mon)
  return (
    <div
      role="button"
      tabIndex={0}
      onClick={onFocus}
      onKeyDown={(e) => {
        if (e.key === 'Enter') onFocus()
        if (e.key === ' ' && canSelect) {
          e.preventDefault()
          onToggle(!checked)
        }
      }}
      title={`${monLabel(mon)} · ${b.label}`}
      className={`group relative flex min-h-0 cursor-pointer flex-col items-center justify-center rounded-xl border-2 transition ${
        dim ? 'opacity-20' : ''
      } ${focused ? 'border-accent bg-ink-700 shadow-[0_0_0_3px_color-mix(in_srgb,var(--color-accent)_30%,transparent)]' : checked ? 'border-accent/60 bg-ink-800' : 'border-transparent bg-ink-800/80 hover:border-ink-500 hover:bg-ink-700'}`}
    >
      {/* Pastille de sélection, ou statut si non sélectionnable */}
      {canSelect ? (
        <button
          type="button"
          aria-label={checked ? 'Décocher' : 'Cocher'}
          onClick={(e) => {
            e.stopPropagation()
            onToggle(!checked)
          }}
          className={`absolute top-1.5 left-1.5 flex h-5 w-5 items-center justify-center rounded-full border-2 text-[11px] font-bold transition ${
            checked
              ? 'border-accent bg-accent text-ink-950'
              : 'border-ink-500 bg-ink-900/70 text-transparent hover:border-accent'
          }`}
        >
          <Icon name="check" size={12} strokeWidth={3.2} />
        </button>
      ) : (
        <span
          className="absolute top-1.5 left-1.5 flex h-5 w-5 items-center justify-center rounded-full text-[10px] font-bold text-ink-950"
          style={{ background: b.color }}
        >
          <Icon name={b.icon} size={12} strokeWidth={3} />
        </span>
      )}
      {mon.info.isShiny && (
        <Icon
          name="sparkle"
          size={15}
          className="absolute top-1.5 right-1.5 text-yellow-300"
          title="Chromatique"
        />
      )}
      {fixed && (
        <Icon
          name="wrench"
          size={13}
          className="absolute right-1.5 bottom-1.5 text-warn"
          title="Corrigé avant transfert"
        />
      )}
      <Sprite
        species={mon.info.species}
        shiny={mon.info.isShiny}
        name={mon.info.speciesName}
        size={64}
        className="max-h-[80%] transition group-hover:scale-110"
      />
      <span className="absolute bottom-1 left-2 text-[10px] font-semibold text-ink-300">
        N.{mon.info.level}
      </span>
      {/* Liseré de statut */}
      <span
        className="absolute inset-x-3 -bottom-0.5 h-[3px] rounded-full"
        style={{ background: badge === 'attente' || badge === 'hors' ? 'transparent' : b.color }}
      />
    </div>
  )
}

function BoxThumb({
  name,
  slots,
  mons,
  active,
  matches,
  selected,
  onClick,
}: {
  name: string
  slots: number
  mons: MonResult[]
  active: boolean
  matches: (m: MonResult) => boolean
  selected: Set<string>
  onClick: () => void
}) {
  const hits = mons.filter(matches).length
  return (
    <button
      type="button"
      onClick={onClick}
      className={`w-[92px] shrink-0 rounded-lg border p-1.5 text-left transition ${
        active ? 'border-accent bg-accent/10' : 'border-ink-700 bg-ink-900 hover:border-ink-500'
      }`}
    >
      <div className="mb-1 flex items-center justify-between gap-1 text-[10px]">
        <span className="truncate font-medium text-ink-200">{name}</span>
        <span className={hits > 0 ? 'text-ink-200' : 'text-ink-500'}>{hits}</span>
      </div>
      <div className="grid gap-[2px]" style={{ gridTemplateColumns: 'repeat(6, 1fr)' }}>
        {Array.from({ length: slots }, (_, i) => {
          const m = mons.find((x) => x.source.slot === i + 1)
          const b = m ? BADGES[badgeOf(m)] : null
          const on = m && matches(m)
          return (
            <span
              key={i}
              className="aspect-square rounded-[3px]"
              style={{
                background: !m ? 'var(--color-ink-800)' : b!.color,
                opacity: !m ? 1 : on ? (selected.has(m.id) || !selectable(m) ? 1 : 0.45) : 0.12,
              }}
            />
          )
        })}
      </div>
    </button>
  )
}

function DetailPanel({
  mon,
  checked,
  fixed,
  canFix,
  onToggle,
  onFix,
}: {
  mon: MonResult | null
  checked: boolean
  fixed: boolean
  canFix: boolean
  onToggle: (on: boolean) => void
  onFix: () => void
}) {
  if (!mon) {
    return (
      <aside className="flex flex-col items-center justify-center gap-3 rounded-2xl border border-dashed border-ink-600 p-8 text-center text-ink-300">
        <Icon name="pointer" size={40} strokeWidth={1.5} className="text-ink-500" />
        <span>Clique sur un Pokémon pour voir sa fiche et la raison de son statut.</span>
      </aside>
    )
  }
  const i = mon.info
  const badge = badgeOf(mon)
  const b = BADGES[badge]
  const origin = gameInfo(originCode(i.originGame))
  const hmNames = new Set(mon.fixable?.hms.map((h) => h.name) ?? mon.hmMoves)
  return (
    <aside
      key={mon.id}
      className="rise flex min-h-0 flex-col overflow-hidden rounded-2xl border border-ink-700/80 bg-ink-900/70 backdrop-blur-md"
    >
      <div
        className="relative flex flex-col items-center px-5 pt-5 pb-4"
        style={{ background: gameGradient(origin, 180) }}
      >
        <div className="absolute inset-0 bg-gradient-to-b from-transparent to-ink-900" />
        <div className="relative flex h-28 items-end">
          <Sprite species={i.species} shiny={i.isShiny} name={i.speciesName} size={112} animated />
        </div>
        <div className="relative mt-2 text-center">
          <div className="text-xl font-bold">
            {monLabel(mon)}{' '}
            {i.isShiny && <Icon name="sparkle" size={18} className="inline align-[-2px] text-yellow-300" />}
          </div>
          <div className="text-[13px] text-ink-300">
            #{pad3(i.species)} · Niveau {i.level} · {i.nature}
          </div>
        </div>
        <span
          className="relative mt-3 flex items-center gap-1.5 rounded-full px-3 py-1 text-[12px] font-semibold text-ink-950"
          style={{ background: b.color }}
        >
          <Icon name={b.icon} size={13} strokeWidth={3} /> {b.label}
        </span>
      </div>

      <div className="min-h-0 flex-1 space-y-4 overflow-auto px-5 pb-5">
        {selectable(mon) && (
          <label className="flex min-h-[38px] cursor-pointer items-center justify-between rounded-lg bg-ink-850 px-3 text-[13px]">
            Inclure dans le transfert
            <input type="checkbox" checked={checked} onChange={(e) => onToggle(e.target.checked)} />
          </label>
        )}

        {mon.reasons.length > 0 && (
          <div className="space-y-2">
            {mon.reasons.map((r, k) => (
              <div
                key={k}
                className="rounded-lg border border-ink-700 bg-ink-850 p-3 text-[13px] leading-relaxed"
              >
                <p>{r.message}</p>
                {r.details && r.code !== 'cs' && (
                  <ul className="mt-2 list-disc space-y-1 pl-5 text-[12px] text-ink-300">
                    {r.details.map((d) => (
                      <li key={d}>{d}</li>
                    ))}
                  </ul>
                )}
              </div>
            ))}
          </div>
        )}

        {mon.fixesApplied.length > 0 && (
          <div className="rounded-lg border border-ok/40 bg-ok/10 p-3 text-[13px]">
            <div className="flex items-center gap-1.5 font-semibold text-ok">
              <Icon name="wrench" size={14} /> Corrigé avant transfert
            </div>
            <ul className="mt-1 space-y-0.5 text-ink-200">
              {mon.fixesApplied.map((f) => (
                <li key={f}>{f}</li>
              ))}
            </ul>
          </div>
        )}

        {mon.fixable && (badge === 'corrigeable' || fixed) && (
          <Button
            variant={fixed ? 'secondary' : 'primary'}
            className="w-full"
            disabled={!canFix}
            onClick={onFix}
          >
            {fixed ? 'Modifier la correction' : 'Corriger ce Pokémon'}
          </Button>
        )}

        <div>
          <h4 className="mb-2 text-[11px] font-semibold tracking-wider text-ink-300 uppercase">Attaques</h4>
          <div className="grid grid-cols-2 gap-1.5">
            {i.moves.map((mv) => (
              <span
                key={mv.id}
                className={`truncate rounded-md px-2.5 py-1.5 text-[13px] ${
                  hmNames.has(mv.name) ? 'bg-warn/15 text-warn ring-1 ring-warn/40' : 'bg-ink-800'
                }`}
              >
                {mv.name}
              </span>
            ))}
          </div>
        </div>

        <dl className="grid grid-cols-[100px_1fr] gap-x-3 gap-y-1.5 text-[13px]">
          <dt className="text-ink-300">Emplacement</dt>
          <dd>
            {mon.source.box
              ? `Boîte ${mon.source.box}, n° ${mon.source.slot}`
              : `Équipe, n° ${mon.source.slot}`}
          </dd>
          <dt className="text-ink-300">Objet</dt>
          <dd>
            {i.heldItem ?? '—'}
            {mon.item && (
              <span className="text-ink-300">{mon.item.kept ? ' (gardé)' : ' (retiré au transfert)'}</span>
            )}
          </dd>
          <dt className="text-ink-300">Dresseur</dt>
          <dd>
            {i.otName} <span className="font-mono text-[12px] text-ink-300">{pad5(i.tid)}</span>
          </dd>
          <dt className="text-ink-300">Origine</dt>
          <dd>{i.originGame}</dd>
          <dt className="text-ink-300">Langue</dt>
          <dd>{i.language}</dd>
          <dt className="text-ink-300">PID</dt>
          <dd className="font-mono text-[12px]">{i.pid.toString(16).toUpperCase().padStart(8, '0')}</dd>
          {mon.duplicateOf && (
            <>
              <dt className="text-ink-300">Doublon de</dt>
              <dd className="font-mono text-[12px]">{mon.duplicateOf}</dd>
            </>
          )}
        </dl>
      </div>
    </aside>
  )
}

/** Code de jeu depuis le nom renvoyé par le CLI (jeu d'origine du Pokémon). */
function originCode(name: string): string {
  const n = name.toLowerCase()
  if (n.includes('rubis')) return 'R'
  if (n.includes('saphir')) return 'S'
  if (n.includes('émeraude')) return 'E'
  if (n.includes('rouge feu')) return 'FR'
  if (n.includes('vert feuille')) return 'LG'
  return ''
}

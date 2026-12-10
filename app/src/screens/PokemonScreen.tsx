import { useEffect, useMemo, useState } from 'react'
import type { MonFix } from '../bindings/MonFix'
import type { MonResult } from '../bindings/MonResult'
import { FixDialog } from '../components/FixDialog'
import { Icon } from '../components/Icon'
import { EggBadge, Sprite } from '../components/Sprite'
import { Button, Modal, Toggle } from '../components/ui'
import { formatNumber, gameNames, useT } from '../i18n'
import { BADGES, badgeOf, FILTERS, monLabel, pad3, pad5, type Filter } from '../lib/ui'
import { GameEmblem } from '../components/GameEmblem'
import type { AppState } from '../state'

/** Box shown: number (from 1) or party. */
type View = number | 'party'

const selectable = (m: MonResult) => m.status === 'ok' || m.status === 'listed'

/** Simple fix: HM moves to forget without a move to pick, and/or Mail to take back. */
function easyFix(m: MonResult): MonFix | null {
  const f = m.fixable
  if (!f || badgeOf(m) !== 'fixable' || f.replacementRequired) return null
  return { forgetHms: f.hms.length > 0, replacement: null, removeMail: f.mail !== null }
}

export function PokemonScreen({ app, onNext }: { app: AppState; onNext: () => void }) {
  const t = useT()
  const saves = app.inventory?.gen3Saves ?? []
  const [view, setView] = useState<View>(1)
  const [shinyOnly, setShinyOnly] = useState(false)
  const [query, setQuery] = useState('')
  const [focusId, setFocusId] = useState<string | null>(null)
  const [fixing, setFixing] = useState<MonResult | null>(null)
  const [bulk, setBulk] = useState(false)

  const filter = app.pokemonFilter
  // Escape closes the details.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setFocusId(null)
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  const current = saves[Math.min(app.currentSave, saves.length - 1)]
  const { mons, selected, setSelection } = app

  const matches = useMemo(() => {
    const q = query.trim().toLowerCase()
    return (m: MonResult) =>
      (filter === 'all' || badgeOf(m) === filter) &&
      (!shinyOnly || m.info.isShiny) &&
      (!q ||
        m.info.speciesName.toLowerCase().includes(q) ||
        m.info.nickname.toLowerCase().includes(q) ||
        pad3(m.info.species).includes(q))
  }, [filter, shinyOnly, query])

  const saveMons = useMemo(() => mons.filter((m) => m.source.saveId === current?.id), [mons, current])
  const counts = useMemo(() => {
    const c = new Map<Filter, number>([['all', saveMons.length]])
    for (const m of saveMons) c.set(badgeOf(m), (c.get(badgeOf(m)) ?? 0) + 1)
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

  const { capacity } = app
  const transferable = useMemo(() => mons.filter(selectable).length, [mons])
  const full = capacity !== null && selected.size >= capacity
  const over = capacity !== null && selected.size > capacity

  const toggle = (list: MonResult[], on: boolean) =>
    setSelection((s) => {
      for (const m of list) {
        if (!selectable(m)) continue
        if (on) s.add(m.id)
        else s.delete(m.id)
      }
      return s
    })

  const toggleAll = (on: boolean) => {
    toggle(mons, on)
    if (!on) return app.notify(t.pokemon.allUnticked)
    app.notify(t.pokemon.ticked(Math.min(transferable, capacity ?? transferable), transferable))
  }

  /** Ticks a single Pokémon for each species missing from Black/White: Shiny first, then the highest level. */
  const owned = app.analysis?.bwSpecies ?? null
  const selectMissing = () => {
    if (!owned) return
    const have = new Set(owned)
    // Already sent in an earlier transfer: they aren't missing, even if they have left Black/White.
    for (const m of mons)
      if (m.reasons.some((r) => r.code === 'already_transferred')) have.add(m.info.species)
    const best = new Map<number, MonResult>()
    for (const m of mons) {
      if (!selectable(m) || have.has(m.info.species)) continue
      const b = best.get(m.info.species)
      const better = !b || (m.info.isShiny !== b.info.isShiny ? m.info.isShiny : m.info.level > b.info.level)
      if (better) best.set(m.info.species, m)
    }
    const ids = [...best.values()].map((m) => m.id)
    const kept = ids.slice(0, capacity ?? ids.length)
    setSelection(() => new Set(kept))
    const fixable = new Set(
      mons
        .filter((m) => badgeOf(m) === 'fixable' && !have.has(m.info.species) && !best.has(m.info.species))
        .map((m) => m.info.species),
    ).size
    const extra = fixable > 0 ? ` ${t.pokemon.missingFixable(fixable)}` : ''
    app.notify(t.pokemon.missingTicked(kept.length, ids.length) + extra)
  }

  if (!current) return <p className="p-10 text-ink-300">{t.pokemon.addSaves}</p>

  const party = saveMons.filter((m) => m.source.box === null)
  const boxes = Array.from({ length: current.boxCount }, (_, b) => ({
    index: b + 1,
    name: current.boxNames[b] ?? t.common.box(b + 1),
    mons: saveMons.filter((m) => m.source.box === b + 1),
  }))
  const shown = view === 'party' ? party : (boxes[view - 1]?.mons ?? [])
  const slots = view === 'party' ? 6 : current.boxSlotCount || 30
  const title = view === 'party' ? t.common.party : (boxes[view - 1]?.name ?? t.common.box(view))
  const focus = mons.find((m) => m.id === focusId) ?? null
  const shownSelectable = shown.filter(selectable)
  const allOn = shownSelectable.length > 0 && shownSelectable.every((m) => selected.has(m.id))
  const boxNumbers = boxes.map((b) => b.index)
  const step = (d: number) => {
    if (view === 'party') return setView(d > 0 ? 1 : boxNumbers.length)
    const n = view + d
    setView(n < 1 ? 'party' : n > boxNumbers.length ? 'party' : n)
  }

  return (
    <div className="flex h-full min-h-0 flex-col">
      {/* ---- A single bar: filters, search, fixes ---- */}
      <div className="flex shrink-0 flex-wrap items-center gap-2 border-b border-ink-700 px-3 py-2.5 @6xl:px-4">
        <div className="flex rounded-xl border border-ink-700 bg-ink-900 p-1">
          {FILTERS.filter((f) => f === 'all' || (counts.get(f) ?? 0) > 0).map((f) => {
            const b = f === 'all' ? null : BADGES[f]
            const label = f === 'all' ? t.pokemon.all : t.badges[f].short
            const active = filter === f
            return (
              <button
                key={f}
                type="button"
                onClick={() => app.setPokemonFilter(f)}
                title={label}
                className={`flex min-h-[32px] items-center gap-1.5 rounded-lg px-2.5 text-[13px] transition @6xl:text-[14px] ${
                  active ? 'bg-ink-700 text-ink-100' : 'text-ink-300 hover:text-ink-100'
                }`}
              >
                <span style={{ color: b?.color ?? 'var(--color-accent)' }}>
                  <Icon name={b?.icon ?? 'all'} size={14} strokeWidth={2.4} />
                </span>
                <span className="hidden @5xl:inline">{label}</span>
                <span className="text-[12px] text-ink-300 tabular-nums">
                  {formatNumber(counts.get(f) ?? 0)}
                </span>
              </button>
            )
          })}
        </div>
        <input
          className="field min-w-[150px] flex-1 pr-3"
          placeholder={t.pokemon.search}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        {easy.length > 0 && app.inventory?.bwSave && (
          <button
            type="button"
            onClick={() => setBulk(true)}
            disabled={!!app.busy}
            title={t.fix.bulkTip}
            className="flex min-h-[34px] items-center gap-2 rounded-xl border border-warn/50 bg-warn/10 px-3 text-[13px] font-semibold text-warn transition hover:bg-warn/20 disabled:opacity-50"
          >
            <Icon name="wrench" size={15} />
            {t.fix.bulk(easy.length)}
          </button>
        )}
      </div>

      <div className="grid min-h-0 flex-1 grid-cols-[136px_minmax(0,1fr)_250px] gap-3 p-3 @5xl:grid-cols-[160px_minmax(0,1fr)_300px] @6xl:gap-4 @6xl:p-4 @7xl:grid-cols-[180px_minmax(0,1fr)_360px]">
        {/* ---- Left: the boxes ---- */}
        <nav className="flex min-h-0 flex-col gap-1 overflow-y-auto rounded-2xl border border-ink-700 bg-ink-900 p-1.5">
          {saves.length > 1 && (
            <div className="mb-2 flex flex-col gap-1 border-b border-ink-700 pb-2">
              {saves.map((sv, i) => (
                <button
                  key={sv.id}
                  type="button"
                  onClick={() => {
                    app.setCurrentSave(i)
                    setView(1)
                  }}
                  className={`flex min-h-[34px] items-center gap-2 rounded-lg px-2 text-left text-[13px] transition ${
                    sv === current
                      ? 'bg-ink-700 text-ink-100'
                      : 'text-ink-300 hover:bg-ink-850 hover:text-ink-100'
                  }`}
                >
                  <GameEmblem game={sv.game} size={22} />
                  <span className="truncate">{sv.gameName}</span>
                </button>
              ))}
            </div>
          )}
          {party.length > 0 && (
            <BoxRow
              name={t.common.party}
              mons={party}
              active={view === 'party'}
              matches={matches}
              selected={selected}
              onClick={() => setView('party')}
            />
          )}
          {boxes.map((b) => (
            <BoxRow
              key={b.index}
              name={b.name}
              mons={b.mons}
              active={view === b.index}
              matches={matches}
              selected={selected}
              onClick={() => setView(b.index)}
            />
          ))}
        </nav>

        {/* ---- Middle: the box, square cells ---- */}
        <section className="flex min-h-0 flex-col overflow-hidden rounded-2xl border border-ink-700 bg-ink-900">
          <header className="flex shrink-0 items-center gap-2 border-b border-ink-700 px-2 py-1.5">
            <NavButton label={t.pokemon.previousBox} dir="left" onClick={() => step(-1)} />
            <div className="min-w-0 flex-1 truncate text-center text-[15px] font-semibold">
              {title} <span className="font-normal text-ink-300">· {shown.length}</span>
            </div>
            <NavButton label={t.pokemon.nextBox} dir="right" onClick={() => step(1)} />
          </header>
          <div className="flex shrink-0 items-center gap-2 border-b border-ink-700 px-3 py-1.5">
            <button
              type="button"
              aria-pressed={shinyOnly}
              onClick={() => setShinyOnly(!shinyOnly)}
              title={t.pokemon.shinyOnly}
              className={`flex min-h-[32px] items-center gap-1.5 rounded-lg px-2.5 text-[13px] transition ${
                shinyOnly
                  ? 'bg-yellow-300/15 text-yellow-200'
                  : 'text-ink-300 hover:bg-ink-800 hover:text-ink-100'
              }`}
            >
              <Icon name="sparkle" size={14} className="text-yellow-300" /> {t.pokemon.shinies}
            </button>
            <span className="flex-1" />
            <label className="flex min-h-[32px] cursor-pointer items-center gap-2 text-[13px] text-ink-200">
              {t.pokemon.tickAll}
              <Toggle
                checked={allOn}
                disabled={shownSelectable.length === 0}
                onChange={(on) => toggle(shown, on)}
              />
            </label>
          </div>
          {/* The grid keeps square cells: its width follows the space available in width AND height. */}
          <div className="box-bg min-h-0 flex-1 p-2 [container-type:size] @6xl:p-3">
            <div
              className="mx-auto grid grid-cols-6 gap-1.5"
              style={{ width: 'min(100cqw, calc(100cqh * 1.17))' }}
            >
              {Array.from({ length: slots }, (_, i) => {
                const m = shown.find((x) => x.source.slot === i + 1)
                if (!m) return <div key={i} className="aspect-square rounded-lg bg-ink-950/50" />
                return (
                  <MonCell
                    key={m.id}
                    mon={m}
                    dim={!matches(m)}
                    checked={selected.has(m.id)}
                    full={full}
                    focused={focusId === m.id}
                    fixed={app.fixes[m.id] !== undefined}
                    onFocus={() => setFocusId(m.id)}
                    onToggle={(on) => toggle([m], on)}
                  />
                )
              })}
            </div>
          </div>
        </section>

        {/* ---- Right: details, always in the same place ---- */}
        <div className="flex min-h-0 flex-col">
          <DetailPanel
            mon={focus}
            checked={focus ? selected.has(focus.id) : false}
            full={full}
            fixed={focus ? app.fixes[focus.id] !== undefined : false}
            canFix={!!app.inventory?.bwSave && !app.busy}
            onToggle={(on) => focus && toggle([focus], on)}
            onFix={() => focus && setFixing(focus)}
          />
        </div>
      </div>

      {/* ---- Bottom bar ---- */}
      <footer className="flex flex-wrap items-center gap-4 border-t border-ink-700 bg-ink-950 px-6 py-3 [@media(max-height:760px)]:py-2">
        <div className="flex items-baseline gap-2">
          <span
            className={`text-2xl font-bold tabular-nums ${over ? 'text-bad' : full ? 'text-warn' : 'text-accent'}`}
          >
            {formatNumber(totals.selected)}
            {capacity !== null && (
              <span className="text-[16px] text-ink-300"> / {formatNumber(capacity)}</span>
            )}
          </span>
          <span className="text-[13px] text-ink-300">
            {capacity !== null ? t.pokemon.slotsInBw : t.pokemon.tickedCount(app.analysis ? totals.ok : null)}
          </span>
        </div>
        {capacity !== null && (
          <span className={`text-[13px] ${full ? 'text-warn' : 'text-ink-300'}`}>
            {capacity === 0
              ? t.pokemon.noEmptyBox
              : over
                ? t.pokemon.tooMany(selected.size - capacity)
                : full && transferable > capacity
                  ? t.pokemon.keepForLater(transferable - capacity)
                  : full
                    ? t.pokemon.full
                    : t.pokemon.slotsLeft(capacity - selected.size)}
          </span>
        )}
        <div className="ml-auto flex items-center gap-2">
          <Button onClick={selectMissing} disabled={!owned || !!app.busy} title={t.pokemon.missingTip}>
            <Icon name="pokeball" size={16} /> {t.pokemon.missingOnly}
          </Button>
          <Button variant="ghost" onClick={() => toggleAll(true)}>
            {t.pokemon.tickAll}
          </Button>
          <Button variant="ghost" onClick={() => toggleAll(false)}>
            {t.pokemon.untickAll}
          </Button>
          <Button variant="primary" disabled={totals.selected === 0} onClick={onNext}>
            {t.pokemon.preview} <Icon name="arrow-right" size={16} strokeWidth={2.4} />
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
          title={t.fix.bulkTitle(easy.length)}
          onClose={() => setBulk(false)}
          footer={
            <>
              <Button variant="ghost" onClick={() => setBulk(false)}>
                {t.common.cancel}
              </Button>
              <Button
                variant="primary"
                onClick={() => {
                  setBulk(false)
                  void app.setFixes(Object.fromEntries(easy.map(([m, f]) => [m.id, f])))
                }}
              >
                {t.fix.bulkConfirm(easy.length)}
              </Button>
            </>
          }
        >
          <p className="mb-3 text-[13px] text-ink-200">{t.fix.bulkText}</p>
          <ul className="divide-y divide-ink-800 rounded-lg border border-ink-700 text-[13px]">
            {easy.map(([m, f]) => (
              <li key={m.id} className="flex items-center gap-3 px-3 py-1.5">
                <Sprite species={m.info.species} shiny={m.info.isShiny} name={m.info.speciesName} size={32} />
                <span className="min-w-0 flex-1 truncate">{monLabel(m, t)}</span>
                <span className="shrink-0 text-ink-300">
                  {[
                    f.forgetHms && t.fix.forgets(m.fixable!.hms.map((h) => h.name)),
                    f.removeMail && t.fix.removes(m.fixable!.mail!),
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

function NavButton({ label, dir, onClick }: { label: string; dir: 'left' | 'right'; onClick: () => void }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-ink-200 transition hover:bg-ink-800 hover:text-ink-100"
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
  full,
  focused,
  fixed,
  onFocus,
  onToggle,
}: {
  mon: MonResult
  dim: boolean
  checked: boolean
  /** No room left in Black/White: unticking is the only thing left. */
  full: boolean
  focused: boolean
  fixed: boolean
  onFocus: () => void
  onToggle: (on: boolean) => void
}) {
  const t = useT()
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
      title={`${monLabel(mon, t)} · ${t.badges[badge].label}`}
      className={`group @container relative flex aspect-square cursor-pointer select-none flex-col items-center justify-center rounded-lg border-2 transition ${
        dim ? 'opacity-20' : ''
      } ${focused ? 'border-accent bg-ink-700' : checked ? 'border-accent/60 bg-ink-800' : 'border-transparent bg-ink-800/80 hover:border-ink-500 hover:bg-ink-700'}`}
    >
      {/* Selection mark, or the status if it can't be selected */}
      {canSelect ? (
        <button
          type="button"
          aria-label={checked ? t.pokemon.untick : t.pokemon.tick}
          disabled={full && !checked}
          title={full && !checked ? t.pokemon.noRoom : undefined}
          onClick={(e) => {
            e.stopPropagation()
            onToggle(!checked)
          }}
          className={`absolute top-1 left-1 z-10 flex h-[18px] w-[18px] items-center justify-center rounded-full border-2 text-[11px] font-bold transition ${
            checked
              ? 'border-accent bg-accent text-ink-950'
              : 'border-ink-500 bg-ink-900 text-transparent hover:border-accent'
          }`}
        >
          <Icon name="check" size={11} strokeWidth={3.2} />
        </button>
      ) : (
        <span
          className="absolute top-1 left-1 z-10 flex h-[18px] w-[18px] items-center justify-center rounded-full text-[10px] font-bold text-ink-950"
          style={{ background: b.color }}
        >
          <Icon name={b.icon} size={12} strokeWidth={3} />
        </span>
      )}
      {mon.info.isShiny && (
        <Icon
          name="sparkle"
          size={15}
          className="absolute top-1 right-1 z-10 text-yellow-300"
          title={t.common.shiny}
        />
      )}
      {mon.info.isEgg && <EggBadge size={20} />}
      {fixed && (
        <Icon
          name="wrench"
          size={13}
          className="absolute right-1 bottom-1 z-10 text-warn"
          title={t.pokemon.fixedBefore}
        />
      )}
      {/* The sprite fills the cell (Black/White sprites have a wide transparent margin). */}
      <div className="pointer-events-none absolute inset-0 flex items-center justify-center overflow-hidden p-1">
        <Sprite
          species={mon.info.species}
          shiny={mon.info.isShiny}
          name={mon.info.speciesName}
          size={64}
          fill
          className="scale-[1.15]"
        />
      </div>
      <span className="absolute bottom-1 left-1 z-10 rounded-md border border-ink-600/70 bg-ink-950/75 px-1 text-[11px] leading-[16px] font-semibold whitespace-nowrap text-ink-100">
        {/* Small window: the number alone, so that the label doesn't hide the sprite. */}
        <span className="@[56px]:hidden">{mon.info.level}</span>
        <span className="hidden @[56px]:inline">{t.common.lv(mon.info.level)}</span>
      </span>
      {/* Status line */}
      <span
        className="absolute inset-x-2 -bottom-0.5 h-[3px] rounded-full"
        style={{ background: badge === 'pending' || badge === 'other' ? 'transparent' : b.color }}
      />
    </div>
  )
}

function BoxRow({
  name,
  mons,
  active,
  matches,
  selected,
  onClick,
}: {
  name: string
  mons: MonResult[]
  active: boolean
  matches: (m: MonResult) => boolean
  selected: Set<string>
  onClick: () => void
}) {
  const t = useT()
  const hits = mons.filter(matches)
  const checked = hits.filter((m) => selected.has(m.id)).length
  const warn = hits.filter((m) => badgeOf(m) === 'fixable').length
  const bad = hits.filter((m) => badgeOf(m) === 'refused').length
  return (
    <button
      type="button"
      onClick={onClick}
      className={`flex min-h-[34px] shrink-0 items-center gap-2 rounded-lg px-2.5 text-left text-[13px] transition ${
        active ? 'bg-ink-700 font-semibold text-ink-100' : 'text-ink-300 hover:bg-ink-850 hover:text-ink-100'
      } ${hits.length === 0 ? 'opacity-45' : ''}`}
    >
      <span className="min-w-0 flex-1 truncate">{name}</span>
      {warn > 0 && <span className="h-2 w-2 shrink-0 rounded-full bg-warn" title={t.pokemon.toFix(warn)} />}
      {bad > 0 && <span className="h-2 w-2 shrink-0 rounded-full bg-bad" title={t.pokemon.refused(bad)} />}
      <span className="shrink-0 text-[12px] font-normal text-ink-300 tabular-nums">
        {checked}/{hits.length}
      </span>
    </button>
  )
}

function DetailPanel({
  mon,
  checked,
  full,
  fixed,
  canFix,
  onToggle,
  onFix,
}: {
  mon: MonResult | null
  checked: boolean
  full: boolean
  fixed: boolean
  canFix: boolean
  onToggle: (on: boolean) => void
  onFix: () => void
}) {
  const t = useT()
  if (!mon) {
    return (
      <aside className="flex flex-1 flex-col items-center justify-center gap-3 rounded-2xl border border-dashed border-ink-600 p-8 text-center text-ink-300">
        <Icon name="pointer" size={40} strokeWidth={1.5} className="text-ink-500" />
        <span>{t.pokemon.clickOne}</span>
      </aside>
    )
  }
  const i = mon.info
  const badge = badgeOf(mon)
  const b = BADGES[badge]
  const hmNames = new Set(mon.fixable?.hms.map((h) => h.name) ?? mon.hmMoves)
  return (
    <aside
      key={mon.id}
      className="rise flex min-h-0 flex-1 flex-col overflow-hidden rounded-2xl border border-ink-700 bg-ink-900"
    >
      <div className="relative flex flex-col items-center border-b border-ink-700 bg-ink-850 px-5 pt-5 pb-4">
        <div className="absolute top-3 left-3" title={i.originGame}>
          <GameEmblem game={originCode(i.originGame)} size={30} />
        </div>
        <div className="relative flex h-28 items-end">
          <Sprite species={i.species} shiny={i.isShiny} name={i.speciesName} size={112} animated />
        </div>
        <div className="relative mt-2 text-center">
          <div className="text-xl font-bold">
            {monLabel(mon, t)}{' '}
            {i.isEgg && <Icon name="egg" size={18} className="inline align-[-2px] text-amber-100" />}
            {i.isShiny && <Icon name="sparkle" size={18} className="inline align-[-2px] text-yellow-300" />}
          </div>
          <div className="text-[13px] text-ink-300">
            #{pad3(i.species)} · {t.common.level(i.level)} · {i.nature}
          </div>
        </div>
        <span
          className="relative mt-3 flex items-center gap-1.5 rounded-full px-3 py-1 text-[12px] font-semibold text-ink-950"
          style={{ background: b.color }}
        >
          <Icon name={b.icon} size={13} strokeWidth={3} /> {t.badges[badge].label}
        </span>
      </div>

      <div className="min-h-0 flex-1 space-y-4 overflow-auto px-5 pt-4 pb-5">
        {selectable(mon) && (
          <label className="flex min-h-[40px] cursor-pointer items-center justify-between rounded-lg bg-ink-850 px-3 text-[14px]">
            {full && !checked ? t.pokemon.noRoom : t.pokemon.include}
            <Toggle checked={checked} disabled={full && !checked} onChange={onToggle} />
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
                {r.details && r.code !== 'hm' && (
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
              <Icon name="wrench" size={14} /> {t.pokemon.fixedBefore}
            </div>
            <ul className="mt-1 space-y-0.5 text-ink-200">
              {mon.fixesApplied.map((f) => (
                <li key={f}>{f}</li>
              ))}
            </ul>
          </div>
        )}

        {mon.fixable && (badge === 'fixable' || fixed) && (
          <Button
            variant={fixed ? 'secondary' : 'primary'}
            className="w-full"
            disabled={!canFix}
            onClick={onFix}
          >
            {fixed ? t.fix.edit : t.fix.title}
          </Button>
        )}

        <div>
          <h4 className="mb-2 text-[13px] font-semibold text-ink-200">{t.pokemon.moves}</h4>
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
          <dt className="text-ink-300">{t.pokemon.location}</dt>
          <dd>
            {mon.source.box
              ? t.pokemon.inBox(mon.source.box, mon.source.slot)
              : t.pokemon.inParty(mon.source.slot)}
          </dd>
          <dt className="text-ink-300">{t.pokemon.item}</dt>
          <dd>
            {i.heldItem ?? '—'}
            {mon.item && (
              <span className="text-ink-300">
                {' '}
                {mon.item.kept ? t.pokemon.itemKept : t.pokemon.itemRemoved}
              </span>
            )}
          </dd>
          <dt className="text-ink-300">{t.pokemon.trainer}</dt>
          <dd>
            {i.otName} <span className="font-mono text-[12px] text-ink-300">{pad5(i.tid)}</span>
          </dd>
          <dt className="text-ink-300">{t.pokemon.origin}</dt>
          <dd>{i.originGame}</dd>
          <dt className="text-ink-300">{t.pokemon.language}</dt>
          <dd>{i.language}</dd>
          <dt className="text-ink-300">PID</dt>
          <dd className="font-mono text-[12px]">{i.pid.toString(16).toUpperCase().padStart(8, '0')}</dd>
          {mon.duplicateOf && (
            <>
              <dt className="text-ink-300">{t.pokemon.duplicateOf}</dt>
              <dd className="font-mono text-[12px]">{mon.duplicateOf}</dd>
            </>
          )}
        </dl>
      </div>
    </aside>
  )
}

/** Game code from the name returned by the CLI, in any language (game the Pokémon comes from). */
function originCode(name: string): string {
  return (['R', 'S', 'E', 'FR', 'LG'] as const).find((code) => gameNames(code).includes(name)) ?? ''
}

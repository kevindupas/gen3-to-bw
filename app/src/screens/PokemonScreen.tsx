import { useMemo, useState } from 'react'
import type { MonResult } from '../bindings/MonResult'
import type { SaveSummary } from '../bindings/SaveSummary'
import { Sprite } from '../components/Sprite'
import { Button, Panel, Stat } from '../components/ui'
import { BADGES, badgeOf, gameColor, monLabel, pad3, pad5, type Badge } from '../lib/ui'
import type { AppState } from '../state'

type StatusFilter = 'tous' | Badge

export function PokemonScreen({ app, onNext }: { app: AppState; onNext: () => void }) {
  const saves = app.inventory?.gen3Saves ?? []
  const [tab, setTab] = useState(0)
  const [status, setStatus] = useState<StatusFilter>('tous')
  const [shinyOnly, setShinyOnly] = useState(false)
  const [query, setQuery] = useState('')
  const [focus, setFocus] = useState<MonResult | null>(null)

  const current = saves[Math.min(tab, saves.length - 1)]
  const { mons, selected, setSelection } = app

  const matches = useMemo(() => {
    const q = query.trim().toLowerCase()
    return (m: MonResult) =>
      (status === 'tous' || badgeOf(m) === status) &&
      (!shinyOnly || m.info.isShiny) &&
      (!q ||
        m.info.speciesName.toLowerCase().includes(q) ||
        m.info.nickname.toLowerCase().includes(q) ||
        pad3(m.info.species).includes(q))
  }, [status, shinyOnly, query])

  const selectable = (m: MonResult) => m.status === 'ok' || m.status === 'inventaire'
  const counts = useMemo(() => {
    const sel = mons.filter((m) => selected.has(m.id))
    return {
      selected: sel.length,
      ok: sel.filter((m) => m.status === 'ok').length,
      refused: mons.filter((m) => m.status === 'refuse').length,
      dup: mons.filter((m) => m.status === 'doublon').length,
    }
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

  const saveMons = mons.filter((m) => m.source.saveId === current.id)
  const party = saveMons.filter((m) => m.source.box === null)
  const boxes = Array.from({ length: current.boxCount }, (_, b) => ({
    index: b + 1,
    name: current.boxNames[b] ?? `Boîte ${b + 1}`,
    mons: saveMons.filter((m) => m.source.box === b + 1),
  }))

  return (
    <div className="flex h-full min-h-0 flex-col gap-4 p-6">
      {/* Compteurs */}
      <div className="flex flex-wrap items-stretch gap-3">
        <Stat label="Sélectionnés" value={counts.selected} tone="var(--color-accent)" />
        <Stat
          label="Transférables sélectionnés"
          value={app.analysis ? counts.ok : '—'}
          tone="var(--color-ok)"
        />
        <Stat label="Refusés" value={counts.refused} tone="var(--color-bad)" />
        <Stat label="Doublons" value={counts.dup} tone="var(--color-dup)" />
        <div className="ml-auto flex items-center gap-3">
          <Button onClick={() => toggle(mons, true)}>Tout sélectionner</Button>
          <Button onClick={() => toggle(mons, false)}>Tout désélectionner</Button>
          <Button variant="primary" disabled={counts.selected === 0} onClick={onNext}>
            Aperçu Noir/Blanc →
          </Button>
        </div>
      </div>

      {/* Onglets des saves */}
      <div className="flex gap-2 border-b border-ink-700">
        {saves.map((s, i) => (
          <SaveTab key={s.id} save={s} active={s === current} onClick={() => setTab(i)} />
        ))}
      </div>

      {/* Filtres */}
      <div className="flex flex-wrap items-center gap-3">
        <select
          className="field w-60"
          value={status}
          onChange={(e) => setStatus(e.target.value as StatusFilter)}
        >
          <option value="tous">Tous les statuts</option>
          {(['ok', 'cs', 'refuse', 'doublon', 'attente'] as Badge[]).map((b) => (
            <option key={b} value={b}>
              {BADGES[b].icon} {BADGES[b].label}
            </option>
          ))}
        </select>
        <input
          className="field w-72 pr-3"
          placeholder="Rechercher une espèce, un surnom, un n°…"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        <label className="flex min-h-[34px] cursor-pointer items-center gap-2 rounded-lg border border-ink-600 px-3 text-[13px]">
          <input type="checkbox" checked={shinyOnly} onChange={(e) => setShinyOnly(e.target.checked)} />
          Chromatiques uniquement ✨
        </label>
        <div className="ml-auto flex gap-2">
          <Button variant="ghost" onClick={() => toggle(saveMons, true)}>
            Tout cocher dans cette save
          </Button>
          <Button variant="ghost" onClick={() => toggle(saveMons, false)}>
            Tout décocher dans cette save
          </Button>
        </div>
      </div>

      <div className="flex min-h-0 flex-1 gap-4">
        <div className="min-h-0 flex-1 space-y-5 overflow-auto pr-2">
          {party.length > 0 && (
            <BoxSection
              title="Équipe"
              mons={party}
              columns={6}
              slots={6}
              matches={matches}
              app={app}
              onFocus={setFocus}
              focus={focus}
              onToggleAll={toggle}
            />
          )}
          <div className="grid grid-cols-[repeat(auto-fill,minmax(420px,1fr))] gap-5">
            {boxes.map((b) => (
              <BoxSection
                key={b.index}
                title={`${b.name}`}
                subtitle={b.name !== `Boîte ${b.index}` ? `Boîte ${b.index}` : undefined}
                mons={b.mons}
                columns={6}
                slots={30}
                matches={matches}
                app={app}
                onFocus={setFocus}
                focus={focus}
                onToggleAll={toggle}
              />
            ))}
          </div>
        </div>
        <DetailPanel mon={focus} />
      </div>
    </div>
  )
}

function SaveTab({ save, active, onClick }: { save: SaveSummary; active: boolean; onClick: () => void }) {
  const c = gameColor(save.game)
  return (
    <button
      type="button"
      onClick={onClick}
      className={`-mb-px flex min-h-[40px] items-center gap-2 rounded-t-lg border border-b-0 px-4 text-[13px] transition ${
        active
          ? 'border-ink-600 bg-ink-900 text-ink-100'
          : 'border-transparent text-ink-300 hover:text-ink-100'
      }`}
    >
      <span className="h-3 w-3 rounded-full" style={{ background: c.bg }} />
      <span className="font-medium">{save.gameName}</span>
      <span className="text-ink-300">· {save.trainerName}</span>
    </button>
  )
}

function BoxSection({
  title,
  subtitle,
  mons,
  columns,
  slots,
  matches,
  app,
  focus,
  onFocus,
  onToggleAll,
}: {
  title: string
  subtitle?: string
  mons: MonResult[]
  columns: number
  slots: number
  matches: (m: MonResult) => boolean
  app: AppState
  focus: MonResult | null
  onFocus: (m: MonResult) => void
  onToggleAll: (list: MonResult[], on: boolean) => void
}) {
  const bySlot = new Map(mons.map((m) => [m.source.slot, m]))
  const selectable = mons.filter((m) => m.status === 'ok' || m.status === 'inventaire')
  const allOn = selectable.length > 0 && selectable.every((m) => app.selected.has(m.id))

  return (
    <Panel className="p-3">
      <header className="mb-2 flex items-center justify-between px-1">
        <label className="flex cursor-pointer items-center gap-2">
          <input
            type="checkbox"
            checked={allOn}
            disabled={selectable.length === 0}
            onChange={(e) => onToggleAll(mons, e.target.checked)}
          />
          <span className="font-semibold">{title}</span>
          {subtitle && <span className="text-[12px] text-ink-300">{subtitle}</span>}
        </label>
        <span className="text-[12px] text-ink-300">{mons.length} Pokémon</span>
      </header>
      <div
        className="box-bg grid gap-1.5 rounded-lg p-1.5"
        style={{ gridTemplateColumns: `repeat(${columns}, 1fr)` }}
      >
        {Array.from({ length: slots }, (_, i) => {
          const m = bySlot.get(i + 1)
          if (!m) return <div key={i} className="aspect-square rounded-md bg-ink-950/40" />
          return (
            <MonCell
              key={m.id}
              mon={m}
              dim={!matches(m)}
              checked={app.selected.has(m.id)}
              focused={focus?.id === m.id}
              onFocus={() => onFocus(m)}
              onToggle={(on) => onToggleAll([m], on)}
            />
          )
        })}
      </div>
    </Panel>
  )
}

function MonCell({
  mon,
  dim,
  checked,
  focused,
  onFocus,
  onToggle,
}: {
  mon: MonResult
  dim: boolean
  checked: boolean
  focused: boolean
  onFocus: () => void
  onToggle: (on: boolean) => void
}) {
  const badge = badgeOf(mon)
  const b = BADGES[badge]
  const selectable = mon.status === 'ok' || mon.status === 'inventaire'
  return (
    <div
      role="button"
      tabIndex={0}
      onMouseEnter={onFocus}
      onFocus={onFocus}
      onClick={() => selectable && onToggle(!checked)}
      onKeyDown={(e) => e.key === ' ' && selectable && onToggle(!checked)}
      title={`${monLabel(mon)} : ${b.label}`}
      className={`relative flex aspect-square cursor-pointer flex-col items-center justify-center overflow-hidden rounded-md border p-1 transition ${
        dim ? 'opacity-25' : ''
      } ${focused ? 'ring-2 ring-accent' : ''} ${
        checked ? 'border-accent bg-accent/15' : 'border-ink-700 bg-ink-800 hover:border-ink-500'
      }`}
    >
      <span className="absolute top-0.5 left-1 text-[11px]">{b.icon}</span>
      {mon.info.isShiny && <span className="absolute top-0.5 right-1 text-[11px]">✨</span>}
      <Sprite species={mon.info.species} shiny={mon.info.isShiny} name={mon.info.speciesName} size={48} />
      <span className="text-[10px] text-ink-300">N.{mon.info.level}</span>
    </div>
  )
}

function DetailPanel({ mon }: { mon: MonResult | null }) {
  if (!mon) {
    return (
      <Panel className="flex w-[340px] shrink-0 items-center justify-center p-6 text-center text-ink-300">
        Survole un Pokémon pour voir sa fiche et la raison exacte de son statut.
      </Panel>
    )
  }
  const i = mon.info
  const b = BADGES[badgeOf(mon)]
  return (
    <Panel className="rise w-[340px] shrink-0 overflow-auto p-5">
      <div className="flex items-center gap-4">
        <div className="flex h-20 w-20 items-center justify-center rounded-xl bg-ink-800">
          <Sprite species={i.species} shiny={i.isShiny} name={i.speciesName} size={80} />
        </div>
        <div className="min-w-0">
          <div className="truncate text-lg font-semibold">{monLabel(mon)}</div>
          <div className="text-[13px] text-ink-300">
            #{pad3(i.species)} · N.{i.level} {i.isShiny && '· ✨ chromatique'}
          </div>
          <div className="mt-1 text-[13px] font-medium" style={{ color: b.color }}>
            {b.icon} {b.label}
          </div>
        </div>
      </div>

      {mon.reasons.length > 0 && (
        <div className="mt-4 space-y-2">
          {mon.reasons.map((r, k) => (
            <div key={k} className="rounded-lg border border-ink-700 bg-ink-850 p-3 text-[13px]">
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

      <dl className="mt-4 grid grid-cols-[110px_1fr] gap-x-3 gap-y-1.5 text-[13px]">
        <dt className="text-ink-300">Emplacement</dt>
        <dd>
          {mon.source.box
            ? `Boîte ${mon.source.box}, n° ${mon.source.slot}`
            : `Équipe, n° ${mon.source.slot}`}
        </dd>
        <dt className="text-ink-300">Nature</dt>
        <dd>{i.nature}</dd>
        <dt className="text-ink-300">Objet</dt>
        <dd>
          {i.heldItem ?? '—'}
          {mon.item && (
            <span className="text-ink-300">{mon.item.kept ? ' (conservé)' : ' (retiré au transfert)'}</span>
          )}
        </dd>
        <dt className="text-ink-300">Capacités</dt>
        <dd>
          {i.moves.map((mv) => (
            <span key={mv.id} className={mon.hmMoves.includes(mv.name) ? 'text-warn' : ''}>
              {mv.name}
              <br />
            </span>
          ))}
        </dd>
        <dt className="text-ink-300">Dresseur</dt>
        <dd>
          {i.otName}{' '}
          <span className="font-mono text-ink-300">
            ({pad5(i.tid)}/{pad5(i.sid)})
          </span>
        </dd>
        <dt className="text-ink-300">Jeu d'origine</dt>
        <dd>{i.originGame}</dd>
        <dt className="text-ink-300">Langue</dt>
        <dd>{i.language}</dd>
        <dt className="text-ink-300">PID</dt>
        <dd className="font-mono">{i.pid.toString(16).toUpperCase().padStart(8, '0')}</dd>
        {mon.duplicateOf && (
          <>
            <dt className="text-ink-300">Doublon de</dt>
            <dd className="font-mono text-[12px]">{mon.duplicateOf}</dd>
          </>
        )}
      </dl>
    </Panel>
  )
}

import { save } from '@tauri-apps/plugin-dialog'
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { api, errorMessage } from '../api'
import type { ConsoleOrigin } from '../bindings/ConsoleOrigin'
import type { ConsoleUpload } from '../bindings/ConsoleUpload'
import type { MonResult } from '../bindings/MonResult'
import type { ReportDocument } from '../bindings/ReportDocument'
import type { SaveSummary } from '../bindings/SaveSummary'
import type { TransporterPlan } from '../bindings/TransporterPlan'
import { GameEmblem } from '../components/GameEmblem'
import { Icon, type IconName } from '../components/Icon'
import { EggBadge, Sprite } from '../components/Sprite'
import { Alert, Button, Modal, Spinner } from '../components/ui'
import { gameInfo } from '../lib/games'
import { fileName, monLabel } from '../lib/ui'
import { playSound, unlockSound } from '../lib/sound'
import type { AppState } from '../state'

export function TransferScreen({ app }: { app: AppState }) {
  const sim = app.simulation
  const [output, setOutput] = useState<string | null>(null)
  const [note, setNote] = useState<string | null>(null)

  // « Libérer la boîte 1 » depuis cet écran : la simulation est relancée avec l'option, une seule fois.
  const freeing = useRef(false)
  const { simulate, busy, startBox } = app
  useEffect(() => {
    if (!freeing.current || startBox !== 1 || busy) return
    freeing.current = false
    void simulate()
  }, [startBox, busy, simulate])

  if (app.result?.apply)
    return (
      <DoneScreen
        doc={app.result}
        gen3={app.inventory?.gen3Saves ?? []}
        notify={app.notify}
        origin={
          app.plugin3ds && app.bwConsole && app.bwConsole.path === app.saves.bw ? app.bwConsole.origin : null
        }
      />
    )

  const bw = app.inventory?.bwSave ?? null
  const gen3 = app.inventory?.gen3Saves ?? []
  const s = sim?.summary ?? null
  const blocking = !!s && s.missing > 0
  const nationalDex = sim?.nationalDexUnlocked ?? bw?.nationalDex ?? null
  const simulating = !!app.busy?.startsWith('Simulation')
  const count = s?.transferred ?? app.selected.size
  const tp = sim?.transporterPlan ?? null
  const box1 = tp?.box1Occupied ?? app.inventory?.bwBoxes?.[0]?.occupied.length ?? null
  const movedTo = tp?.box1MovedTo ?? null
  // Déplacement prévu mais pas encore simulé : ni bon ni mauvais.
  const box1Pending = !tp && app.startBox === 1 && !!box1

  const chooseOutput = async () => {
    if (!app.saves.bw) return
    try {
      const suggested = await api.defaultOutputPath(app.saves.bw)
      const picked = await save({
        title: 'Enregistrer la save Noir/Blanc modifiée',
        defaultPath: suggested,
        filters: [{ name: 'Save', extensions: ['sav'] }],
      })
      if (!picked) return
      if (picked === app.saves.bw) {
        setNote("C'est ta save d'origine : choisis un autre nom, elle ne doit jamais être écrasée.")
        return
      }
      setNote(null)
      setOutput(picked)
    } catch (e) {
      setNote(errorMessage(e))
    }
  }

  return (
    <div className="h-full overflow-auto">
      <div className="space-y-5 p-4 @4xl:p-6">
        <Hero gen3={gen3} bw={bw} count={count} simulated={!!s} />

        <div className="grid grid-cols-1 items-start gap-5 @5xl:grid-cols-[minmax(0,1fr)_340px]">
          {/* ---- Colonne gauche : contrôles avant écriture ---- */}
          <aside className="space-y-4 @5xl:sticky @5xl:top-6 @5xl:order-2">
            <Card>
              <h3 className="mb-3 text-[13px] font-semibold text-ink-200">Avant d'écrire</h3>
              <ul className="space-y-2.5">
                <Check
                  state={s ? 'ok' : 'todo'}
                  title="Simulation"
                  text={s ? 'Faite sur ta sélection actuelle.' : 'Rien n’est écrit pendant la simulation.'}
                />
                <Check
                  state={!s ? 'todo' : blocking ? 'bad' : 'ok'}
                  title="Place dans les boîtes"
                  text={
                    !s
                      ? `À partir de la boîte ${app.startBox}.`
                      : blocking
                        ? `Il manque ${s.missing} emplacement${s.missing > 1 ? 's' : ''} : vide des boîtes entières en jeu.`
                        : tp
                          ? `${tp.passCount} boîte${tp.passCount > 1 ? 's' : ''} vide${tp.passCount > 1 ? 's' : ''} remplie${tp.passCount > 1 ? 's' : ''}, une par passage Poké Transporter.`
                          : 'Boîtes entièrement vides uniquement.'
                  }
                />
                <Check
                  state={box1 === null || box1Pending ? 'todo' : box1 === 0 || movedTo ? 'ok' : 'warn'}
                  title={box1 && !movedTo && !box1Pending ? 'Boîte 1 à libérer' : 'Boîte 1'}
                  text={
                    movedTo
                      ? `Libérée : ses ${box1} Pokémon vont dans la boîte ${movedTo}, inchangés.`
                      : box1Pending
                        ? `Ses ${box1} Pokémon seront déplacés, inchangés, dans une boîte vide.`
                        : box1
                          ? app.startBox === 1
                            ? `Impossible de déplacer ses ${box1} Pokémon : pas assez de boîtes vides. Décoche des Pokémon 3G.`
                            : `Tes ${box1} Pokémon de ${bw?.gameName ?? 'Noir/Blanc'} y sont encore. Poké Transporter envoie toute la boîte 1 : ils partiraient aussi. Clique ici pour les ranger, inchangés, dans une boîte vide.`
                          : 'Vide : c’est la seule boîte que Poké Transporter envoie.'
                  }
                  action={
                    box1 && app.startBox !== 1 ? (
                      <Button
                        variant="primary"
                        className="mt-2"
                        disabled={!!app.busy || app.selected.size === 0}
                        onClick={() => {
                          freeing.current = true
                          app.setStartBox(1)
                        }}
                      >
                        <Icon name="box" size={16} /> Libérer la boîte 1
                      </Button>
                    ) : null
                  }
                />
                <Check
                  state={nationalDex === null ? 'todo' : nationalDex ? 'ok' : 'bad'}
                  title="Pokédex National"
                  text={
                    nationalDex === false
                      ? 'Non débloqué : le Labo de Poké Transfert est fermé en jeu.'
                      : 'Débloqué : le Labo de Poké Transfert est accessible.'
                  }
                />
                <Check
                  state="ok"
                  title="Saves d’origine"
                  text="Jamais modifiées, copiées avant chaque traitement."
                />
                <Check state="ok" title="Vérification" text="La save écrite est relue Pokémon par Pokémon." />
              </ul>
            </Card>

            <div className="space-y-2.5">
              <Button
                variant="secondary"
                className="min-h-[44px] w-full text-[14px]"
                onClick={() => void app.simulate()}
                disabled={!!app.busy || app.selected.size === 0}
              >
                {simulating ? <Spinner /> : <Icon name={s ? 'refresh' : 'play'} size={16} />}
                {s ? 'Relancer la simulation' : 'Lancer la simulation'}
              </Button>
              <button
                type="button"
                onClick={() => void chooseOutput()}
                disabled={!s || blocking || !!app.busy}
                className="flex min-h-[44px] w-full items-center justify-center gap-2.5 rounded-lg bg-accent text-[14px] font-semibold text-ink-950 transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-35"
              >
                <Icon name="sd" size={18} strokeWidth={2.2} />
                Écrire la save Noir/Blanc…
              </button>
              {!s && (
                <p className="px-1 text-center text-[12px] text-ink-300">
                  Simule d’abord pour débloquer l’écriture.
                </p>
              )}
            </div>
            {note && <Alert tone="warn">{note}</Alert>}
          </aside>

          {/* ---- Colonne droite : résultat ---- */}
          <main className="min-w-0 space-y-5 @5xl:order-1">
            {!s || !sim ? (
              <EmptyState busy={simulating} count={app.selected.size} />
            ) : (
              <Results sim={sim} gen3={gen3} />
            )}
          </main>
        </div>
      </div>

      {output && sim && s && (
        <ConfirmWrite
          output={output}
          sim={sim}
          gen3={gen3}
          bw={bw}
          busy={!!app.busy}
          onCancel={() => setOutput(null)}
          onConfirm={async () => {
            const doc = await app.write(output)
            if (doc) setOutput(null)
          }}
        />
      )}
    </div>
  )
}

/* ------------------------------------------------------------------ */

function Hero({
  gen3,
  bw,
  count,
  simulated,
}: {
  gen3: SaveSummary[]
  bw: SaveSummary | null
  count: number
  simulated: boolean
}) {
  const src = gameInfo(gen3[0]?.game ?? 'E')
  return (
    <section className="relative rounded-xl border border-ink-700 bg-ink-900 px-6 py-5">
      <div className="relative grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-4 @4xl:gap-8">
        {/* Saves 3G */}
        <div className="flex min-w-0 items-center gap-4">
          <div className="flex shrink-0 -space-x-6">
            {gen3.slice(0, 4).map((g, i) => (
              <div key={g.id} style={{ zIndex: 10 - i }}>
                <GameEmblem game={g.game} size={72} />
              </div>
            ))}
          </div>
          <div className="min-w-0">
            <div className="text-[13px] font-semibold text-ink-200">
              Depuis {gen3.length > 1 ? `${gen3.length} saves 3G` : 'la save 3G'}
            </div>
            <div className="truncate text-xl font-bold">{gen3.map((g) => g.gameName).join(' · ')}</div>
            <div className="truncate text-[13px] text-ink-300">
              {[...new Set(gen3.map((g) => g.trainerName))].join(', ')}
            </div>
          </div>
        </div>

        {/* Trajet */}
        <div className="flex w-[min(340px,30cqw)] flex-col items-center">
          <div className="text-[36px] leading-none font-bold text-ink-100 tabular-nums">{count}</div>
          <div className="mt-1 text-[13px] text-ink-300">
            Pokémon {simulated ? 'prêts à partir' : 'sélectionnés'}
          </div>
          <div className="relative mt-4 w-full">
            <div className="h-px w-full bg-ink-600" />
            <div className="absolute inset-x-0 -top-[9px] flex justify-between">
              <Stop label="3G" color={src.from} />
              <Stop label="4G" sub="Parc des Amis" color="#8aa0c8" />
              <Stop label="5G" sub="Poké Transfert" color="#4fc3f7" />
            </div>
          </div>
          <div className="mt-8 text-[11px] text-ink-300">
            Conversion officielle simulée, légalité vérifiée
          </div>
        </div>

        {/* Save Noir/Blanc */}
        <div className="flex min-w-0 items-center justify-end gap-4 text-right">
          <div className="min-w-0">
            <div className="text-[13px] font-semibold text-ink-200">Vers</div>
            <div className="truncate text-xl font-bold">{bw?.gameName ?? 'Noir/Blanc'}</div>
            <div className="truncate text-[13px] text-ink-300">{bw?.trainerName}</div>
          </div>
          <GameEmblem game={bw?.game ?? 'B'} size={72} />
        </div>
      </div>
    </section>
  )
}

function Stop({ label, sub, color }: { label: string; sub?: string; color: string }) {
  return (
    <div className="flex w-0 flex-col items-center first:items-start last:items-end">
      <span
        className="flex h-[21px] min-w-[34px] items-center justify-center rounded-full px-2 text-[11px] font-bold text-ink-950 shadow"
        style={{ background: color }}
      >
        {label}
      </span>
      {sub && <span className="mt-1 text-[10px] whitespace-nowrap text-ink-300">{sub}</span>}
    </div>
  )
}

function Card({ children, className = '' }: { children: ReactNode; className?: string }) {
  return (
    <section className={`rounded-xl border border-ink-700 bg-ink-900 p-5 ${className}`}>{children}</section>
  )
}

function Check({
  state,
  title,
  text,
  action,
}: {
  state: 'ok' | 'todo' | 'bad' | 'warn'
  title: string
  text: string
  action?: ReactNode
}) {
  const style = {
    ok: 'bg-ok/15 text-ok ring-ok/40',
    bad: 'bg-bad/15 text-bad ring-bad/40',
    warn: 'bg-warn/15 text-warn ring-warn/40',
    todo: 'bg-ink-800 text-ink-300 ring-ink-600',
  }[state]
  const icon: IconName = { ok: 'check', bad: 'x', warn: 'warning', todo: 'hourglass' }[state] as IconName
  return (
    <li className="flex gap-3">
      <span
        className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full ring-1 ${style}`}
      >
        <Icon name={icon} size={14} strokeWidth={2.6} />
      </span>
      <div className="min-w-0">
        <div className="text-[13px] font-semibold">{title}</div>
        <div className="text-[12px] leading-snug text-ink-300">{text}</div>
        {action}
      </div>
    </li>
  )
}

function EmptyState({ busy, count }: { busy: boolean; count: number }) {
  return (
    <Card className="flex min-h-[360px] flex-col items-center justify-center text-center">
      <div className="flex h-20 w-20 items-center justify-center rounded-3xl bg-accent/10 text-accent ring-1 ring-accent/30">
        {busy ? <Spinner /> : <Icon name="play" size={34} />}
      </div>
      <h3 className="mt-5 text-xl font-bold">{busy ? 'Simulation en cours…' : 'Prêt pour la simulation'}</h3>
      <p className="mt-2 max-w-md text-[13px] leading-relaxed text-ink-300">
        Chacun des {count} Pokémon cochés est converti comme par le Parc des Amis puis le Poké Transfert,
        vérifié par l’analyse de légalité, puis placé dans un emplacement vide de ta save Noir/Blanc. Rien
        n’est écrit.
      </p>
    </Card>
  )
}

/* ------------------------------------------------------------------ */

function Results({ sim, gen3 }: { sim: ReportDocument; gen3: SaveSummary[] }) {
  const s = sim.summary!
  const fixed = sim.mons.filter((m) => m.status === 'ok' && m.fixesApplied.length > 0).length
  const shiny = sim.mons.filter((m) => m.status === 'ok' && m.info.isShiny).length
  const warnings = sim.warnings.filter(
    (w) => !w.includes('Pokédex National') && !w.includes('Pas assez de place') && !w.includes('boîte 1'),
  )
  const passes = sim.transporterPlan?.passCount ?? 0

  return (
    <>
      <div className="grid grid-cols-2 gap-3 @3xl:grid-cols-3 @7xl:grid-cols-6">
        <Tile
          icon="check"
          label="À transférer"
          value={s.transferred}
          color="var(--color-ok)"
          hint={fixed ? `dont ${fixed} corrigé${fixed > 1 ? 's' : ''}` : undefined}
        />
        <Tile icon="sparkle" label="Chromatiques" value={shiny} color="#fde047" />
        <Tile icon="x" label="Refusés" value={s.refused} color="var(--color-bad)" />
        <Tile icon="swap" label="Doublons ignorés" value={s.duplicates} color="var(--color-dup)" />
        <Tile icon="bag" label="Objets retirés" value={s.itemsRemoved} color="var(--color-ink-200)" />
        <Tile
          icon="cloud"
          label="Passages Transporter"
          value={passes}
          color="#4fc3f7"
          hint={passes ? '30 Pokémon max. chacun' : undefined}
        />
      </div>

      {warnings.map((w) => (
        <Alert key={w} tone="warn">
          {w}
        </Alert>
      ))}

      <Card>
        <h3 className="mb-4 text-[13px] font-semibold text-ink-200">Par save</h3>
        <div className="space-y-4">
          {s.perSave.map((c) => {
            const g = gen3.find((x) => x.id === c.saveId)
            const total = Math.max(1, c.ok + c.refused + c.duplicates + c.notSelected)
            const parts = [
              { n: c.ok, color: 'var(--color-ok)', label: 'transférés' },
              { n: c.duplicates, color: 'var(--color-dup)', label: 'doublons' },
              { n: c.refused, color: 'var(--color-bad)', label: 'refusés' },
              { n: c.notSelected, color: 'var(--color-ink-600)', label: 'non cochés' },
            ].filter((p) => p.n > 0)
            return (
              <div key={c.saveId} className="flex items-center gap-4">
                <GameEmblem game={g?.game ?? ''} size={44} />
                <div className="min-w-0 flex-1">
                  <div className="flex items-baseline justify-between gap-3">
                    <span className="truncate font-semibold">
                      {g?.gameName ?? c.saveId}{' '}
                      <span className="font-normal text-ink-300">· {g?.trainerName}</span>
                    </span>
                    <span className="shrink-0 text-[13px] font-semibold text-ok tabular-nums">{c.ok}</span>
                  </div>
                  <div className="mt-2 flex h-2 gap-[2px] overflow-hidden rounded-full">
                    {parts.map((p) => (
                      <div key={p.label} style={{ width: `${(100 * p.n) / total}%`, background: p.color }} />
                    ))}
                  </div>
                  <div className="mt-1.5 flex flex-wrap gap-x-4 text-[11px] text-ink-300">
                    {parts.map((p) => (
                      <span key={p.label} className="flex items-center gap-1.5">
                        <span className="h-1.5 w-1.5 rounded-full" style={{ background: p.color }} />
                        {p.n} {p.label}
                      </span>
                    ))}
                  </div>
                </div>
              </div>
            )
          })}
        </div>
      </Card>

      <Placement sim={sim} />
    </>
  )
}

function Tile({
  icon,
  label,
  value,
  color,
  hint,
}: {
  icon: IconName
  label: string
  value: number
  color: string
  hint?: string
}) {
  return (
    <div className="rounded-xl border border-ink-700 bg-ink-900 px-4 py-3.5">
      <div className="flex items-center gap-1.5 truncate text-[13px] font-semibold text-ink-200">
        <span style={{ color }}>
          <Icon name={icon} size={14} strokeWidth={2.4} />
        </span>
        {label}
      </div>
      <div className="mt-1.5 text-[26px] leading-none font-bold tabular-nums" style={{ color }}>
        {value}
      </div>
      <div className="mt-1 h-4 text-[11px] text-ink-300">{hint}</div>
    </div>
  )
}

/** Les boîtes Noir/Blanc qui reçoivent des Pokémon : déjà présents en gris, arrivées en couleur. */
function Placement({ sim }: { sim: ReportDocument }) {
  const slots = sim.bwSave?.boxSlotCount || 30
  const byBox = useMemo(() => {
    const map = new Map<number, Map<number, MonResult>>()
    for (const m of sim.mons) {
      if (m.status !== 'ok' || !m.target) continue
      if (!map.has(m.target.box)) map.set(m.target.box, new Map())
      map.get(m.target.box)!.set(m.target.slot, m)
    }
    return [...map.entries()].sort((a, b) => a[0] - b[0])
  }, [sim])
  const boxes = new Map((sim.bwBoxes ?? []).map((b) => [b.box, b]))
  const passes = new Map((sim.transporterPlan?.passes ?? []).map((p) => [p.box, p]))

  return (
    <Card>
      <div className="mb-4 flex items-baseline justify-between">
        <h3 className="text-[13px] font-semibold text-ink-200">Où ils arrivent</h3>
        <span className="text-[12px] text-ink-300">
          {byBox.length} boîte{byBox.length > 1 ? 's' : ''} vide{byBox.length > 1 ? 's' : ''},{' '}
          {sim.transporterPlan?.keepBoxNames ? 'noms gardés' : 'renommées « Envoi 1 »…'} · une par passage Poké Transporter
        </span>
      </div>
      <div className="grid grid-cols-[repeat(auto-fill,minmax(250px,1fr))] gap-4">
        {byBox.map(([box, incoming]) => {
          const b = boxes.get(box)
          const pass = passes.get(box)
          const occupied = new Map((b?.occupied ?? []).map((o) => [o.slot, o]))
          return (
            <div key={box} className="rounded-xl bg-ink-850/80 p-3 ring-1 ring-ink-700">
              <div className="mb-2 flex items-center justify-between px-0.5 text-[12px]">
                <span className="flex min-w-0 items-center gap-1.5 font-semibold">
                  <Icon name="box" size={14} className="text-ink-300" />
                  <span className="truncate">
                    {pass ? `« ${pass.boxName} »` : (b?.name ?? `Boîte ${box}`)}
                    <span className="font-normal text-ink-300"> · boîte {box}</span>
                  </span>
                </span>
                <span className="rounded-full bg-accent/15 px-2 py-0.5 font-semibold text-accent">
                  +{incoming.size}
                </span>
              </div>
              <div className="box-bg grid grid-cols-6 gap-1 rounded-lg p-1">
                {Array.from({ length: slots }, (_, i) => {
                  const n = incoming.get(i + 1)
                  const o = occupied.get(i + 1)
                  if (n)
                    return (
                      <div
                        key={i}
                        title={`${monLabel(n)} · N.${n.info.level}`}
                        className="flex aspect-square items-center justify-center rounded-md bg-accent/15 ring-1 ring-accent/50"
                      >
                        <Sprite
                          species={n.info.species}
                          shiny={n.info.isShiny}
                          name={n.info.speciesName}
                          size={34}
                        />
                      </div>
                    )
                  if (o)
                    return (
                      <div
                        key={i}
                        title={`Déjà là : ${o.isEgg ? `Œuf (${o.speciesName})` : o.speciesName}`}
                        className="relative flex aspect-square items-center justify-center rounded-md bg-ink-700/50"
                      >
                        <Sprite species={o.species} shiny={o.isShiny} name={o.speciesName} size={30} dim />
                        {o.isEgg && <EggBadge size={14} />}
                      </div>
                    )
                  return <div key={i} className="aspect-square rounded-md bg-ink-950/50" />
                })}
              </div>
            </div>
          )
        })}
      </div>
    </Card>
  )
}

/* ------------------------------------------------------------------ */

function ConfirmWrite({
  output,
  sim,
  gen3,
  bw,
  busy,
  onCancel,
  onConfirm,
}: {
  output: string
  sim: ReportDocument
  gen3: SaveSummary[]
  bw: SaveSummary | null
  busy: boolean
  onCancel: () => void
  onConfirm: () => Promise<void>
}) {
  const s = sim.summary!
  const passes = sim.transporterPlan?.passes ?? []
  const moved = sim.transporterPlan?.box1MovedTo ?? null
  const items: { icon: IconName; text: ReactNode }[] = [
    {
      icon: 'box',
      text: (
        <>
          <strong className="text-ok">{s.transferred} Pokémon</strong> ajoutés dans {passes.length} boîte
          {passes.length > 1 ? 's' : ''} vide{passes.length > 1 ? 's' : ''} à partir de la boîte{' '}
          {passes[0]?.box ?? sim.startBox}. Aucun Pokémon existant n’est modifié.
        </>
      ),
    },
    {
      icon: 'cloud',
      text: sim.transporterPlan?.keepBoxNames ? (
        'Tes noms de boîtes sont gardés. Une boîte par passage Poké Transporter.'
      ) : (
        <>
          Ces boîtes sont renommées{' '}
          <strong>
            {passes.length > 2
              ? `« ${passes[0].boxName} » à « ${passes[passes.length - 1].boxName} »`
              : passes.map((p) => `« ${p.boxName} »`).join(' et ')}
          </strong>{' '}
          : une par passage Poké Transporter.
        </>
      ),
    },
    ...(moved
      ? [
          {
            icon: 'swap' as const,
            text: `Les ${sim.transporterPlan!.box1Occupied} Pokémon de la boîte 1 sont déplacés, inchangés, dans la boîte ${moved}.`,
          },
        ]
      : []),
    {
      icon: 'book',
      text: 'Pokédex mis à jour (vu + capturé), comme par la vraie voie. Rien d’autre ne change.',
    },
    {
      icon: 'shield',
      text: 'Ta save d’origine n’est pas modifiée ; une copie de sauvegarde est faite avant.',
    },
    { icon: 'refresh', text: 'La save écrite est relue et vérifiée Pokémon par Pokémon.' },
  ]
  return (
    <Modal
      title="Écrire la save Noir/Blanc ?"
      onClose={busy ? undefined : onCancel}
      footer={
        <>
          <Button variant="ghost" onClick={onCancel} disabled={busy}>
            Annuler
          </Button>
          <Button variant="primary" onClick={() => void onConfirm()} disabled={busy}>
            {busy ? <Spinner /> : <Icon name="sd" size={16} />}
            Écrire {s.transferred} Pokémon
          </Button>
        </>
      }
    >
      <div className="mb-5 flex items-center justify-center gap-5 rounded-2xl bg-ink-850 py-4">
        <div className="flex -space-x-4">
          {gen3.slice(0, 3).map((g) => (
            <GameEmblem key={g.id} game={g.game} size={48} />
          ))}
        </div>
        <Icon name="arrow-right" size={22} className="text-ink-300" />
        <GameEmblem game={bw?.game ?? 'B'} size={48} />
      </div>
      <ul className="space-y-3 text-[13px]">
        {items.map((it, k) => (
          <li key={k} className="flex gap-3">
            <Icon name={it.icon} size={18} className="mt-0.5 text-accent" />
            <span className="leading-relaxed">{it.text}</span>
          </li>
        ))}
        <li className="flex gap-3">
          <Icon name="file" size={18} className="mt-0.5 text-accent" />
          <span className="min-w-0">
            Fichier écrit : <span className="font-mono text-accent">{fileName(output)}</span>
            <span className="block truncate font-mono text-[11px] text-ink-300">{output}</span>
          </span>
        </li>
      </ul>
    </Modal>
  )
}

/* ------------------------------------------------------------------ */

function DoneScreen({
  doc,
  gen3,
  origin,
  notify,
}: {
  doc: ReportDocument
  gen3: SaveSummary[]
  origin: ConsoleOrigin | null
  notify: AppState['notify']
}) {
  const a = doc.apply!
  const [err, setErr] = useState<string | null>(null)
  const run = (p: Promise<void>) => p.catch((e) => setErr(errorMessage(e)))
  const arrivals = doc.mons.filter((m) => m.status === 'ok').slice(0, 24)
  const [sent, setSent] = useState<ConsoleUpload | null>(null)
  const [sending, setSending] = useState(false)
  const [sendErr, setSendErr] = useState<string | null>(null)

  const send = async () => {
    if (!origin) return
    unlockSound()
    setSending(true)
    setSendErr(null)
    try {
      const up = await api.consoleUpload(origin, a.outputPath)
      setSent(up)
      notify(`Save envoyée sur la 3DS et vérifiée : « ${up.backup} » dans Checkpoint.`)
      playSound('success')
    } catch (e) {
      setSendErr(errorMessage(e))
      playSound('error')
    } finally {
      setSending(false)
    }
  }

  const gameName = doc.bwSave?.gameName ?? 'ton jeu'
  const steps: { icon: IconName; title: string; text: ReactNode }[] = [
    sent
      ? {
          icon: 'check',
          title: 'Save envoyée sur la 3DS',
          text: (
            <>
              Nouvelle sauvegarde Checkpoint <span className="font-mono text-accent">{sent.backup}</span>, vérifiée
              octet par octet. L’ancienne est intacte.
            </>
          ),
        }
      : {
      icon: 'sd',
      title: 'Copie sur la carte SD',
      text: (
        <>
          Mets <span className="font-mono text-accent">{fileName(a.outputPath)}</span> dans le dossier
          Checkpoint de ta cartouche, sous le nom de la save d’origine.
        </>
      ),
    },
    {
      icon: 'refresh',
      title: 'Restore dans Checkpoint',
      text: sent ? (
        <>
          Checkpoint → {gameName} → <span className="font-mono text-accent">{sent.backup}</span> → Restore.
        </>
      ) : (
        'Sélectionne ce dossier puis Restore sur la cartouche.'
      ),
    },
    {
      icon: 'gamepad',
      title: 'Vérifie en jeu',
      text:
        doc.transporterPlan?.passes[0]?.box === 1
          ? 'Lance le jeu, regarde tes boîtes : le premier envoi est déjà dans la boîte 1.'
          : 'Lance le jeu, regarde tes boîtes remplies, vide la boîte 1, puis sauvegarde.',
    },
    {
      icon: 'cloud',
      title: 'Direction Écarlate/Violet',
      text: 'Un passage Poké Transporter par boîte (ci-dessous), puis Pokémon Bank → HOME → Écarlate/Violet.',
    },
  ]

  return (
    <div className="h-full overflow-auto">
      <div className="flex flex-col gap-5 p-6">
        <section className="rise relative rounded-xl border border-ink-700 bg-ink-900 px-8 py-8 text-center">
          <div className="relative">
            <div
              className={`mx-auto flex h-16 w-16 items-center justify-center rounded-full ring-2 ${
                a.verified ? 'bg-ok/20 text-ok ring-ok/40' : 'bg-bad/20 text-bad ring-bad/40'
              }`}
            >
              <Icon name={a.verified ? 'check' : 'x'} size={32} strokeWidth={2.6} />
            </div>
            <h2 className="mt-5 text-2xl font-bold">
              {a.verified ? `${a.written} Pokémon écrits et vérifiés` : 'La vérification a échoué'}
            </h2>
            <p className="mt-2 text-[13px] text-ink-300">
              {gen3.map((g) => g.gameName).join(', ')} → {doc.bwSave?.gameName}
            </p>
            {a.verified && arrivals.length > 0 && (
              <div className="mt-5 flex flex-wrap justify-center gap-1">
                {arrivals.map((m) => (
                  <Sprite
                    key={m.id}
                    species={m.info.species}
                    shiny={m.info.isShiny}
                    name={m.info.speciesName}
                    size={44}
                  />
                ))}
                {a.written > arrivals.length && (
                  <span className="flex h-11 items-center px-2 text-[13px] text-ink-300">
                    +{a.written - arrivals.length}
                  </span>
                )}
              </div>
            )}
            <div className="mt-5 inline-flex max-w-full items-center gap-2 rounded-full bg-ink-950 px-4 py-2 font-mono text-[12px] text-ink-200">
              <Icon name="file" size={14} />
              <span className="truncate">{a.outputPath}</span>
            </div>
            <div className="mt-5 flex flex-wrap justify-center gap-3">
              <Button onClick={() => void run(api.openReport())}>
                <Icon name="file" size={16} /> Ouvrir le rapport
              </Button>
              <Button onClick={() => void run(api.reveal(a.outputPath))}>
                <Icon name="folder" size={16} /> Montrer la save dans le Finder
              </Button>
              {doc.backupDir && (
                <Button onClick={() => void run(api.reveal(doc.backupDir!))}>
                  <Icon name="shield" size={16} /> Copie de sauvegarde
                </Button>
              )}
            </div>
          </div>
        </section>

        {!a.verified && (
          <Alert tone="bad">
            N’utilise pas ce fichier. Détails :
            <ul className="mt-2 list-disc pl-5">
              {a.verificationErrors.map((e) => (
                <li key={e}>{e}</li>
              ))}
            </ul>
          </Alert>
        )}
        {err && <Alert tone="warn">{err}</Alert>}

        {a.verified && origin && (
          <section className="flex flex-wrap items-center gap-4 rounded-xl border border-ink-700 bg-ink-900 px-5 py-4">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-accent/15 text-accent">
              <Icon name={sent ? 'check' : 'gamepad'} size={20} />
            </span>
            <div className="min-w-[240px] flex-1">
              <div className="font-semibold">
                {sent ? 'Save déposée sur la 3DS' : 'Ta save vient de la 3DS : renvoie-la directement'}
              </div>
              <p className="mt-0.5 text-[12px] leading-relaxed text-ink-300">
                {sent ? (
                  <>
                    Dans Checkpoint : {gameName} → <span className="font-mono text-ink-100">{sent.backup}</span> →
                    Restore. SHA-256 vérifié après envoi.
                  </>
                ) : (
                  <>
                    Déposée dans une <b>nouvelle</b> sauvegarde Checkpoint (gen3-to-bw-…), à côté de{' '}
                    <span className="font-mono">{origin.backup}</span> qui reste intacte. ftpd doit être lancé.
                  </>
                )}
              </p>
            </div>
            {!sent && (
              <Button variant="primary" onClick={() => void send()} disabled={sending}>
                {sending ? <Spinner /> : <Icon name="arrow-right" size={16} strokeWidth={2.4} />}
                Envoyer sur la 3DS
              </Button>
            )}
          </section>
        )}
        {sendErr && <Alert tone="bad">{sendErr}</Alert>}

        {a.verified && (
          <section>
            <h3 className="mb-3 text-[13px] font-semibold text-ink-200">Et maintenant</h3>
            <ol className="grid grid-cols-1 gap-4 @3xl:grid-cols-2 @7xl:grid-cols-4">
              {steps.map((st, i) => (
                <li key={st.title} className="rounded-xl border border-ink-700 bg-ink-900 p-5">
                  <div className="flex items-center gap-3">
                    <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-accent/15 text-accent">
                      <Icon name={st.icon} size={20} />
                    </span>
                    <span className="text-[11px] font-bold tracking-wider text-ink-300">ÉTAPE {i + 1}</span>
                  </div>
                  <div className="mt-3 font-semibold">{st.title}</div>
                  <p className="mt-1 text-[12px] leading-relaxed text-ink-300">{st.text}</p>
                </li>
              ))}
            </ol>
          </section>
        )}

        {a.verified && doc.transporterPlan && doc.transporterPlan.passCount > 0 && (
          <TransporterChecklist
            plan={doc.transporterPlan}
            storageKey={`gen3-to-bw.transporter.${a.sha256}`}
          />
        )}
      </div>
    </div>
  )
}

function loadDone(key: string): number[] {
  try {
    const v: unknown = JSON.parse(localStorage.getItem(key) ?? '[]')
    return Array.isArray(v) ? v.filter((n): n is number => typeof n === 'number') : []
  } catch {
    return []
  }
}

/** Passages Poké Transporter, cochés au fur et à mesure (mémorisés localement, par save écrite). */
function TransporterChecklist({ plan, storageKey }: { plan: TransporterPlan; storageKey: string }) {
  const [done, setDone] = useState<Set<number>>(() => new Set(loadDone(storageKey)))
  const toggle = (pass: number) => {
    const next = new Set(done)
    if (next.has(pass)) next.delete(pass)
    else next.add(pass)
    setDone(next)
    localStorage.setItem(storageKey, JSON.stringify([...next]))
  }
  const n = plan.passCount
  const count = plan.passes.filter((p) => done.has(p.pass)).length
  const nextPass = plan.passes.find((p) => !done.has(p.pass))?.pass

  return (
    <section className="rounded-xl border border-ink-700 bg-ink-900 p-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h3 className="text-[13px] font-semibold text-ink-200">Passages Poké Transporter</h3>
          <p className="mt-1 text-[13px] text-ink-300">
            Poké Transporter n’envoie que la boîte 1 (30 Pokémon max.) : un passage par boîte remplie.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <span className="text-[13px] font-semibold tabular-nums">
            {count}/{n} fait{count > 1 ? 's' : ''}
          </span>
          <div className="h-2 w-48 overflow-hidden rounded-full bg-ink-800">
            <div
              className="h-full rounded-full bg-ok transition-[width] duration-500"
              style={{ width: `${(100 * count) / n}%` }}
            />
          </div>
        </div>
      </div>

      {plan.box1MovedTo && (
        <p className="mt-3 text-[13px] text-ink-200">
          Les {plan.box1Occupied} Pokémon de ton ancienne boîte 1 sont maintenant dans la boîte{' '}
          {plan.box1MovedTo}.
        </p>
      )}
      {plan.box1Occupied > 0 && !plan.box1MovedTo && (
        <div className="mt-4">
          <Alert tone="warn">
            <strong>Avant de lancer Poké Transporter :</strong> en jeu, déplace les {plan.box1Occupied} Pokémon
            de ta boîte 1 dans d’autres boîtes. Sinon ils partiront aussi.
          </Alert>
        </div>
      )}

      <ol className="mt-4 space-y-2">
        {plan.passes.map((p) => {
          const checked = done.has(p.pass)
          const current = p.pass === nextPass
          return (
            <li key={p.pass}>
              <button
                type="button"
                role="checkbox"
                aria-checked={checked}
                onClick={() => toggle(p.pass)}
                className={`flex w-full items-center gap-4 rounded-xl px-4 py-3 text-left ring-1 transition ${
                  checked
                    ? 'bg-ok/10 ring-ok/30'
                    : current
                      ? 'bg-accent/10 ring-accent/50'
                      : 'bg-ink-850/80 ring-ink-700 hover:ring-ink-600'
                }`}
              >
                <span
                  className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ring-2 ${
                    checked ? 'bg-ok text-ink-950 ring-ok' : 'text-transparent ring-ink-600'
                  }`}
                >
                  <Icon name="check" size={16} strokeWidth={3} />
                </span>
                <div className="min-w-0 flex-1">
                  <div className={`text-[14px] font-semibold ${checked ? 'text-ink-300 line-through' : ''}`}>
                    Passage {p.pass}/{n} · {p.mons.length} Pokémon
                  </div>
                  <div className="text-[13px] leading-snug text-ink-300">
                    {p.box === 1
                      ? `Déjà dans la boîte 1 : lance directement Poké Transporter.`
                      : `En jeu, déplace la boîte « ${p.boxName} » (boîte ${p.box}) vers la boîte 1, sauvegarde, puis lance Poké Transporter.`}
                  </div>
                </div>
                <div className="hidden max-w-[45%] shrink flex-wrap justify-end gap-0.5 overflow-hidden xl:flex">
                  {p.mons.slice(0, 15).map((m) => (
                    <Sprite key={m.id} species={m.species} shiny={m.isShiny} name={m.speciesName} size={28} />
                  ))}
                  {p.mons.length > 15 && (
                    <span className="flex h-7 items-center px-1 text-[12px] text-ink-300">
                      +{p.mons.length - 15}
                    </span>
                  )}
                </div>
              </button>
            </li>
          )
        })}
      </ol>
      {count === n && (
        <p className="mt-4 text-center text-[13px] font-semibold text-ok">
          Tous les passages sont faits : direction Pokémon Bank puis HOME !
        </p>
      )}
    </section>
  )
}

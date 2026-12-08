import { save } from '@tauri-apps/plugin-dialog'
import { useMemo, useState, type ReactNode } from 'react'
import { api, errorMessage } from '../api'
import type { MonResult } from '../bindings/MonResult'
import type { ReportDocument } from '../bindings/ReportDocument'
import type { SaveSummary } from '../bindings/SaveSummary'
import { GameEmblem } from '../components/GameEmblem'
import { Icon, type IconName } from '../components/Icon'
import { Sprite } from '../components/Sprite'
import { Alert, Button, Modal, Spinner } from '../components/ui'
import { gameGradient, gameInfo } from '../lib/games'
import { fileName, monLabel } from '../lib/ui'
import type { AppState } from '../state'

export function TransferScreen({ app }: { app: AppState }) {
  const sim = app.simulation
  const [output, setOutput] = useState<string | null>(null)
  const [note, setNote] = useState<string | null>(null)

  if (app.result?.apply) return <DoneScreen doc={app.result} gen3={app.inventory?.gen3Saves ?? []} />

  const bw = app.inventory?.bwSave ?? null
  const gen3 = app.inventory?.gen3Saves ?? []
  const s = sim?.summary ?? null
  const blocking = !!s && s.missing > 0
  const nationalDex = sim?.nationalDexUnlocked ?? bw?.nationalDex ?? null
  const simulating = !!app.busy?.startsWith('Simulation')
  const count = s?.transferred ?? app.selected.size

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
      <div className="space-y-5 p-6">
        <Hero gen3={gen3} bw={bw} count={count} simulated={!!s} />

        <div className="grid grid-cols-[340px_minmax(0,1fr)] items-start gap-5">
          {/* ---- Colonne gauche : contrôles avant écriture ---- */}
          <aside className="sticky top-0 space-y-4">
            <Card>
              <h3 className="mb-3 text-[11px] font-semibold tracking-wider text-ink-300 uppercase">
                Avant d'écrire
              </h3>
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
                        ? `Il manque ${s.missing} emplacement${s.missing > 1 ? 's' : ''} : choisis une boîte de départ plus tôt.`
                        : `${s.freeSlotsAfter} places libres restantes après le transfert.`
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
                className="flex min-h-[52px] w-full items-center justify-center gap-2.5 rounded-xl bg-gradient-to-r from-game-e via-accent to-[#6d8cff] text-[15px] font-bold text-ink-950 shadow-[0_8px_30px_-8px_var(--color-accent)] transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-35 disabled:shadow-none"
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
          <main className="min-w-0 space-y-5">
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
  const dest = gameInfo(bw?.game ?? 'B')
  const src = gameInfo(gen3[0]?.game ?? 'E')
  return (
    <section className="relative overflow-hidden rounded-3xl border border-ink-700/80 bg-ink-900/60 px-8 py-6 backdrop-blur-md">
      <div
        className="pointer-events-none absolute inset-0 opacity-30"
        style={{
          background: `linear-gradient(100deg, ${src.from}66, transparent 40%, transparent 60%, ${dest.from}66)`,
        }}
      />
      <div className="relative grid grid-cols-[1fr_auto_1fr] items-center gap-8">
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
            <div className="text-[11px] font-semibold tracking-wider text-ink-300 uppercase">
              Depuis {gen3.length > 1 ? `${gen3.length} saves 3G` : 'la save 3G'}
            </div>
            <div className="truncate text-xl font-bold">{gen3.map((g) => g.gameName).join(' · ')}</div>
            <div className="truncate text-[13px] text-ink-300">
              {[...new Set(gen3.map((g) => g.trainerName))].join(', ')}
            </div>
          </div>
        </div>

        {/* Trajet */}
        <div className="flex w-[340px] flex-col items-center">
          <div className="bg-gradient-to-r from-game-e to-accent bg-clip-text text-[44px] leading-none font-extrabold tracking-tight text-transparent tabular-nums">
            {count}
          </div>
          <div className="mt-1 text-[13px] text-ink-300">
            Pokémon {simulated ? 'prêts à partir' : 'sélectionnés'}
          </div>
          <div className="relative mt-4 w-full">
            <div className="flow-track h-[3px] w-full rounded-full" />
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
            <div className="text-[11px] font-semibold tracking-wider text-ink-300 uppercase">Vers</div>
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
    <section
      className={`rounded-2xl border border-ink-700/80 bg-ink-900/70 p-5 backdrop-blur-md ${className}`}
    >
      {children}
    </section>
  )
}

function Check({ state, title, text }: { state: 'ok' | 'todo' | 'bad'; title: string; text: string }) {
  const style = {
    ok: 'bg-ok/15 text-ok ring-ok/40',
    bad: 'bg-bad/15 text-bad ring-bad/40',
    todo: 'bg-ink-800 text-ink-300 ring-ink-600',
  }[state]
  const icon: IconName = state === 'ok' ? 'check' : state === 'bad' ? 'x' : 'hourglass'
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
    (w) => !w.includes('Pokédex National') && !w.includes('Pas assez de place'),
  )

  return (
    <>
      <div className="grid grid-cols-5 gap-3">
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
      </div>

      {warnings.map((w) => (
        <Alert key={w} tone="warn">
          {w}
        </Alert>
      ))}

      <Card>
        <h3 className="mb-4 text-[11px] font-semibold tracking-wider text-ink-300 uppercase">Par save</h3>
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
    <div className="relative overflow-hidden rounded-2xl border border-ink-700/80 bg-ink-900/70 px-4 py-3.5 backdrop-blur-md">
      <div
        className="pointer-events-none absolute -top-8 -right-8 h-24 w-24 rounded-full opacity-20 blur-2xl"
        style={{ background: color }}
      />
      <div className="flex items-center gap-1.5 truncate text-[10px] font-semibold tracking-wider whitespace-nowrap text-ink-300 uppercase">
        <span style={{ color }}>
          <Icon name={icon} size={14} strokeWidth={2.4} />
        </span>
        {label}
      </div>
      <div className="mt-1.5 text-[28px] leading-none font-extrabold tabular-nums" style={{ color }}>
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

  return (
    <Card>
      <div className="mb-4 flex items-baseline justify-between">
        <h3 className="text-[11px] font-semibold tracking-wider text-ink-300 uppercase">Où ils arrivent</h3>
        <span className="text-[12px] text-ink-300">
          {byBox.length} boîte{byBox.length > 1 ? 's' : ''} · emplacements vides uniquement
        </span>
      </div>
      <div className="grid grid-cols-[repeat(auto-fill,minmax(250px,1fr))] gap-4">
        {byBox.map(([box, incoming]) => {
          const b = boxes.get(box)
          const occupied = new Map((b?.occupied ?? []).map((o) => [o.slot, o]))
          return (
            <div key={box} className="rounded-xl bg-ink-850/80 p-3 ring-1 ring-ink-700">
              <div className="mb-2 flex items-center justify-between px-0.5 text-[12px]">
                <span className="flex items-center gap-1.5 font-semibold">
                  <Icon name="box" size={14} className="text-ink-300" />
                  {b?.name ?? `Boîte ${box}`}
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
                        title={`Déjà là : ${o.speciesName}`}
                        className="flex aspect-square items-center justify-center rounded-md bg-ink-700/50"
                      >
                        <Sprite species={o.species} shiny={o.isShiny} name={o.speciesName} size={30} dim />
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
  const items: { icon: IconName; text: ReactNode }[] = [
    {
      icon: 'box',
      text: (
        <>
          <strong className="text-ok">{s.transferred} Pokémon</strong> ajoutés à partir de la boîte{' '}
          {sim.startBox}, dans des emplacements vides uniquement.
        </>
      ),
    },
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
        <div className="flow-track h-[3px] w-24 rounded-full" />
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

function DoneScreen({ doc, gen3 }: { doc: ReportDocument; gen3: SaveSummary[] }) {
  const a = doc.apply!
  const [err, setErr] = useState<string | null>(null)
  const run = (p: Promise<void>) => p.catch((e) => setErr(errorMessage(e)))
  const dest = gameInfo(doc.bwSave?.game ?? 'B')
  const arrivals = doc.mons.filter((m) => m.status === 'ok').slice(0, 24)

  const steps: { icon: IconName; title: string; text: ReactNode }[] = [
    {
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
      text: 'Sélectionne ce dossier puis Restore sur la cartouche.',
    },
    { icon: 'gamepad', title: 'Vérifie en jeu', text: 'Lance le jeu, regarde tes boîtes, puis sauvegarde.' },
    {
      icon: 'cloud',
      title: 'Direction Écarlate/Violet',
      text: 'Poké Transporter → Pokémon Bank → Pokémon HOME → Écarlate/Violet.',
    },
  ]

  return (
    <div className="h-full overflow-auto">
      <div className="flex flex-col gap-5 p-6">
        <section className="rise relative overflow-hidden rounded-3xl border border-ink-700/80 bg-ink-900/60 px-8 py-8 text-center backdrop-blur-md">
          <div
            className="pointer-events-none absolute inset-0 opacity-30"
            style={{
              background: a.verified
                ? gameGradient(dest, 180)
                : 'color-mix(in srgb, var(--color-bad) 30%, transparent)',
            }}
          />
          <div className="relative">
            <div
              className={`mx-auto flex h-24 w-24 items-center justify-center rounded-full ring-4 ${
                a.verified
                  ? 'bg-ok/20 text-ok shadow-[0_0_60px_-10px_var(--color-ok)] ring-ok/40'
                  : 'bg-bad/20 text-bad ring-bad/40'
              }`}
            >
              <Icon name={a.verified ? 'check' : 'x'} size={48} strokeWidth={2.6} />
            </div>
            <h2 className="mt-5 text-3xl font-extrabold">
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
            <div className="mt-5 inline-flex max-w-full items-center gap-2 rounded-full bg-ink-950/60 px-4 py-2 font-mono text-[12px] text-ink-200">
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

        {a.verified && (
          <section>
            <h3 className="mb-3 text-[11px] font-semibold tracking-wider text-ink-300 uppercase">
              Et maintenant
            </h3>
            <ol className="grid grid-cols-4 gap-4">
              {steps.map((st, i) => (
                <li
                  key={st.title}
                  className="rounded-2xl border border-ink-700/80 bg-ink-900/70 p-5 backdrop-blur-md"
                >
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
      </div>
    </div>
  )
}

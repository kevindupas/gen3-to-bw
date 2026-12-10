import { useEffect, useMemo } from 'react'
import type { MonResult } from '../bindings/MonResult'
import { EggBadge, Sprite } from '../components/Sprite'
import { Alert, Button, Panel, Spinner, Toggle } from '../components/ui'
import { GameEmblem } from '../components/GameEmblem'
import { Icon } from '../components/Icon'
import { gameGradient, gameInfo } from '../lib/games'
import { monLabel } from '../lib/ui'
import type { AppState } from '../state'

export function BwScreen({ app, onNext }: { app: AppState; onNext: () => void }) {
  const boxes = app.inventory?.bwBoxes ?? []
  const bw = app.inventory?.bwSave
  const sim = app.simulation
  const slots = bw?.boxSlotCount ?? 30

  const incoming = useMemo(() => {
    const map = new Map<string, MonResult>()
    for (const m of sim?.mons ?? [])
      if (m.status === 'ok' && m.target) map.set(`${m.target.box}:${m.target.slot}`, m)
    return map
  }, [sim])

  // Fournées de 30 : seules les boîtes entièrement vides (et débloquées) reçoivent des Pokémon.
  const tp = sim?.transporterPlan ?? null
  const unlocked = tp?.unlockedBoxes ?? boxes.length
  const skipped = new Set(tp?.skippedBoxes ?? [])
  const batchName = new Map(
    (tp?.passes ?? []).map((p) => [p.box, tp?.keepBoxNames ? `Passage ${p.pass}` : `→ « ${p.boxName} »`]),
  )
  const free =
    sim?.summary?.freeSlotsBefore ??
    boxes.filter((b) => b.box >= app.startBox && b.occupied.length === 0).length * slots
  const wanted = app.selected.size
  const toPlace = sim?.summary?.transferred ?? null
  const missing = sim?.summary?.missing ?? Math.max(0, wanted - free)

  // Simulation relancée d'elle-même dès qu'elle manque (boîte de départ ou sélection changée) :
  // l'aperçu n'est jamais vide. Lecture seule, rien n'est écrit. Pas de relance en boucle sur une erreur.
  const { simulate, busy, error } = app
  // Seuls deux départs existent : boîte 1 ou boîte 2 (valeur héritée de l'ancien menu ramenée à 2).
  const { startBox, setStartBox } = app
  useEffect(() => {
    if (startBox > 2) setStartBox(2)
  }, [startBox, setStartBox])
  useEffect(() => {
    if (bw && !sim && !busy && !error && wanted > 0) void simulate()
  }, [bw, sim, busy, error, wanted, simulate])

  if (!bw) return <p className="p-10 text-ink-300">Ajoute d'abord la save Noir/Blanc.</p>
  const g = gameInfo(bw.game)
  const box1Count = boxes[0]?.occupied.length ?? 0
  const movedTo = tp?.box1MovedTo ?? null
  const firstInBox1 = tp?.passes[0]?.box === 1

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex min-h-0 flex-1 flex-col gap-4 p-4 pb-0 @6xl:p-6 @6xl:pb-0">
        {/* ---- En clair : où vont les Pokémon, et quoi faire en jeu ---- */}
        <div className="mr-4 ml-1 flex flex-wrap items-center gap-x-6 gap-y-3 rounded-2xl border border-ink-700 bg-ink-900 p-4">
          <div
            className="flex items-center gap-3 rounded-xl py-1.5 pr-5 pl-1.5"
            style={{ background: gameGradient(g), color: g.fg }}
          >
            <GameEmblem game={bw.game} size={48} />
            <div>
              <div className="text-lg leading-tight font-bold">{bw.gameName}</div>
              <div className="text-[12px] opacity-80">{bw.trainerName}</div>
            </div>
          </div>
          <div className="min-w-[280px] flex-1 space-y-1">
            <p className="text-[15px] text-ink-100">
              {wanted === 0 ? (
                "Aucun Pokémon coché : retourne à l'étape Pokémon 3G."
              ) : tp && toPlace !== null ? (
                <>
                  <strong className="text-accent">{toPlace} Pokémon</strong> rangés dans{' '}
                  <strong className="text-accent">
                    {tp.passCount} boîte{tp.passCount > 1 ? 's' : ''} vide{tp.passCount > 1 ? 's' : ''}
                  </strong>{' '}
                  ({boxRange(tp.passes.map((p) => p.box))}), une par passage de Poké Transporter.
                </>
              ) : (
                'Calcul du rangement…'
              )}
            </p>
            <p className="text-[13px] text-ink-300">
              {firstInBox1
                ? tp!.passCount > 1
                  ? 'Le premier envoi est déjà dans la boîte 1 : lance Poké Transporter. Ensuite, pour chaque autre boîte bleue : mets ses Pokémon dans la boîte 1, sauvegarde, relance Poké Transporter.'
                  : 'L’envoi est déjà dans la boîte 1 : rien à déplacer en jeu, lance Poké Transporter.'
                : 'En jeu, pour chaque boîte bleue : mets ses Pokémon dans la boîte 1, sauvegarde, puis lance Poké Transporter.'}
            </p>
          </div>
          <div className="flex max-w-[340px] flex-col gap-3">
            <label className="flex cursor-pointer items-start gap-3">
              <span className="mt-0.5">
                <Toggle
                  checked={app.startBox === 1}
                  disabled={!!app.busy}
                  onChange={(on) => app.setStartBox(on ? 1 : 2)}
                />
              </span>
              <span>
                <span className="block text-[14px] font-medium">
                  {box1Count > 0 ? 'Libérer la boîte 1' : 'Commencer dans la boîte 1'}
                </span>
                <span className="block text-[12px] text-ink-300">
                  {box1Count > 0
                    ? movedTo
                      ? `Ses ${box1Count} Pokémon vont dans la boîte ${movedTo}, inchangés. Le premier envoi prend leur place.`
                      : `Déplace ses ${box1Count} Pokémon, inchangés, dans une boîte vide.`
                    : 'Le premier envoi est déjà dans la boîte 1 : un déplacement de moins en jeu.'}
                </span>
              </span>
            </label>
            <label className="flex cursor-pointer items-start gap-3">
              <span className="mt-0.5">
                <Toggle checked={app.keepBoxNames} disabled={!!app.busy} onChange={app.setKeepBoxNames} />
              </span>
              <span>
                <span className="block text-[14px] font-medium">Garder mes noms de boîtes</span>
                <span className="block text-[12px] text-ink-300">
                  {app.keepBoxNames
                    ? 'Aucune boîte n’est renommée.'
                    : 'Sinon, les boîtes remplies deviennent « Envoi 1 », « Envoi 2 »…'}
                </span>
              </span>
            </label>
          </div>
        </div>

        {missing > 0 && (
          <Alert tone="bad">
            <strong>Pas assez de boîtes vides :</strong> il manque de la place pour {missing} Pokémon. Seules
            les boîtes entièrement vides servent (une boîte = un passage de Poké Transporter) : vide des
            boîtes dans le jeu, ou décoche des Pokémon.
          </Alert>
        )}
        {tp && box1Count > 0 && !movedTo && missing === 0 && wanted > 0 && (
          <Alert tone="warn">
            <strong>Tes {box1Count} Pokémon de la boîte 1 partiraient aussi.</strong> Poké Transporter envoie
            toute la boîte 1. Active « Libérer la boîte 1 » ci-dessus : ils seront rangés, inchangés, dans une
            boîte vide.
          </Alert>
        )}

        <div className="grid min-h-0 flex-1 grid-cols-[repeat(auto-fill,minmax(250px,1fr))] content-start gap-4 overflow-auto p-1 pr-2 pb-4">
          {boxes.map((b) => {
            // Aperçu après écriture : le contenu de la boîte 1 est affiché dans sa nouvelle boîte.
            const content = movedTo
              ? b.box === 1
                ? []
                : b.box === movedTo
                  ? boxes[0].occupied
                  : b.occupied
              : b.occupied
            const occupied = new Map(content.map((o) => [o.slot, o]))
            const before = b.box < app.startBox
            const locked = b.box > unlocked
            const batch = batchName.get(b.box)
            const ignored = !before && !locked && (skipped.has(b.box) || (!tp && b.occupied.length > 0))
            const tag = batch
              ? { text: batch, cls: 'bg-accent/20 text-accent' }
              : b.box === movedTo
                ? { text: '← Ancienne boîte 1', cls: 'bg-ok/15 text-ok' }
                : locked
                  ? { text: 'Verrouillée', cls: 'bg-ink-700 text-ink-300' }
                  : ignored
                    ? { text: 'Déjà occupée', cls: 'bg-ink-700 text-ink-300' }
                    : b.box === 1
                      ? { text: 'Boîte Transporter', cls: 'bg-warn/15 text-warn' }
                      : null
            return (
              <Panel
                key={b.box}
                className={`p-3 ${(before && b.box !== 1) || locked || ignored ? 'opacity-50' : ''} ${batch ? 'ring-1 ring-accent/60' : ''}`}
              >
                <header className="mb-2 flex items-center justify-between gap-2 px-1 text-[13px]">
                  <span className="truncate font-semibold">
                    {b.box}. {b.box === movedTo && !tp?.keepBoxNames ? boxes[0].name : b.name}
                  </span>
                  {tag ? (
                    <span
                      className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold ${tag.cls}`}
                    >
                      {tag.text}
                    </span>
                  ) : (
                    <span className="shrink-0 text-ink-300">{slots - content.length} libres</span>
                  )}
                </header>
                <div className="box-bg grid grid-cols-6 gap-1 rounded-lg p-1">
                  {Array.from({ length: slots }, (_, i) => {
                    const o = occupied.get(i + 1)
                    const n = incoming.get(`${b.box}:${i + 1}`)
                    if (o) {
                      return (
                        <div
                          key={i}
                          title={`Déjà présent : ${o.isEgg ? `Œuf (${o.speciesName})` : `${o.speciesName} N.${o.level}`}`}
                          className="relative flex aspect-square items-center justify-center overflow-hidden rounded bg-ink-700/60"
                        >
                          <Sprite species={o.species} shiny={o.isShiny} name={o.speciesName} size={36} dim />
                          {o.isEgg && <EggBadge size={15} />}
                        </div>
                      )
                    }
                    if (n) {
                      return (
                        <div
                          key={i}
                          title={`Nouveau : ${monLabel(n)} (${n.id})`}
                          className="flex aspect-square items-center justify-center overflow-hidden rounded border border-accent bg-accent/20"
                        >
                          <Sprite
                            species={n.info.species}
                            shiny={n.info.isShiny}
                            name={n.info.speciesName}
                            size={36}
                          />
                        </div>
                      )
                    }
                    return <div key={i} className="aspect-square rounded bg-ink-950/40" />
                  })}
                </div>
              </Panel>
            )
          })}
        </div>
      </div>

      {/* ---- Barre du bas ---- */}
      <footer className="flex flex-wrap items-center gap-4 border-t border-ink-700 bg-ink-950 px-6 py-3 [@media(max-height:760px)]:py-2">
        <div className="flex items-baseline gap-2">
          <span className="text-2xl font-bold text-accent tabular-nums">{toPlace ?? wanted}</span>
          <span className="text-[13px] text-ink-300">
            {toPlace !== null
              ? `Pokémon placés${tp ? ` en ${tp.passCount} passage${tp.passCount > 1 ? 's' : ''} Poké Transporter` : ''}`
              : 'Pokémon sélectionnés, simulation à lancer'}
          </span>
        </div>
        <div className="ml-auto flex items-center gap-2">
          <Button onClick={() => void app.simulate()} disabled={!!app.busy || wanted === 0}>
            {app.busy?.startsWith('Simulation') ? <Spinner /> : null}
            {sim ? 'Relancer la simulation' : 'Simuler le placement'}
          </Button>
          <Button variant="primary" onClick={onNext} disabled={wanted === 0}>
            Transfert <Icon name="arrow-right" size={16} strokeWidth={2.4} />
          </Button>
        </div>
      </footer>
    </div>
  )
}

/** « boîte 2 », « boîtes 2 à 9 » ou « boîtes 2, 3 et 5 ». */
function boxRange(list: number[]): string {
  const b = [...list].sort((x, y) => x - y)
  if (b.length === 0) return 'aucune boîte'
  if (b.length === 1) return `boîte ${b[0]}`
  if (b.every((n, i) => i === 0 || n === b[i - 1] + 1)) return `boîtes ${b[0]} à ${b[b.length - 1]}`
  return `boîtes ${b.slice(0, -1).join(', ')} et ${b[b.length - 1]}`
}

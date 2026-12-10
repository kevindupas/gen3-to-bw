import { getCurrentWebview } from '@tauri-apps/api/webview'
import { open } from '@tauri-apps/plugin-dialog'
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { api, errorMessage } from '../api'
import type { SaveSummary } from '../bindings/SaveSummary'
import { Cartridges } from '../components/Cartridges'
import { ConsoleModal } from '../components/ConsoleModal'
import { Icon } from '../components/Icon'
import { SaveCard } from '../components/SaveCard'
import { Alert, Button, Spinner } from '../components/ui'
import { fileName } from '../lib/ui'
import type { AppState } from '../state'

const SAVE_FILTER = [{ name: 'Saves', extensions: ['sav', 'dsv', 'SAV'] }]

type Side = 'gen3' | 'bw' | null

export function SavesScreen({ app, onNext }: { app: AppState; onNext: () => void }) {
  const [hover, setHover] = useState<Side>(null)
  const [dropNote, setDropNote] = useState<string | null>(null)
  const { saves, updateSaves, inventory } = app
  // Plusieurs saves 3G : une seule carte dépliée à la fois (la dernière ajoutée par défaut).
  const [openPath, setOpenPath] = useState<string | null>(null)
  // Confirmation « ajoutée » : affichée une fois la save réellement lue (nom du jeu connu).
  const { notify } = app
  const [fromConsole, setFromConsole] = useState(false)
  /** Dernière copie de sécurité faite avec le bouton. */
  const [backup, setBackup] = useState<{ dir: string; at: string } | null>(null)
  const [backingUp, setBackingUp] = useState(false)
  const pending = useRef(new Set<string>())
  const expect = useCallback((paths: string[]) => {
    for (const p of paths) pending.current.add(p)
    if (paths.length) setOpenPath(paths[paths.length - 1])
  }, [])

  useEffect(() => {
    if (app.error) pending.current.clear()
    if (!inventory || pending.current.size === 0) return
    const all = [...inventory.gen3Saves, ...(inventory.bwSave ? [inventory.bwSave] : [])]
    const done = all.filter((sv) => pending.current.has(sv.path))
    if (done.length === 0) return
    for (const sv of done) pending.current.delete(sv.path)
    notify(
      done.length === 1
        ? `${done[0].gameName} ajoutée${done[0].trainerName ? ` · ${done[0].trainerName}` : ''}`
        : `${done.length} saves ajoutées : ${done.map((sv) => sv.gameName).join(', ')}`,
    )
  }, [inventory, app.error, notify])

  // Glisser-déposer depuis le Finder. La colonne survolée s'allume ; Rust confirme le type
  // de chaque fichier d'après sa taille (128 Ko → 3G, 512 Ko → Noir/Blanc).
  useEffect(() => {
    const sideAt = (x: number): Side => (x / window.devicePixelRatio < window.innerWidth / 2 ? 'gen3' : 'bw')
    const un = getCurrentWebview().onDragDropEvent(async (event) => {
      const p = event.payload
      if (p.type === 'enter' || p.type === 'over') setHover(sideAt(p.position.x))
      else if (p.type === 'leave') setHover(null)
      else if (p.type === 'drop') {
        const side = sideAt(p.position.x)
        setHover(null)
        try {
          const classified = await api.classifySaves(p.paths)
          const gen3 = classified.filter((c) => c.kind === 'gen3').map((c) => c.path)
          const bw = classified.filter((c) => c.kind === 'bw').map((c) => c.path)
          const unknown = classified.filter((c) => c.kind === 'inconnu').map((c) => fileName(c.path))
          const notes = [
            side === 'gen3' && bw.length > 0
              ? `« ${fileName(bw[0])} » est une save Noir/Blanc : placée à droite.`
              : null,
            side === 'bw' && gen3.length > 0
              ? `${gen3.map(fileName).join(', ')} : save(s) 3G, placée(s) à gauche.`
              : null,
            bw.length > 1 ? `Une seule save Noir/Blanc à la fois : « ${fileName(bw[0])} » est gardée.` : null,
            unknown.length > 0
              ? `Pas une save 3G (128 Ko) ni Noir/Blanc (512 Ko) : ${unknown.join(', ')}`
              : null,
          ].filter(Boolean)
          setDropNote(notes.length ? notes.join(' ') : null)
          if (gen3.length || bw.length) {
            expect([...gen3, ...bw.slice(0, 1)])
            updateSaves((s) => ({ ...s, gen3: [...new Set([...s.gen3, ...gen3])], bw: bw[0] ?? s.bw }))
          }
        } catch (e) {
          setDropNote(errorMessage(e))
        }
      }
    })
    return () => {
      void un.then((f) => f())
    }
  }, [updateSaves, expect])

  const addGen3 = async () => {
    const picked = await open({ multiple: true, directory: false, filters: SAVE_FILTER, title: 'Saves 3G' })
    if (!picked) return
    const list = Array.isArray(picked) ? picked : [picked]
    const fresh = list.filter((p) => !saves.gen3.includes(p))
    if (fresh.length === 0) return notify('Cette save est déjà dans la liste.')
    expect(fresh)
    updateSaves((s) => ({ ...s, gen3: [...new Set([...s.gen3, ...list])] }))
  }

  const pickBw = async () => {
    const picked = await open({
      multiple: false,
      directory: false,
      filters: SAVE_FILTER,
      title: 'Save Noir/Blanc',
    })
    if (typeof picked !== 'string') return
    if (picked === saves.bw) return notify('Cette save est déjà chargée.')
    expect([picked])
    updateSaves((s) => ({ ...s, bw: picked }))
  }

  // La lecture des saves par le CLI commence toujours par une copie horodatée, vérifiée (SHA-256).
  const createBackup = async () => {
    setBackingUp(true)
    try {
      const doc = await api.loadSaves({
        gen3: saves.gen3,
        bw: saves.bw,
        games: Object.entries(saves.games).map(([path, game]) => ({ path, game })),
      })
      if (!doc.backupDir) throw new Error('aucune copie créée')
      const n = saves.gen3.length + (saves.bw ? 1 : 0)
      setBackup({
        dir: doc.backupDir,
        at: new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }),
      })
      notify(`Sauvegarde créée et vérifiée : ${n} save${n > 1 ? 's' : ''} copiée${n > 1 ? 's' : ''}.`)
    } catch (e) {
      notify(`Sauvegarde impossible : ${errorMessage(e)}`, false)
    } finally {
      setBackingUp(false)
    }
  }

  const summaryFor = (path: string): SaveSummary | undefined =>
    inventory?.gen3Saves.find((s) => s.path === path) ??
    (inventory?.bwSave?.path === path ? inventory.bwSave : undefined)

  const canContinue = !!inventory && !!inventory.bwSave
  const total = inventory?.mons.length ?? 0

  return (
    <div className="flex h-full min-h-0 flex-col gap-4 overflow-y-scroll p-4 @5xl:overflow-visible @5xl:p-6">
      {dropNote && <Alert tone="warn">{dropNote}</Alert>}

      <div className="grid grid-cols-1 gap-4 @5xl:min-h-0 @5xl:flex-1 @5xl:grid-cols-[1fr_auto_1fr] @5xl:gap-5">
        {/* Gauche : saves 3G */}
        <Column
          kind="gba"
          title="Saves 3G"
          hint="Rubis, Saphir, Émeraude, Rouge Feu, Vert Feuille (128 Ko)"
          active={hover === 'gen3'}
          action={
            <Button onClick={addGen3}>{saves.gen3.length ? 'Ajouter une save' : 'Choisir des saves'}</Button>
          }
          empty={saves.gen3.length === 0}
          emptyText="Dépose tes saves 3G ici"
        >
          {saves.gen3.map((path) => (
            <SaveCard
              key={path}
              path={path}
              open={saves.gen3.length === 1 || path === (openPath ?? saves.gen3[saves.gen3.length - 1])}
              onToggle={
                saves.gen3.length > 1
                  ? () =>
                      setOpenPath((cur) => ((cur ?? saves.gen3[saves.gen3.length - 1]) === path ? '' : path))
                  : undefined
              }
              summary={summaryFor(path)}
              mons={app.mons.filter((m) => m.source.saveId === summaryFor(path)?.id)}
              game={saves.games[path]}
              onGame={(g) => {
                updateSaves((s) => ({ ...s, games: { ...s.games, [path]: g } }))
                notify('Jeu de la save précisé.')
              }}
              onRemove={() => {
                updateSaves((s) => {
                  const games = { ...s.games }
                  delete games[path]
                  return { ...s, gen3: s.gen3.filter((p) => p !== path), games }
                })
                notify('Save retirée de la liste (le fichier est intact).')
              }}
            />
          ))}
        </Column>

        {/* Flèche centrale */}
        <div className="flex items-center justify-center gap-3 text-ink-300 @5xl:flex-col @5xl:gap-2">
          <div className="flex h-14 w-14 items-center justify-center rounded-full border border-ink-600 bg-ink-900 text-accent">
            <Icon name="arrow-right" size={26} className="rotate-90 @5xl:rotate-0" />
          </div>
          <span className="text-[12px]">{total > 0 ? `${total} Pokémon` : 'Transfert'}</span>
        </div>

        {/* Droite : save Noir/Blanc */}
        <Column
          kind="ds"
          title="Save Noir/Blanc"
          hint="Noir, Blanc, Noir 2, Blanc 2 (512 Ko)"
          active={hover === 'bw'}
          action={
            <div className="flex shrink-0 gap-2">
              {app.plugin3ds && (
                <Button onClick={() => setFromConsole(true)}>
                  <Icon name="download" size={16} /> Depuis la 3DS
                </Button>
              )}
              <Button onClick={pickBw}>{saves.bw ? 'Changer' : 'Choisir la save'}</Button>
            </div>
          }
          empty={!saves.bw}
          emptyText="Dépose ta save Noir/Blanc ici"
        >
          {saves.bw && (
            <SaveCard
              path={saves.bw}
              summary={summaryFor(saves.bw)}
              boxes={inventory?.bwBoxes ?? null}
              bw
              onRemove={() => {
                updateSaves((s) => ({ ...s, bw: null }))
                notify('Save Noir/Blanc retirée (le fichier est intact).')
              }}
            />
          )}
        </Column>
      </div>

      <div className="flex shrink-0 flex-wrap items-center justify-between gap-3">
        <span className="text-[13px] text-ink-300">
          {backup
            ? `Dernière sauvegarde créée à ${backup.at}.`
            : 'Tes saves ne sont jamais modifiées : une copie de sauvegarde est faite à chaque traitement.'}
        </span>
        <div className="ml-auto flex items-center gap-2">
          {backup && (
            <Button
              variant="ghost"
              onClick={() =>
                void api.reveal(backup.dir).catch((e: unknown) => notify(errorMessage(e), false))
              }
            >
              <Icon name="folder" size={16} /> Voir dans le Finder
            </Button>
          )}
          <Button
            onClick={() => void createBackup()}
            disabled={!inventory || !!app.busy || backingUp}
            title="Copie tes saves chargées dans un dossier daté, sur le Mac"
          >
            {backingUp ? <Spinner /> : <Icon name="shield" size={16} />} Créer une sauvegarde
          </Button>
          <Button variant="primary" disabled={!canContinue} onClick={onNext}>
            Voir les Pokémon <Icon name="arrow-right" size={16} strokeWidth={2.4} />
          </Button>
        </div>
      </div>

      {fromConsole && (
        <ConsoleModal
          onClose={() => setFromConsole(false)}
          onLoaded={(d) => {
            setFromConsole(false)
            app.setBwConsole({ path: d.path, origin: d.origin })
            notify(`Save récupérée sur la 3DS : « ${d.origin.backup} ».`)
            expect([d.path])
            updateSaves((s) => ({ ...s, bw: d.path }))
          }}
        />
      )}
    </div>
  )
}

function Column({
  kind,
  title,
  hint,
  active,
  action,
  empty,
  emptyText,
  children,
}: {
  kind: 'gba' | 'ds'
  title: string
  hint: string
  active: boolean
  action: ReactNode
  empty: boolean
  emptyText: string
  children: ReactNode
}) {
  return (
    <section
      className={`flex flex-col rounded-2xl border-2 transition @5xl:min-h-0 ${
        active ? 'border-accent bg-accent/10' : 'border-ink-700 bg-ink-900'
      }`}
    >
      <header className="flex items-center justify-between gap-4 border-b border-ink-700 px-5 py-4">
        <div>
          <h2 className="text-lg font-semibold">{title}</h2>
          <p className="text-[12px] text-ink-300">{hint}</p>
        </div>
        {action}
      </header>
      <div className="space-y-4 p-4 @5xl:min-h-0 @5xl:flex-1 @5xl:overflow-y-scroll @5xl:p-5">
        {empty ? (
          <div
            className={`flex h-full min-h-[220px] flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed py-5 text-center transition ${
              active ? 'border-accent text-accent' : 'border-ink-600 text-ink-300'
            }`}
          >
            <Cartridges kind={kind} active={active} />
            <span className="mt-2 text-[16px] font-medium">{emptyText}</span>
            <span className="text-[13px]">ou utilise le bouton en haut à droite</span>
          </div>
        ) : (
          children
        )}
      </div>
    </section>
  )
}

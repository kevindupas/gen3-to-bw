import { getCurrentWebview } from '@tauri-apps/api/webview'
import { open } from '@tauri-apps/plugin-dialog'
import { useEffect, useState, type ReactNode } from 'react'
import { api, errorMessage } from '../api'
import type { SaveSummary } from '../bindings/SaveSummary'
import { GameEmblem } from '../components/GameEmblem'
import { Alert, Button, Panel } from '../components/ui'
import { gameGradient, gameInfo } from '../lib/games'
import { fileName, pad5 } from '../lib/ui'
import type { AppState } from '../state'

const SAVE_FILTER = [{ name: 'Saves', extensions: ['sav', 'dsv', 'SAV'] }]

type Side = 'gen3' | 'bw' | null

export function SavesScreen({ app, onNext }: { app: AppState; onNext: () => void }) {
  const [hover, setHover] = useState<Side>(null)
  const [dropNote, setDropNote] = useState<string | null>(null)
  const { saves, updateSaves, inventory } = app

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
  }, [updateSaves])

  const addGen3 = async () => {
    const picked = await open({ multiple: true, directory: false, filters: SAVE_FILTER, title: 'Saves 3G' })
    if (!picked) return
    const list = Array.isArray(picked) ? picked : [picked]
    updateSaves((s) => ({ ...s, gen3: [...new Set([...s.gen3, ...list])] }))
  }

  const pickBw = async () => {
    const picked = await open({
      multiple: false,
      directory: false,
      filters: SAVE_FILTER,
      title: 'Save Noir/Blanc',
    })
    if (typeof picked === 'string') updateSaves((s) => ({ ...s, bw: picked }))
  }

  const summaryFor = (path: string): SaveSummary | undefined =>
    inventory?.gen3Saves.find((s) => s.path === path) ??
    (inventory?.bwSave?.path === path ? inventory.bwSave : undefined)

  const canContinue = !!inventory && !!inventory.bwSave
  const total = inventory?.mons.length ?? 0

  return (
    <div className="flex h-full min-h-0 flex-col gap-4 p-6">
      {dropNote && <Alert tone="warn">{dropNote}</Alert>}

      <div className="grid min-h-0 flex-1 grid-cols-[1fr_auto_1fr] gap-5">
        {/* Gauche : saves 3G */}
        <Column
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
              summary={summaryFor(path)}
              game={saves.games[path]}
              onGame={(g) => updateSaves((s) => ({ ...s, games: { ...s.games, [path]: g } }))}
              onRemove={() =>
                updateSaves((s) => {
                  const games = { ...s.games }
                  delete games[path]
                  return { ...s, gen3: s.gen3.filter((p) => p !== path), games }
                })
              }
            />
          ))}
        </Column>

        {/* Flèche centrale */}
        <div className="flex flex-col items-center justify-center gap-2 text-ink-300">
          <div className="flex h-14 w-14 items-center justify-center rounded-full border border-ink-600 bg-ink-900 text-2xl text-accent">
            →
          </div>
          <span className="text-[11px] tracking-wide uppercase">
            {total > 0 ? `${total} Pokémon` : 'Transfert'}
          </span>
        </div>

        {/* Droite : save Noir/Blanc */}
        <Column
          title="Save Noir/Blanc"
          hint="Noir, Blanc, Noir 2 ou Blanc 2, extraite avec Checkpoint (512 Ko)"
          active={hover === 'bw'}
          action={<Button onClick={pickBw}>{saves.bw ? 'Changer' : 'Choisir la save'}</Button>}
          empty={!saves.bw}
          emptyText="Dépose ta save Noir/Blanc ici"
        >
          {saves.bw && (
            <SaveCard
              path={saves.bw}
              summary={summaryFor(saves.bw)}
              bw
              onRemove={() => updateSaves((s) => ({ ...s, bw: null }))}
            />
          )}
        </Column>
      </div>

      <div className="flex items-center justify-between">
        <span className="text-[13px] text-ink-300">
          Tes saves ne sont jamais modifiées : une copie de sauvegarde est faite à chaque traitement.
        </span>
        <Button variant="primary" disabled={!canContinue} onClick={onNext}>
          Voir les Pokémon →
        </Button>
      </div>
    </div>
  )
}

function Column({
  title,
  hint,
  active,
  action,
  empty,
  emptyText,
  children,
}: {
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
      className={`flex min-h-0 flex-col rounded-2xl border-2 transition ${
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
      <div className="min-h-0 flex-1 space-y-4 overflow-auto p-5">
        {empty ? (
          <div
            className={`flex h-full min-h-[220px] flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed text-center transition ${
              active ? 'border-accent text-accent' : 'border-ink-600 text-ink-300'
            }`}
          >
            <span className="text-3xl">⇣</span>
            <span className="font-medium">{emptyText}</span>
            <span className="text-[12px]">ou utilise le bouton en haut à droite</span>
          </div>
        ) : (
          children
        )}
      </div>
    </section>
  )
}

function SaveCard({
  path,
  summary,
  bw = false,
  game,
  onGame,
  onRemove,
}: {
  path: string
  summary?: SaveSummary
  bw?: boolean
  game?: string
  onGame?: (g: string) => void
  onRemove: () => void
}) {
  const g = gameInfo(summary?.game ?? (bw ? 'B' : ''))
  const ambiguous = summary?.gameAmbiguous || !!game
  const options = summary?.game === 'RS' || game === 'R' || game === 'S' ? ['R', 'S'] : ['FR', 'LG']
  const names: Record<string, string> = { R: 'Rubis', S: 'Saphir', FR: 'Rouge Feu', LG: 'Vert Feuille' }

  return (
    <Panel className="rise overflow-hidden">
      <div
        className="flex items-center gap-4 px-4 py-3"
        style={{ background: gameGradient(g, 110), color: g.fg }}
      >
        <GameEmblem game={summary?.game ?? (bw ? 'B' : '')} size={64} />
        <div className="min-w-0 flex-1">
          <div className="text-[11px] tracking-wider uppercase opacity-80">
            {bw ? 'Destination' : 'Save 3G'}
          </div>
          <div className="truncate text-xl font-bold drop-shadow-sm">
            {summary?.gameName ?? (bw ? 'Noir/Blanc' : 'Lecture…')}
          </div>
          {summary && (
            <div className="text-[12px] opacity-85">
              {summary.trainerName} · {summary.pokemonCount} Pokémon
            </div>
          )}
        </div>
        <Button variant="ghost" className="!text-current hover:!bg-black/15" onClick={onRemove}>
          Retirer
        </Button>
      </div>
      <div className="space-y-3 px-4 py-4 text-[13px]">
        <div className="truncate font-mono text-[12px] text-ink-300" title={path}>
          {fileName(path)}
        </div>
        {summary ? (
          <dl className="grid grid-cols-2 gap-x-4 gap-y-1.5">
            <dt className="text-ink-300">Dresseur</dt>
            <dd className="font-medium">{summary.trainerName}</dd>
            <dt className="text-ink-300">ID / ID secret</dt>
            <dd className="font-mono">
              {pad5(summary.tid)} / {pad5(summary.sid)}
            </dd>
            <dt className="text-ink-300">Langue</dt>
            <dd>{summary.language}</dd>
            <dt className="text-ink-300">Temps de jeu</dt>
            <dd>{summary.playTime}</dd>
            <dt className="text-ink-300">Pokémon</dt>
            <dd className="font-semibold">{summary.pokemonCount}</dd>
          </dl>
        ) : (
          <p className="text-ink-300">{bw ? 'Lue avec les saves 3G.' : 'En attente de lecture.'}</p>
        )}
        {!bw && ambiguous && onGame && (
          <label className="flex items-center justify-between gap-3">
            <span className="text-warn">Jeu à préciser</span>
            <select className="field w-44" value={game ?? ''} onChange={(e) => onGame(e.target.value)}>
              <option value="" disabled>
                Choisir…
              </option>
              {options.map((o) => (
                <option key={o} value={o}>
                  {names[o]}
                </option>
              ))}
            </select>
          </label>
        )}
        {summary?.warnings.map((w) => (
          <p key={w} className="rounded-md bg-warn/10 px-3 py-2 text-[12px] text-warn">
            {w}
          </p>
        ))}
      </div>
    </Panel>
  )
}

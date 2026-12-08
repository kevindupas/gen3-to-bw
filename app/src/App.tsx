import { useEffect, useRef, useState } from 'react'
import { SpritesContext } from './lib/settings'
import { Logo } from './components/Logo'
import { Alert, Button, Modal, Spinner } from './components/ui'
import { BwScreen } from './screens/BwScreen'
import { PokemonScreen } from './screens/PokemonScreen'
import { SavesScreen } from './screens/SavesScreen'
import { TransferScreen } from './screens/TransferScreen'
import { useAppState, type Screen } from './state'

const STEPS: { id: Screen; label: string; hint: string }[] = [
  { id: 'saves', label: 'Saves', hint: 'Choisir les fichiers' },
  { id: 'pokemon', label: 'Pokémon 3G', hint: 'Trier et corriger' },
  { id: 'bw', label: 'Aperçu Noir/Blanc', hint: 'Placer dans les boîtes' },
  { id: 'transfer', label: 'Transfert', hint: 'Simuler et écrire' },
]

function CheckIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 16 16" aria-hidden="true">
      <path
        d="M3.5 8.5l3 3 6-7"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}

function GearIcon() {
  return (
    <svg
      width="20"
      height="20"
      viewBox="0 0 24 24"
      aria-hidden="true"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
    >
      <circle cx="12" cy="12" r="3.2" />
      <path
        strokeLinejoin="round"
        d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.6 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.6-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"
      />
    </svg>
  )
}

const SPRITES_KEY = 'gen3-to-bw.sprites'

export default function App() {
  const app = useAppState()
  const [screen, setScreen] = useState<Screen>(
    () => (import.meta.env.DEV && (import.meta.env.VITE_DEMO_SCREEN as Screen | undefined)) || 'saves',
  )
  // Sprites activés par défaut ; désactivables dans les réglages (seul accès réseau de l'appli).
  const [sprites, setSprites] = useState(() => localStorage.getItem(SPRITES_KEY) !== '0')
  const [settings, setSettings] = useState(false)

  const current = STEPS.findIndex((s) => s.id === screen)
  const ready = !!app.inventory?.bwSave
  const enabled: Record<Screen, boolean> = {
    saves: true,
    pokemon: !!app.inventory,
    bw: ready,
    transfer: ready && app.selected.size > 0,
  }

  // Développement uniquement : saves chargées au démarrage (VITE_DEMO_GEN3, VITE_DEMO_BW, VITE_DEMO_SCREEN).
  const demo = useRef(false)
  useEffect(() => {
    const gen3 = import.meta.env.VITE_DEMO_GEN3 as string | undefined
    if (!import.meta.env.DEV || !gen3 || demo.current) return
    demo.current = true
    app.updateSaves(() => ({
      gen3: gen3.split('|'),
      bw: (import.meta.env.VITE_DEMO_BW as string) || null,
      games: {},
    }))
  }, [app])

  const toggleSprites = (on: boolean) => {
    setSprites(on)
    localStorage.setItem(SPRITES_KEY, on ? '1' : '0')
  }

  return (
    <SpritesContext.Provider value={sprites}>
      <div className="flex h-full flex-col">
        <header className="relative flex h-[68px] shrink-0 items-center gap-6 bg-gradient-to-b from-ink-900 to-ink-950 px-5">
          {/* Liseré dégradé : Émeraude → Noir/Blanc */}
          <div className="absolute inset-x-0 bottom-0 h-px bg-gradient-to-r from-game-e via-accent to-dup opacity-70" />

          <div className="flex w-[250px] shrink-0 items-center gap-3">
            <Logo size={40} />
            <div className="leading-tight">
              <div className="bg-gradient-to-r from-ink-100 to-accent bg-clip-text text-[17px] font-extrabold tracking-tight text-transparent">
                gen3-to-bw
              </div>
              <div className="text-[11px] text-ink-300">Transfert 3G → Noir/Blanc</div>
            </div>
          </div>

          <nav className="flex flex-1 items-center justify-center">
            {STEPS.map((s, i) => {
              const active = screen === s.id
              const done = i < current && enabled[s.id]
              return (
                <div key={s.id} className="flex items-center">
                  {i > 0 && (
                    <div
                      className={`mx-2 h-[2px] w-10 rounded-full ${i <= current ? 'bg-gradient-to-r from-ok to-accent' : 'bg-ink-700'}`}
                    />
                  )}
                  <button
                    type="button"
                    disabled={!enabled[s.id]}
                    onClick={() => setScreen(s.id)}
                    className={`group flex min-h-[44px] items-center gap-2.5 rounded-xl px-3 transition disabled:cursor-not-allowed disabled:opacity-35 ${
                      active ? 'bg-ink-800 ring-1 ring-ink-600' : 'hover:bg-ink-850'
                    }`}
                  >
                    <span
                      className={`flex h-7 w-7 items-center justify-center rounded-full text-[12px] font-bold transition ${
                        active
                          ? 'bg-accent text-ink-950 shadow-[0_0_0_4px_color-mix(in_srgb,var(--color-accent)_25%,transparent)]'
                          : done
                            ? 'bg-ok text-ink-950'
                            : 'border-2 border-ink-600 text-ink-300'
                      }`}
                    >
                      {done && !active ? <CheckIcon /> : i + 1}
                    </span>
                    <span className="text-left leading-tight">
                      <span
                        className={`block text-[13px] font-semibold ${active ? 'text-ink-100' : 'text-ink-200'}`}
                      >
                        {s.label}
                      </span>
                      <span className="block text-[11px] text-ink-300">{s.hint}</span>
                    </span>
                  </button>
                </div>
              )
            })}
          </nav>

          <div className="flex w-[250px] shrink-0 items-center justify-end gap-2">
            {app.busy && (
              <span
                className="flex min-w-0 items-center gap-2 rounded-full bg-accent/10 px-3 py-1.5 text-[12px] text-accent ring-1 ring-accent/30"
                title={app.busy}
              >
                <Spinner /> <span className="truncate">{app.busy}</span>
              </span>
            )}
            <button
              type="button"
              onClick={() => setSettings(true)}
              title="Réglages"
              aria-label="Réglages"
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-ink-300 transition hover:bg-ink-800 hover:text-ink-100"
            >
              <GearIcon />
            </button>
          </div>
        </header>

        {app.error && (
          <div className="px-6 pt-4">
            <Alert tone="bad">
              <div className="flex items-start justify-between gap-4">
                <span className="whitespace-pre-line">{app.error}</span>
                <Button variant="ghost" onClick={app.clearError}>
                  Fermer
                </Button>
              </div>
            </Alert>
          </div>
        )}

        <main className="min-h-0 flex-1">
          {screen === 'saves' && <SavesScreen app={app} onNext={() => setScreen('pokemon')} />}
          {screen === 'pokemon' && <PokemonScreen app={app} onNext={() => setScreen('bw')} />}
          {screen === 'bw' && <BwScreen app={app} onNext={() => setScreen('transfer')} />}
          {screen === 'transfer' && <TransferScreen app={app} />}
        </main>
      </div>

      {settings && (
        <Modal
          title="Réglages"
          onClose={() => setSettings(false)}
          footer={
            <Button variant="primary" onClick={() => setSettings(false)}>
              Fermer
            </Button>
          }
        >
          <label className="flex cursor-pointer items-start gap-3">
            <input
              type="checkbox"
              className="mt-1"
              checked={sprites}
              onChange={(e) => toggleSprites(e.target.checked)}
            />
            <span>
              <span className="font-medium">Afficher les sprites (PokeAPI)</span>
              <span className="block text-[13px] text-ink-300">
                Sprites Noir/Blanc téléchargés à la demande depuis le dépôt GitHub de PokeAPI, puis gardés en
                cache. C'est le seul accès réseau de l'appli. Hors ligne, le numéro et le nom s'affichent à la
                place.
              </span>
            </span>
          </label>
        </Modal>
      )}
    </SpritesContext.Provider>
  )
}

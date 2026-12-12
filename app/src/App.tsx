import { useEffect, useRef, useState } from 'react'
import { errorMessage } from './api'
import { LANG_NAMES, LANGS, setLang, useLang, useT, type Lang } from './i18n'
import { SpritesContext } from './lib/settings'
import { playSound, setSoundsEnabled, soundsEnabled, unlockSound } from './lib/sound'
import { Icon, type IconName } from './components/Icon'
import { JournalSettings } from './components/JournalSettings'
import { Rail, type Page } from './components/Rail'
import { TransferShow } from './components/TransferShow'
import { Alert, Button, Modal, Spinner, Toast, Toggle } from './components/ui'
import { AdvancedScreen } from './screens/AdvancedScreen'
import { BwScreen } from './screens/BwScreen'
import { DocsScreen } from './screens/DocsScreen'
import { HomeScreen } from './screens/HomeScreen'
import { PokemonScreen } from './screens/PokemonScreen'
import { PluginsScreen } from './screens/PluginsScreen'
import { ReportScreen } from './screens/ReportScreen'
import { SavesScreen } from './screens/SavesScreen'
import { TransferScreen } from './screens/TransferScreen'
import { VcScreen } from './screens/VcScreen'
import { useVc } from './lib/vc'
import { useAdv } from './lib/adv'
import { useAppState, type Screen } from './state'

const STEPS: { id: Screen; icon: IconName }[] = [
  { id: 'saves', icon: 'folder' },
  { id: 'pokemon', icon: 'pokeball' },
  { id: 'bw', icon: 'box' },
  { id: 'transfer', icon: 'swap' },
]

const SPRITES_KEY = 'gen3-to-bw.sprites'

export default function App() {
  const t = useT()
  const lang = useLang()
  const app = useAppState()
  const vc = useVc(app.notify)
  const adv = useAdv(app.notify)
  const [screen, setScreen] = useState<Screen>(
    () => (import.meta.env.DEV && (import.meta.env.VITE_DEMO_SCREEN as Screen | undefined)) || 'saves',
  )
  // Sprites are on by default; they can be turned off in the settings.
  const [sprites, setSprites] = useState(() => localStorage.getItem(SPRITES_KEY) !== '0')
  const [sounds, setSounds] = useState(soundsEnabled)
  const [page, setPage] = useState<Page>('home')
  const [settings, setSettings] = useState(() => import.meta.env.DEV && !!import.meta.env.VITE_DEMO_SETTINGS)

  const current = STEPS.findIndex((s) => s.id === screen)
  // Steps named after the games of the loaded saves: "Emerald", "Black 2"… (generic names otherwise).
  const gen3Names = [...new Set(app.inventory?.gen3Saves.map((sv) => sv.gameName) ?? [])]
  const stepLabel = (id: Screen) =>
    id === 'pokemon' && gen3Names.length > 0
      ? gen3Names.length <= 2
        ? gen3Names.join(' + ')
        : t.nav.gen3Games(gen3Names.length)
      : id === 'bw' && app.inventory?.bwSave
        ? app.inventory.bwSave.gameName
        : t.nav.steps[id].label
  const ready = !!app.inventory?.bwSave
  const enabled: Record<Screen, boolean> = {
    saves: true,
    pokemon: !!app.inventory,
    bw: ready,
    transfer: ready && app.selected.size > 0,
  }

  // "Back": the step before, on the three transfer pages (the saves chosen stay chosen).
  const back: (() => void) | null =
    page === 'transfer' && current > 0
      ? () => setScreen(STEPS[current - 1].id)
      : page === 'vc' && vc.doc && vc.step === 'check'
        ? () => vc.setStep('save')
        : page === 'adv' && adv.doc && adv.step === 'check'
          ? () => adv.setStep('saves')
          : null

  // Development only: saves loaded at startup (VITE_DEMO_GEN3, VITE_DEMO_BW, VITE_DEMO_SCREEN).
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

  // Demo (dev) on the Black/White and Transfer screens: simulation started once the analysis is ready.
  const demoSim = useRef(false)
  useEffect(() => {
    if (
      !import.meta.env.DEV ||
      !['bw', 'transfer'].includes(import.meta.env.VITE_DEMO_SCREEN as string) ||
      demoSim.current
    )
      return
    if (!app.analysis || app.busy || app.simulation) return
    demoSim.current = true
    void app.simulate()
  }, [app])

  // Language changed while saves are loaded: the CLI texts follow, as soon as the current task is over.
  const { dataLang, refreshLanguage, busy } = app
  const loaded = app.saves.gen3.length > 0
  useEffect(() => {
    if (lang !== dataLang && loaded && !busy) void refreshLanguage()
  }, [lang, dataLang, loaded, busy, refreshLanguage])

  const toggleSprites = (on: boolean) => {
    setSprites(on)
    localStorage.setItem(SPRITES_KEY, on ? '1' : '0')
    app.notify(on ? t.settings.spritesOn : t.settings.spritesOff)
  }

  const toggleSounds = (on: boolean) => {
    setSounds(on)
    setSoundsEnabled(on)
    if (on) {
      unlockSound()
      setTimeout(() => playSound('success'), 60)
    }
    app.notify(on ? t.settings.soundsOn : t.settings.soundsOff)
  }

  const show = app.show
  const leaving = show?.doc.mons.filter((m) => m.status === 'ok') ?? []

  return (
    <SpritesContext.Provider value={sprites}>
      <div className="app-bg" aria-hidden="true" />
      <div className="flex h-full gap-3 p-3">
        <Rail page={page} onPage={setPage} onSettings={() => setSettings(true)} />

        <div className="relative flex min-w-0 flex-1 flex-col">
          {/* Same height as the space for the window buttons above the rail: everything lines up. */}
          <div data-tauri-drag-region className="h-8 shrink-0" />
          {/* Transfer steps */}
          {/* Home: no title bar, the cards get the height. */}
          <header
            data-tauri-drag-region
            className={`relative flex shrink-0 items-start justify-center gap-3 ${page === 'home' ? 'h-0' : 'pb-3'}`}
          >
            {back && (
              <Button variant="ghost" onClick={back} className="absolute top-1 left-0">
                <Icon name="chevron-left" size={16} strokeWidth={2.4} /> {t.common.back}
              </Button>
            )}
            {page === 'vc' ? (
              <StepBar
                steps={t.nav.vcSteps}
                current={vc.sent && vc.sent.path === vc.path ? 3 : vc.doc && vc.step === 'check' ? 1 : 0}
                onStep={vc.doc ? (i) => i < 2 && vc.setStep(i === 0 ? 'save' : 'check') : undefined}
                reachable={vc.doc ? 2 : 0}
              />
            ) : page === 'adv' ? (
              <StepBar
                steps={t.nav.advSteps}
                current={
                  adv.doc?.mode === 'sm-apply' && adv.doc.apply?.verified
                    ? 3
                    : adv.doc && adv.step === 'check'
                      ? 1
                      : 0
                }
                // Once the saves are checked, the first two steps can be gone back and forth.
                onStep={adv.doc ? (i) => i < 2 && adv.setStep(i === 0 ? 'saves' : 'check') : undefined}
                reachable={adv.doc ? 2 : 0}
              />
            ) : page === 'home' ? null : page !== 'transfer' ? (
              <div className="flex min-h-[46px] items-center text-[15px] font-semibold text-ink-100">
                {page === 'plugins' ? t.nav.plugins : page === 'docs' ? t.nav.docs : t.nav.report}
              </div>
            ) : (
              <nav className="flex items-center gap-0.5 rounded-2xl border border-ink-700 bg-ink-900/85 p-1">
                {STEPS.map((s, i) => {
                  const active = screen === s.id
                  const done = i < current && enabled[s.id]
                  return (
                    <div key={s.id} className="flex items-center">
                      {i > 0 && <Icon name="chevron-right" size={14} className="mx-0.5 text-ink-500" />}
                      <button
                        type="button"
                        disabled={!enabled[s.id]}
                        onClick={() => setScreen(s.id)}
                        title={t.nav.steps[s.id].hint}
                        className={`flex min-h-[38px] items-center gap-2 rounded-xl px-3.5 text-[14px] transition disabled:cursor-not-allowed disabled:opacity-40 ${
                          active
                            ? 'bg-ink-700 font-semibold text-ink-100'
                            : 'text-ink-300 hover:bg-ink-850 hover:text-ink-100'
                        }`}
                      >
                        <span
                          className={`flex h-[22px] w-[22px] items-center justify-center rounded-full text-[12px] font-semibold ${
                            active
                              ? 'bg-accent text-ink-950'
                              : done
                                ? 'bg-ok/20 text-ok'
                                : 'bg-ink-800 text-ink-300'
                          }`}
                        >
                          {done && !active ? <Icon name="check" size={13} strokeWidth={3} /> : i + 1}
                        </span>
                        <span className={active ? '' : 'hidden min-[1000px]:inline'}>{stepLabel(s.id)}</span>
                      </button>
                    </div>
                  )
                })}
              </nav>
            )}
            {app.busy && (
              <div className="absolute right-0 flex max-w-[340px] items-center gap-2 rounded-xl border border-ink-700 bg-ink-900/85 px-3 py-2 text-[13px] text-ink-200">
                <Spinner /> <span className="truncate">{t.busy[app.busy]}</span>
              </div>
            )}
          </header>
          {app.error != null && (
            <div className="pb-3">
              <Alert tone="bad">
                <div className="flex items-start justify-between gap-4">
                  <span className="whitespace-pre-line">{errorMessage(app.error, t)}</span>
                  <Button variant="ghost" onClick={app.clearError}>
                    {t.common.close}
                  </Button>
                </div>
              </Alert>
            </div>
          )}

          <main className="@container min-h-0 flex-1 overflow-hidden rounded-2xl border border-ink-700 bg-ink-950/60">
            {page === 'home' && (
              <HomeScreen
                onGen3={() => setPage('transfer')}
                onVc={() => setPage('vc')}
                onAdv={() => setPage('adv')}
              />
            )}
            {page === 'adv' && <AdvancedScreen adv={adv} notify={app.notify} plugin3ds={app.plugin3ds} />}
            {page === 'vc' && <VcScreen vc={vc} notify={app.notify} plugin3ds={app.plugin3ds} />}
            {page === 'plugins' && <PluginsScreen app={app} />}
            {page === 'docs' && <DocsScreen />}
            {page === 'report' && <ReportScreen notify={app.notify} dataLang={app.dataLang} />}
            {page === 'transfer' && screen === 'saves' && (
              <SavesScreen app={app} onNext={() => setScreen('pokemon')} />
            )}
            {page === 'transfer' && screen === 'pokemon' && (
              <PokemonScreen app={app} onNext={() => setScreen('bw')} />
            )}
            {page === 'transfer' && screen === 'bw' && (
              <BwScreen app={app} onNext={() => setScreen('transfer')} />
            )}
            {page === 'transfer' && screen === 'transfer' && <TransferScreen app={app} />}
          </main>
        </div>
      </div>

      {show && (
        <TransferShow
          mons={leaving}
          games={[
            ...new Set(
              show.doc.gen3Saves
                .filter((sv) => leaving.some((m) => m.source.saveId === sv.id))
                .map((sv) => sv.game),
            ),
          ]}
          bwGame={show.doc.bwSave?.game ?? 'B'}
          bwName={show.doc.bwSave?.gameName ?? t.common.blackWhite}
          ready={show.message !== null}
          onArrived={() => playSound('success')}
          onClose={() => {
            app.closeShow()
            if (show.message) app.notify(show.message(t))
          }}
        />
      )}

      <div className="pointer-events-none fixed top-4 right-6 z-60 flex max-w-[460px] flex-col items-end gap-2">
        {app.toasts.map((m) => (
          <Toast key={m.id} message={m.message} ok={m.ok} onDone={() => app.hideToast(m.id)} />
        ))}
      </div>

      {settings && (
        <Modal
          title={t.settings.title}
          onClose={() => setSettings(false)}
          footer={
            <Button variant="primary" onClick={() => setSettings(false)}>
              {t.common.close}
            </Button>
          }
        >
          <label className="mb-5 flex items-center justify-between gap-6 border-b border-ink-700 pb-5">
            <span>
              <span className="font-medium">{t.settings.language}</span>
              <span className="block text-[13px] text-ink-300">{t.settings.languageHint}</span>
            </span>
            <select
              className="field w-44 shrink-0"
              value={lang}
              onChange={(e) => setLang(e.target.value as Lang)}
            >
              {LANGS.map((l) => (
                <option key={l} value={l} lang={l}>
                  {LANG_NAMES[l]}
                </option>
              ))}
            </select>
          </label>
          <label className="flex cursor-pointer items-start gap-3">
            <span className="mt-0.5">
              <Toggle checked={sprites} onChange={toggleSprites} />
            </span>
            <span>
              <span className="font-medium">{t.settings.sprites}</span>
              <span className="block text-[13px] text-ink-300">{t.settings.spritesHint}</span>
            </span>
          </label>
          <label className="mt-5 flex cursor-pointer items-start gap-3 border-t border-ink-700 pt-5">
            <span className="mt-0.5">
              <Toggle checked={sounds} onChange={toggleSounds} />
            </span>
            <span>
              <span className="font-medium">{t.settings.sounds}</span>
              <span className="block text-[13px] text-ink-300">{t.settings.soundsHint}</span>
            </span>
          </label>
          <JournalSettings
            onCleared={() => {
              app.notify(t.settings.journalCleared)
              void app.reload()
            }}
          />
        </Modal>
      )}
    </SpritesContext.Provider>
  )
}

/**
 * Steps of a page, shown like those of the Black/White transfer. `current`: index of the step in
 * progress; `steps.length` once they are all done.
 */
function StepBar({
  steps,
  current,
  onStep,
  reachable = 0,
}: {
  steps: string[]
  current: number
  /** If given, the first `reachable` steps can be clicked. */
  onStep?: (i: number) => void
  reachable?: number
}) {
  return (
    <nav className="flex items-center gap-0.5 rounded-2xl border border-ink-700 bg-ink-900/85 p-1">
      {steps.map((label, i) => {
        const active = i === current
        const done = i < current
        return (
          <div key={label} className="flex items-center">
            {i > 0 && <Icon name="chevron-right" size={14} className="mx-0.5 text-ink-500" />}
            <button
              type="button"
              aria-current={active ? 'step' : undefined}
              disabled={!onStep || i >= reachable}
              onClick={() => onStep?.(i)}
              className={`flex min-h-[38px] items-center gap-2 rounded-xl px-3.5 text-[14px] transition disabled:cursor-default ${
                active
                  ? 'bg-ink-700 font-semibold text-ink-100'
                  : 'text-ink-300 enabled:hover:bg-ink-850 enabled:hover:text-ink-100'
              }`}
            >
              <span
                className={`flex h-[22px] w-[22px] items-center justify-center rounded-full text-[12px] font-semibold ${
                  active ? 'bg-accent text-ink-950' : done ? 'bg-ok/20 text-ok' : 'bg-ink-800 text-ink-300'
                }`}
              >
                {done ? <Icon name="check" size={13} strokeWidth={3} /> : i + 1}
              </span>
              <span className={active ? '' : 'hidden min-[1000px]:inline'}>{label}</span>
            </button>
          </div>
        )
      })}
    </nav>
  )
}

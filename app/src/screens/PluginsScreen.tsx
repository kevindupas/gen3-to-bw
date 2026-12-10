import { Icon, type IconName } from '../components/Icon'
import { Toggle } from '../components/ui'
import { useT } from '../i18n'
import type { AppState } from '../state'

type Plugin = {
  id: string
  icon: IconName
  name: string
  summary: string
  needs: string[]
  steps: string[]
  enabled: boolean
  onToggle: (on: boolean) => void
}

/** Plugins: optional features, off by default, turned on here. */
export function PluginsScreen({ app }: { app: AppState }) {
  const t = useT().plugins
  const plugins: Plugin[] = [
    {
      id: '3ds',
      icon: 'gamepad',
      name: t.console.name,
      summary: t.console.summary,
      needs: t.console.needs,
      steps: t.console.steps,
      enabled: app.plugin3ds,
      onToggle: app.setPlugin3ds,
    },
  ]

  return (
    <div className="h-full overflow-y-auto p-4 @5xl:p-6">
      <div className="grid grid-cols-1 gap-4 @5xl:grid-cols-2 @[1600px]:grid-cols-3">
        {plugins.map((p) => (
          <section
            key={p.id}
            className={`flex flex-col rounded-2xl border-2 bg-ink-900 transition ${
              p.enabled ? 'border-accent/60' : 'border-ink-700'
            }`}
          >
            <header className="flex items-start gap-4 border-b border-ink-700 px-5 py-4">
              <span
                className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-xl ${
                  p.enabled ? 'bg-accent/15 text-accent' : 'bg-ink-800 text-ink-300'
                }`}
              >
                <Icon name={p.icon} size={26} />
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <h2 className="text-lg font-semibold">{p.name}</h2>
                  <span
                    className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                      p.enabled ? 'bg-ok/15 text-ok' : 'bg-ink-800 text-ink-300'
                    }`}
                  >
                    {p.enabled ? t.on : t.off}
                  </span>
                </div>
                <p className="mt-1 text-[13px] leading-relaxed text-ink-300">{p.summary}</p>
              </div>
              <span className="mt-1">
                <Toggle label={p.name} checked={p.enabled} onChange={p.onToggle} />
              </span>
            </header>
            <div className="grid grid-cols-1 gap-5 px-5 py-4 @3xl:grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)]">
              <div>
                <h3 className="mb-2 text-[12px] font-semibold tracking-wider text-ink-300">{t.needs}</h3>
                <ul className="space-y-1.5 text-[13px] text-ink-200">
                  {p.needs.map((n) => (
                    <li key={n} className="flex items-center gap-2">
                      <Icon name="check" size={14} strokeWidth={2.6} className="text-ink-400" /> {n}
                    </li>
                  ))}
                </ul>
              </div>
              <div>
                <h3 className="mb-2 text-[12px] font-semibold tracking-wider text-ink-300">{t.onceOn}</h3>
                <ol className="space-y-2 text-[13px] leading-relaxed text-ink-200">
                  {p.steps.map((st, i) => (
                    <li key={st} className="flex gap-2.5">
                      <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-ink-800 text-[11px] font-semibold text-ink-300">
                        {i + 1}
                      </span>
                      <span>{st}</span>
                    </li>
                  ))}
                </ol>
              </div>
            </div>
          </section>
        ))}
      </div>
    </div>
  )
}

import { Icon, type IconName } from './Icon'
import { Logo } from './Logo'

export type Page = 'transfer' | 'plugins' | 'report'

/** Rail d'icônes (actions globales), façon barre latérale d'appli de bureau. */
export function Rail({
  page,
  onPage,
  onHelp,
  onSettings,
}: {
  page: Page
  onPage: (p: Page) => void
  onHelp: () => void
  onSettings: () => void
}) {
  return (
    <div className="flex w-[76px] shrink-0 flex-col">
      {/* Place des feux macOS (barre de titre intégrée), sur le fond : on y saisit la fenêtre. */}
      <div data-tauri-drag-region className="h-8 shrink-0" />
      <nav className="flex min-h-0 flex-1 flex-col items-center gap-1 rounded-2xl border border-ink-700 bg-ink-900/85 py-3">
        <div className="mb-3">
          <Logo size={36} />
        </div>
        <RailItem
          icon="swap"
          label="Transfert"
          active={page === 'transfer'}
          onClick={() => onPage('transfer')}
        />
        <RailItem
          icon="puzzle"
          label="Plugins"
          active={page === 'plugins'}
          onClick={() => onPage('plugins')}
        />
        <RailItem icon="file" label="Rapport" active={page === 'report'} onClick={() => onPage('report')} />
        <RailItem icon="book" label="Aide" onClick={onHelp} />
        <div className="flex-1" />
        <RailItem icon="gear" label="Réglages" onClick={onSettings} />
      </nav>
    </div>
  )
}

function RailItem({
  icon,
  label,
  active = false,
  onClick,
}: {
  icon: IconName
  label: string
  active?: boolean
  onClick?: () => void
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-current={active ? 'page' : undefined}
      className={`flex w-[62px] flex-col items-center gap-1 rounded-xl py-2.5 text-[12px] leading-tight transition ${
        active ? 'bg-ink-800 text-accent' : 'text-ink-300 hover:bg-ink-850 hover:text-ink-100'
      }`}
    >
      <Icon name={icon} size={22} strokeWidth={1.7} />
      <span className={active ? 'text-ink-100' : ''}>{label}</span>
    </button>
  )
}

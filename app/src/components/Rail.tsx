import { useT } from '../i18n'
import { Icon, type IconName } from './Icon'
import { Logo } from './Logo'

export type Page = 'home' | 'transfer' | 'vc' | 'adv' | 'plugins' | 'report' | 'docs'

/** Icon rail (global actions), like the sidebar of a desktop app. */
export function Rail({
  page,
  onPage,
  onSettings,
}: {
  page: Page
  onPage: (p: Page) => void
  onSettings: () => void
}) {
  const t = useT().nav
  return (
    // Above the main panel, so the hover labels can overlap it.
    <div className="relative z-20 flex w-[64px] shrink-0 flex-col">
      {/* Space for the macOS window buttons (built-in title bar), on the background: the window is dragged from here. */}
      <div data-tauri-drag-region className="h-8 shrink-0" />
      <nav className="flex min-h-0 flex-1 flex-col items-center gap-2 py-2">
        <div className="mb-3">
          <Logo size={36} />
        </div>
        <RailItem icon="home" label={t.home} active={page === 'home'} onClick={() => onPage('home')} />
        <RailItem
          icon="swap"
          label={t.transfer}
          active={page === 'transfer'}
          onClick={() => onPage('transfer')}
        />
        <RailItem icon="gameboy" label={t.vc} active={page === 'vc'} onClick={() => onPage('vc')} />
        <RailItem icon="globe" label={t.adv} active={page === 'adv'} onClick={() => onPage('adv')} />
        <div className="my-1 h-px w-7 shrink-0 bg-ink-700" />
        <RailItem
          icon="puzzle"
          label={t.plugins}
          active={page === 'plugins'}
          onClick={() => onPage('plugins')}
        />
        <RailItem icon="file" label={t.report} active={page === 'report'} onClick={() => onPage('report')} />
        <RailItem icon="book" label={t.docs} active={page === 'docs'} onClick={() => onPage('docs')} />
        <div className="flex-1" />
        <RailItem icon="gear" label={t.settings} onClick={onSettings} />
      </nav>
    </div>
  )
}

/** Icon button; its name shows on hover or keyboard focus. */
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
      aria-label={label}
      aria-current={active ? 'page' : undefined}
      className={`group relative flex h-12 w-12 shrink-0 items-center justify-center rounded-[14px] transition ${
        active ? 'bg-ink-800 text-accent' : 'text-ink-300 hover:bg-ink-850 hover:text-ink-100'
      }`}
    >
      <Icon name={icon} size={22} strokeWidth={1.8} />
      <span
        aria-hidden="true"
        className="pointer-events-none absolute top-1/2 left-[calc(100%+10px)] -translate-y-1/2 rounded-lg border border-ink-600 bg-ink-700 px-3 py-1.5 text-[13px] font-semibold whitespace-nowrap text-ink-100 opacity-0 shadow-lg shadow-black/40 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100"
      >
        {label}
      </span>
    </button>
  )
}

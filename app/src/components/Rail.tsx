import { useT } from '../i18n'
import { Icon, type IconName } from './Icon'
import { Logo } from './Logo'

export type Page = 'home' | 'transfer' | 'vc' | 'adv' | 'plugins' | 'report'

/** Icon rail (global actions), like the sidebar of a desktop app. */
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
  const t = useT().nav
  return (
    <div className="flex w-[216px] shrink-0 flex-col">
      {/* Space for the macOS window buttons (built-in title bar), on the background: the window is dragged from here. */}
      <div data-tauri-drag-region className="h-8 shrink-0" />
      <nav className="flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto rounded-2xl border border-ink-700 bg-ink-900/85 px-3 py-4">
        <div className="mb-5 flex items-center gap-2.5 px-2">
          <Logo size={32} />
          <span className="text-[15px] font-semibold text-ink-100">PokeHop</span>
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
        <div className="mx-2 my-3 h-px shrink-0 bg-ink-700" />
        <RailItem
          icon="puzzle"
          label={t.plugins}
          active={page === 'plugins'}
          onClick={() => onPage('plugins')}
        />
        <RailItem icon="file" label={t.report} active={page === 'report'} onClick={() => onPage('report')} />
        <RailItem icon="book" label={t.help} onClick={onHelp} />
        <div className="flex-1" />
        <RailItem icon="gear" label={t.settings} onClick={onSettings} />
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
      className={`flex min-h-10 w-full shrink-0 items-center gap-3 rounded-xl px-3 py-2 text-left text-[13.5px] leading-snug transition ${
        active ? 'bg-ink-800 text-accent' : 'text-ink-300 hover:bg-ink-850 hover:text-ink-100'
      }`}
    >
      <Icon name={icon} size={20} strokeWidth={1.7} />
      <span className={active ? 'font-medium text-ink-100' : ''}>{label}</span>
    </button>
  )
}

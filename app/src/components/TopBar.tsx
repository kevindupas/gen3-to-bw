import { useT } from '../i18n'
import { Icon, type IconName } from './Icon'
import { Logo } from './Logo'
import type { Page } from './Rail'

/** Top bar: transfers as tabs in the middle, tools as icons on the right. The window is dragged from it. */
export function TopBar({
  page,
  onPage,
  onDocs,
  onSettings,
}: {
  page: Page
  onPage: (p: Page) => void
  onDocs: () => void
  onSettings: () => void
}) {
  const t = useT().nav
  const tabs: { id: Page; icon: IconName; label: string }[] = [
    { id: 'home', icon: 'home', label: t.home },
    { id: 'transfer', icon: 'swap', label: t.transfer },
    { id: 'vc', icon: 'gameboy', label: t.vc },
    { id: 'adv', icon: 'globe', label: t.adv },
  ]
  return (
    // Left padding leaves room for the macOS window buttons.
    <header data-tauri-drag-region className="flex h-[52px] shrink-0 items-center gap-4 pr-3 pl-[92px]">
      <div data-tauri-drag-region className="flex shrink-0 items-center gap-2.5">
        <Logo size={28} />
        <span data-tauri-drag-region className="text-[15px] font-semibold text-ink-100">
          PokeHop
        </span>
      </div>

      <nav className="mx-auto flex min-w-0 items-center gap-1 rounded-xl border border-ink-700 bg-ink-900/85 p-1">
        {tabs.map((tab) => {
          const active = page === tab.id
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => onPage(tab.id)}
              aria-current={active ? 'page' : undefined}
              title={tab.label}
              className={`flex h-[34px] shrink-0 items-center gap-2 rounded-lg px-3 text-[14px] transition ${
                active
                  ? 'bg-ink-800 font-semibold text-ink-100'
                  : 'text-ink-300 hover:bg-ink-850 hover:text-ink-100'
              }`}
            >
              <Icon name={tab.icon} size={17} strokeWidth={1.8} className={active ? 'text-accent' : ''} />
              <span className={active ? '' : 'hidden min-[1120px]:inline'}>{tab.label}</span>
            </button>
          )
        })}
      </nav>

      <div className="flex shrink-0 items-center gap-0.5">
        <Tool icon="puzzle" label={t.plugins} active={page === 'plugins'} onClick={() => onPage('plugins')} />
        <Tool icon="file" label={t.report} active={page === 'report'} onClick={() => onPage('report')} />
        <Tool icon="book" label={t.docs} onClick={onDocs} />
        <Tool icon="gear" label={t.settings} onClick={onSettings} />
      </div>
    </header>
  )
}

function Tool({
  icon,
  label,
  active = false,
  onClick,
}: {
  icon: IconName
  label: string
  active?: boolean
  onClick: () => void
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      aria-current={active ? 'page' : undefined}
      title={label}
      className={`flex h-[38px] w-[38px] items-center justify-center rounded-lg transition ${
        active ? 'bg-ink-800 text-accent' : 'text-ink-300 hover:bg-ink-850 hover:text-ink-100'
      }`}
    >
      <Icon name={icon} size={19} strokeWidth={1.8} />
    </button>
  )
}

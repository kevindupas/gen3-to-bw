import { useEffect, useRef, useState, type ElementType, type HTMLAttributes, type ReactNode } from 'react'
import Markdown, { type Components } from 'react-markdown'
import remarkGfm from 'remark-gfm'
import { Icon, type IconName } from '../components/Icon'
import { useT } from '../i18n'
import { DOC_PAGES, docPage, searchDocs, shotUrl, slug, type CalloutKind } from '../lib/docs'

/** HTML tag with its classes, without react-markdown's `node` prop. */
function mk(Tag: ElementType, className: string) {
  return ({ node, ...props }: { node?: unknown } & HTMLAttributes<HTMLElement>) => {
    void node
    return <Tag className={className} {...props} />
  }
}

/** Text of rendered children, for heading anchors. */
function textOf(children: ReactNode): string {
  if (typeof children === 'string' || typeof children === 'number') return String(children)
  if (Array.isArray(children)) return children.map(textOf).join('')
  if (children && typeof children === 'object' && 'props' in children)
    return textOf((children.props as { children?: ReactNode }).children)
  return ''
}

const CALLOUT: Record<CalloutKind, { icon: IconName; box: string; title: string }> = {
  note: { icon: 'book', box: 'border-accent/40 bg-accent/10', title: 'text-accent' },
  tip: { icon: 'sparkle', box: 'border-ok/40 bg-ok/10', title: 'text-ok' },
  warning: { icon: 'warning', box: 'border-warn/40 bg-warn/10', title: 'text-warn' },
}

/** Documentation page: the pages of the website, bundled, with a menu and a search. */
export function DocsScreen() {
  const t = useT().docs
  const [pageId, setPageId] = useState(DOC_PAGES[0].id)
  // `n` changes on every jump, so the same heading can be reached twice.
  const [jump, setJump] = useState<{ at: string | null; n: number }>({ at: null, n: 0 })
  const goTo = (at: string | null) => setJump((j) => ({ at, n: j.n + 1 }))
  const [query, setQuery] = useState('')
  const [zoom, setZoom] = useState<{ src: string; alt: string } | null>(null)
  const content = useRef<HTMLDivElement>(null)
  const page = docPage(pageId) ?? DOC_PAGES[0]
  const hits = query.trim() ? searchDocs(query) : null

  const open = (id: string, at: string | null = null) => {
    if (!docPage(id)) return
    setPageId(id)
    goTo(at)
  }

  // New page: back to the top, or to the heading the link points to.
  useEffect(() => {
    const box = content.current
    if (!box) return
    const target = jump.at ? document.getElementById(jump.at) : null
    if (target) target.scrollIntoView({ block: 'start' })
    else box.scrollTop = 0
  }, [pageId, jump])

  // Escape closes the zoomed screenshot.
  useEffect(() => {
    if (!zoom) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setZoom(null)
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [zoom])

  const heading = (Tag: 'h2' | 'h3', className: string) =>
    function DocHeading({ node, children, ...props }: { node?: unknown } & HTMLAttributes<HTMLElement>) {
      void node
      return (
        <Tag id={slug(textOf(children))} className={`scroll-mt-4 ${className}`} {...props}>
          {children}
        </Tag>
      )
    }

  const MD: Components = {
    h1: mk('h1', 'mb-4 text-[26px] font-semibold text-ink-100'),
    h2: heading('h2', 'mt-9 mb-3 border-b border-ink-700 pb-2 text-[19px] font-semibold text-ink-100'),
    h3: heading('h3', 'mt-6 mb-2 text-[16px] font-semibold text-ink-100'),
    p: mk('p', 'my-3 text-[14.5px] leading-relaxed text-ink-200'),
    ul: mk('ul', 'my-3 list-disc space-y-1.5 pl-5 text-[14.5px] leading-relaxed text-ink-200'),
    ol: mk('ol', 'my-3 list-decimal space-y-1.5 pl-5 text-[14.5px] leading-relaxed text-ink-200'),
    blockquote: mk('blockquote', 'my-3 border-l-2 border-ink-600 pl-4 text-ink-300'),
    code: mk('code', 'rounded bg-ink-800 px-1.5 py-0.5 font-mono text-[12.5px] text-ink-100'),
    pre: mk(
      'pre',
      'my-3 overflow-x-auto rounded-xl border border-ink-700 bg-ink-900 p-4 text-[12.5px] leading-relaxed [&_code]:bg-transparent [&_code]:p-0',
    ),
    table: ({ node, ...p }) => {
      void node
      return (
        <div className="my-4 overflow-x-auto rounded-xl border border-ink-700">
          <table className="w-full border-collapse text-[13.5px]" {...p} />
        </div>
      )
    },
    th: mk('th', 'bg-ink-850 px-3 py-2 text-left font-semibold text-ink-100'),
    td: mk('td', 'border-t border-ink-700 px-3 py-2 align-top text-ink-200'),
    strong: mk('strong', 'font-semibold text-ink-100'),
    hr: mk('hr', 'my-8 border-ink-700'),
    a: ({ node, href = '', children }) => {
      void node
      const local = /^([\w-]+)\.md(?:#(.+))?$/.exec(href)
      if (local || href.startsWith('#'))
        return (
          <button
            type="button"
            onClick={() =>
              local
                ? open(local[1], local[2] ? decodeURIComponent(local[2]) : null)
                : goTo(decodeURIComponent(href.slice(1)))
            }
            className="text-accent underline decoration-accent/40 underline-offset-2 hover:decoration-accent"
          >
            {children}
          </button>
        )
      // Links out of the app are shown, not opened: the app opens no web page.
      return (
        <span className="text-ink-100" title={href}>
          {children} <span className="font-mono text-[12px] text-ink-400">({href})</span>
        </span>
      )
    },
    img: ({ node, src = '', alt = '' }) => {
      void node
      const url = typeof src === 'string' ? shotUrl(src) : undefined
      if (!url) return null
      return (
        <button
          type="button"
          onClick={() => setZoom({ src: url, alt })}
          className="my-4 block w-full cursor-zoom-in overflow-hidden rounded-xl border border-ink-700 shadow-lg shadow-black/30 transition hover:border-ink-500"
          title={t.zoom}
        >
          <img src={url} alt={alt} loading="lazy" className="block w-full" />
        </button>
      )
    },
  }

  return (
    <div className="flex h-full min-h-0">
      {/* Menu and search */}
      <aside className="flex w-[250px] shrink-0 flex-col border-r border-ink-700">
        <div className="relative p-3">
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t.search}
            aria-label={t.search}
            className="field w-full pr-3 pl-3"
          />
        </div>
        <nav className="min-h-0 flex-1 overflow-y-auto px-2 pb-3">
          {hits ? (
            hits.length === 0 ? (
              <p className="px-2 py-2 text-[13px] text-ink-400">{t.noResults}</p>
            ) : (
              hits.map((h) => (
                <button
                  key={h.page.id}
                  type="button"
                  onClick={() => open(h.page.id)}
                  className={`mb-1 block w-full rounded-lg px-3 py-2 text-left transition hover:bg-ink-850 ${
                    h.page.id === page.id ? 'bg-ink-800' : ''
                  }`}
                >
                  <span className="block text-[13.5px] font-semibold text-ink-100">{h.page.title}</span>
                  {h.lines.map((l, i) => (
                    <span key={i} className="mt-0.5 line-clamp-2 text-[12.5px] text-ink-400">
                      {l}
                    </span>
                  ))}
                </button>
              ))
            )
          ) : (
            DOC_PAGES.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => open(p.id)}
                aria-current={p.id === page.id ? 'page' : undefined}
                className={`mb-0.5 block min-h-[34px] w-full rounded-lg px-3 py-1.5 text-left text-[13.5px] transition ${
                  p.parent ? 'pl-7' : ''
                } ${
                  p.id === page.id
                    ? 'bg-ink-800 font-semibold text-accent'
                    : 'text-ink-300 hover:bg-ink-850 hover:text-ink-100'
                }`}
              >
                {p.title}
              </button>
            ))
          )}
        </nav>
      </aside>

      {/* Page */}
      <div ref={content} className="min-h-0 min-w-0 flex-1 overflow-y-auto px-8 py-6 @5xl:px-10">
        <article className="select-text">
          {page.blocks.map((b, i) =>
            b.kind === 'md' ? (
              <Markdown key={i} remarkPlugins={[remarkGfm]} components={MD}>
                {b.text}
              </Markdown>
            ) : (
              <div key={i} className={`my-4 rounded-xl border px-4 py-3 ${CALLOUT[b.kind].box}`}>
                <div
                  className={`mb-1 flex items-center gap-1.5 text-[12px] font-semibold tracking-wide uppercase ${CALLOUT[b.kind].title}`}
                >
                  <Icon name={CALLOUT[b.kind].icon} size={14} /> {t.callouts[b.kind]}
                </div>
                <div className="[&_p]:my-1">
                  <Markdown remarkPlugins={[remarkGfm]} components={MD}>
                    {b.text}
                  </Markdown>
                </div>
              </div>
            ),
          )}
        </article>
      </div>

      {/* On this page (wide windows) */}
      {page.headings.length > 1 && (
        <aside className="hidden w-[210px] shrink-0 overflow-y-auto border-l border-ink-700 px-3 py-6 @6xl:block">
          <p className="mb-2 px-2 text-[12px] font-semibold tracking-wide text-ink-400 uppercase">
            {t.onThisPage}
          </p>
          {page.headings.map((h) => (
            <button
              key={h.id}
              type="button"
              onClick={() => goTo(h.id)}
              className="block w-full rounded-md px-2 py-1 text-left text-[13px] text-ink-300 transition hover:bg-ink-850 hover:text-ink-100"
            >
              {h.text}
            </button>
          ))}
        </aside>
      )}

      {zoom && (
        <button
          type="button"
          onClick={() => setZoom(null)}
          aria-label={t.closeZoom}
          className="fixed inset-0 z-50 flex cursor-zoom-out items-center justify-center bg-black/80 p-8 backdrop-blur-sm"
        >
          <img src={zoom.src} alt={zoom.alt} className="max-h-full max-w-full rounded-xl shadow-2xl" />
        </button>
      )}
    </div>
  )
}

import { save } from '@tauri-apps/plugin-dialog'
import { useEffect, useState, type ElementType, type HTMLAttributes } from 'react'
import Markdown, { type Components } from 'react-markdown'
import remarkGfm from 'remark-gfm'
import { api, errorMessage } from '../api'
import { Icon } from '../components/Icon'
import { Alert, Button, Spinner } from '../components/ui'
import { useT } from '../i18n'
import type { AppState } from '../state'

/** HTML tag with its classes, without react-markdown's `node` prop. */
function mk(Tag: ElementType, className: string) {
  return ({ node, ...props }: { node?: unknown } & HTMLAttributes<HTMLElement>) => {
    void node
    return <Tag className={className} {...props} />
  }
}

/** Markdown report in the style of the app. */
const MD: Components = {
  h1: mk('h1', 'mb-3 text-[22px] font-semibold'),
  h2: mk('h2', 'mt-7 mb-2.5 border-b border-ink-700 pb-1.5 text-[18px] font-semibold'),
  h3: mk('h3', 'mt-5 mb-2 text-[15px] font-semibold'),
  p: mk('p', 'my-2 text-[14px] leading-relaxed text-ink-200'),
  ul: mk('ul', 'my-2 list-disc space-y-1 pl-5 text-[14px] text-ink-200'),
  ol: mk('ol', 'my-2 list-decimal space-y-1 pl-5 text-[14px] text-ink-200'),
  blockquote: mk('blockquote', 'my-3 rounded-lg border border-warn/40 bg-warn/10 px-4 py-2 text-[14px]'),
  code: mk('code', 'rounded bg-ink-800 px-1.5 py-0.5 font-mono text-[12px]'),
  table: ({ node, ...p }) => {
    void node
    return (
      <div className="my-3 overflow-x-auto rounded-lg border border-ink-700">
        <table className="w-full border-collapse text-[13px]" {...p} />
      </div>
    )
  },
  th: mk('th', 'bg-ink-850 px-3 py-2 text-left font-semibold text-ink-200'),
  td: mk('td', 'border-t border-ink-700 px-3 py-1.5 text-ink-200'),
  strong: mk('strong', 'font-semibold text-ink-100'),
}

/** Report page: report of the last run, full width, can be saved as .md. */
export function ReportScreen({ notify, dataLang }: Pick<AppState, 'notify' | 'dataLang'>) {
  const t = useT()
  const [text, setText] = useState<string | null>(null)
  const [err, setErr] = useState<unknown>(null)

  // `dataLang`: the report is written again once the CLI texts have been read in another language.
  useEffect(() => {
    api
      .readReport()
      .then(setText)
      .catch((e: unknown) => setErr(e))
  }, [dataLang])

  const download = async () => {
    try {
      const dest = await save({
        title: t.report.saveTitle,
        defaultPath: t.report.fileName,
        filters: [{ name: 'Markdown', extensions: ['md'] }],
      })
      if (!dest) return
      await api.exportReport(dest)
      notify(t.report.saved(dest))
    } catch (e) {
      setErr(e)
    }
  }

  return (
    <div className="flex h-full flex-col">
      <div className="flex shrink-0 items-center justify-between gap-4 border-b border-ink-700 px-4 py-3 @5xl:px-6">
        <p className="text-[13px] text-ink-300">{t.report.intro}</p>
        <Button variant="primary" onClick={() => void download()} disabled={!text}>
          <Icon name="download" size={16} /> {t.report.download}
        </Button>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4 @5xl:px-6">
        {err != null && <Alert tone="bad">{errorMessage(err, t)}</Alert>}
        {!text && err == null && (
          <p className="flex items-center gap-2 text-ink-300">
            <Spinner /> {t.report.loading}
          </p>
        )}
        {text && (
          <article className="select-text">
            <Markdown remarkPlugins={[remarkGfm]} components={MD}>
              {text}
            </Markdown>
          </article>
        )}
      </div>
    </div>
  )
}

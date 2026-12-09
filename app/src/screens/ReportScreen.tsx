import { save } from '@tauri-apps/plugin-dialog'
import { useEffect, useState, type ElementType, type HTMLAttributes } from 'react'
import Markdown, { type Components } from 'react-markdown'
import remarkGfm from 'remark-gfm'
import { api, errorMessage } from '../api'
import { Icon } from '../components/Icon'
import { Alert, Button, Spinner } from '../components/ui'

/** Balise HTML avec ses classes, sans la prop `node` de react-markdown. */
function mk(Tag: ElementType, className: string) {
  return ({ node, ...props }: { node?: unknown } & HTMLAttributes<HTMLElement>) => {
    void node
    return <Tag className={className} {...props} />
  }
}

/** Mise en forme du rapport Markdown aux couleurs de l'appli. */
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

/** Page Rapport : rapport du dernier traitement, pleine largeur, avec téléchargement en .md. */
export function ReportScreen() {
  const [text, setText] = useState<string | null>(null)
  const [err, setErr] = useState<string | null>(null)
  const [saved, setSaved] = useState<string | null>(null)

  useEffect(() => {
    api
      .readReport()
      .then(setText)
      .catch((e: unknown) => setErr(errorMessage(e)))
  }, [])

  const download = async () => {
    try {
      const dest = await save({
        title: 'Enregistrer le rapport',
        defaultPath: 'rapport-gen3-to-bw.md',
        filters: [{ name: 'Markdown', extensions: ['md'] }],
      })
      if (!dest) return
      await api.exportReport(dest)
      setSaved(dest)
    } catch (e) {
      setErr(errorMessage(e))
    }
  }

  return (
    <div className="flex h-full flex-col">
      <div className="flex shrink-0 items-center justify-between gap-4 border-b border-ink-700 px-4 py-3 @5xl:px-6">
        <p className="text-[13px] text-ink-300">
          Rapport du dernier traitement (inventaire, analyse, simulation, écriture).
        </p>
        <Button variant="primary" onClick={() => void download()} disabled={!text}>
          <Icon name="download" size={16} /> Télécharger le rapport
        </Button>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4 @5xl:px-6">
        {err && <Alert tone="bad">{err}</Alert>}
        {saved && (
          <div className="mb-3">
            <Alert tone="ok">Rapport enregistré : {saved}</Alert>
          </div>
        )}
        {!text && !err && (
          <p className="flex items-center gap-2 text-ink-300">
            <Spinner /> Lecture du rapport…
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

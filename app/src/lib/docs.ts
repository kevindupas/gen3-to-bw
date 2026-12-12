// The documentation pages (docs/*.md, also published as the website) bundled into the app.
// The Markdown is the Just the Docs flavour: front matter, `{: .note }` callouts, `{:toc}`.

const SOURCES = import.meta.glob('../../../docs/*.md', {
  query: '?raw',
  import: 'default',
  eager: true,
}) as Record<string, string>

const SHOTS = import.meta.glob('../../../docs/assets/shots/*.webp', {
  query: '?url',
  import: 'default',
  eager: true,
}) as Record<string, string>

export type CalloutKind = 'note' | 'tip' | 'warning'

/** A run of Markdown, or a callout box around one. */
export type DocBlock = { kind: 'md'; text: string } | { kind: CalloutKind; text: string }

export interface DocPage {
  /** File name without `.md`: what links point to. */
  id: string
  title: string
  order: number
  /** Id of the parent page, for a child page. */
  parent?: string
  blocks: DocBlock[]
  /** `## ` headings, for the "On this page" list. */
  headings: { id: string; text: string }[]
  /** Plain text, for the search. */
  plain: string
}

/** Heading anchor, the way the website makes it: lower case, punctuation dropped, spaces to dashes. */
export function slug(text: string): string {
  return text
    .toLowerCase()
    .trim()
    .replace(/[^\p{L}\p{N}\s-]/gu, '')
    .replace(/\s+/g, '-')
}

/** Plain text of a Markdown line: no links, emphasis or code marks. */
function plainLine(line: string): string {
  return line
    .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/[*_`#>|\\]/g, '')
    .trim()
}

function parse(file: string, source: string): DocPage {
  const id = file.replace(/^.*\//, '').replace(/\.md$/, '')
  const fm = /^---\n([\s\S]*?)\n---\n/.exec(source)
  const meta: Record<string, string> = {}
  for (const line of fm?.[1].split('\n') ?? []) {
    const m = /^(\w+):\s*(.*)$/.exec(line)
    if (m) meta[m[1]] = m[2].trim()
  }
  const lines = source
    .slice(fm?.[0].length ?? 0)
    .replace(/^1\. TOC\n\{:toc\}\n?/m, '')
    .split('\n')
    .filter((l) => l.trim() !== '{: .no_toc }')

  // A `{: .note }` line makes a callout of the paragraph after it.
  const blocks: DocBlock[] = []
  let md: string[] = []
  for (let i = 0; i < lines.length; i++) {
    const callout = /^\{: \.(note|tip|warning) \}$/.exec(lines[i].trim())
    if (!callout) {
      md.push(lines[i])
      continue
    }
    const body: string[] = []
    while (i + 1 < lines.length && lines[i + 1].trim() !== '') body.push(lines[++i])
    if (md.length) blocks.push({ kind: 'md', text: md.join('\n') })
    md = []
    blocks.push({ kind: callout[1] as CalloutKind, text: body.join('\n') })
  }
  if (md.length) blocks.push({ kind: 'md', text: md.join('\n') })

  const headings = lines
    .filter((l) => l.startsWith('## '))
    .map((l) => {
      const text = plainLine(l.slice(3))
      return { id: slug(text), text }
    })

  return {
    id,
    title: meta.title ?? id,
    order: Number(meta.nav_order ?? 99),
    parent: meta.parent,
    blocks,
    headings,
    // One line per paragraph, so a search result reads as a sentence.
    plain: lines
      .join('\n')
      .split(/\n\s*\n/)
      .map((par) => par.split('\n').map(plainLine).filter(Boolean).join(' '))
      .filter(Boolean)
      .join('\n'),
  }
}

const all = Object.entries(SOURCES).map(([file, src]) => parse(file, src))
const byTitle = new Map(all.map((p) => [p.title, p.id]))
for (const p of all) if (p.parent) p.parent = byTitle.get(p.parent) ?? p.parent

/** Pages in menu order, each child page right after its parent. */
export const DOC_PAGES: DocPage[] = all
  .filter((p) => !p.parent)
  .sort((a, b) => a.order - b.order)
  .flatMap((p) => [p, ...all.filter((c) => c.parent === p.id).sort((a, b) => a.order - b.order)])

export const docPage = (id: string) => DOC_PAGES.find((p) => p.id === id)

/** Bundled URL of a screenshot, from its path in the Markdown (`assets/shots/x.webp`). */
export function shotUrl(src: string): string | undefined {
  const name = src.replace(/^.*\//, '')
  return Object.entries(SHOTS).find(([file]) => file.endsWith(`/${name}`))?.[1]
}

export interface DocHit {
  page: DocPage
  /** Lines that hold the words looked for. */
  lines: string[]
}

/** Pages holding every word of `query` (case and accents ignored), best first. */
export function searchDocs(query: string): DocHit[] {
  const fold = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
  const words = fold(query).split(/\s+/).filter(Boolean)
  if (words.length === 0) return []
  return DOC_PAGES.flatMap((page) => {
    const text = fold(`${page.title}\n${page.plain}`)
    if (!words.every((w) => text.includes(w))) return []
    const lines = page.plain
      .split('\n')
      .filter((l) => words.some((w) => fold(l).includes(w)))
      .slice(0, 2)
      .map((l) => {
        // From a little before the first word found.
        const at = Math.min(...words.map((w) => fold(l).indexOf(w)).filter((i) => i >= 0))
        if (at < 50) return l
        const from = l.lastIndexOf(' ', at - 30)
        return `…${l.slice(from + 1)}`
      })
    return [{ page, lines, score: fold(page.title).includes(words[0]) ? 0 : 1 }]
  })
    .sort((a, b) => a.score - b.score)
    .map(({ page, lines }) => ({ page, lines }))
}

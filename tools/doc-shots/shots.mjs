// Screenshots of the app for the documentation (docs/assets/shots), in English.
//
// The app runs in Chrome (Vite dev server) with the Tauri bridge replaced: every command runs the
// real CLI sidecar on fake saves written by tools/DemoSaves. No real save is ever read or written.
//
// Needs: the sidecar (bash scripts/build-sidecar.sh), the .NET SDK, Google Chrome, cwebp (brew install webp).
// Shots are taken at 2x, then saved as 1920×1200 WebP (quality 90): sharp text, a third of the PNG size.
// Usage: npm run shots [-- <flow> ...]   (flows: docs, home, gen3, vc, adv, plugins, settings)

import { execFileSync, spawn } from 'node:child_process'
import { createHash } from 'node:crypto'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright-core'

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
const APP = path.join(REPO, 'app')
const OUT = path.join(REPO, 'docs/assets/shots')
const CACHE = path.join(REPO, 'tools/doc-shots/.cache')
const PORT = 5199
const VIEWPORT = { width: 1280, height: 800 }

/** Paths shown in the app: the real files live in a temporary folder. */
const SHOWN_SAVES = '/Users/hop/Desktop/Saves'
const SHOWN_WORK = '/Users/hop/Documents/PokeHop'

const only = process.argv.slice(2)
const wants = (flow) => only.length === 0 || only.includes(flow)

function run(cmd, args, opts = {}) {
  return new Promise((resolve, reject) => {
    const p = spawn(cmd, args, { ...opts, stdio: ['ignore', 'pipe', 'pipe'] })
    let stdout = ''
    let stderr = ''
    p.stdout.on('data', (d) => (stdout += d))
    p.stderr.on('data', (d) => (stderr += d))
    p.on('error', reject)
    p.on('close', (code) => resolve({ code, stdout, stderr }))
  })
}

function sidecar() {
  const dir = path.join(APP, 'src-tauri/binaries')
  const file = fs.existsSync(dir) && fs.readdirSync(dir).find((f) => f.startsWith('pokehop-cli-'))
  if (!file) throw new Error('No sidecar: run bash scripts/build-sidecar.sh first.')
  return path.join(dir, file)
}

// ---- Fake saves and working folders ----

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'pokehop-shots-'))
const SAVES = path.join(tmp, 'saves')
const WORK = path.join(tmp, 'work')
const dirs = {
  out: path.join(WORK, 'out'),
  backups: path.join(WORK, 'backups'),
  journal: path.join(WORK, 'journal.json'),
}

console.log('Writing the demo saves…')
const gen = await run('dotnet', ['run', '--project', path.join(REPO, 'tools/DemoSaves'), '--', SAVES], {
  env: { ...process.env, DOTNET_CLI_TELEMETRY_OPTOUT: '1', DOTNET_NOLOGO: '1' },
})
if (gen.code !== 0) throw new Error(gen.stdout + gen.stderr)

const toReal = (s) => s.replaceAll(SHOWN_SAVES, SAVES).replaceAll(SHOWN_WORK, WORK)
const toShown = (s) =>
  s
    .replaceAll(fs.realpathSync(SAVES), SHOWN_SAVES)
    .replaceAll(SAVES, SHOWN_SAVES)
    .replaceAll(fs.realpathSync(tmp) + '/work', SHOWN_WORK)
    .replaceAll(WORK, SHOWN_WORK)
const shown = (name) => `${SHOWN_SAVES}/${name}`

// ---- The Tauri commands, on the real CLI ----

const CLI = sidecar()

async function cli(args) {
  const { stdout, stderr } = await run(CLI, args)
  const text = toShown(stdout)
  let doc
  try {
    doc = JSON.parse(text)
  } catch {
    throw { kind: 'error', message: stderr || stdout }
  }
  if (doc.error) throw { kind: doc.error, message: doc.message }
  return doc
}

function savesArgs(saves, lang) {
  const args = []
  for (const p of saves.gen3) args.push('--gen3', toReal(p))
  if (saves.bw) args.push('--bw', toReal(saves.bw))
  for (const g of saves.games) args.push('--game', `${path.basename(g.path)}=${g.game}`)
  args.push('--out', dirs.out, '--backups', dirs.backups, '--lang', lang, '--json')
  return args
}

function planArgs(input, lang) {
  const args = savesArgs(input.saves, lang)
  if (input.only || Object.keys(input.fixes).length > 0) {
    const sel = path.join(WORK, 'selection.json')
    fs.mkdirSync(WORK, { recursive: true })
    fs.writeFileSync(sel, JSON.stringify({ only: input.only, fixes: input.fixes }))
    args.push('--selection', sel)
  }
  args.push('--start-box', String(input.startBox))
  if (input.startBox === 1) args.push('--free-box1')
  if (input.keepBoxNames) args.push('--keep-box-names')
  args.push('--journal', dirs.journal)
  return args
}

const stamp = () => new Date().toISOString().replace(/[-:]/g, '').replace('T', '-').slice(0, 15)

function smArgs(a, output) {
  const args = ['sm', '--save', toReal(a.save), '--target', toReal(a.target), '--backups', dirs.backups]
  args.push('--journal', dirs.journal, '--lang', a.lang, '--json')
  if (output) args.push('--yes', '--output', output)
  return args
}

async function sprite({ species, shiny, animated }) {
  if (species < 1 || species > 649) return null
  const ext = animated ? 'gif' : 'png'
  const name = `${animated ? 'anim-' : ''}${shiny ? 'shiny-' : ''}${species}.${ext}`
  const file = path.join(CACHE, name)
  if (!fs.existsSync(file)) {
    const base =
      'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/versions/generation-v/black-white'
    const res = await fetch(`${base}/${animated ? 'animated/' : ''}${shiny ? 'shiny/' : ''}${species}.${ext}`)
    if (!res.ok) return null
    fs.mkdirSync(CACHE, { recursive: true })
    fs.writeFileSync(file, Buffer.from(await res.arrayBuffer()))
  }
  return `data:image/${ext === 'gif' ? 'gif' : 'png'};base64,${fs.readFileSync(file).toString('base64')}`
}

/** Checkpoint backups on a pretend 3DS (plugin screenshots). */
const consoleGames = {
  console_list: [
    {
      folder: 'IRBO POKEMON B',
      code: 'IRBO',
      game: 'B',
      backups: [{ name: '20261201-183012', file: 'main', size: 524288 }],
    },
  ],
  console_list_vc: [
    {
      folder: '0x0172A Pokémon Crystal',
      code: '0x0172A',
      game: 'C',
      language: 'en',
      backups: [{ name: '20261128-200244', file: 'sav.dat', size: 65536 }],
    },
  ],
  console_list_gen7: [
    {
      folder: '0x01B50 Pokémon Ultra Sun',
      code: '0x01B50',
      game: 'US',
      backups: [{ name: '20261202-091503', file: 'main', size: 445440 }],
    },
  ],
}
const consoleFiles = {
  console_download: 'Black.sav',
  console_download_vc: 'Crystal.sav',
  console_download_gen7: 'UltraSun.sav',
}

let picks = []
const sha = (p) =>
  createHash('sha256')
    .update(fs.readFileSync(toReal(p)))
    .digest('hex')

async function command(cmd, a) {
  switch (cmd) {
    case 'classify_saves':
      return a.paths.map((p) => {
        const size = fs.existsSync(toReal(p)) ? fs.statSync(toReal(p)).size : 0
        const kind = size === 0x10000 || size === 0x20000 ? 'gen3' : size === 0x80000 ? 'bw' : 'unknown'
        return { path: p, kind }
      })
    case 'load_saves':
      return cli(['list', ...savesArgs(a.saves, a.lang)])
    case 'plan':
      return cli(['plan', ...planArgs(a.input, a.lang)])
    case 'apply': {
      const output = path.join(dirs.out, path.basename(a.output))
      return cli(['apply', ...planArgs(a.input, a.lang), '--yes', '--output', output])
    }
    case 'default_output_path':
      return `${SHOWN_WORK}/out/${path.basename(a.bw, path.extname(a.bw))}_modified.sav`
    case 'save_info':
      return cli(['info', '--save', toReal(a.save), '--lang', a.lang, '--json'])
    case 'check_vc':
      return cli(['vc', '--save', toReal(a.save), '--backups', dirs.backups, '--lang', a.lang, '--json'])
    case 'plan_sm':
      return cli(smArgs(a))
    case 'apply_sm': {
      const stem = path.basename(a.target, path.extname(a.target))
      return cli(smArgs(a, path.join(dirs.out, `${stem}-pokehop-${stamp()}.sav`)))
    }
    case 'journal_info':
    case 'clear_journal': {
      const count = fs.existsSync(dirs.journal)
        ? (JSON.parse(fs.readFileSync(dirs.journal, 'utf8')).entries ?? []).length
        : 0
      return { count, path: `${SHOWN_WORK}/journal.json` }
    }
    case 'read_report': {
      const f = path.join(dirs.out, 'report.md')
      if (!fs.existsSync(f)) throw { kind: 'error', key: 'noReport', message: 'No report yet.' }
      return toShown(fs.readFileSync(f, 'utf8'))
    }
    case 'sprite':
      return sprite(a)
    case 'console_list':
    case 'console_list_vc':
    case 'console_list_gen7':
      return consoleGames[cmd]
    case 'console_download':
    case 'console_download_vc':
    case 'console_download_gen7': {
      const p = shown(consoleFiles[cmd])
      return { path: p, sha256: sha(p), origin: a.origin }
    }
    case 'console_upload':
    case 'console_upload_vc':
    case 'console_upload_gen7':
      await new Promise((r) => setTimeout(r, 600))
      return {
        backup: `pokehop-${stamp()}`,
        remotePath: `/3ds/Checkpoint/saves/${a.origin.folder}/pokehop`,
        sha256: sha(a.path),
      }
    case 'plugin:dialog|open':
      return picks.shift() ?? null
    case 'plugin:dialog|save':
      return `${SHOWN_WORK}/out/${a.options?.defaultPath ? path.basename(a.options.defaultPath) : 'Black_modified.sav'}`
    default:
      if (cmd.startsWith('plugin:event')) return 1
      if (!cmd.startsWith('plugin:')) console.log('  (no fake for', cmd + ')')
      return null
  }
}

// ---- Browser ----

console.log('Starting the app (Vite)…')
// --bypass-lock: the app may already run in dev mode on its usual port.
const vite = spawn('npx', ['vite', '--port', String(PORT), '--strictPort', '--bypass-lock'], { cwd: APP })
let viteLog = ''
vite.stdout.on('data', (d) => (viteLog += d))
vite.stderr.on('data', (d) => (viteLog += d))
const url = `http://localhost:${PORT}`
for (let i = 0; ; i++) {
  try {
    if ((await fetch(url)).ok) break
  } catch {
    /* not up yet */
  }
  if (i > 100 || vite.exitCode !== null) {
    vite.kill()
    throw new Error(`Vite did not start:\n${viteLog}`)
  }
  await new Promise((r) => setTimeout(r, 200))
}

const browser = await chromium.launch({ channel: 'chrome' })
fs.mkdirSync(OUT, { recursive: true })

/** `viewport`: same 16:10 shape as VIEWPORT, so the WebP is still 1920×1200. */
async function newPage(storage = {}, viewport = VIEWPORT) {
  const page = await browser.newPage({ viewport, deviceScaleFactor: 2, locale: 'en-US' })
  page.on('pageerror', (e) => console.log('  page error:', e.message))
  await page.exposeFunction('__pokehop', async (cmd, a) => {
    try {
      return { ok: await command(cmd, a) }
    } catch (e) {
      return { err: e }
    }
  })
  await page.addInitScript((storage) => {
    localStorage.setItem('gen3-to-bw.lang', 'en')
    for (const [k, v] of Object.entries(storage)) localStorage.setItem(k, v)
    window.__TAURI_EVENT_PLUGIN_INTERNALS__ = { unregisterListener() {} }
    window.__TAURI_INTERNALS__ = {
      invoke: async (cmd, a) => {
        const r = await window.__pokehop(cmd, JSON.parse(JSON.stringify(a ?? {})))
        if ('err' in r) throw r.err
        return r.ok
      },
      transformCallback: () => 1,
      metadata: { currentWindow: { label: 'main' }, currentWebview: { label: 'main', windowLabel: 'main' } },
    }
  }, storage)
  await page.goto(url)
  // Toasts come and go: they would cover the screen in the screenshots.
  await page.addStyleTag({ content: '[role="status"] { visibility: hidden !important; }' })
  await page.waitForTimeout(800)
  return page
}

async function shot(page, name, wait = 400) {
  await page.waitForTimeout(wait)
  const png = path.join(tmp, `${name}.png`)
  await page.screenshot({ path: png })
  execFileSync('cwebp', ['-quiet', '-resize', '1920', '1200', '-q', '90', '-m', '6', png, '-o', path.join(OUT, `${name}.webp`)])
  fs.rmSync(png)
  console.log('  ✓', name)
}

const flows = (await import('./flows.mjs')).default
try {
  for (const [name, flow] of Object.entries(flows)) {
    if (!wants(name)) continue
    console.log(`Flow: ${name}`)
    // Each flow starts with an empty journal: an earlier flow may have sent the same Pokémon.
    fs.rmSync(dirs.journal, { force: true })
    await flow({
      newPage,
      shot,
      pick: (...names) => (picks = names.map((n) => (Array.isArray(n) ? n.map(shown) : shown(n)))),
    })
  }
} finally {
  await browser.close()
  vite.kill()
  fs.rmSync(tmp, { recursive: true, force: true })
}
console.log(`Screenshots in ${path.relative(REPO, OUT)}`)

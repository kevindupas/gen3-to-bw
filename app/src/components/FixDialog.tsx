import { useState } from 'react'
import type { MonFix } from '../bindings/MonFix'
import type { MonResult } from '../bindings/MonResult'
import { monLabel } from '../lib/ui'
import { Sprite } from './Sprite'
import { Button, Modal } from './ui'

/**
 * Correction d'un Pokémon refusé, comme dans le jeu 3G : Effaceur de capacités pour les CS,
 * Maître des capacités pour réapprendre une attaque de niveau, Lettre reprise.
 */
export function FixDialog({
  mon,
  current,
  busy,
  onCancel,
  onApply,
}: {
  mon: MonResult
  current: MonFix | null
  busy: boolean
  onCancel: () => void
  onApply: (fix: MonFix | null) => void
}) {
  const f = mon.fixable!
  const [replacement, setReplacement] = useState<number | null>(current?.replacement ?? null)
  const hmIds = new Set(f.hms.map((h) => h.id))

  // Attaques avant correction : celles du Pokémon d'origine (si déjà corrigé, on les reconstitue).
  const before =
    current && mon.fixesApplied.length > 0
      ? [...mon.info.moves.filter((m) => m.id !== current?.replacement), ...f.hms]
      : mon.info.moves
        ? [...mon.info.moves.filter((m) => m.id !== current?.replacement), ...f.hms]
        : mon.info.moves
  const kept = before.filter((m) => !hmIds.has(m.id))
  const learned = f.replacements.find((m) => m.id === replacement) ?? null
  const after = f.hms.length > 0 ? [...kept, ...(learned ? [learned] : [])] : before
  const missing = f.replacementRequired && replacement === null

  const fix: MonFix = {
    forgetHms: f.hms.length > 0,
    replacement: f.hms.length > 0 ? replacement : null,
    removeMail: f.mail !== null,
  }

  return (
    <Modal
      title="Corriger ce Pokémon"
      onClose={busy ? undefined : onCancel}
      footer={
        <>
          {current && (
            <Button variant="ghost" className="mr-auto" onClick={() => onApply(null)} disabled={busy}>
              Retirer la correction
            </Button>
          )}
          <Button variant="ghost" onClick={onCancel} disabled={busy}>
            Annuler
          </Button>
          <Button variant="primary" onClick={() => onApply(fix)} disabled={busy || missing}>
            {current ? 'Mettre à jour la correction' : 'Corriger ce Pokémon'}
          </Button>
        </>
      }
    >
      <div className="mb-5 flex items-center gap-4">
        <div className="flex h-20 w-20 items-center justify-center rounded-2xl bg-ink-800">
          <Sprite species={mon.info.species} shiny={mon.info.isShiny} name={mon.info.speciesName} size={80} />
        </div>
        <div>
          <div className="text-lg font-semibold">{monLabel(mon)}</div>
          <div className="text-[13px] text-ink-300">Niveau {mon.info.level}</div>
        </div>
      </div>

      <ol className="space-y-3 text-[13px]">
        {f.hms.length > 0 && (
          <Step n={1} title="Oublier les CS" hint="Effaceur de capacités du jeu 3G">
            <div className="flex flex-wrap gap-1.5">
              {f.hms.map((h) => (
                <span
                  key={h.id}
                  className="rounded-md bg-warn/15 px-2 py-1 text-warn line-through ring-1 ring-warn/40"
                >
                  {h.name}
                </span>
              ))}
            </div>
          </Step>
        )}
        {f.hms.length > 0 && f.replacements.length > 0 && (
          <Step
            n={2}
            title={
              f.replacementRequired
                ? 'Réapprendre une attaque (obligatoire)'
                : 'Réapprendre une attaque (facultatif)'
            }
            hint={
              f.replacementRequired
                ? 'Il ne connaît que des CS : le jeu refuse d’effacer sa dernière attaque.'
                : 'Maître des capacités : une attaque de niveau qu’il connaît déjà à son niveau.'
            }
          >
            <select
              className="field w-full"
              value={replacement ?? ''}
              onChange={(e) => setReplacement(e.target.value ? Number(e.target.value) : null)}
            >
              <option value="" disabled={f.replacementRequired}>
                {f.replacementRequired ? 'Choisir une attaque…' : 'Aucune, garder les autres attaques'}
              </option>
              {f.replacements.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name}
                </option>
              ))}
            </select>
          </Step>
        )}
        {f.mail && (
          <Step n={f.hms.length > 0 ? 3 : 1} title="Reprendre la Lettre" hint="Elle reste dans ta save 3G.">
            <span className="rounded-md bg-ink-800 px-2 py-1 line-through">{f.mail}</span>
          </Step>
        )}
      </ol>

      {f.hms.length > 0 && (
        <div className="mt-5 grid grid-cols-[auto_1fr] items-start gap-x-4 gap-y-2 rounded-xl border border-ink-700 bg-ink-850 p-4 text-[13px]">
          <span className="pt-1 text-ink-300">Avant</span>
          <Moves moves={before} hm={hmIds} />
          <span className="pt-1 text-ink-300">Après</span>
          <Moves moves={after} hm={new Set()} />
        </div>
      )}

      <p className="mt-4 text-[12px] leading-relaxed text-ink-300">
        La correction s’applique à la copie transférée : ta save 3G n’est pas modifiée. Le Pokémon est ensuite
        converti et vérifié par l’analyse de légalité, comme les autres. S’il ne passe pas, il reste refusé.
      </p>
    </Modal>
  )
}

function Step({
  n,
  title,
  hint,
  children,
}: {
  n: number
  title: string
  hint: string
  children: React.ReactNode
}) {
  return (
    <li className="flex gap-3">
      <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-accent text-[12px] font-bold text-ink-950">
        {n}
      </span>
      <div className="min-w-0 flex-1 space-y-2">
        <div>
          <div className="font-semibold">{title}</div>
          <div className="text-[12px] text-ink-300">{hint}</div>
        </div>
        {children}
      </div>
    </li>
  )
}

function Moves({ moves, hm }: { moves: { id: number; name: string }[]; hm: Set<number> }) {
  if (moves.length === 0) return <span className="pt-1 text-bad">Aucune attaque</span>
  return (
    <div className="flex flex-wrap gap-1.5">
      {moves.map((m) => (
        <span
          key={m.id}
          className={`rounded-md px-2 py-1 ${hm.has(m.id) ? 'bg-warn/15 text-warn ring-1 ring-warn/40' : 'bg-ink-700'}`}
        >
          {m.name}
        </span>
      ))}
    </div>
  )
}

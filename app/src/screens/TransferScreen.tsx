import { save } from '@tauri-apps/plugin-dialog'
import { useState } from 'react'
import { api, errorMessage } from '../api'
import type { ReportDocument } from '../bindings/ReportDocument'
import { Icon } from '../components/Icon'
import { Alert, Button, Modal, Panel, Spinner, Stat } from '../components/ui'
import { fileName, monLabel } from '../lib/ui'
import type { AppState } from '../state'

export function TransferScreen({ app }: { app: AppState }) {
  const sim = app.simulation
  const [output, setOutput] = useState<string | null>(null)
  const [note, setNote] = useState<string | null>(null)

  if (app.result?.apply) return <DoneScreen doc={app.result} />

  const s = sim?.summary
  const blocking = !!sim && (s?.missing ?? 0) > 0
  const nationalDexMissing = sim?.nationalDexUnlocked === false

  const chooseOutput = async () => {
    const bw = app.saves.bw
    if (!bw) return
    try {
      const suggested = await api.defaultOutputPath(bw)
      const picked = await save({
        title: 'Enregistrer la save Noir/Blanc modifiée',
        defaultPath: suggested,
        filters: [{ name: 'Save', extensions: ['sav'] }],
      })
      if (!picked) return
      if (picked === bw) {
        setNote("C'est ta save d'origine : choisis un autre nom, elle ne doit jamais être écrasée.")
        return
      }
      setNote(null)
      setOutput(picked)
    } catch (e) {
      setNote(errorMessage(e))
    }
  }

  return (
    <div className="flex h-full min-h-0 flex-col gap-5 overflow-auto p-6">
      <div className="flex items-center gap-3">
        <Button
          variant="secondary"
          onClick={() => void app.simulate()}
          disabled={!!app.busy || app.selected.size === 0}
        >
          {app.busy?.startsWith('Simulation') && <Spinner />}
          {sim ? 'Relancer la simulation' : 'Simuler'}
        </Button>
        <Button
          variant="primary"
          onClick={() => void chooseOutput()}
          disabled={!sim || blocking || !!app.busy}
        >
          Écrire la save…
        </Button>
        {!sim && (
          <span className="text-[13px] text-ink-300">
            Simule d'abord : rien n'est écrit pendant la simulation.
          </span>
        )}
      </div>

      {note && <Alert tone="warn">{note}</Alert>}
      {nationalDexMissing && (
        <Alert tone="bad">
          <strong>Pokédex National non débloqué</strong> dans ta save Noir/Blanc : le Labo de Poké Transfert
          n'est pas encore accessible en jeu. Par la voie officielle, ce transfert serait impossible.
        </Alert>
      )}
      {sim?.warnings
        .filter((w) => !w.includes('Pokédex National'))
        .map((w) => (
          <Alert key={w} tone="warn">
            {w}
          </Alert>
        ))}

      {s && (
        <>
          <div className="flex flex-wrap gap-3">
            <Stat label="À transférer" value={s.transferred} tone="var(--color-ok)" />
            <Stat label="Refusés" value={s.refused} tone="var(--color-bad)" />
            <Stat label="Doublons ignorés" value={s.duplicates} tone="var(--color-dup)" />
            <Stat label="Places libres après" value={s.freeSlotsAfter} />
            <Stat label="Objets retirés" value={s.itemsRemoved} />
          </div>
          <Panel className="overflow-hidden">
            <table className="w-full text-[13px]">
              <thead className="bg-ink-850 text-left text-ink-300">
                <tr>
                  <th className="px-4 py-2 font-medium">Save</th>
                  <th className="px-4 py-2 font-medium">Transférables</th>
                  <th className="px-4 py-2 font-medium">Refusés</th>
                  <th className="px-4 py-2 font-medium">Doublons</th>
                  <th className="px-4 py-2 font-medium">Non sélectionnés</th>
                </tr>
              </thead>
              <tbody>
                {s.perSave.map((c) => (
                  <tr key={c.saveId} className="border-t border-ink-700">
                    <td className="px-4 py-2">{c.saveId}</td>
                    <td className="px-4 py-2 text-ok">{c.ok}</td>
                    <td className="px-4 py-2 text-bad">{c.refused}</td>
                    <td className="px-4 py-2 text-dup">{c.duplicates}</td>
                    <td className="px-4 py-2 text-ink-300">{c.notSelected}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Panel>
          <Panel className="p-4">
            <h3 className="mb-2 font-semibold">Placement</h3>
            <ul className="grid grid-cols-[repeat(auto-fill,minmax(320px,1fr))] gap-x-6 gap-y-1 text-[13px]">
              {sim.mons
                .filter((m) => m.status === 'ok' && m.target)
                .map((m) => (
                  <li key={m.id} className="flex justify-between gap-3 border-b border-ink-800 py-1">
                    <span className="truncate">{monLabel(m)}</span>
                    <span className="shrink-0 text-ink-300">
                      Boîte {m.target!.box}, n° {m.target!.slot}
                    </span>
                  </li>
                ))}
            </ul>
          </Panel>
        </>
      )}

      {output && sim && s && (
        <ConfirmWrite
          output={output}
          sim={sim}
          busy={!!app.busy}
          onCancel={() => setOutput(null)}
          onConfirm={async () => {
            const doc = await app.write(output)
            if (doc) setOutput(null)
          }}
        />
      )}
    </div>
  )
}

function ConfirmWrite({
  output,
  sim,
  busy,
  onCancel,
  onConfirm,
}: {
  output: string
  sim: ReportDocument
  busy: boolean
  onCancel: () => void
  onConfirm: () => Promise<void>
}) {
  const s = sim.summary!
  return (
    <Modal
      title="Écrire la save Noir/Blanc ?"
      onClose={busy ? undefined : onCancel}
      footer={
        <>
          <Button variant="ghost" onClick={onCancel} disabled={busy}>
            Annuler
          </Button>
          <Button variant="primary" onClick={() => void onConfirm()} disabled={busy}>
            {busy && <Spinner />}
            Écrire {s.transferred} Pokémon
          </Button>
        </>
      }
    >
      <ul className="space-y-2 text-[13px]">
        <li>
          <strong className="text-ok">{s.transferred} Pokémon</strong> ajoutés à partir de la boîte{' '}
          {sim.startBox}, dans des emplacements vides uniquement.
        </li>
        <li>
          Pokédex mis à jour (vu + capturé), comme par la vraie voie. Rien d'autre ne change dans la save.
        </li>
        <li>
          Fichier écrit : <span className="font-mono text-accent">{fileName(output)}</span>
          <div className="truncate font-mono text-[11px] text-ink-300">{output}</div>
        </li>
        <li>Ta save d'origine n'est pas modifiée, et une copie de sauvegarde est faite avant l'écriture.</li>
        <li>La save écrite est relue et vérifiée Pokémon par Pokémon.</li>
      </ul>
    </Modal>
  )
}

function DoneScreen({ doc }: { doc: ReportDocument }) {
  const a = doc.apply!
  const [err, setErr] = useState<string | null>(null)
  const run = (p: Promise<void>) => p.catch((e) => setErr(errorMessage(e)))
  return (
    <div className="flex h-full flex-col items-center justify-center gap-6 overflow-auto p-10">
      <div className="rise text-center">
        <div
          className={`mx-auto flex h-20 w-20 items-center justify-center rounded-full ${
            a.verified ? 'bg-ok/15 text-ok ring-2 ring-ok/40' : 'bg-bad/15 text-bad ring-2 ring-bad/40'
          }`}
        >
          <Icon name={a.verified ? 'check' : 'x'} size={40} strokeWidth={2.6} />
        </div>
        <h2 className="mt-3 text-2xl font-bold">
          {a.verified ? `${a.written} Pokémon écrits et vérifiés` : 'La vérification a échoué'}
        </h2>
        <p className="mt-1 font-mono text-[12px] text-ink-300">{a.outputPath}</p>
      </div>

      {!a.verified && (
        <Alert tone="bad">
          N'utilise pas ce fichier. Détails :
          <ul className="mt-2 list-disc pl-5">
            {a.verificationErrors.map((e) => (
              <li key={e}>{e}</li>
            ))}
          </ul>
        </Alert>
      )}
      {err && <Alert tone="warn">{err}</Alert>}

      <div className="flex gap-3">
        <Button onClick={() => void run(api.openReport())}>Ouvrir le rapport</Button>
        <Button onClick={() => void run(api.reveal(a.outputPath))}>Montrer la save dans le Finder</Button>
        {doc.backupDir && (
          <Button onClick={() => void run(api.reveal(doc.backupDir!))}>Copie de sauvegarde</Button>
        )}
      </div>

      {a.verified && (
        <Panel className="rise w-full max-w-3xl p-6">
          <h3 className="mb-3 text-lg font-semibold">Et maintenant</h3>
          <ol className="list-decimal space-y-2 pl-5 text-[14px] leading-relaxed">
            <li>
              Copie <span className="font-mono text-accent">{fileName(a.outputPath)}</span> sur la carte SD,
              dans le dossier Checkpoint de ta cartouche Noir/Blanc, en lui donnant le nom de la save
              d'origine.
            </li>
            <li>
              Dans Checkpoint : sélectionne ce dossier puis <strong>Restore</strong> sur la cartouche.
            </li>
            <li>Lance le jeu et vérifie tes boîtes. Sauvegarde.</li>
            <li>
              <strong>Poké Transporter</strong> → <strong>Pokémon Bank</strong> →{' '}
              <strong>Pokémon HOME</strong> → Écarlate/Violet.
            </li>
          </ol>
        </Panel>
      )}
    </div>
  )
}

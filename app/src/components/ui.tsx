import { useEffect, useRef, type ButtonHTMLAttributes, type ReactNode } from 'react'
import { Icon } from './Icon'

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger'

const VARIANTS: Record<Variant, string> = {
  primary: 'bg-accent text-ink-950 hover:brightness-110 font-semibold',
  secondary: 'bg-ink-700 text-ink-100 hover:bg-ink-600 border border-ink-600',
  ghost: 'text-ink-200 hover:bg-ink-800 hover:text-ink-100',
  danger: 'bg-bad text-ink-950 hover:brightness-110 font-semibold',
}

export function Button({
  variant = 'secondary',
  className = '',
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant }) {
  return (
    <button
      type="button"
      {...props}
      className={`inline-flex min-h-[34px] items-center justify-center gap-2 rounded-lg px-4 text-[13px] transition disabled:cursor-not-allowed disabled:opacity-40 ${VARIANTS[variant]} ${className}`}
    />
  )
}

export function Panel({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <section className={`rounded-xl border border-ink-700 bg-ink-900 ${className}`}>{children}</section>
}

export function Stat({
  label,
  value,
  tone,
  className = '',
}: {
  label: string
  value: ReactNode
  tone?: string
  className?: string
}) {
  return (
    <div className={`flex flex-col rounded-lg border border-ink-700 bg-ink-850 px-4 py-2 ${className}`}>
      <span className="text-[12px] text-ink-300">{label}</span>
      <span className="text-xl font-semibold tabular-nums" style={tone ? { color: tone } : undefined}>
        {value}
      </span>
    </div>
  )
}

export function Alert({ tone, children }: { tone: 'warn' | 'bad' | 'ok' | 'info'; children: ReactNode }) {
  const color = {
    warn: 'var(--color-warn)',
    bad: 'var(--color-bad)',
    ok: 'var(--color-ok)',
    info: 'var(--color-accent)',
  }[tone]
  return (
    <div
      className="rise rounded-lg border px-4 py-3 text-[13px] leading-relaxed"
      style={{
        borderColor: `color-mix(in srgb, ${color} 45%, transparent)`,
        background: `color-mix(in srgb, ${color} 10%, transparent)`,
      }}
    >
      {children}
    </div>
  )
}

export function Modal({
  title,
  children,
  onClose,
  footer,
  wide = false,
}: {
  title: string
  children: ReactNode
  onClose?: () => void
  footer: ReactNode
  wide?: boolean
}) {
  useEffect(() => {
    if (!onClose) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60">
      <div
        className={`rise ${wide ? 'w-[1000px]' : 'w-[640px]'} max-w-[92vw] rounded-2xl border border-ink-600 bg-ink-900 shadow-2xl`}
      >
        <h2 className="border-b border-ink-700 px-6 py-4 text-lg font-semibold">{title}</h2>
        <div className={`${wide ? 'max-h-[72vh]' : 'max-h-[60vh]'} overflow-auto px-6 py-5`}>{children}</div>
        <div className="flex justify-end gap-3 border-t border-ink-700 px-6 py-4">{footer}</div>
      </div>
    </div>
  )
}

/** Text from i18n with `<b>…</b>` (bold) and `<c>…</c>` (file or folder name) parts. */
export function Rich({ text, bold, code }: { text: string; bold?: string; code?: string }) {
  return text.split(/(<b>.*?<\/b>|<c>.*?<\/c>)/).map((part, i) => {
    const inner = part.slice(3, -4)
    if (part.startsWith('<b>'))
      return (
        <strong key={i} className={bold}>
          {inner}
        </strong>
      )
    if (part.startsWith('<c>'))
      return (
        <span key={i} className={`font-mono ${code ?? ''}`}>
          {inner}
        </span>
      )
    return part
  })
}

export function Spinner() {
  return (
    <span className="inline-block h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent" />
  )
}

/** Switch (instead of checkboxes). */
export function Toggle({
  checked,
  onChange,
  disabled = false,
  label,
}: {
  checked: boolean
  onChange: (on: boolean) => void
  disabled?: boolean
  label?: string
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={(e) => {
        e.stopPropagation()
        onChange(!checked)
      }}
      className={`relative inline-flex h-[22px] w-[38px] shrink-0 items-center rounded-full transition disabled:cursor-not-allowed disabled:opacity-40 ${
        checked ? 'bg-accent' : 'bg-ink-600'
      }`}
    >
      <span
        className={`absolute h-[16px] w-[16px] rounded-full bg-white shadow transition-transform ${
          checked ? 'translate-x-[19px]' : 'translate-x-[3px]'
        }`}
      />
    </button>
  )
}

/** Short confirmation message that goes away on its own (stacked by App). */
export function Toast({ message, ok = true, onDone }: { message: string; ok?: boolean; onDone: () => void }) {
  // One timer per message, even if `onDone` changes on every render.
  const done = useRef(onDone)
  useEffect(() => {
    done.current = onDone
  }, [onDone])
  useEffect(() => {
    const t = setTimeout(() => done.current(), 5000)
    return () => clearTimeout(t)
  }, [])
  return (
    <div
      role="status"
      className={`rise flex items-center gap-2.5 rounded-xl border bg-ink-850 px-4 py-3 text-[14px] text-ink-100 shadow-2xl ${ok ? 'border-ok/40' : 'border-bad/50'}`}
    >
      <span
        className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full ${ok ? 'bg-ok/20 text-ok' : 'bg-bad/20 text-bad'}`}
      >
        <Icon name={ok ? 'check' : 'x'} size={14} strokeWidth={3} />
      </span>
      {message}
    </div>
  )
}

import { useEffect, useRef, type ReactNode } from 'react'
import { AlertCircle, CheckCircle2, Clock3, X } from 'lucide-react'
import { labels, type Stage, type Timing } from '../shared/types'

export class ApiError extends Error {
  status: number
  constructor(message: string, status: number) {
    super(message)
    this.status = status
  }
}

export async function request<T>(path: string, body?: object): Promise<T> {
  const result = await fetch(
    '/api/' + path,
    body
      ? {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
        }
      : {},
  )
  const data = await result.json()
  if (!result.ok) throw new ApiError(data.message, result.status)
  return data
}

export function message(error: unknown) {
  return error instanceof ApiError ? error.message : 'Could not reach PaperTrail. Please try again.'
}

export function date(iso: string, format: 'long' | 'normal' | 'short' = 'normal') {
  return new Date(iso + 'T00:00:00Z').toLocaleDateString('en-GB', {
    timeZone: 'UTC',
    day: 'numeric',
    month: format === 'long' ? 'long' : 'short',
    year: format === 'short' ? undefined : 'numeric',
    weekday: format === 'long' ? 'long' : undefined,
  })
}

export function Brand() {
  return (
    <span className="brand">
      <svg width="34" height="36" viewBox="0 0 36 36" fill="none" aria-hidden="true">
        <path d="M2 8.5 22 2l11 6.5-20.5 7L2 8.5Z" fill="#07977C" />
        <path d="M2 15.2 12.5 22 33 14.9v5.9l-20.5 7L2 20.9Z" fill="#007460" />
        <path d="M2 22.6 12.5 29.5 33 22.4v5.1l-20.5 7L2 28Z" fill="#064B43" />
        <path d="M2 8.5v5l10.5 6.7 20.5-7v-4.7l-20.5 7Z" fill="#37B69D" />
      </svg>
      PaperTrail
    </span>
  )
}

export function StageBadge({ stage }: { stage: Stage }) {
  return (
    <span className={'badge ' + stage}>
      <i />
      {labels[stage]}
    </span>
  )
}

export function Status({ timing }: { timing: Timing }) {
  const Icon = timing === 'Late' ? AlertCircle : timing === 'At risk' ? Clock3 : CheckCircle2
  return (
    <span className={'timing ' + timing.replace(' ', '')}>
      <Icon size={16} />
      {timing}
    </span>
  )
}

export function Modal({
  title,
  close,
  children,
  drawer = false,
}: {
  title: string
  close: () => void
  children: ReactNode
  drawer?: boolean
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const dialog = ref.current!
    dialog.showModal()
    return () => dialog.close()
  }, [])
  return (
    <dialog
      ref={ref}
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault()
        close()
      }}
      className={drawer ? 'drawer' : 'modal'}
      onClick={(e) => {
        if (e.target === ref.current) close()
      }}
    >
      <div className="dialog-content">
        <header>
          <h2>{title}</h2>
          <button className="icon-button" aria-label="Close" onClick={close}>
            <X />
          </button>
        </header>
        {children}
      </div>
    </dialog>
  )
}

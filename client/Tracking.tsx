import { useState } from 'react'
import { ArrowLeft, ArrowRight, Check, CirclePause, FileSearch, LockKeyhole } from 'lucide-react'
import { steps, type CustomerStatus, type Stage } from '../shared/types'
import { Brand, date, message, request } from './ui'

const copy: Record<Stage, [string, string]> = {
  RECEIVED: ['Order received', 'We have your order. Next, our team will check your documents.'],
  DOCS_CHECKED: [
    'Documents checked',
    'Your documents have been checked. The next step is to send your request for processing.',
  ],
  SUBMITTED: [
    'Request sent',
    'Your request is with the issuing office. We’re waiting for them to process it.',
  ],
  ISSUED: ['Document ready', 'Your document has been issued. Delivery is the next step.'],
  DELIVERED: [
    'Delivered',
    'Your order is complete. If you haven’t received it, please contact our team with your order reference.',
  ],
  ON_HOLD: [
    'Order paused',
    'We need to resolve an issue before we can continue. Check your email for any requests from our team.',
  ],
}

function Result({ status }: { status: CustomerStatus }) {
  const [title, description] = copy[status.stage]
  const current = status.stage === 'ON_HOLD' ? -1 : steps.indexOf(status.stage)
  return (
    <>
      <div className="eyebrow">
        {status.reference} · {status.service}
      </div>
      <h1>{title}</h1>
      <p>{description}</p>
      {current >= 0 ? (
        <ol className="progress">
          {steps.map((step, index) => (
            <li
              key={step}
              aria-current={index === current ? 'step' : undefined}
              className={index <= current ? 'complete' : ''}
            >
              <span>{index <= current ? <Check size={13} /> : index + 1}</span>
              {copy[step][0]}
            </li>
          ))}
        </ol>
      ) : (
        <div className="note paused">
          <CirclePause size={17} />
          The original target may change while this order is paused.
        </div>
      )}
      {status.delayed && (
        <div className="note warn">
          This is taking longer than expected. Your original target has passed. Please contact our team if you
          have a deadline.
        </div>
      )}
      <dl>
        <div>
          <dt>Last updated</dt>
          <dd>{date(status.lastUpdate)}</dd>
        </div>
        {status.target && (
          <div>
            <dt>{status.delayed || current < 0 ? 'Original target' : 'Estimated completion'}</dt>
            <dd>{date(status.target)}</dd>
          </div>
        )}
      </dl>
    </>
  )
}

export function Tracking() {
  const [result, setResult] = useState<CustomerStatus>()
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  async function lookup(fields: FormData) {
    setBusy(true)
    setError('')
    try {
      setResult(await request<CustomerStatus>('track', Object.fromEntries(fields)))
    } catch (err) {
      setError(message(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <main className="tracking">
      <Brand />
      <section className="panel" aria-live="polite">
        {result ? (
          <>
            <Result status={result} />
            <button className="text-btn" onClick={() => setResult(undefined)}>
              <ArrowLeft size={16} /> Track another order
            </button>
          </>
        ) : (
          <>
            <span className="illustration">
              <FileSearch size={27} />
            </span>
            <h1>Track your order</h1>
            <p>Enter the details from your order confirmation to see your latest update.</p>
            <form
              onSubmit={(e) => {
                e.preventDefault()
                void lookup(new FormData(e.currentTarget))
              }}
            >
              <label>
                Order reference
                <input name="reference" required maxLength={40} autoComplete="off" placeholder="PT-1234" />
              </label>
              <label>
                Email address
                <input
                  name="email"
                  type="email"
                  required
                  maxLength={320}
                  autoComplete="email"
                  placeholder="you@example.com"
                />
              </label>
              {error && <p role="alert">{error}</p>}
              <button className="primary" disabled={busy}>
                {busy ? 'Checking…' : 'Check status'} <ArrowRight size={17} />
              </button>
            </form>
            <div className="privacy">
              <LockKeyhole size={14} />
              Both details must match your order.
            </div>
          </>
        )}
      </section>
    </main>
  )
}

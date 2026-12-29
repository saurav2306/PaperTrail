import { useEffect, useState } from 'react'
import { ArrowRight, Check, ChevronRight, CirclePause, History, Play, TriangleAlert } from 'lucide-react'
import {
  labels,
  nextStage,
  services,
  type Change,
  type HistoryEntry,
  type Row,
  type Stage,
} from '../shared/types'
import { ApiError, date, message, Modal, request, StageBadge, Status } from './ui'

interface Props {
  order: Row
  actor: string
  remember: (name: string) => void
  refresh: () => Promise<boolean>
  close: () => void
}

function HistoryList({ order }: { order: Row }) {
  const [entries, setEntries] = useState<HistoryEntry[]>()
  const [error, setError] = useState('')
  useEffect(() => {
    let active = true
    request<HistoryEntry[]>('orders/' + order.reference + '/history')
      .then((rows) => {
        if (active) setEntries(rows)
      })
      .catch((err) => {
        if (active) setError(message(err))
      })
    return () => {
      active = false
    }
  }, [order.reference, order.version])

  return (
    <section className="history">
      <h3>
        <History size={17} /> Order history
      </h3>
      {error ? (
        <p role="alert">{error}</p>
      ) : !entries ? (
        <p>Loading…</p>
      ) : entries.length === 0 ? (
        <p>No changes recorded since import.</p>
      ) : (
        <ol>
          {entries.map((h, i) => (
            <li key={i}>
              <strong>
                {labels[h.fromStage]} <ArrowRight size={13} /> {labels[h.toStage]}
              </strong>
              {h.reason && <p>{h.reason}</p>}
              <span>
                {h.actor} ·{' '}
                <time title={h.recordedAt} dateTime={h.recordedAt}>
                  {date(h.effectiveOn)} at {h.recordedAt.slice(11, 19)} UTC
                </time>
              </span>
            </li>
          ))}
        </ol>
      )}
    </section>
  )
}

export function OrderDetails({ order, actor, remember, refresh, close }: Props) {
  const [name, setName] = useState(actor)
  const [holding, setHolding] = useState(false)
  const [reason, setReason] = useState('')
  const [error, setError] = useState('')
  const [saved, setSaved] = useState('')
  const [busy, setBusy] = useState(false)
  const next = nextStage(order)
  const paused = order.stage === 'ON_HOLD'

  async function save(to: Stage) {
    setError('')
    setSaved('')
    if (!name.trim()) return setError('Enter your name to save a change.')
    if (holding && !reason.trim()) return setError('Enter a reason for the hold.')
    setBusy(true)
    const change: Change = { to, actor: name.trim(), version: order.version }
    if (holding) change.reason = reason.trim()
    try {
      await request('orders/' + order.reference + '/changes', change)
      remember(name)
      setHolding(false)
      setReason('')
      if (await refresh()) setSaved('Saved to order history.')
      else setError('Saved, but the view could not refresh. Close the panel and retry loading the list.')
    } catch (err) {
      if (err instanceof ApiError && err.status === 409) {
        setHolding(false)
        if (!(await refresh())) {
          setError('This order changed. Close the panel and reload the list.')
          return
        }
      }
      setError(message(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal
      title={order.reference}
      drawer
      close={() => {
        if (!busy) close()
      }}
    >
      <section className="facts">
        <h2>{order.customerName}</h2>
        <p>{order.email}</p>
        <div className="badges">
          <StageBadge stage={order.stage} />
          <Status timing={order.timing} />
        </div>
        <dl>
          <div>
            <dt>Service</dt>
            <dd>{services[order.service].name}</dd>
          </div>
          <div>
            <dt>Received</dt>
            <dd>{date(order.receivedOn)}</dd>
          </div>
          <div>
            <dt>Due date</dt>
            <dd>{date(order.dueOn)}</dd>
          </div>
          <div>
            <dt>Needed by</dt>
            <dd>{order.neededBy ? date(order.neededBy) : 'Not specified'}</dd>
          </div>
          <div>
            <dt>Stage since</dt>
            <dd>{date(order.stageSince)}</dd>
          </div>
          <div>
            <dt>Service target</dt>
            <dd>{services[order.service].days} working days</dd>
          </div>
        </dl>
        {paused && (
          <div className="note paused">
            <strong>Paused at {labels[order.heldFrom!]}</strong>
            <div>
              {order.holdReason ?? 'No reason in the original data. Check with the team before resuming.'}
            </div>
          </div>
        )}
        {order.possibleMatches.length > 0 && (
          <div className="note warn">
            <TriangleAlert size={17} /> Check for a duplicate with {order.possibleMatches.join(', ')} before
            processing.
          </div>
        )}
      </section>

      {next && (
        <form
          className="update"
          onSubmit={(e) => {
            e.preventDefault()
            void save(holding ? 'ON_HOLD' : next)
          }}
        >
          <h3>{holding ? 'Put order on hold' : 'Update order'}</h3>
          <label>
            Your name
            <input
              required
              maxLength={80}
              placeholder="Name for order history"
              value={name}
              disabled={busy}
              onChange={(e) => setName(e.target.value)}
            />
          </label>
          {holding && (
            <label>
              Hold reason
              <textarea
                required
                maxLength={500}
                rows={3}
                disabled={busy}
                placeholder="What needs to be resolved?"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
              />
            </label>
          )}
          <div className="buttons">
            <button className="primary" disabled={busy} type="submit">
              {busy ? (
                'Saving…'
              ) : holding ? (
                'Confirm hold'
              ) : paused ? (
                <>
                  <Play size={15} />
                  Resume at {labels[next]}
                </>
              ) : (
                <>
                  Move to {labels[next]} <ChevronRight size={16} />
                </>
              )}
            </button>
            {!paused && (
              <button
                type="button"
                disabled={busy}
                className="secondary"
                onClick={() => {
                  setHolding(!holding)
                  setError('')
                  setSaved('')
                }}
              >
                {holding ? (
                  'Cancel'
                ) : (
                  <>
                    <CirclePause size={16} />
                    Put on hold
                  </>
                )}
              </button>
            )}
          </div>
        </form>
      )}
      {error && <p role="alert">{error}</p>}
      {saved && (
        <p className="success" role="status">
          <Check size={16} /> {saved}
        </p>
      )}
      <HistoryList order={order} />
    </Modal>
  )
}

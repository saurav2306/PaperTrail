import { useEffect, useState, type ReactNode } from 'react'
import {
  AlertCircle,
  ArrowDown,
  ArrowUp,
  ArrowLeft,
  ArrowUpRight,
  CalendarDays,
  ChevronDown,
  ChevronRight,
  CirclePause,
  Clock3,
  Copy,
  FileCheck2,
  Files,
  Fingerprint,
  Inbox,
  Layers3,
  ListFilter,
  Search,
  ShieldCheck,
  Stamp,
  Sunrise,
  UserRound,
  X,
  type LucideIcon,
} from 'lucide-react'
import { labels, services, type Dashboard, type Row } from '../shared/types'
import { Brand, date, message, Modal, request, StageBadge, Status } from './ui'
import { OrderDetails } from './OrderDetails'

const icons = { POLICE_CERT: ShieldCheck, APOSTILLE: Stamp, FINGERPRINT: Fingerprint }
const colors = ['mint', 'iris', 'sand', 'blue', 'rose']
const action = {
  RECEIVED: 'Check documents',
  DOCS_CHECKED: 'Submit request',
  SUBMITTED: 'Check with issuer',
  ISSUED: 'Arrange delivery',
  ON_HOLD: 'Follow up on hold',
  DELIVERED: 'Delivered',
}

function Filter({
  title,
  icon: Icon,
  value,
  set,
  children,
}: {
  title: string
  icon: LucideIcon
  value: string
  set: (v: string) => void
  children: ReactNode
}) {
  return (
    <div className={'filter ' + (value ? 'chosen' : '')}>
      <Icon size={16} />
      <select aria-label={title} value={value} onChange={(e) => set(e.target.value)}>
        <option value="">{title}</option>
        {children}
      </select>
      <ChevronDown size={15} />
    </div>
  )
}

function Customer({ order }: { order: Row }) {
  return (
    <div className="person">
      <span
        aria-hidden="true"
        className={'avatar ' + colors[Number(order.reference.slice(-2)) % colors.length]}
      >
        {order.customerName
          .split(' ')
          .map((s) => s[0])
          .join('')}
      </span>
      {order.customerName}
      {order.possibleMatches.length > 0 && (
        <span className="match" title={'Check for a duplicate with ' + order.possibleMatches.join(', ')}>
          <Copy size={14} aria-label="Possible duplicate" />
        </span>
      )}
    </div>
  )
}

function OrdersTable({
  rows,
  open,
  picks,
  ascending,
  reverse,
  today,
}: {
  rows: Row[]
  open: (ref: string) => void
  picks: boolean
  ascending: boolean
  reverse: () => void
  today: string
}) {
  return (
    <table className={picks ? 'ranked' : ''}>
      <thead>
        <tr>
          {picks && <th>Rank</th>}
          <th>Reference</th>
          <th>Customer</th>
          <th>Service</th>
          <th>Stage</th>
          {picks ? (
            <th>Priority date</th>
          ) : (
            <th aria-sort={ascending ? 'ascending' : 'descending'}>
              <button className="sort" onClick={reverse}>
                Due date {ascending ? <ArrowUp /> : <ArrowDown />}
              </button>
            </th>
          )}
          <th>{picks ? 'Suggested action' : 'Status'}</th>
          <th aria-label="Open" />
        </tr>
      </thead>
      <tbody>
        {rows.map((order, index) => {
          const Icon = icons[order.service]
          const early = order.priorityDate < order.dueOn
          return (
            <tr key={order.reference} onClick={() => open(order.reference)}>
              {picks && (
                <td className="rank">
                  <span>{index + 1}</span>
                </td>
              )}
              <td className="reference">
                <button aria-label={'Open ' + order.reference}>{order.reference}</button>
              </td>
              <td className="customer">
                <Customer order={order} />
              </td>
              <td className="service">
                <span>
                  <Icon size={17} />
                  {services[order.service].name}
                </span>
              </td>
              <td className="stage">
                <StageBadge stage={order.stage} />
              </td>
              {picks ? (
                <>
                  <td className="due">
                    {date(order.priorityDate, 'short')}
                    <small>{early ? 'Customer needs it' : 'Service due'}</small>
                  </td>
                  <td className="action">
                    {order.possibleMatches.length
                      ? 'Check for duplicate'
                      : order.stage === 'ON_HOLD' && !order.holdReason
                        ? 'Investigate hold'
                        : action[order.stage]}
                  </td>
                </>
              ) : (
                <>
                  <td className="due">
                    <span>Due </span>
                    {date(order.dueOn)}
                    {order.dueOn === today && <small>Today</small>}
                  </td>
                  <td className="status">
                    <Status timing={order.timing} />
                  </td>
                </>
              )}
              <td className="chev">
                <ChevronRight size={17} />
              </td>
            </tr>
          )
        })}
      </tbody>
    </table>
  )
}

export function Operations() {
  const [data, setData] = useState<Dashboard>()
  const [error, setError] = useState('')
  const [selected, select] = useState('')
  const [actor, setActor] = useState(() => sessionStorage.getItem('operator') ?? '')
  const [naming, setNaming] = useState(false)
  const [stage, setStage] = useState('')
  const [timing, setTiming] = useState('')
  const [query, setQuery] = useState('')
  const [picks, setPicks] = useState(false)
  const [ascending, setAscending] = useState(true)

  async function refresh() {
    try {
      setData(await request<Dashboard>('orders'))
      setError('')
      return true
    } catch (err) {
      setError(message(err))
      return false
    }
  }
  useEffect(() => {
    void refresh()
  }, [])
  function remember(name: string) {
    setActor(name.trim())
    sessionStorage.setItem('operator', name.trim())
  }
  function reset() {
    setStage('')
    setTiming('')
    setQuery('')
  }
  const orders = data?.orders ?? []
  const current = orders.find((o) => o.reference === selected)
  const cards = [
    {
      label: 'All orders',
      icon: Files,
      color: 'all',
      count: orders.length,
      active: !stage && !timing && !query,
    },
    {
      label: 'Late',
      icon: AlertCircle,
      color: 'late',
      count: orders.filter((o) => o.timing === 'Late').length,
      active: timing === 'Late',
    },
    {
      label: 'At risk',
      icon: Clock3,
      color: 'risk',
      count: orders.filter((o) => o.timing === 'At risk').length,
      active: timing === 'At risk',
    },
    {
      label: 'On hold',
      icon: CirclePause,
      color: 'held',
      count: orders.filter((o) => o.stage === 'ON_HOLD').length,
      active: stage === 'ON_HOLD',
    },
  ]
  const results =
    picks && data
      ? data.picks.map((ref) => orders.find((o) => o.reference === ref)!)
      : orders
          .filter(
            (o) =>
              (!stage || o.stage === stage) &&
              (!timing || o.timing === timing) &&
              (o.reference + ' ' + o.customerName).toLowerCase().includes(query.trim().toLowerCase()),
          )
          .sort(
            (a, b) =>
              Number(a.stage === 'DELIVERED') - Number(b.stage === 'DELIVERED') ||
              (ascending ? 1 : -1) * a.dueOn.localeCompare(b.dueOn) ||
              a.reference.localeCompare(b.reference),
          )

  return (
    <>
      <header className="topbar">
        <div className="wrap top-inner">
          <Brand />
          <nav>
            <button
              className="nav-active"
              onClick={() => {
                setPicks(false)
                reset()
              }}
            >
              <Inbox size={17} /> Orders
            </button>
            <a href="/track" target="_blank" rel="noreferrer">
              Customer status <ArrowUpRight size={15} />
            </a>
          </nav>
          <div className="account">
            {data && (
              <span className="today">
                <CalendarDays size={16} />
                {date(data.today, 'long')}
              </span>
            )}
            <button onClick={() => setNaming(true)}>
              <span className="avatar mint">
                {actor ? actor.slice(0, 1).toUpperCase() : <UserRound size={17} />}
              </span>
              <span className="actor">{actor || 'Set name'}</span>
              <ChevronDown size={15} />
            </button>
          </div>
        </div>
      </header>
      <main className="wrap workspace">
        {error && (
          <p role="alert">
            {error}{' '}
            <button className="text-btn" onClick={refresh}>
              Retry
            </button>
          </p>
        )}
        {!data && !error && <p role="status">Loading orders…</p>}
        {data && (
          <>
            {picks ? (
              <div className="picks-title">
                <button className="text-btn" onClick={() => setPicks(false)}>
                  <ArrowLeft size={16} /> Back to orders
                </button>
                <h1>
                  Morning picks <span className="small-count">{results.length}</span>
                </h1>
                <p>
                  The earlier of the service due date and the customer’s requested date comes first. Ties go
                  to the longest wait in the current stage.
                </p>
              </div>
            ) : (
              <>
                <div className="heading">
                  <div>
                    <h1>Orders</h1>
                    <p>
                      {orders.filter((o) => o.stage !== 'DELIVERED').length} open <b>·</b>{' '}
                      {orders.filter((o) => o.stage === 'DELIVERED').length} delivered
                    </p>
                  </div>
                  <button className="primary morning" onClick={() => setPicks(true)}>
                    <Sunrise size={19} /> Morning picks <span>{data.picks.length}</span>
                  </button>
                </div>
                <section className="metrics" aria-label="Quick filters">
                  {cards.map(({ label, icon: Icon, color, count, active }) => (
                    <button
                      key={label}
                      className={'metric ' + color}
                      aria-pressed={active}
                      onClick={() => {
                        reset()
                        if (!active && label === 'On hold') setStage('ON_HOLD')
                        else if (!active && label !== 'All orders') setTiming(label)
                      }}
                    >
                      <span className="metric-label">
                        <Icon size={17} />
                        {label}
                      </span>
                      <strong>{count}</strong>
                      <svg className="ring" viewBox="0 0 42 42" aria-hidden="true">
                        <circle cx="21" cy="21" r="17" pathLength="100" />
                        {count > 0 && (
                          <circle
                            cx="21"
                            cy="21"
                            r="17"
                            pathLength="100"
                            strokeDasharray={(100 * count) / (orders.length || 1) + ' 100'}
                          />
                        )}
                      </svg>
                    </button>
                  ))}
                </section>
              </>
            )}
            <section className="panel" aria-label={picks ? 'Ranked orders' : 'Order list'}>
              {!picks && (
                <div className="tools">
                  <label className="search">
                    <Search size={17} />
                    <input
                      type="search"
                      aria-label="Search orders"
                      placeholder="Search by reference or name"
                      value={query}
                      onChange={(e) => setQuery(e.target.value)}
                    />
                  </label>
                  {(stage || timing || query) && (
                    <button className="text-btn clear" onClick={reset}>
                      <X size={14} />
                      Clear
                    </button>
                  )}
                  <Filter title="All stages" icon={Layers3} value={stage} set={setStage}>
                    {Object.entries(labels).map(([code, label]) => (
                      <option key={code} value={code}>
                        {label}
                      </option>
                    ))}
                  </Filter>
                  <Filter title="All statuses" icon={ListFilter} value={timing} set={setTiming}>
                    {['Late', 'At risk', 'On track', 'Delivered'].map((label) => (
                      <option key={label}>{label}</option>
                    ))}
                  </Filter>
                </div>
              )}
              {results.length ? (
                <OrdersTable
                  rows={results}
                  open={select}
                  picks={picks}
                  ascending={ascending}
                  today={data.today}
                  reverse={() => setAscending(!ascending)}
                />
              ) : (
                <div className="empty">
                  <FileCheck2 size={32} />
                  <h2>{picks ? 'No open orders' : 'No matching orders'}</h2>
                  {!picks && (
                    <button className="text-btn" onClick={reset}>
                      Clear filters
                    </button>
                  )}
                </div>
              )}
              <footer>
                {picks
                  ? 'Top ' + results.length + ' open orders'
                  : 'Showing ' + results.length + ' of ' + orders.length + ' orders'}
                <span>
                  {picks
                    ? 'Includes holds for follow-up'
                    : 'At risk means due today or within 2 working days'}
                </span>
              </footer>
            </section>
          </>
        )}
      </main>
      {naming && (
        <Modal title="Operator name" close={() => setNaming(false)}>
          <form
            onSubmit={(e) => {
              e.preventDefault()
              const name = String(new FormData(e.currentTarget).get('name')).trim()
              if (name) {
                remember(name)
                setNaming(false)
              }
            }}
          >
            <label>
              Your name
              <input
                name="name"
                required
                pattern=".*\S.*"
                maxLength={80}
                placeholder="Full name"
                defaultValue={actor}
              />
            </label>
            <p>Your name will appear in the history of orders you update in this tab.</p>
            <button className="primary">Save name</button>
          </form>
        </Modal>
      )}
      {current && (
        <OrderDetails
          key={current.reference}
          order={current}
          actor={actor}
          remember={remember}
          refresh={refresh}
          close={() => select('')}
        />
      )}
    </>
  )
}

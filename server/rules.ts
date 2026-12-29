import {
  nextStage,
  services,
  type Change,
  type CustomerStatus,
  type Dashboard,
  type Order,
  type Row,
  type Timing,
} from '../shared/types.ts'

export class RequestError extends Error {
  statusCode: number
  constructor(statusCode: number, message: string) {
    super(message)
    this.statusCode = statusCode
  }
}

// Keep calendar dates as YYYY-MM-DD. Use UTC throughout to avoid local DST
// and timezone shifts. Advancing before counting excludes the receipt date.
export function addWorkdays(iso: string, days: number): string {
  const date = new Date(iso + 'T00:00:00Z')
  while (days > 0) {
    date.setUTCDate(date.getUTCDate() + 1)
    const weekday = date.getUTCDay()
    if (weekday !== 0 && weekday !== 6) days--
  }
  return date.toISOString().slice(0, 10)
}

export function dueDate(order: Order) {
  return addWorkdays(order.receivedOn, services[order.service].days)
}

export function timing(stage: Order['stage'], due: string, today: string): Timing {
  if (stage === 'DELIVERED') return 'Delivered'
  if (due < today) return 'Late'
  return due <= addWorkdays(today, 2) ? 'At risk' : 'On track'
}

export function transition(order: Order, change: Change, today: string): Order {
  if (!change.actor.trim()) throw new RequestError(400, 'Enter your name to save a change.')
  if (order.version !== change.version) {
    throw new RequestError(409, 'This order changed. Review the latest details before trying again.')
  }
  if (order.stage === 'DELIVERED') throw new RequestError(422, 'Delivered orders are final.')

  const updated = { ...order, stage: change.to, stageSince: today, version: order.version + 1 }
  if (change.to === 'ON_HOLD') {
    if (order.stage === 'ON_HOLD') throw new RequestError(422, 'This order is already on hold.')
    const reason = change.reason?.trim()
    if (!reason) throw new RequestError(422, 'Enter a reason for the hold.')
    return { ...updated, heldFrom: order.stage, holdReason: reason }
  }
  if (change.to !== nextStage(order)) {
    throw new RequestError(422, 'Choose the next stage or resume the paused stage.')
  }
  if (change.reason !== undefined) throw new RequestError(400, 'Reasons only apply to new holds.')
  return { ...updated, heldFrom: null, holdReason: null }
}

export function dashboard(orders: Order[], today: string): Dashboard {
  // A match invites a human check. Never combine records with distinct references.
  const matches = new Map<string, string[]>()
  const key = (o: Order) => JSON.stringify([o.email, o.service, o.receivedOn, o.neededBy])
  for (const o of orders) {
    const group = matches.get(key(o)) ?? []
    group.push(o.reference)
    matches.set(key(o), group)
  }
  const rows: Row[] = orders.map((o) => {
    const dueOn = dueDate(o)
    return {
      ...o,
      dueOn,
      timing: timing(o.stage, dueOn, today),
      priorityDate: o.neededBy && o.neededBy < dueOn ? o.neededBy : dueOn,
      possibleMatches: matches.get(key(o))!.filter((ref) => ref !== o.reference),
    }
  })
  const picks = rows
    .filter((o) => o.stage !== 'DELIVERED')
    .sort(
      (a, b) =>
        a.priorityDate.localeCompare(b.priorityDate) ||
        a.stageSince.localeCompare(b.stageSince) ||
        a.reference.localeCompare(b.reference),
    )
    .slice(0, 10)
    .map((o) => o.reference)
  return { today, orders: rows, picks }
}

// Build a public response from an allowlist. Adding a database column cannot
// accidentally expose an internal note or an operator's identity.
export function customerStatus(order: Order, today: string): CustomerStatus {
  const due = dueDate(order)
  const delivered = order.stage === 'DELIVERED'
  return {
    reference: order.reference,
    service: services[order.service].name,
    stage: order.stage,
    lastUpdate: order.stageSince,
    target: delivered ? null : due,
    delayed: !delivered && due < today,
  }
}

export const services = {
  POLICE_CERT: { name: 'Police certificate', days: 10 },
  APOSTILLE: { name: 'Apostille', days: 7 },
  FINGERPRINT: { name: 'Fingerprinting', days: 3 },
} as const

export const steps = ['RECEIVED', 'DOCS_CHECKED', 'SUBMITTED', 'ISSUED', 'DELIVERED'] as const
export type Step = (typeof steps)[number]
export type Stage = Step | 'ON_HOLD'
export type Timing = 'Late' | 'At risk' | 'On track' | 'Delivered'
export const labels: Record<Stage, string> = {
  RECEIVED: 'Received',
  DOCS_CHECKED: 'Documents checked',
  SUBMITTED: 'Submitted',
  ISSUED: 'Issued',
  DELIVERED: 'Delivered',
  ON_HOLD: 'On hold',
}

export interface Order {
  reference: string
  customerName: string
  email: string
  service: keyof typeof services
  receivedOn: string
  stage: Stage
  stageSince: string
  neededBy: string | null
  heldFrom: Exclude<Step, 'DELIVERED'> | null
  holdReason: string | null
  version: number
}

export interface Row extends Order {
  dueOn: string
  timing: Timing
  priorityDate: string
  possibleMatches: string[]
}

export interface Dashboard {
  today: string
  orders: Row[]
  picks: string[]
}

export interface Change {
  to: Stage
  actor: string
  version: number
  reason?: string
}

export interface HistoryEntry {
  fromStage: Stage
  toStage: Stage
  actor: string
  reason: string | null
  effectiveOn: string
  recordedAt: string
}

export interface CustomerStatus {
  reference: string
  service: string
  stage: Stage
  lastUpdate: string
  target: string | null
  delayed: boolean
}

export function nextStage(order: Order): Step | null {
  if (order.stage === 'ON_HOLD') return order.heldFrom
  return steps[steps.indexOf(order.stage) + 1] ?? null
}

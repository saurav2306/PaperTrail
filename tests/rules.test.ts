import test from 'node:test'
import assert from 'node:assert/strict'
import { addWorkdays, dashboard, timing, transition } from '../server/rules.ts'
import { steps, type Order } from '../shared/types.ts'

const today = '2027-01-11'
const example: Order = {
  reference: 'PT-0000',
  customerName: 'Test',
  email: 'test@example.com',
  receivedOn: '2027-01-08',
  stage: 'RECEIVED',
  stageSince: '2027-01-08',
  service: 'FINGERPRINT',
  neededBy: null,
  heldFrom: null,
  holdReason: null,
  version: 0,
}

test('the first working day AFTER receipt is day one, even across New Year', () => {
  assert.equal(addWorkdays('2027-01-08', 3), '2027-01-13')
  assert.equal(addWorkdays('2027-01-02', 10), '2027-01-15')
  assert.equal(addWorkdays('2027-01-03', 1), '2027-01-04')
  assert.equal(addWorkdays('2026-12-31', 7), '2027-01-11')
  assert.equal(addWorkdays('2026-12-24', 10), '2027-01-07')
})

test('late, due today, two working days ahead across a weekend, and completed', () => {
  const friday = '2027-01-08'
  assert.equal(timing('ON_HOLD', '2027-01-07', friday), 'Late')
  assert.equal(timing('SUBMITTED', friday, friday), 'At risk')
  assert.equal(timing('RECEIVED', '2027-01-12', friday), 'At risk')
  assert.equal(timing('RECEIVED', '2027-01-13', friday), 'On track')
  assert.equal(timing('DELIVERED', friday, friday), 'Delivered')
  assert.equal(timing('DELIVERED', '2027-01-01', friday), 'Delivered')
})

test('every active stage can pause and return only to its exact previous stage', () => {
  for (const stage of steps.slice(0, -1)) {
    const order = { ...example, stage }
    const hold = transition(
      order,
      { to: 'ON_HOLD', reason: ' Missing form ', actor: 'Li', version: 0 },
      today,
    )
    assert.equal(hold.heldFrom, stage)
    assert.equal(hold.holdReason, 'Missing form')
    for (const to of [...steps, 'ON_HOLD'] as const) {
      const resume = () => transition(hold, { to, actor: 'Li', version: 1 }, today)
      if (to !== stage) assert.throws(resume)
      else assert.deepEqual(resume(), { ...order, stageSince: today, version: 2 })
    }
  }
})

test('picks respect earlier customer dates, age and reference, excluding delivered orders', () => {
  const orders = Array.from({ length: 40 }, (_, i) => ({ ...example, reference: 'PT-' + (1000 + i) }))
  orders[0].stage = 'DELIVERED'
  orders[39].neededBy = today
  orders[38].stageSince = '2027-01-07'
  const result = dashboard(orders.reverse(), today)
  assert.equal(result.picks.length, 10)
  assert.deepEqual(result.picks.slice(0, 3), ['PT-1039', 'PT-1038', 'PT-1001'])
  assert.equal(result.picks.at(-1), 'PT-1008')
  assert.equal(result.orders[0].dueOn, '2027-01-13')
  assert.deepEqual(dashboard([{ ...example, stage: 'DELIVERED' }], today).picks, [])
})

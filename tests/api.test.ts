import test, { type TestContext } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { DatabaseSync } from 'node:sqlite'
import { createApi } from '../server/api.ts'
import { openStore } from '../server/store.ts'
import type { Dashboard, HistoryEntry } from '../shared/types.ts'

const today = '2027-01-11'
function setup(t: TestContext, trackingOnly = false) {
  const app = createApi(openStore(':memory:'), today, trackingOnly)
  t.after(() => app.close())
  const post = (url: string, payload: object) => app.inject({ method: 'POST', url, payload })
  return {
    app,
    post,
    list: async () => (await app.inject('/api/orders')).json<Dashboard>(),
    change: (ref: string, data: object) =>
      post('/api/orders/' + ref + '/changes', { actor: ' Uma ', version: 0, ...data }),
    history: async (ref: string) =>
      (await app.inject('/api/orders/' + ref + '/history')).json<HistoryEntry[]>(),
  }
}

test('seed preserves all references, calendar results, missing reason and both Priya records', async (t) => {
  const { list } = setup(t)
  const { orders, picks } = await list()
  assert.equal(orders.length, 12)
  assert.deepEqual(
    orders.filter((o) => o.timing === 'Late').map((o) => o.reference),
    ['PT-1001', 'PT-1009', 'PT-1010', 'PT-1012'],
  )
  assert.deepEqual(
    orders.filter((o) => o.timing === 'At risk').map((o) => o.reference),
    ['PT-1002', 'PT-1003', 'PT-1007', 'PT-1008'],
  )
  assert.equal(orders[8].holdReason, null)
  assert.deepEqual(orders[6].possibleMatches, ['PT-1008'])
  assert.deepEqual(orders[7].possibleMatches, ['PT-1007'])
  assert.equal(orders[5].dueOn, '2027-01-15')
  assert.equal(orders[10].timing, 'On track')
  assert.deepEqual(picks, [
    'PT-1009',
    'PT-1001',
    'PT-1012',
    'PT-1010',
    'PT-1002',
    'PT-1003',
    'PT-1007',
    'PT-1008',
    'PT-1011',
    'PT-1006',
  ])
})

test('direct calls cannot skip, reverse, reopen, inject a field or omit the actor or hold reason', async (t) => {
  const { change, history } = setup(t)
  for (const payload of [
    { to: 'DELIVERED' },
    { to: 'RECEIVED' },
    { to: 'SUBMITTED' },
    { to: 'UNKNOWN' },
    { to: 'ON_HOLD' },
    { to: 'ON_HOLD', reason: '   ' },
    { to: 'ISSUED', actor: '   ' },
    { to: 'ISSUED', heldFrom: 'DOCS_CHECKED' },
    { to: 'ISSUED', version: '0' },
    { to: 'ISSUED', reason: 'unused' },
  ]) {
    assert.ok([400, 422].includes((await change('PT-1001', payload)).statusCode))
  }
  assert.equal((await change('PT-1005', { to: 'ON_HOLD', reason: 'x' })).statusCode, 422)
  assert.equal((await change('PT-1005', { to: 'ISSUED' })).statusCode, 422)
  assert.equal((await change('PT-9999', { to: 'ISSUED' })).statusCode, 404)
  assert.deepEqual(await history('PT-1001'), [])
})

test('hold and resume log both actions, block stale edits and preserve the original due date', async (t) => {
  const { change, history, list } = setup(t)
  const ref = 'PT-1002'
  assert.equal((await change(ref, { to: 'ON_HOLD', reason: '  Missing page ' })).statusCode, 200)
  assert.equal((await change(ref, { to: 'SUBMITTED' })).statusCode, 409)
  assert.equal((await change(ref, { to: 'SUBMITTED', version: 1 })).statusCode, 422)
  const restored = (await change(ref, { to: 'DOCS_CHECKED', version: 1, actor: 'Sam' })).json()
  assert.equal(restored.heldFrom, null)
  assert.equal(restored.holdReason, null)
  assert.equal(restored.stageSince, today)
  assert.equal((await list()).orders[1].dueOn, today)
  const entries = await history(ref)
  assert.deepEqual(
    entries.map((h) => [h.fromStage, h.toStage, h.actor, h.reason]),
    [
      ['ON_HOLD', 'DOCS_CHECKED', 'Sam', null],
      ['DOCS_CHECKED', 'ON_HOLD', 'Uma', 'Missing page'],
    ],
  )
  assert.ok(entries.every((h) => h.effectiveOn === today && Number.isFinite(Date.parse(h.recordedAt))))
  assert.equal((await change('PT-1009', { to: 'DOCS_CHECKED' })).statusCode, 200)
})

test('all four sequential moves finish an order and remove it from the shortlist', async (t) => {
  const { change, list, history } = setup(t)
  const ref = 'PT-1003'
  for (const [version, to] of ['DOCS_CHECKED', 'SUBMITTED', 'ISSUED', 'DELIVERED'].entries()) {
    assert.equal((await change(ref, { to, version })).statusCode, 200)
  }
  const data = await list()
  assert.ok(!data.picks.includes(ref))
  assert.ok(data.picks.includes('PT-1004'))
  assert.equal(data.orders[2].timing, 'Delivered')
  assert.equal((await history(ref)).length, 4)
})

test('customer lookup normalizes input, hides sensitive fields and has one generic mismatch response', async (t) => {
  const { post } = setup(t, true)
  const track = (reference: string, email: string) => post('/api/track', { reference, email })
  const result = await track(' pt-1003 ', ' MEI.tanaka@example.com ')
  assert.equal(result.statusCode, 200)
  assert.equal(result.json().target, '2027-01-12')
  const held = await track('PT-1004', 'lucas.pereira@example.com')
  assert.deepEqual(held.json(), {
    reference: 'PT-1004',
    service: 'Police certificate',
    stage: 'ON_HOLD',
    lastUpdate: '2027-01-06',
    target: '2027-01-18',
    delayed: false,
  })
  const wrong = await track('PT-1003', 'lucas.pereira@example.com')
  const unknown = await track('PT-0000', 'mei.tanaka@example.com')
  assert.equal(wrong.statusCode, 404)
  assert.equal(unknown.statusCode, 404)
  assert.equal(unknown.body, wrong.body)
})

test('tracking-only mode has no staff endpoints', async (t) => {
  const { app, change } = setup(t, true)
  assert.equal((await app.inject('/api/orders')).statusCode, 404)
  assert.equal((await app.inject('/api/orders/PT-1001/history')).statusCode, 404)
  assert.equal((await change('PT-1001', { to: 'ISSUED' })).statusCode, 404)
})

test('restart preserves changes and a history failure rolls back the order update', (t) => {
  const directory = mkdtempSync(join(tmpdir(), 'papertrail-'))
  // Windows cannot delete an open SQLite file. Close each connection in the
  // test body, even on failure, and reserve the cleanup hook for the directory.
  t.after(() => rmSync(directory, { recursive: true, force: true, maxRetries: 3, retryDelay: 100 }))
  const path = join(directory, 'test.sqlite')
  const first = openStore(path)
  try {
    first.change('PT-1001', { to: 'ISSUED', actor: 'Sam', version: 0 }, today)
  } finally {
    first.close()
  }

  const db = new DatabaseSync(path)
  try {
    db.exec("CREATE TRIGGER fail BEFORE INSERT ON history BEGIN SELECT RAISE(ABORT, 'audit failure'); END")
  } finally {
    db.close()
  }

  const second = openStore(path)
  try {
    assert.equal(second.find('PT-1001')?.stage, 'ISSUED')
    assert.throws(
      () => second.change('PT-1001', { to: 'DELIVERED', actor: 'Uma', version: 1 }, today),
      /audit failure/,
    )
    assert.equal(second.find('PT-1001')?.stage, 'ISSUED')
    assert.equal(second.history('PT-1001').length, 1)
  } finally {
    second.close()
  }
})

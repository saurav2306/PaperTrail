import { DatabaseSync } from 'node:sqlite'
import { readFileSync } from 'node:fs'
import type { Order, Change, HistoryEntry } from '../shared/types.ts'
import { transition, RequestError } from './rules.ts'

function atomic<T>(db: DatabaseSync, run: () => T): T {
  db.exec('BEGIN IMMEDIATE')
  try {
    const value = run()
    db.exec('COMMIT')
    return value
  } catch (error) {
    db.exec('ROLLBACK')
    throw error
  }
}

export function openStore(path: string) {
  const db = new DatabaseSync(path)
  db.exec(`
    PRAGMA foreign_keys = ON;
    PRAGMA busy_timeout = 3000;
    CREATE TABLE IF NOT EXISTS orders (
      reference TEXT PRIMARY KEY,
      customerName TEXT NOT NULL,
      email TEXT NOT NULL,
      service TEXT NOT NULL CHECK(service IN ('POLICE_CERT','APOSTILLE','FINGERPRINT')),
      receivedOn TEXT NOT NULL,
      stage TEXT NOT NULL CHECK(stage IN ('RECEIVED','DOCS_CHECKED','SUBMITTED','ISSUED','DELIVERED','ON_HOLD')),
      stageSince TEXT NOT NULL, neededBy TEXT, heldFrom TEXT, holdReason TEXT,
      version INTEGER NOT NULL DEFAULT 0,
      CHECK (
        (stage = 'ON_HOLD' AND heldFrom IS NOT NULL
          AND heldFrom IN ('RECEIVED','DOCS_CHECKED','SUBMITTED','ISSUED')
          AND (version = 0 OR length(trim(coalesce(holdReason, ''))) > 0))
        OR (stage <> 'ON_HOLD' AND heldFrom IS NULL AND holdReason IS NULL)
      )
    ) STRICT;
    CREATE TABLE IF NOT EXISTS history (
      id INTEGER PRIMARY KEY,
      reference TEXT NOT NULL REFERENCES orders(reference),
      fromStage TEXT NOT NULL, toStage TEXT NOT NULL, actor TEXT NOT NULL,
      reason TEXT, effectiveOn TEXT NOT NULL, recordedAt TEXT NOT NULL
    ) STRICT;
    CREATE INDEX IF NOT EXISTS by_order ON history(reference, id);
  `)

  // Sample rows are snapshots. Restarting must never overwrite subsequent work.
  const samples: Omit<Order, 'version'>[] = JSON.parse(
    readFileSync(new URL('../orders.json', import.meta.url), 'utf8'),
  )
  const seed = db.prepare(`
    INSERT INTO orders (reference, customerName, email, service, receivedOn, stage, stageSince,
      neededBy, heldFrom, holdReason) VALUES (?,?,?,?,?,?,?,?,?,?)
    ON CONFLICT(reference) DO NOTHING`)
  atomic(db, () => {
    for (const o of samples) {
      seed.run(
        o.reference,
        o.customerName,
        o.email.trim().toLowerCase(),
        o.service,
        o.receivedOn,
        o.stage,
        o.stageSince,
        o.neededBy,
        o.heldFrom,
        o.holdReason,
      )
    }
  })

  const lookup = db.prepare('SELECT * FROM orders WHERE reference = ?')
  const update = db.prepare(`
    UPDATE orders SET stage=?, stageSince=?, heldFrom=?, holdReason=?, version=?
    WHERE reference=?`)
  const audit = db.prepare(`
    INSERT INTO history (reference, fromStage, toStage, actor, reason, effectiveOn, recordedAt)
    VALUES (?, ?, ?, ?, ?, ?, ?)`)

  function find(reference: string) {
    return lookup.get(reference) as unknown as Order | undefined
  }
  function requireOrder(reference: string) {
    const order = find(reference)
    if (!order) throw new RequestError(404, 'Order not found.')
    return order
  }

  return {
    close: () => db.close(),
    all: () => db.prepare('SELECT * FROM orders ORDER BY reference').all() as unknown as Order[],
    find,
    history(reference: string) {
      requireOrder(reference)
      return db
        .prepare(
          `
        SELECT fromStage, toStage, actor, reason, effectiveOn, recordedAt
        FROM history WHERE reference = ? ORDER BY id DESC
      `,
        )
        .all(reference) as unknown as HistoryEntry[]
    },
    change(reference: string, input: Change, today: string) {
      return atomic(db, () => {
        const before = requireOrder(reference)
        const after = transition(before, input, today)
        update.run(after.stage, today, after.heldFrom, after.holdReason, after.version, reference)
        audit.run(
          reference,
          before.stage,
          after.stage,
          input.actor.trim(),
          after.holdReason,
          today,
          new Date().toISOString(),
        )
        return after
      })
    },
  }
}

export type Store = ReturnType<typeof openStore>

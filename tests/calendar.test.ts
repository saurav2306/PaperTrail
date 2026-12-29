import test from 'node:test'
import assert from 'node:assert/strict'
import fc from 'fast-check'
import { addWorkdays } from '../server/rules.ts'

const day = 86_400_000

test('500 generated dates count exactly the requested weekdays and end on a weekday', () => {
  const start = fc.date({
    min: new Date('2000-01-01'),
    max: new Date('2040-12-31'),
    noInvalidDate: true,
  })
  fc.assert(
    fc.property(start, fc.integer({ min: 1, max: 30 }), (instant, days) => {
      const receipt = instant.toISOString().slice(0, 10)
      const target = addWorkdays(receipt, days)
      const weekday = new Date(target).getUTCDay()
      assert.ok(weekday >= 1 && weekday <= 5)

      // Independent check: every full week has five workdays.
      // Only the remainder (at most six days) needs individual inspection.
      const span = (Date.parse(target) - Date.parse(receipt)) / day
      let counted = Math.floor(span / 7) * 5
      for (let i = 0; i < span % 7; i++) {
        const d = new Date(Date.parse(target) - i * day).getUTCDay()
        if (d >= 1 && d <= 5) counted++
      }
      assert.equal(counted, days)
    }),
    { seed: 11012027, numRuns: 500 },
  )
})

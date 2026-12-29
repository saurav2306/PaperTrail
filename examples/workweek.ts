import fc from 'fast-check'
import { addWorkdays } from '../server/rules.ts'

// A deliberately false claim for learning how shrinking works.
// Only this example uses calendar-day addition. It never opens the database.
const monday = Date.parse('2027-01-11')
const dateAt = (offset: number) => new Date(monday + offset * 86_400_000).toISOString().slice(0, 10)
const target = 3

const result = fc.check(
  fc.property(fc.integer({ min: 0, max: 364 }), (offset) => {
    return dateAt(offset + target) === addWorkdays(dateAt(offset), target)
  }),
  { seed: 11012027, verbose: true },
)

if (result.failed && result.counterexample) {
  console.log('Can we always add three calendar days for fingerprinting? No.')
  console.log('Failing offsets from Monday during shrinking:', result.failures.flat())
  const [offset] = result.counterexample
  console.table({
    receipt: dateAt(offset),
    calendarDays: dateAt(offset + target),
    workingDays: addWorkdays(dateAt(offset), target),
  })
  console.log('This expected counterexample is separate from the passing app tests.')
}

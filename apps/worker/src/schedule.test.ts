import assert from 'node:assert/strict'
import { test } from 'node:test'
import { nextRunAt } from './schedule'

test('recurrence advances in UTC across year boundaries without mutating completion', () => {
  const completed = new Date('2026-12-31T23:45:12.123Z')
  for (const [frequency, expected] of [
    ['daily', '2027-01-01T23:45:12.123Z'],
    ['weekly', '2027-01-07T23:45:12.123Z'],
    ['biweekly', '2027-01-14T23:45:12.123Z'],
    ['monthly', '2027-01-31T23:45:12.123Z'],
  ] as const) {
    assert.equal(nextRunAt(frequency, completed)?.toISOString(), expected)
  }
  assert.equal(completed.toISOString(), '2026-12-31T23:45:12.123Z')
  assert.equal(nextRunAt(null, completed), null)
})

test('monthly recurrence clamps to the last day, including leap years', () => {
  for (const [input, expected] of [
    ['2027-01-31T12:00:00Z', '2027-02-28T12:00:00.000Z'],
    ['2028-01-31T12:00:00Z', '2028-02-29T12:00:00.000Z'],
    ['2026-03-31T12:00:00Z', '2026-04-30T12:00:00.000Z'],
  ]) {
    assert.equal(nextRunAt('monthly', new Date(input))?.toISOString(), expected)
  }
})

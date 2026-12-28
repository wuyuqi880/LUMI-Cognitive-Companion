import test from 'node:test'
import assert from 'node:assert/strict'
import { prettyDay, prettyTime } from '../../src/shared/design/dates.ts'

test('kept formatters write exactly what the browser writes', () => {
  for (let i = 0; i < 400; i++) {
    const at = new Date(2026, 0, 1 + i * 2, (i * 7) % 24, (i * 13) % 60)
    assert.equal(prettyDay(at), at.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' }))
    assert.equal(prettyDay(at.toISOString(), { month: 'long', year: 'numeric' }), at.toLocaleDateString('en-US', { month: 'long', year: 'numeric' }))
    assert.equal(prettyTime(at.getTime()), at.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }))
  }
})
test('calendar keys stay on their own day and bad dates do not break a page', () => {
  assert.equal(prettyDay('2026-12-28'), 'Mon, Dec 28')
  assert.equal(prettyDay('not a date'), 'Invalid Date')
  assert.equal(prettyTime(NaN), 'Invalid Date')
})

import test from 'node:test'
import assert from 'node:assert/strict'
import { getNextBreak, parseTimetableText } from './schedule.js'

test('parses day-and-time class rows from recognized timetable text', () => {
  assert.deepEqual(parseTimetableText('Monday 09:00-10:15, 11:00-12:00\nTue 2:00 PM - 3:00 PM'), [
    { day: 1, start: '09:00', end: '10:15' },
    { day: 1, start: '11:00', end: '12:00' },
    { day: 2, start: '14:00', end: '15:00' },
  ])
})

test('finds the next gap before a class on the current weekday', () => {
  const now = new Date(2026, 10, 30, 10, 0)
  const schedule = [
    { day: 1, start: '09:00', end: '10:30' },
    { day: 1, start: '11:00', end: '12:00' },
  ]

  assert.deepEqual(getNextBreak(schedule, now), { minutes: 30, gapMinutes: 30 })
})

test('does not suggest a break when no upcoming class creates one', () => {
  const now = new Date(2026, 10, 30, 16, 0)
  assert.equal(getNextBreak([{ day: 1, start: '09:00', end: '10:00' }], now), null)
})

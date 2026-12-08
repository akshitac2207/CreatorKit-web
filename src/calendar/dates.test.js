import { describe, expect, test } from 'vitest'
import { addDays, fromInputs, reminderFor, startOfWeek, toDateInput, toTimeInput } from './dates.js'

describe('calendar dates', () => {
  test('weeks start on Monday', () => {
    // 2027-01-04 is a Monday.
    for (const day of [4, 6, 10]) {
      expect(toDateInput(startOfWeek(new Date(2027, 0, day, 15, 30)))).toBe('2027-01-04')
    }
    expect(toDateInput(startOfWeek(new Date(2027, 0, 3)))).toBe('2026-12-28') // Sunday
  })

  test('parses date and time inputs as local time', () => {
    const date = fromInputs('2027-01-04', '08:30')
    expect(date.getFullYear()).toBe(2027)
    expect(date.getMonth()).toBe(0)
    expect(date.getDate()).toBe(4)
    expect(date.getHours()).toBe(8)
    expect(date.getMinutes()).toBe(30)
    expect([toDateInput(date), toTimeInput(date)]).toEqual(['2027-01-04', '08:30'])
  })

  test('rejects invalid inputs', () => {
    expect(fromInputs('2027-02-30')).toBeNull()
    expect(fromInputs('nope')).toBeNull()
    expect(fromInputs('2027-01-04', '9am')).toBeNull()
    expect(fromInputs(null)).toBeNull()
  })

  test('addDays keeps the local time of day', () => {
    const next = addDays(new Date(2027, 2, 27, 9, 0), 2)
    expect([next.getDate(), next.getHours()]).toEqual([29, 9])
  })

  test('reminderFor subtracts minutes, or gives null for none', () => {
    const at = new Date(2027, 0, 4, 9, 0)
    expect(reminderFor(at, 60).getHours()).toBe(8)
    expect(reminderFor(at, 0)).toBeNull()
  })
})

// Calendar dates are handled in the browser's local time zone; the API stores exact instants.

export const DAY_MS = 24 * 60 * 60 * 1000

export const REMINDER_OPTIONS = [
  { minutes: 0, label: 'No reminder' },
  { minutes: 15, label: '15 minutes before' },
  { minutes: 60, label: '1 hour before' },
  { minutes: 24 * 60, label: '1 day before' },
]

export function addDays(date, days) {
  const next = new Date(date)
  next.setDate(next.getDate() + days)
  return next
}

export function startOfDay(date) {
  const d = new Date(date)
  d.setHours(0, 0, 0, 0)
  return d
}

// Weeks start on Monday.
export function startOfWeek(date) {
  const d = startOfDay(date)
  return addDays(d, -((d.getDay() + 6) % 7))
}

const pad = (n) => String(n).padStart(2, '0')

// "YYYY-MM-DD" in local time, for <input type="date"> and URLs.
export function toDateInput(date) {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

// "HH:MM" in local time, for <input type="time">.
export function toTimeInput(date) {
  return `${pad(date.getHours())}:${pad(date.getMinutes())}`
}

// Parses "YYYY-MM-DD" (and optional "HH:MM") as local time; null if invalid.
export function fromInputs(dateText, timeText = '00:00') {
  const d = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateText ?? '')
  const t = /^(\d{2}):(\d{2})$/.exec(timeText ?? '')
  if (!d || !t) return null
  const date = new Date(+d[1], +d[2] - 1, +d[3], +t[1], +t[2])
  return Number.isNaN(date.getTime()) || date.getDate() !== +d[3] ? null : date
}

export function sameDay(a, b) {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  )
}

// "7:00 pm" in India for an instant, whatever the browser's own time zone.
export const formatIndiaTime = (date) =>
  date.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Kolkata' })

export function reminderFor(scheduledAt, minutes) {
  return minutes > 0 ? new Date(scheduledAt.getTime() - minutes * 60_000) : null
}

export const formatTime = (date) =>
  date.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })

export const formatDay = (date) =>
  date.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' })

export const formatDateTime = (date) => `${formatDay(date)}, ${formatTime(date)}`

export function formatWeekRange(weekStart) {
  const end = addDays(weekStart, 6)
  const opts = { day: 'numeric', month: 'short' }
  return `${weekStart.toLocaleDateString(undefined, opts)} – ${end.toLocaleDateString(undefined, { ...opts, year: 'numeric' })}`
}

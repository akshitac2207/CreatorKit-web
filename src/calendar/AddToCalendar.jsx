import { useState } from 'react'
import { Link } from 'react-router-dom'
import * as api from '../api/client.js'
import { useAuth } from '../auth/useAuth.js'
import {
  REMINDER_OPTIONS,
  addDays,
  formatIndiaTime,
  fromInputs,
  reminderFor,
  startOfWeek,
  toDateInput,
} from './dates.js'

const calendarLink = (date) => `/calendar?week=${toDateInput(startOfWeek(date))}`

// Schedules a finished plan: day N goes on start date + N-1, all at the same time.
export function AddToCalendar({ posts, label = 'Add week to calendar' }) {
  const { withAuth } = useAuth()
  const [open, setOpen] = useState(false)
  const [startDate, setStartDate] = useState(() => toDateInput(addDays(new Date(), 1)))
  const [time, setTime] = useState('09:00')
  const [reminder, setReminder] = useState(60)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState(null)
  const [added, setAdded] = useState(null)

  const firstAt = fromInputs(startDate, time)
  const schedulable = posts.filter((p) => p.postId)

  async function handleSubmit(event) {
    event.preventDefault()
    const first = fromInputs(startDate, time)
    if (!first) return setError({ message: 'Pick a valid start date and time.' })

    const entries = schedulable.map((post) => {
      const scheduledAt = addDays(first, post.day - 1)
      const reminderAt = reminderFor(scheduledAt, reminder)
      return {
        postId: post.postId,
        scheduledAt: scheduledAt.toISOString(),
        ...(reminderAt && { reminderAt: reminderAt.toISOString() }),
      }
    })

    setPending(true)
    setError(null)
    try {
      await withAuth((token) => api.scheduleEntries(token, entries))
      setAdded({ count: entries.length, link: calendarLink(first) })
      setOpen(false)
    } catch (err) {
      setError({ message: err.message, link: err.status === 409 ? calendarLink(first) : null })
    } finally {
      setPending(false)
    }
  }

  if (added) {
    return (
      <p className="success" role="status">
        Added {added.count} posts to your calendar. <Link to={added.link}>Open calendar</Link>
      </p>
    )
  }

  if (!open) {
    return (
      <button type="button" className="primary" onClick={() => setOpen(true)} disabled={!schedulable.length}>
        {label}
      </button>
    )
  }

  return (
    <form className="schedule-form" onSubmit={handleSubmit} noValidate>
      <label className="field">
        <span>Start date</span>
        <input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} required />
      </label>
      <label className="field">
        <span>Posting time</span>
        <input type="time" value={time} onChange={(e) => setTime(e.target.value)} required />
      </label>
      <label className="field">
        <span>Reminder</span>
        <select value={reminder} onChange={(e) => setReminder(Number(e.target.value))}>
          {REMINDER_OPTIONS.map((o) => (
            <option key={o.minutes} value={o.minutes}>
              {o.label}
            </option>
          ))}
        </select>
      </label>
      {firstAt && <p className="muted hint">First post at {formatIndiaTime(firstAt)} in India (IST).</p>}
      <div className="actions">
        <button type="submit" className="primary" disabled={pending}>
          {pending ? 'Adding…' : `Add ${schedulable.length} posts`}
        </button>
        <button type="button" onClick={() => setOpen(false)} disabled={pending}>
          Cancel
        </button>
      </div>
      {error && (
        <p className="error" role="alert">
          {error.message} {error.link && <Link to={error.link}>Open calendar</Link>}
        </p>
      )}
    </form>
  )
}

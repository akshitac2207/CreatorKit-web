import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import * as api from '../api/client.js'
import { useAuth } from '../auth/useAuth.js'
import { formatDateTime, startOfWeek, toDateInput } from './dates.js'

export const REFRESH_MS = 60_000

// "Due soon" banner: reminders whose time has come, for posts not yet published.
// onOpen(entry) opens the editor in place; without it, items link to the calendar week.
export function DueReminders({ onOpen, refreshKey = 0, onChanged }) {
  const { withAuth } = useAuth()
  const [entries, setEntries] = useState([])
  const [error, setError] = useState('')

  useEffect(() => {
    let cancelled = false
    const load = () =>
      withAuth((token) => api.listDueReminders(token))
        .then(({ entries: due }) => {
          if (cancelled) return
          setEntries(due)
          setError('')
        })
        .catch((err) => {
          if (!cancelled && err.status !== 401) setError(err.message)
        })
    load()
    const timer = setInterval(load, REFRESH_MS)
    return () => {
      cancelled = true
      clearInterval(timer)
    }
  }, [withAuth, refreshKey])

  async function act(entry, changes) {
    try {
      await withAuth((token) => api.updateEntry(token, entry.id, changes))
      setEntries((list) => list.filter((e) => e.id !== entry.id))
      onChanged?.()
    } catch (err) {
      setError(err.message)
    }
  }

  if (!entries.length && !error) return null

  return (
    <section className="reminders" aria-label="Due soon">
      <h2>Due soon</h2>
      {error && <p className="error">{error}</p>}
      <ul>
        {entries.map((entry) => {
          const when = new Date(entry.scheduledAt)
          return (
            <li key={entry.id}>
              <div>
                <p className="reminder-title">{entry.post.idea}</p>
                <p className="muted">Posting {formatDateTime(when)}</p>
              </div>
              <div className="actions">
                {onOpen ? (
                  <button type="button" onClick={() => onOpen(entry)}>
                    Open entry
                  </button>
                ) : (
                  <Link className="button" to={`/calendar?week=${toDateInput(startOfWeek(when))}`}>
                    Open entry
                  </Link>
                )}
                <button type="button" onClick={() => act(entry, { post: { status: 'published' } })}>
                  Mark published
                </button>
                <button type="button" onClick={() => act(entry, { reminderAt: null })}>
                  Dismiss
                </button>
              </div>
            </li>
          )
        })}
      </ul>
    </section>
  )
}

import { useCallback, useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import * as api from '../api/client.js'
import { useAuth } from '../auth/useAuth.js'
import { DueReminders } from '../calendar/DueReminders.jsx'
import { EntryEditor } from '../calendar/EntryEditor.jsx'
import {
  addDays,
  formatDay,
  formatTime,
  formatWeekRange,
  fromInputs,
  sameDay,
  startOfWeek,
  toDateInput,
} from '../calendar/dates.js'

function weekFromParam(param, today) {
  return startOfWeek(fromInputs(param) ?? today)
}

export function CalendarPage() {
  const { withAuth } = useAuth()
  const [params, setParams] = useSearchParams()
  // Read the clock once per visit, not on every render.
  const [today] = useState(() => new Date())
  const weekStart = weekFromParam(params.get('week'), today)
  const weekKey = toDateInput(weekStart)

  const [entries, setEntries] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [editing, setEditing] = useState(null)
  const [reloadKey, setReloadKey] = useState(0)
  const reload = useCallback(() => setReloadKey((n) => n + 1), [])

  useEffect(() => {
    let cancelled = false
    const from = fromInputs(weekKey)
    const to = addDays(from, 7)
    withAuth((token) => api.listCalendar(token, from, to))
      .then(({ entries: list }) => {
        if (cancelled) return
        setEntries(list)
        setError('')
      })
      .catch((err) => {
        if (!cancelled && err.status !== 401) setError(err.message)
      })
      .finally(() => !cancelled && setLoading(false))
    return () => {
      cancelled = true
    }
  }, [weekKey, reloadKey, withAuth])

  const goTo = (date) => setParams({ week: toDateInput(startOfWeek(date)) })
  const days = Array.from({ length: 7 }, (_, i) => addDays(weekStart, i))

  return (
    <main className="board-page">
      <header className="board-header">
        <div>
          <p className="brand">CreatorKit</p>
          <h1>Calendar</h1>
          <p className="muted">{formatWeekRange(weekStart)}</p>
        </div>
        <nav className="actions">
          <Link className="button" to="/home">
            Home
          </Link>
          <Link className="button" to="/ideas">
            Idea board
          </Link>
          <Link className="button" to="/analytics">
            Analytics
          </Link>
        </nav>
      </header>

      <DueReminders onOpen={setEditing} refreshKey={reloadKey} onChanged={reload} />

      <div className="week-nav" role="group" aria-label="Change week">
        <button type="button" onClick={() => goTo(addDays(weekStart, -7))}>
          ‹ Previous week
        </button>
        <button type="button" onClick={() => goTo(today)} disabled={sameDay(weekStart, startOfWeek(today))}>
          This week
        </button>
        <button type="button" onClick={() => goTo(addDays(weekStart, 7))}>
          Next week ›
        </button>
      </div>

      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}

      {!loading && !error && entries.length === 0 && (
        <p className="muted">
          Nothing scheduled this week. Generate a plan on the <Link to="/ideas">idea board</Link> and
          add it to your calendar.
        </p>
      )}

      <section className="week-grid" aria-label={`Week of ${formatWeekRange(weekStart)}`} aria-busy={loading}>
        {days.map((day) => {
          const dayEntries = entries.filter((e) => {
            const at = new Date(e.scheduledAt)
            return sameDay(at, day)
          })
          return (
            <div key={day.toISOString()} className={`day-column${sameDay(day, today) ? ' today' : ''}`}>
              <h2>
                {formatDay(day)}
                {sameDay(day, today) && <span className="today-label">Today</span>}
              </h2>
              {dayEntries.length === 0 ? (
                <p className="muted empty-day">Nothing planned</p>
              ) : (
                <ul>
                  {dayEntries.map((entry) => (
                    <li key={entry.id}>
                      <button type="button" className="entry-card" onClick={() => setEditing(entry)}>
                        <span className="entry-time">{formatTime(new Date(entry.scheduledAt))}</span>
                        <span className="entry-idea">{entry.post.idea}</span>
                        <span className="entry-hook">{entry.post.hook}</span>
                        {entry.post.status === 'published' && <span className="badge">Published</span>}
                        {entry.reminderAt && entry.post.status !== 'published' && (
                          <span className="entry-reminder">
                            Reminder {formatTime(new Date(entry.reminderAt))}
                          </span>
                        )}
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )
        })}
      </section>

      {editing && (
        <EntryEditor
          key={editing.id}
          entry={editing}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null)
            reload()
          }}
          onChanged={reload}
          onDeleted={() => {
            setEditing(null)
            reload()
          }}
        />
      )}
    </main>
  )
}

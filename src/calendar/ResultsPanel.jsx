import { useEffect, useState } from 'react'
import * as api from '../api/client.js'
import { useAuth } from '../auth/useAuth.js'
import { formatDateTime } from './dates.js'

const MAX_NOTES = 500
const COUNTS = [
  ['views', 'Views'],
  ['likes', 'Likes'],
  ['comments', 'Comments'],
]
const EMPTY_FORM = { views: '', likes: '', comments: '', notes: '' }

const formatCount = (n) => n.toLocaleString()

function readCounts(form) {
  const counts = {}
  for (const [field, label] of COUNTS) {
    const text = form[field].trim()
    const value = Number(text)
    if (!/^\d+$/.test(text) || !Number.isSafeInteger(value)) {
      return { error: `${label} must be a whole number of 0 or more.` }
    }
    counts[field] = value
  }
  return { counts }
}

/**
 * The results part of a calendar entry: mark the post as posted, then log views, likes and
 * comments (several times if you like), and correct an earlier log.
 */
export function ResultsPanel({ entry, onMarkedPosted }) {
  const { withAuth } = useAuth()
  const [posted, setPosted] = useState(entry.post.status === 'published')
  const [logs, setLogs] = useState(null)
  const [form, setForm] = useState(EMPTY_FORM)
  const [editingId, setEditingId] = useState(null)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')

  const postId = entry.post.id
  useEffect(() => {
    if (!posted) return undefined
    let cancelled = false
    withAuth((token) => api.listAnalytics(token, { postId }))
      .then(({ logs: list }) => !cancelled && setLogs(list))
      .catch((err) => !cancelled && err.status !== 401 && setError(err.message))
    return () => {
      cancelled = true
    }
  }, [posted, postId, withAuth])

  async function run(action) {
    setPending(true)
    setError('')
    setMessage('')
    try {
      await action()
    } catch (err) {
      setError(err.message)
    } finally {
      setPending(false)
    }
  }

  const markPosted = () =>
    run(async () => {
      await withAuth((token) => api.updateEntry(token, entry.id, { post: { status: 'published' } }))
      setPosted(true)
      onMarkedPosted()
    })

  function startCorrecting(log) {
    setEditingId(log.id)
    setForm({
      views: String(log.views),
      likes: String(log.likes),
      comments: String(log.comments),
      notes: log.notes ?? '',
    })
    setError('')
    setMessage('')
  }

  function cancelCorrecting() {
    setEditingId(null)
    setForm(EMPTY_FORM)
  }

  function handleSubmit(event) {
    event.preventDefault()
    const { counts, error: problem } = readCounts(form)
    if (problem) return setError(problem)
    const notes = form.notes.trim()

    run(async () => {
      if (editingId) {
        const { log } = await withAuth((token) =>
          api.updateLog(token, editingId, { ...counts, notes }),
        )
        setLogs((list) => list.map((l) => (l.id === log.id ? log : l)))
        setMessage('Log corrected.')
      } else {
        const { log } = await withAuth((token) =>
          api.logResults(token, { postId, ...counts, ...(notes && { notes }) }),
        )
        setLogs((list) => [log, ...(list ?? [])])
        setMessage('Results logged.')
      }
      setEditingId(null)
      setForm(EMPTY_FORM)
    })
  }

  if (!posted) {
    return (
      <section className="results-panel" aria-label="Results">
        <h3>Results</h3>
        <p className="muted">Posted it? Mark it as posted, then log how it did.</p>
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
        <button type="button" onClick={markPosted} disabled={pending}>
          {pending ? 'Saving…' : 'Mark as posted'}
        </button>
      </section>
    )
  }

  return (
    <section className="results-panel" aria-label="Results">
      <h3>Results</h3>
      <form className="results-form" onSubmit={handleSubmit} noValidate>
        <div className="field-row">
          {COUNTS.map(([field, label]) => (
            <label key={field} className="field">
              <span>{label}</span>
              <input
                type="number"
                inputMode="numeric"
                min="0"
                step="1"
                value={form[field]}
                onChange={(e) => setForm((f) => ({ ...f, [field]: e.target.value }))}
              />
            </label>
          ))}
        </div>
        <label className="field">
          <span>Notes</span>
          <textarea
            rows={2}
            maxLength={MAX_NOTES}
            value={form.notes}
            onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))}
            placeholder="Optional: what stood out?"
          />
        </label>
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
        {message && (
          <p className="success" role="status">
            {message}
          </p>
        )}
        <div className="actions">
          <button type="submit" className="primary" disabled={pending}>
            {editingId ? 'Save correction' : 'Log results'}
          </button>
          {editingId && (
            <button type="button" onClick={cancelCorrecting} disabled={pending}>
              Cancel correction
            </button>
          )}
        </div>
      </form>

      {logs?.length > 0 && (
        <ul className="results-history" aria-label="Logged results">
          {logs.map((log) => (
            <li key={log.id}>
              <div>
                <p>
                  {formatCount(log.views)} views · {formatCount(log.likes)} likes ·{' '}
                  {formatCount(log.comments)} comments
                </p>
                <p className="muted">
                  {formatDateTime(new Date(log.loggedAt))}
                  {log.notes ? ` · ${log.notes}` : ''}
                </p>
              </div>
              <button type="button" onClick={() => startCorrecting(log)} disabled={pending}>
                Correct log
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

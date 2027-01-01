import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import * as api from '../api/client.js'
import { useAuth } from '../auth/useAuth.js'
import { formatDateTime } from '../calendar/dates.js'
import { ReachPanel } from '../reach/ReachPanel.jsx'

const formatCount = (n) => n.toLocaleString()

// (likes + comments) / views, as a percentage; nothing to show without views.
function engagement({ views, likes, comments }) {
  if (!views) return '–'
  return `${(((likes + comments) / views) * 100).toLocaleString(undefined, { maximumFractionDigits: 1 })}%`
}

// Each post with the numbers from its most recent log.
export function AnalyticsPage() {
  const { withAuth } = useAuth()
  const [logs, setLogs] = useState(null)
  const [error, setError] = useState('')

  useEffect(() => {
    let cancelled = false
    withAuth((token) => api.listAnalytics(token, { latest: true }))
      .then(({ logs: list }) => !cancelled && setLogs(list))
      .catch((err) => !cancelled && err.status !== 401 && setError(err.message))
    return () => {
      cancelled = true
    }
  }, [withAuth])

  return (
    <main className="board-page">
      <header className="board-header">
        <div>
          <p className="brand">CreatorKit</p>
          <h1>Analytics</h1>
          <p className="muted">Each post with its latest logged results.</p>
        </div>
        <nav className="actions">
          <Link className="button" to="/home">
            Home
          </Link>
          <Link className="button" to="/calendar">
            Calendar
          </Link>
          <Link className="button" to="/review">
            Weekly review
          </Link>
        </nav>
      </header>

      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      {!logs && !error && <p className="muted">Loading results…</p>}

      {logs?.length === 0 && (
        <section className="empty-state">
          <h2>No results logged yet</h2>
          <p className="muted">
            After you post, open the entry on your <Link to="/calendar">calendar</Link>, mark it
            as posted and log its views, likes and comments.
          </p>
        </section>
      )}

      {logs?.length > 0 && <ReachPanel />}

      {logs?.length > 0 && (
        <div className="table-wrap">
          <table className="analytics-table">
            <thead>
              <tr>
                <th scope="col">Post</th>
                <th scope="col">Views</th>
                <th scope="col">Likes</th>
                <th scope="col">Comments</th>
                <th scope="col">Engagement</th>
                <th scope="col">Logged</th>
              </tr>
            </thead>
            <tbody>
              {logs.map((log) => (
                <tr key={log.id}>
                  <th scope="row">
                    {log.post?.idea ?? 'Deleted post'}
                    {log.notes && <span className="muted row-note">{log.notes}</span>}
                  </th>
                  <td>{formatCount(log.views)}</td>
                  <td>{formatCount(log.likes)}</td>
                  <td>{formatCount(log.comments)}</td>
                  <td>{engagement(log)}</td>
                  <td>{formatDateTime(new Date(log.loggedAt))}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </main>
  )
}

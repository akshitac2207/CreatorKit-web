import { Link } from 'react-router-dom'
import * as api from '../api/client.js'
import { FailedStep, JobProgress } from '../jobs/JobProgress.jsx'
import { REVIEW_STEPS } from '../jobs/planSteps.js'
import { useAgentJob } from '../jobs/useAgentJob.js'

const formatCount = (n) => n.toLocaleString()
const formatDay = (iso) =>
  new Date(iso).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' })

function windowText(window) {
  return window?.from && window?.to ? `${formatDay(window.from)} – ${formatDay(window.to)}` : 'The last 7 days'
}

function PointList({ title, points }) {
  return (
    <section className="review-points" aria-label={title}>
      <h2>{title}</h2>
      <ul>
        {points.map((point) => (
          <li key={point}>{point}</li>
        ))}
      </ul>
    </section>
  )
}

function WeekTable({ posts }) {
  return (
    <div className="table-wrap">
      <table className="analytics-table" aria-label="This week's posts">
        <thead>
          <tr>
            <th scope="col">Post</th>
            <th scope="col">Views</th>
            <th scope="col">Likes</th>
            <th scope="col">Comments</th>
            <th scope="col">Engagement</th>
          </tr>
        </thead>
        <tbody>
          {posts.map((post) => (
            <tr key={post.postId}>
              <th scope="row">{post.idea}</th>
              {post.latest ? (
                <>
                  <td>{formatCount(post.latest.views)}</td>
                  <td>{formatCount(post.latest.likes)}</td>
                  <td>{formatCount(post.latest.comments)}</td>
                  <td>{post.engagement === null ? '–' : `${post.engagement.toLocaleString()}%`}</td>
                </>
              ) : (
                <td colSpan={4} className="muted">
                  No results logged
                </td>
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function ReviewResult({ result }) {
  if (result?.needsLogs) {
    return (
      <section className="status-panel" role="status">
        <div>
          <p className="status-title">Nothing to review yet</p>
          <p>{result.message}</p>
          <p className="muted">
            Go to your <Link to="/calendar">calendar</Link> to log results, or check{' '}
            <Link to="/analytics">analytics</Link>.
          </p>
        </div>
      </section>
    )
  }

  const { review, posts = [] } = result ?? {}
  if (!review) return <p className="muted">This review has no results to show.</p>

  return (
    <div className="review">
      <section className="card review-summary" aria-label="Summary">
        <p className="muted">{windowText(result.window)}</p>
        <p className="review-summary-text">{review.summary}</p>
      </section>

      <div className="review-columns">
        <PointList title="What worked" points={review.what_worked} />
        <PointList title="What to change" points={review.what_to_change} />
      </div>

      <section aria-label="Suggestions for next week">
        <h2>Next week</h2>
        <p className="muted">Your next weekly plan will use these for the next 14 days.</p>
        <ol className="suggestions">
          {review.suggestions.map((s) => (
            <li key={s.title} className="card suggestion">
              <h3>{s.title}</h3>
              <p>{s.detail}</p>
              <p className="evidence">
                <span className="muted">Based on: </span>
                {s.evidence}
              </p>
              <ul className="post-chips" aria-label="Posts">
                {s.posts.map((p) => (
                  <li key={p.postId}>{p.idea}</li>
                ))}
              </ul>
            </li>
          ))}
        </ol>
      </section>

      {posts.length > 0 && (
        <section aria-label="This week's numbers">
          <h2>This week's numbers</h2>
          <WeekTable posts={posts} />
        </section>
      )}
    </div>
  )
}

// The Reviewer reads the last 7 days of posts and logged results and suggests next steps.
export function ReviewPage() {
  const { phase, job, error, pollFailed, slow, start, retryPolling } = useAgentJob(
    'review',
    api.createReviewJob,
  )
  const busy = phase === 'starting' || phase === 'queued' || phase === 'running'

  return (
    <main className="board-page">
      <header className="board-header">
        <div>
          <p className="brand">CreatorKit</p>
          <h1>Weekly review</h1>
          <p className="muted">What your logged results say about the last 7 days.</p>
        </div>
        <nav className="actions">
          <Link className="button" to="/home">
            Home
          </Link>
          <Link className="button" to="/analytics">
            Analytics
          </Link>
          <Link className="button" to="/calendar">
            Calendar
          </Link>
        </nav>
      </header>

      <div className="board-toolbar">
        <p className="muted">
          {phase === 'done' && job?.updatedAt
            ? `Last reviewed ${new Date(job.updatedAt).toLocaleString()}`
            : 'Log results on your calendar, then review your week.'}
        </p>
        <button type="button" className="primary" onClick={() => start()} disabled={busy || phase === 'loading'}>
          Review my week
        </button>
      </div>

      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}

      {pollFailed && (
        <section className="status-panel" role="alert">
          <p>Lost touch with the server while checking your review.</p>
          <button type="button" onClick={retryPolling}>
            Check again
          </button>
        </section>
      )}

      {phase === 'loading' && !pollFailed && <p className="muted">Loading your latest review…</p>}

      {busy && !pollFailed && (
        <JobProgress
          phase={phase}
          progress={job?.progress}
          slow={slow}
          steps={REVIEW_STEPS}
          startingText="Starting…"
          runningText="Reviewing your week…"
        />
      )}

      {phase === 'failed' && (
        <section className="status-panel failed" role="alert">
          <div>
            <p className="status-title">We couldn't review your week.</p>
            <FailedStep progress={job.progress} steps={REVIEW_STEPS} />
            <p className="muted">{job.result?.error || 'Something went wrong in the agents.'}</p>
          </div>
        </section>
      )}

      {phase === 'done' && <ReviewResult result={job.result} />}
    </main>
  )
}

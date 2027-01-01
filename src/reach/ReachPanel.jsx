import { useEffect, useState } from 'react'
import * as api from '../api/client.js'
import { useAuth } from '../auth/useAuth.js'
import { FailedStep, JobProgress } from '../jobs/JobProgress.jsx'
import { RECOVER_STEPS } from '../jobs/planSteps.js'
import { useAgentJob } from '../jobs/useAgentJob.js'

const count = (n) => Math.round(n).toLocaleString()

function reachText(reach) {
  if (reach.status === 'needs_data') {
    return `${reach.counted} of ${reach.needed} posts measured. Log results a day or more after posting, and this will tell you if your reach changes.`
  }
  const medians = `Your last 3 posts have a median of ${count(reach.recentMedian)} views, against ${count(reach.earlierMedian)} before`
  return `${medians} (${reach.changePercent > 0 ? '+' : ''}${reach.changePercent}%).`
}

const TITLES = {
  needs_data: 'Not enough results yet',
  steady: 'Your reach is steady',
  up: 'Your reach is up',
  drop: 'Your reach has dropped',
}

function Recovery({ result }) {
  return (
    <div className="review">
      <p className="review-summary-text">{result.summary}</p>
      <section aria-label="Possible reasons">
        <h3>Possible reasons</h3>
        <ul className="suggestions">
          {result.differences.map((d) => (
            <li key={d.point} className="suggestion">
              <p>{d.point}</p>
              <p className="evidence">
                <span className="muted">Based on: </span>
                {d.evidence}
              </p>
            </li>
          ))}
        </ul>
      </section>
      <section aria-label="What to do next">
        <h3>What to do next</h3>
        <ol>
          {result.steps.map((s) => (
            <li key={s.title}>
              <strong>{s.title}</strong>
              <br />
              {s.detail}
            </li>
          ))}
        </ol>
      </section>
      <p className="muted hint">
        These are possible reasons. CreatorKit can't see how Instagram ranked your posts.
      </p>
    </div>
  )
}

// Whether views are dropping, and help when they are. The check is arithmetic on logged
// results; only the explanation comes from AI.
export function ReachPanel() {
  const { withAuth } = useAuth()
  const [insights, setInsights] = useState(null)
  const [failed, setFailed] = useState(false)
  const recover = useAgentJob('recover', api.createRecoverJob)
  const { phase, job } = recover
  const busy = phase === 'starting' || phase === 'queued' || phase === 'running'

  useEffect(() => {
    let cancelled = false
    withAuth((token) => api.getInsights(token))
      .then((found) => !cancelled && setInsights(found))
      .catch((err) => !cancelled && err.status !== 401 && setFailed(true))
    return () => {
      cancelled = true
    }
  }, [withAuth])

  if (failed) return <p className="muted">We couldn't check your reach just now.</p>
  if (!insights) return null
  const { reach, bestTime } = insights
  // Advice about an older drop would be misleading once the numbers behind it have changed.
  const drop = job?.input?.drop
  const current =
    reach.status === 'drop' &&
    drop?.recentMedian === reach.recentMedian &&
    drop?.earlierMedian === reach.earlierMedian

  return (
    <section className="card reach-check" aria-label="Your reach">
      <h2>{TITLES[reach.status]}</h2>
      <p>{reachText(reach)}</p>
      {bestTime && (
        <p>
          Your best time so far: <strong>{bestTime.label} IST</strong>, with a median of{' '}
          {count(bestTime.medianViews)} views over {bestTime.posts} posts.
        </p>
      )}
      {reach.status === 'drop' && !busy && !(phase === 'done' && current) && (
        <div>
          <button type="button" className="primary" onClick={() => recover.start()} disabled={phase === 'loading'}>
            Help me recover
          </button>
        </div>
      )}
      {recover.error && (
        <p className="error" role="alert">
          {recover.error}
        </p>
      )}
      {recover.pollFailed && (
        <p className="error" role="alert">
          Lost touch with the server.{' '}
          <button type="button" onClick={recover.retryPolling}>
            Check again
          </button>
        </p>
      )}
      {busy && !recover.pollFailed && (
        <JobProgress
          phase={phase}
          progress={job?.progress}
          slow={recover.slow}
          steps={RECOVER_STEPS}
          startingText="Starting…"
          runningText="Comparing your posts…"
        />
      )}
      {phase === 'failed' && current && (
        <div role="alert">
          <FailedStep progress={job.progress} steps={RECOVER_STEPS} />
          <p className="error">{job.result?.error || 'Something went wrong in the agents.'}</p>
        </div>
      )}
      {phase === 'done' && current && <Recovery result={job.result} />}
    </section>
  )
}

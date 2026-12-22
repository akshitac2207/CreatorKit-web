import { useCallback, useId, useState } from 'react'
import * as api from '../api/client.js'
import { JobProgress } from '../jobs/JobProgress.jsx'
import { REEL_STEPS } from '../jobs/planSteps.js'
import { useAgentJob } from '../jobs/useAgentJob.js'

export const MAX_CAPTION = 2200

function band(score) {
  if (score >= 70) return { label: 'Strong', tone: 'good' }
  if (score >= 50) return { label: 'Average', tone: 'ok' }
  return { label: 'Needs work', tone: 'low' }
}

function SignalRow({ signal }) {
  const { label, tone } = band(signal.score)
  return (
    <li className={`reach-signal ${tone}`}>
      <div className="reach-signal-head">
        <h5>{signal.label}</h5>
        <span className="reach-signal-score">
          {signal.score}
          <span className="muted">/100 · {label}</span>
        </span>
      </div>
      <div
        className="meter"
        role="meter"
        aria-label={`${signal.label} score`}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={signal.score}
      >
        <div className="meter-fill" style={{ width: `${signal.score}%` }} />
      </div>
      <p>
        <strong>Why: </strong>
        {signal.reason}
      </p>
      <p>
        <strong>Try: </strong>
        {signal.fix}
      </p>
    </li>
  )
}

export function ReachResult({ result }) {
  const { label, tone } = band(result.reachScore)
  return (
    <div className="reach-result">
      <div className={`reach-total ${tone}`}>
        <span className="reach-number" aria-label={`Reach Score ${result.reachScore} out of 100`}>
          {result.reachScore}
        </span>
        <span>
          <span className="reach-title">Reach Score · {label}</span>
          <span className="muted reach-disclaimer">{result.disclaimer}</span>
        </span>
      </div>
      {result.summary && <p>{result.summary}</p>}
      {result.hook && (
        <p>
          <strong>Hook: </strong>
          {result.hook}
        </p>
      )}
      <ul className="reach-signals">
        {result.signals.map((signal) => (
          <SignalRow key={signal.signal} signal={signal} />
        ))}
      </ul>
    </div>
  )
}

/** Step 7: Reach Score for one uploaded video, with the reason behind every score. */
export function ReachScorePanel({ video }) {
  const create = useCallback(
    (token, options) => api.createAnalyzeJob(token, video.id, options),
    [video.id],
  )
  const { phase, job, error, pollFailed, slow, start, retryPolling, reset } = useAgentJob(
    `analyze.${video.id}`,
    create,
  )
  const [caption, setCaption] = useState('')
  const captionId = useId()
  const busy = ['starting', 'queued', 'running', 'loading'].includes(phase)

  return (
    <section className="reach-panel" aria-label="Reach Score">
      <h4>Reach Score</h4>

      {(phase === 'idle' || phase === 'failed') && (
        <form
          onSubmit={(event) => {
            event.preventDefault()
            start({ caption: caption.trim(), fresh: phase === 'failed' })
          }}
        >
          <label htmlFor={captionId}>Caption you plan to post (optional)</label>
          <textarea
            id={captionId}
            rows={3}
            maxLength={MAX_CAPTION}
            value={caption}
            onChange={(event) => setCaption(event.target.value)}
            placeholder="Send this to the friend who still can't do this step…"
          />
          {phase === 'failed' && (
            <p className="error" role="alert">
              The analysis failed. {job?.result?.error}
            </p>
          )}
          <div className="actions">
            <button type="submit" className="primary">
              {phase === 'failed' ? 'Try again' : 'Analyse reel'}
            </button>
          </div>
          <p className="muted">
            Scores watch time, sends per reach and likes per reach, the signals Instagram says
            it ranks reels on.
          </p>
        </form>
      )}

      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}

      {busy && (
        <JobProgress
          phase={phase}
          progress={job?.progress}
          slow={slow}
          steps={REEL_STEPS}
          startingText="Starting the analysis…"
          runningText="Analysing your reel…"
        />
      )}

      {pollFailed && (
        <p className="error" role="alert">
          Lost touch with the server.{' '}
          <button type="button" onClick={retryPolling}>
            Check again
          </button>
        </p>
      )}

      {phase === 'done' && job?.result && (
        <>
          <ReachResult result={job.result} />
          {job.input?.caption && (
            <p className="muted">Scored with the caption: “{job.input.caption}”</p>
          )}
          <div className="actions">
            <button
              type="button"
              onClick={() => start({ caption: job.input?.caption ?? '', fresh: true })}
            >
              Analyse again
            </button>
            <button
              type="button"
              onClick={() => {
                setCaption(job.input?.caption ?? '')
                reset()
              }}
            >
              Try another caption
            </button>
          </div>
        </>
      )}
    </section>
  )
}

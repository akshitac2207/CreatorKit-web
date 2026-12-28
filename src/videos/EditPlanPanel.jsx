import { useCallback, useId, useState } from 'react'
import * as api from '../api/client.js'
import { JobProgress } from '../jobs/JobProgress.jsx'
import { EDIT_STEPS } from '../jobs/planSteps.js'
import { useAgentJob } from '../jobs/useAgentJob.js'
import { EDIT_STYLES, KIND_LABEL, MAX_NOTES, formatRange, formatTime, planAsText } from './editPlan.js'

function CopyPlan({ result }) {
  const [status, setStatus] = useState('')
  async function copy() {
    try {
      await navigator.clipboard.writeText(planAsText(result))
      setStatus('Plan copied.')
    } catch {
      setStatus('The plan could not be copied. Select the text and copy it instead.')
    }
  }
  return (
    <>
      <button type="button" className="primary" onClick={copy}>
        Copy plan
      </button>
      <span className="muted" role="status">
        {status}
      </span>
    </>
  )
}

export function EditPlanResult({ result }) {
  const { summary, durationSeconds, finalSeconds, edits } = result
  const shorter = finalSeconds != null && finalSeconds < durationSeconds
  return (
    <div className="edit-result">
      <p>{summary}</p>
      {shorter && (
        <p>
          <strong>Length after cuts: </strong>
          {formatTime(finalSeconds)} (now {formatTime(durationSeconds)})
        </p>
      )}
      <ol className="edit-list" aria-label="Edits in time order">
        {edits.map((edit, i) => (
          <li key={i} className={`edit-item ${edit.kind}`}>
            <div className="edit-when">
              <span className="edit-time">{formatRange(edit)}</span>
              <span className="edit-kind">{KIND_LABEL[edit.kind]}</span>
            </div>
            <div>
              <p className="edit-do">{edit.instruction}</p>
              {edit.text && <p className="edit-text">“{edit.text}”</p>}
              <p className="muted">{edit.reason}</p>
            </div>
          </li>
        ))}
      </ol>
      <p className="muted">
        Times are in your original video, before any cuts. Make the edits in your own editing app:
        your video is not changed here.
      </p>
    </div>
  )
}

/** Step 8: a timed list of cuts, transitions, effects and text for one uploaded video. */
export function EditPlanPanel({ video }) {
  const create = useCallback(
    (token, options) => api.createEditJob(token, video.id, options),
    [video.id],
  )
  const { phase, job, error, pollFailed, slow, start, retryPolling, reset } = useAgentJob(
    `edit.${video.id}`,
    create,
  )
  const [style, setStyle] = useState(EDIT_STYLES[0].value)
  const [notes, setNotes] = useState('')
  const id = useId()
  const busy = ['starting', 'queued', 'running', 'loading'].includes(phase)
  const styleLabel = EDIT_STYLES.find((s) => s.value === job?.input?.style)?.label

  return (
    <section className="reach-panel" aria-label="Edit plan">
      <h4>Edit plan</h4>

      {(phase === 'idle' || phase === 'failed') && (
        <form
          onSubmit={(event) => {
            event.preventDefault()
            start({ style, notes: notes.trim(), fresh: phase === 'failed' })
          }}
        >
          <label htmlFor={`${id}-style`}>Kind of video</label>
          <select id={`${id}-style`} value={style} onChange={(event) => setStyle(event.target.value)}>
            {EDIT_STYLES.map(({ value, label }) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
          <label htmlFor={`${id}-notes`}>Anything to keep or aim for (optional)</label>
          <textarea
            id={`${id}-notes`}
            rows={2}
            maxLength={MAX_NOTES}
            value={notes}
            onChange={(event) => setNotes(event.target.value)}
            placeholder="Keep the full spin, under 15 seconds…"
          />
          {phase === 'failed' && (
            <p className="error" role="alert">
              The edit plan failed. {job?.result?.error}
            </p>
          )}
          <div className="actions">
            <button type="submit" className="primary">
              {phase === 'failed' ? 'Try again' : 'Plan my edit'}
            </button>
          </div>
          <p className="muted">
            You get a timed list of cuts, transitions, effects and text to follow in your editing app.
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
          steps={EDIT_STEPS}
          startingText="Starting the edit plan…"
          runningText="Planning your edit…"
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
          <EditPlanResult result={job.result} />
          <p className="muted">
            Planned as: {styleLabel}
            {job.input?.notes && `, with the note “${job.input.notes}”`}
          </p>
          <div className="actions">
            <CopyPlan key={job.id} result={job.result} />
            <button
              type="button"
              onClick={() => {
                setStyle(job.input?.style ?? EDIT_STYLES[0].value)
                setNotes(job.input?.notes ?? '')
                reset()
              }}
            >
              Change style or notes
            </button>
            <button
              type="button"
              onClick={() => start({ style: job.input?.style, notes: job.input?.notes ?? '', fresh: true })}
            >
              Plan again
            </button>
          </div>
        </>
      )}
    </section>
  )
}

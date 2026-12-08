import { stepByKey, stepStates } from './planSteps.js'

const STATE_LABEL = { done: 'done', active: 'working now', pending: 'waiting' }

function AgentSteps({ progress, steps }) {
  return (
    <ol className="agent-steps" aria-label="Agent progress">
      {stepStates(progress, steps).map((step, i) => (
        <li key={step.key} className={`agent-step ${step.state}`}>
          <span className="step-marker" aria-hidden="true">
            {step.state === 'done' ? '✓' : i + 1}
          </span>
          <span>
            <span className="step-agent">{step.agent}</span>
            <span className="muted"> · {step.task}</span>
            <span className="visually-hidden"> ({STATE_LABEL[step.state]})</span>
          </span>
        </li>
      ))}
    </ol>
  )
}

/** Spinner, title and one row per agent while a job is starting, queued or running. */
export function JobProgress({ phase, progress, slow, steps, startingText, runningText }) {
  let title = runningText
  if (phase === 'starting') title = startingText
  else if (phase === 'queued') title = 'Queued. Waiting for the agents to start…'
  else if (stepByKey(progress?.step, steps)) title = `${stepByKey(progress.step, steps).agent} is working…`

  return (
    <section className="status-panel progress-panel" role="status" aria-live="polite">
      <div className="progress-head">
        <span className="spinner" aria-hidden="true" />
        <p className="status-title">{title}</p>
      </div>
      {phase !== 'starting' && <AgentSteps progress={progress} steps={steps} />}
      <p className="muted">
        {slow
          ? 'Still waiting for the agents service to pick this up. Is it running?'
          : 'This usually takes under a minute. You can leave this page and come back.'}
      </p>
    </section>
  )
}

/** "Stopped during the X step." for a failed job, or nothing. */
export function FailedStep({ progress, steps }) {
  const step = stepByKey(progress?.step, steps)
  return step ? <p>Stopped during the {step.agent} step.</p> : null
}

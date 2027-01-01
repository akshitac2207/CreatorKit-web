import { Link } from 'react-router-dom'
import { useAuth } from '../auth/useAuth.js'
import { usePlanJob } from '../jobs/usePlanJob.js'
import { PostCard } from './PostCard.jsx'
import { AddToCalendar } from '../calendar/AddToCalendar.jsx'
import { FailedStep, JobProgress } from '../jobs/JobProgress.jsx'
import { PLAN_STEPS } from '../jobs/planSteps.js'

export function IdeaBoardPage() {
  const { user } = useAuth()
  const { phase, job, error, pollFailed, slow, start, retryPolling } = usePlanJob()

  const busy = phase === 'starting' || phase === 'queued' || phase === 'running'
  const posts = phase === 'done' ? [...(job.result?.posts ?? [])].sort((a, b) => a.day - b.day) : []

  return (
    <main className="board-page">
      <header className="board-header">
        <div>
          <p className="brand">CreatorKit</p>
          <h1>Idea board</h1>
          <p className="muted">
            {user.niche} · {user.goal}
          </p>
        </div>
        <nav className="actions">
          <Link className="button" to="/home">
            Home
          </Link>
          <Link className="button" to="/repurpose">
            Repurpose
          </Link>
          <Link className="button" to="/calendar">
            Calendar
          </Link>
          <Link className="button" to="/settings/voice">
            Brand voice
          </Link>
          <Link className="button" to="/settings/identity">
            Your identity
          </Link>
          <Link className="button" to="/onboarding">
            Edit profile
          </Link>
        </nav>
      </header>

      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}

      {pollFailed && (
        <section className="status-panel" role="alert">
          <p>Lost touch with the server while checking your plan.</p>
          <button type="button" onClick={retryPolling}>
            Check again
          </button>
        </section>
      )}

      {phase === 'loading' && !pollFailed && <p className="muted">Loading your latest plan…</p>}

      {phase === 'idle' && (
        <section className="empty-state">
          <h2>No plan yet</h2>
          <p className="muted">
            Get 7 post ideas for the week, each with a hook, a short script, a caption and
            hashtags.
          </p>
          <button type="button" className="primary" onClick={() => start()}>
            Generate my week
          </button>
        </section>
      )}

      {busy && !pollFailed && (
        <JobProgress
          phase={phase}
          progress={job?.progress}
          slow={slow}
          steps={PLAN_STEPS}
          startingText="Creating your plan…"
          runningText="Writing your week…"
        />
      )}

      {phase === 'failed' && (
        <section className="status-panel failed" role="alert">
          <div>
            <p className="status-title">We couldn't generate this plan.</p>
            <FailedStep progress={job.progress} steps={PLAN_STEPS} />
            <p className="muted">{job.result?.error || 'Something went wrong in the agents.'}</p>
          </div>
          <button type="button" className="primary" onClick={() => start()}>
            Try again
          </button>
        </section>
      )}

      {phase === 'done' && (
        <>
          <div className="board-toolbar">
            <p className="muted">
              Your week, generated {new Date(job.updatedAt).toLocaleString()}
            </p>
            <button type="button" onClick={() => start()}>
              Generate a new week
            </button>
          </div>
          <AddToCalendar key={job.id} posts={posts} />
          <section className="board-grid" aria-label="This week's posts">
            {posts.map((post) => (
              <PostCard key={post.postId ?? post.day} post={post} />
            ))}
          </section>
        </>
      )}
    </main>
  )
}

import { useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import * as api from '../api/client.js'
import { AddToCalendar } from '../calendar/AddToCalendar.jsx'
import { FailedStep, JobProgress } from '../jobs/JobProgress.jsx'
import { REPURPOSE_STEPS } from '../jobs/planSteps.js'
import { useAgentJob } from '../jobs/useAgentJob.js'
import { PostCard } from './PostCard.jsx'
import { VoiceInput } from '../voice/VoiceInput.jsx'

const MAX_TEXT = 50_000
const MAX_FILE_BYTES = 2 * 1024 * 1024
const FILE_TYPES = ['.txt', '.md', '.srt', '.vtt']
const COUNTS = [3, 4, 5, 6, 7, 8, 9, 10]

const extension = (name) => (name.match(/\.[^.]+$/)?.[0] ?? '').toLowerCase()

// Pasted text goes in the job; a file is uploaded first (to S3 or the API) and referenced.
async function createRepurpose(token, { count, text, file }) {
  if (!file) return api.createRepurposeJob(token, { count, text })
  const { upload } = await api.createUpload(token, { fileName: file.name, size: file.size })
  await api.uploadFile(token, upload, file)
  return api.createRepurposeJob(token, { count, sourceKey: upload.key, fileName: upload.fileName })
}

function checkInput({ mode, text, file }) {
  if (mode === 'paste') {
    if (!text.trim()) return 'Paste a transcript or blog post first.'
    if (text.trim().length > MAX_TEXT) return 'The text can be at most 50,000 characters.'
    return ''
  }
  if (!file) return 'Choose a file to upload.'
  if (!FILE_TYPES.includes(extension(file.name))) {
    return 'Upload a .txt, .md, .srt or .vtt file.'
  }
  if (file.size === 0) return 'That file is empty.'
  if (file.size > MAX_FILE_BYTES) return 'Files can be at most 2 MB.'
  return ''
}

function SourceForm({ form, setForm, onSubmit, disabled }) {
  const [problem, setProblem] = useState('')
  const textRef = useRef(null)
  const set = (changes) => {
    setProblem('')
    setForm((f) => ({ ...f, ...changes }))
  }

  function handleSubmit(event) {
    event.preventDefault()
    const issue = checkInput(form)
    if (issue) return setProblem(issue)
    onSubmit(
      form.mode === 'paste'
        ? { count: form.count, text: form.text.trim() }
        : { count: form.count, file: form.file },
    )
  }

  return (
    <form className="card wide repurpose-form" onSubmit={handleSubmit} noValidate>
      <fieldset className="source-mode">
        <legend>Source</legend>
        <label className="checkbox">
          <input
            type="radio"
            name="mode"
            checked={form.mode === 'paste'}
            onChange={() => set({ mode: 'paste' })}
          />
          <span>Paste text</span>
        </label>
        <label className="checkbox">
          <input
            type="radio"
            name="mode"
            checked={form.mode === 'file'}
            onChange={() => set({ mode: 'file' })}
          />
          <span>Upload a file</span>
        </label>
      </fieldset>

      {form.mode === 'paste' ? (
        <div className="field">
          <label className="field">
            <span>Transcript or blog post</span>
            <textarea
              ref={textRef}
              value={form.text}
              onChange={(e) => set({ text: e.target.value })}
              rows={12}
              maxLength={MAX_TEXT}
              placeholder="Paste a video transcript or a blog post…"
            />
          </label>
          <VoiceInput
            fieldRef={textRef}
            value={form.text}
            onChange={(text) => set({ text })}
            label="Transcript or blog post"
            maxLength={MAX_TEXT}
          />
          <span className="muted hint">
            {form.text.length.toLocaleString()} / {MAX_TEXT.toLocaleString()} characters
          </span>
        </div>
      ) : (
        <div className="field">
          <label className="field">
            <span>File (.txt, .md, .srt or .vtt, up to 2 MB)</span>
            <input
              type="file"
              accept={FILE_TYPES.join(',')}
              onChange={(e) => set({ file: e.target.files?.[0] ?? null })}
            />
          </label>
          <span className="muted hint">Subtitle timings are removed automatically.</span>
        </div>
      )}

      <label className="field count-field">
        <span>Number of posts</span>
        <select value={form.count} onChange={(e) => set({ count: Number(e.target.value) })}>
          {COUNTS.map((n) => (
            <option key={n} value={n}>
              {n}
            </option>
          ))}
        </select>
      </label>

      {problem && (
        <p className="error" role="alert">
          {problem}
        </p>
      )}

      <button type="submit" className="primary" disabled={disabled}>
        Create posts
      </button>
    </form>
  )
}

export function RepurposePage() {
  const { phase, job, error, pollFailed, slow, start, retryPolling, reset } = useAgentJob(
    'repurpose',
    createRepurpose,
  )
  const [form, setForm] = useState({ mode: 'paste', text: '', file: null, count: 5 })

  const busy = phase === 'starting' || phase === 'queued' || phase === 'running'
  const posts = phase === 'done' ? [...(job.result?.posts ?? [])].sort((a, b) => a.day - b.day) : []
  const sourceName = job?.result?.fileName || job?.input?.source?.fileName

  return (
    <main className="board-page">
      <header className="board-header">
        <div>
          <p className="brand">CreatorKit</p>
          <h1>Repurpose</h1>
          <p className="muted">Turn one transcript or blog post into several posts.</p>
        </div>
        <nav className="actions">
          <Link className="button" to="/home">
            Home
          </Link>
          <Link className="button" to="/ideas">
            Idea board
          </Link>
          <Link className="button" to="/calendar">
            Calendar
          </Link>
          <Link className="button" to="/settings/voice">
            Brand voice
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
          <p>Lost touch with the server while checking your drafts.</p>
          <button type="button" onClick={retryPolling}>
            Check again
          </button>
        </section>
      )}

      {phase === 'loading' && !pollFailed && <p className="muted">Loading your latest drafts…</p>}

      {(phase === 'idle' || phase === 'starting') && (
        <SourceForm form={form} setForm={setForm} onSubmit={start} disabled={busy} />
      )}

      {busy && !pollFailed && (
        <JobProgress
          phase={phase}
          progress={job?.progress}
          slow={slow}
          steps={REPURPOSE_STEPS}
          startingText={form.mode === 'file' ? 'Uploading your file…' : 'Starting…'}
          runningText="Repurposing your content…"
        />
      )}

      {phase === 'failed' && (
        <section className="status-panel failed" role="alert">
          <div>
            <p className="status-title">We couldn't repurpose this.</p>
            <FailedStep progress={job.progress} steps={REPURPOSE_STEPS} />
            <p className="muted">{job.result?.error || 'Something went wrong in the agents.'}</p>
          </div>
          <button type="button" className="primary" onClick={reset}>
            Try again
          </button>
        </section>
      )}

      {phase === 'done' && (
        <>
          <div className="board-toolbar">
            <p className="muted">
              {posts.length} posts from {sourceName ? `“${sourceName}”` : 'your text'}
            </p>
            <button type="button" onClick={reset}>
              Repurpose something else
            </button>
          </div>
          <AddToCalendar key={job.id} posts={posts} label="Add posts to calendar" />
          <section className="board-grid" aria-label="Repurposed posts">
            {posts.map((post) => (
              <PostCard key={post.postId ?? post.day} post={post} label={`Post ${post.day}`} />
            ))}
          </section>
        </>
      )}
    </main>
  )
}

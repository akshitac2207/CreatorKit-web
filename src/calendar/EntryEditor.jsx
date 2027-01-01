import { useEffect, useId, useState } from 'react'
import * as api from '../api/client.js'
import { useAuth } from '../auth/useAuth.js'
import { PostToInstagram } from '../instagram/PostToInstagram.jsx'
import { ResultsPanel } from './ResultsPanel.jsx'
import { REMINDER_OPTIONS, fromInputs, reminderFor, toDateInput, toTimeInput } from './dates.js'

const CUSTOM = 'custom'

function reminderChoice(entry) {
  if (!entry.reminderAt) return '0'
  const minutes = Math.round((new Date(entry.scheduledAt) - new Date(entry.reminderAt)) / 60_000)
  return REMINDER_OPTIONS.some((o) => o.minutes === minutes) ? String(minutes) : CUSTOM
}

const parseHashtags = (text) => text.split(/[\s,]+/).filter(Boolean)

// Edit panel for one calendar entry: move it, edit the post, set a reminder, mark published.
export function EntryEditor({ entry, onClose, onSaved, onDeleted, onChanged }) {
  const { withAuth } = useAuth()
  const titleId = useId()
  const scheduled = new Date(entry.scheduledAt)

  const [date, setDate] = useState(toDateInput(scheduled))
  const [time, setTime] = useState(toTimeInput(scheduled))
  const [reminder, setReminder] = useState(reminderChoice(entry))
  const [hook, setHook] = useState(entry.post.hook ?? '')
  const [script, setScript] = useState(entry.post.script ?? '')
  const [caption, setCaption] = useState(entry.post.caption ?? '')
  const [hashtags, setHashtags] = useState((entry.post.hashtags ?? []).join(' '))
  const [published, setPublished] = useState(entry.post.status === 'published')
  // Bumped to reload the results after Instagram changes them.
  const [resultsRound, setResultsRound] = useState(0)
  const [confirmRemove, setConfirmRemove] = useState(false)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && !pending && onClose()
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [onClose, pending])

  async function run(action) {
    setPending(true)
    setError('')
    try {
      await action()
    } catch (err) {
      setError(err.message)
      setPending(false)
    }
  }

  function handleSave(event) {
    event.preventDefault()
    const scheduledAt = fromInputs(date, time)
    if (!scheduledAt) return setError('Pick a valid date and time.')

    const changes = {
      scheduledAt: scheduledAt.toISOString(),
      post: {
        hook,
        script,
        caption,
        hashtags: parseHashtags(hashtags),
        status: published ? 'published' : 'scheduled',
      },
    }
    if (reminder !== CUSTOM) {
      const reminderAt = reminderFor(scheduledAt, Number(reminder))
      changes.reminderAt = reminderAt ? reminderAt.toISOString() : null
    } else if (new Date(entry.reminderAt) > scheduledAt) {
      return setError('The current reminder would be after the post. Pick a new reminder.')
    }

    run(async () => {
      const { entry: saved } = await withAuth((token) => api.updateEntry(token, entry.id, changes))
      onSaved(saved)
    })
  }

  function handleRemove() {
    if (!confirmRemove) return setConfirmRemove(true)
    run(async () => {
      await withAuth((token) => api.deleteEntry(token, entry.id))
      onDeleted(entry.id)
    })
  }

  return (
    <div className="modal-backdrop" onClick={(e) => e.target === e.currentTarget && !pending && onClose()}>
      <div className="modal card wide" role="dialog" aria-modal="true" aria-labelledby={titleId}>
        <h2 id={titleId}>{entry.post.idea}</h2>
        <form className="entry-form" onSubmit={handleSave} noValidate>

          <div className="field-row">
            <label className="field">
              <span>Date</span>
              <input type="date" value={date} onChange={(e) => setDate(e.target.value)} autoFocus />
            </label>
            <label className="field">
              <span>Time</span>
              <input type="time" value={time} onChange={(e) => setTime(e.target.value)} />
            </label>
            <label className="field">
              <span>Reminder</span>
              <select value={reminder} onChange={(e) => setReminder(e.target.value)}>
                {REMINDER_OPTIONS.map((o) => (
                  <option key={o.minutes} value={String(o.minutes)}>
                    {o.label}
                  </option>
                ))}
                {reminderChoice(entry) === CUSTOM && (
                  <option value={CUSTOM}>Keep current reminder</option>
                )}
              </select>
            </label>
          </div>

          <label className="field">
            <span>Hook</span>
            <input value={hook} onChange={(e) => setHook(e.target.value)} maxLength={300} />
          </label>
          <label className="field">
            <span>Script</span>
            <textarea value={script} onChange={(e) => setScript(e.target.value)} rows={6} maxLength={5000} />
          </label>
          <label className="field">
            <span>Caption</span>
            <textarea value={caption} onChange={(e) => setCaption(e.target.value)} rows={3} maxLength={2200} />
          </label>
          <label className="field">
            <span>Hashtags</span>
            <input
              value={hashtags}
              onChange={(e) => setHashtags(e.target.value)}
              placeholder="#homeworkout #fitness"
            />
          </label>
          <label className="checkbox">
            <input type="checkbox" checked={published} onChange={(e) => setPublished(e.target.checked)} />
            <span>Published</span>
          </label>

          {error && (
            <p className="error" role="alert">
              {error}
            </p>
          )}

          <div className="modal-actions">
            <button type="button" className={confirmRemove ? 'danger' : ''} onClick={handleRemove} disabled={pending}>
              {confirmRemove ? 'Confirm remove' : 'Remove from calendar'}
            </button>
            <div className="actions">
              <button type="button" onClick={onClose} disabled={pending}>
                Cancel
              </button>
              <button type="submit" className="primary" disabled={pending}>
                {pending ? 'Saving…' : 'Save changes'}
              </button>
            </div>
          </div>
        </form>

        <PostToInstagram
          post={entry.post}
          onPublished={() => {
            setPublished(true)
            setResultsRound((n) => n + 1)
            onChanged?.()
          }}
          onResults={() => setResultsRound((n) => n + 1)}
        />

        <ResultsPanel
          key={resultsRound}
          entry={published ? { ...entry, post: { ...entry.post, status: 'published' } } : entry}
          onMarkedPosted={() => {
            // Keep the edit form in step, so Save doesn't undo it.
            setPublished(true)
            onChanged?.()
          }}
        />
      </div>
    </div>
  )
}

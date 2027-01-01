import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import * as api from '../api/client.js'
import { useAuth } from '../auth/useAuth.js'
import { uniqueItems } from './voiceLimits.js'

// Same limits as PUT /profile/identity in api/.
const LIMITS = {
  about: 300,
  audience: 200,
  pillars: { maxItems: 5, maxLength: 60, name: 'topics' },
  neverPost: { maxItems: 10, maxLength: 50, name: 'off-limits topics' },
}
const EMPTY = { about: '', audience: '', pillars: '', neverPost: '', city: '' }

const toForm = (identity) => ({
  about: identity.about,
  audience: identity.audience,
  pillars: identity.pillars.join('\n'),
  neverPost: identity.neverPost.join('\n'),
  city: identity.city,
})

function checkList(items, { maxItems, maxLength, name }) {
  if (items.length > maxItems) return `Use at most ${maxItems} ${name}.`
  if (items.some((item) => item.length > maxLength)) {
    return `Each of your ${name} can be at most ${maxLength} characters.`
  }
  return ''
}

function LocalPreview({ local }) {
  return (
    <section className="card wide" aria-labelledby="local-title">
      <h2 id="local-title">What your next plan will know about {local.city}</h2>
      <h3>Trending searches</h3>
      {local.trends.length > 0 ? (
        <ul className="post-chips">
          {local.trends.map((trend) => (
            <li key={trend}>{trend}</li>
          ))}
        </ul>
      ) : (
        <p className="muted">No trends right now. Plans still use the places and dates below.</p>
      )}
      <p className="muted hint">
        Source: {local.trendSource}. A plan uses at most two, and only if they fit your niche.
      </p>
      {local.dates.length > 0 && (
        <>
          <h3>Coming up</h3>
          <ul className="post-chips">
            {local.dates.map((date) => (
              <li key={date}>{date}</li>
            ))}
          </ul>
        </>
      )}
      <h3>Places to film</h3>
      <ul className="post-chips">
        {local.places.map((place) => (
          <li key={place}>{place}</li>
        ))}
      </ul>
      <p className="muted hint">Check opening hours and filming rules before you go.</p>
    </section>
  )
}

// Who the creator is. Plans stay on these topics, try something new each week, and are checked
// against recent posts so ideas don't repeat.
export function IdentityPage() {
  const { withAuth } = useAuth()
  const [form, setForm] = useState(EMPTY)
  const [loaded, setLoaded] = useState(false)
  const [loadError, setLoadError] = useState('')
  const [local, setLocal] = useState(null)
  const [savedRound, setSavedRound] = useState(0)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  const [saved, setSaved] = useState(false)

  useEffect(() => {
    let cancelled = false
    withAuth((token) => api.getIdentity(token))
      .then(({ identity }) => {
        if (cancelled) return
        setForm(toForm(identity))
        setLoaded(true)
      })
      .catch((err) => !cancelled && err.status !== 401 && setLoadError(err.message))
    return () => {
      cancelled = true
    }
  }, [withAuth])

  // The preview follows the saved city, not the one being picked.
  useEffect(() => {
    let cancelled = false
    withAuth((token) => api.getLocal(token))
      .then(({ local: found }) => !cancelled && setLocal(found))
      .catch(() => {}) // only a preview
    return () => {
      cancelled = true
    }
  }, [withAuth, savedRound])

  const edit = (field) => (event) => {
    setForm((current) => ({ ...current, [field]: event.target.value }))
    setSaved(false)
    setError('')
  }

  async function handleSubmit(event) {
    event.preventDefault()
    const pillars = uniqueItems(form.pillars.split('\n'))
    const neverPost = uniqueItems(form.neverPost.split('\n'))
    const problem = checkList(pillars, LIMITS.pillars) || checkList(neverPost, LIMITS.neverPost)
    if (problem) return setError(problem)

    setPending(true)
    setError('')
    try {
      const body = { about: form.about, audience: form.audience, pillars, neverPost, city: form.city }
      const { identity } = await withAuth((token) => api.saveIdentity(token, body))
      setForm(toForm(identity))
      setSaved(true)
      setSavedRound((n) => n + 1)
    } catch (err) {
      setError(err.message)
    } finally {
      setPending(false)
    }
  }

  return (
    <main className="page">
      <form className="card wide" onSubmit={handleSubmit} noValidate>
        <p className="brand">CreatorKit</p>
        <h1>Your identity</h1>
        <p className="muted">
          Weekly plans stay true to this, try something new each week, and avoid repeating your
          last 14 days of posts.
        </p>
        {loadError && (
          <p className="error" role="alert">
            {loadError}
          </p>
        )}
        {!loaded && !loadError && <p className="muted">Loading your identity…</p>}
        {loaded && (
          <>
            <label className="field">
              <span>Who you are</span>
              <textarea
                rows={2}
                maxLength={LIMITS.about}
                value={form.about}
                onChange={edit('about')}
                placeholder="A Kuchipudi dancer who teaches beginners in Kukatpally"
              />
            </label>
            <label className="field">
              <span>Who you make videos for</span>
              <input
                maxLength={LIMITS.audience}
                value={form.audience}
                onChange={edit('audience')}
                placeholder="Adults starting dance after work"
              />
            </label>
            <label className="field">
              <span>Your topics</span>
              <textarea
                rows={4}
                value={form.pillars}
                onChange={edit('pillars')}
                placeholder={'Beginner steps\nPractice tips\nStage stories'}
                aria-describedby="pillars-hint"
              />
            </label>
            <p className="muted hint" id="pillars-hint">
              One per line, up to {LIMITS.pillars.maxItems}. Each week is spread across them.
            </p>
            <label className="field">
              <span>Never post about</span>
              <textarea
                rows={3}
                value={form.neverPost}
                onChange={edit('neverPost')}
                placeholder={'Diets\nMy family'}
                aria-describedby="never-hint"
              />
            </label>
            <p className="muted hint" id="never-hint">
              One per line, up to {LIMITS.neverPost.maxItems}.
            </p>
            <label className="field">
              <span>Your city</span>
              <select value={form.city} onChange={edit('city')}>
                <option value="">No local ideas</option>
                <option value="hyderabad">Hyderabad</option>
              </select>
            </label>
            {error && (
              <p className="error" role="alert">
                {error}
              </p>
            )}
            {saved && (
              <p className="success" role="status">
                Saved. Your next weekly plan will use this.
              </p>
            )}
            <div className="actions">
              <button type="submit" className="primary" disabled={pending}>
                {pending ? 'Saving…' : 'Save identity'}
              </button>
              <Link className="button" to="/ideas">
                Plan my week
              </Link>
              <Link className="button" to="/home">
                Back to studio
              </Link>
            </div>
          </>
        )}
      </form>
      {local && <LocalPreview local={local} />}
    </main>
  )
}

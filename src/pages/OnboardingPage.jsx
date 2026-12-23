import { useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../auth/useAuth.js'
import { VoiceInput } from '../voice/VoiceInput.jsx'
import { MAX_PLATFORMS, MAX_PLATFORM_LENGTH, PRESET_PLATFORMS, platformLabel } from './platforms.js'

const MAX_TEXT = 100

export function OnboardingPage() {
  const { user, saveProfile } = useAuth()
  const navigate = useNavigate()

  const [niche, setNiche] = useState(user?.niche ?? '')
  const [goal, setGoal] = useState(user?.goal ?? '')
  const nicheRef = useRef(null)
  const goalRef = useRef(null)
  const [platforms, setPlatforms] = useState(user?.platforms ?? [])
  const [custom, setCustom] = useState('')
  const [error, setError] = useState('')
  const [pending, setPending] = useState(false)

  const customPlatforms = platforms.filter((p) => !PRESET_PLATFORMS.some((preset) => preset.value === p))
  const isFull = platforms.length >= MAX_PLATFORMS

  function toggle(value) {
    setError('')
    if (platforms.includes(value)) setPlatforms(platforms.filter((p) => p !== value))
    else if (!isFull) setPlatforms([...platforms, value])
    else setError(`You can pick up to ${MAX_PLATFORMS} platforms.`)
  }

  function addCustom() {
    const value = custom.trim().toLowerCase()
    if (!value) return
    if (value.length > MAX_PLATFORM_LENGTH) {
      return setError(`Platform names can be at most ${MAX_PLATFORM_LENGTH} characters.`)
    }
    if (!platforms.includes(value)) {
      if (isFull) return setError(`You can pick up to ${MAX_PLATFORMS} platforms.`)
      setPlatforms([...platforms, value])
    }
    setCustom('')
    setError('')
  }

  async function handleSubmit(event) {
    event.preventDefault()
    if (!niche.trim() || !goal.trim()) return setError('Add your niche and goal to continue.')

    setError('')
    setPending(true)
    try {
      await saveProfile({ niche: niche.trim(), goal: goal.trim(), platforms })
      navigate('/home', { replace: true })
    } catch (err) {
      setError(err.message)
      setPending(false)
    }
  }

  return (
    <main className="page">
      <form className="card wide" onSubmit={handleSubmit} noValidate>
        <p className="brand">CreatorKit</p>
        <h1>Tell us about your content</h1>
        <p className="muted">We use this to plan a week of posts that fit you.</p>

        <label className="field">
          <span>Niche</span>
          <input
            ref={nicheRef}
            value={niche}
            onChange={(e) => setNiche(e.target.value)}
            maxLength={MAX_TEXT}
            placeholder="e.g. Home workouts for busy parents"
            required
          />
        </label>
        <VoiceInput fieldRef={nicheRef} value={niche} onChange={setNiche} label="Niche" maxLength={MAX_TEXT} />

        <label className="field">
          <span>Goal</span>
          <input
            ref={goalRef}
            value={goal}
            onChange={(e) => setGoal(e.target.value)}
            maxLength={MAX_TEXT}
            placeholder="e.g. Grow to 10k followers by summer"
            required
          />
        </label>
        <VoiceInput fieldRef={goalRef} value={goal} onChange={setGoal} label="Goal" maxLength={MAX_TEXT} />

        <fieldset className="field">
          <legend>Platforms</legend>
          <div className="chips">
            {[...PRESET_PLATFORMS.map((p) => p.value), ...customPlatforms].map((value) => (
              <button
                key={value}
                type="button"
                className="chip"
                aria-pressed={platforms.includes(value)}
                onClick={() => toggle(value)}
              >
                {platformLabel(value)}
              </button>
            ))}
          </div>
          <div className="add-other">
            <input
              aria-label="Other platform"
              value={custom}
              onChange={(e) => setCustom(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault()
                  addCustom()
                }
              }}
              maxLength={MAX_PLATFORM_LENGTH}
              placeholder="Other platform"
            />
            <button type="button" onClick={addCustom} disabled={!custom.trim()}>
              Add
            </button>
          </div>
        </fieldset>

        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}

        <button type="submit" className="primary" disabled={pending}>
          {pending ? 'Saving…' : 'Save and continue'}
        </button>
      </form>
    </main>
  )
}

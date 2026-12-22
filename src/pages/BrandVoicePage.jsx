import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import * as api from '../api/client.js'
import { useAuth } from '../auth/useAuth.js'
import { VoiceInput } from '../voice/VoiceInput.jsx'
import { CONTENT_STYLES, DEFAULT_CONTENT_STYLE, VOICE_LIMITS, uniqueItems } from './voiceLimits.js'

const splitWords = (text) => text.split(/[,\n]/)

function checkVoice({ phrases, words }) {
  if (phrases.length > VOICE_LIMITS.phrases.maxItems) {
    return `Use at most ${VOICE_LIMITS.phrases.maxItems} sample phrases.`
  }
  if (phrases.some((p) => p.length > VOICE_LIMITS.phrases.maxLength)) {
    return `Each sample phrase can be at most ${VOICE_LIMITS.phrases.maxLength} characters.`
  }
  if (words.length > VOICE_LIMITS.words.maxItems) {
    return `Use at most ${VOICE_LIMITS.words.maxItems} words to avoid.`
  }
  return ''
}

// The voice every agent writes in: tone, phrases to echo, words never to use.
export function BrandVoicePage() {
  const { withAuth } = useAuth()
  const [loaded, setLoaded] = useState(false)
  const [loadError, setLoadError] = useState('')
  const [tone, setTone] = useState('')
  const [contentStyle, setContentStyle] = useState(DEFAULT_CONTENT_STYLE)
  const [phrasesText, setPhrasesText] = useState('')
  const phrasesRef = useRef(null)
  const [words, setWords] = useState([])
  const [newWords, setNewWords] = useState('')
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  const [saved, setSaved] = useState(false)

  function show(voice) {
    setTone(voice.tone)
    setContentStyle(voice.contentStyle ?? DEFAULT_CONTENT_STYLE)
    setPhrasesText(voice.samplePhrases.join('\n'))
    setWords(voice.wordsToAvoid)
  }

  useEffect(() => {
    let cancelled = false
    withAuth((token) => api.getVoice(token))
      .then(({ voice }) => {
        if (cancelled) return
        show(voice)
        setLoaded(true)
      })
      .catch((err) => {
        if (!cancelled && err.status !== 401) setLoadError(err.message)
      })
    return () => {
      cancelled = true
    }
  }, [withAuth])

  const edited = (setter) => (value) => {
    setter(value)
    setSaved(false)
    setError('')
  }

  function addWords() {
    const added = splitWords(newWords).map((w) => w.trim()).filter(Boolean)
    if (!added.length) return
    if (added.some((w) => w.length > VOICE_LIMITS.words.maxLength)) {
      return setError(`Each word to avoid can be at most ${VOICE_LIMITS.words.maxLength} characters.`)
    }
    edited(setWords)(uniqueItems([...words, ...added]))
    setNewWords('')
  }

  async function save(voice) {
    setPending(true)
    setError('')
    try {
      const { voice: stored } = await withAuth((token) => api.saveVoice(token, voice))
      show(stored)
      setSaved(true)
    } catch (err) {
      setError(err.message)
    } finally {
      setPending(false)
    }
  }

  function handleSubmit(event) {
    event.preventDefault()
    // Words still typed in the add box count too.
    const pendingWords = splitWords(newWords).map((w) => w.trim())
    if (pendingWords.some((w) => w.length > VOICE_LIMITS.words.maxLength)) {
      return setError(`Each word to avoid can be at most ${VOICE_LIMITS.words.maxLength} characters.`)
    }
    const voice = {
      tone: tone.trim(),
      phrases: uniqueItems(phrasesText.split('\n')),
      words: uniqueItems([...words, ...pendingWords]),
    }
    const problem = checkVoice(voice)
    if (problem) return setError(problem)
    setNewWords('')
    save({
      tone: voice.tone,
      contentStyle,
      samplePhrases: voice.phrases,
      wordsToAvoid: voice.words,
    })
  }

  return (
    <main className="page">
      <form className="card wide" onSubmit={handleSubmit} noValidate>
        <p className="brand">CreatorKit</p>
        <h1>Brand voice</h1>
        <p className="muted">
          Every agent writes in this voice: the ideas, hooks, scripts and captions.
        </p>

        {loadError && (
          <p className="error" role="alert">
            {loadError}
          </p>
        )}
        {!loaded && !loadError && <p className="muted">Loading your voice…</p>}

        {loaded && (
          <>
            <label className="field">
              <span>Tone</span>
              <input
                value={tone}
                onChange={(e) => edited(setTone)(e.target.value)}
                maxLength={VOICE_LIMITS.tone}
                placeholder="Warm, direct, a little funny"
              />
            </label>

            <fieldset className="field">
              <legend>Content style</legend>
              {CONTENT_STYLES.map(({ value, label, description }) => (
                <div className="style-option" key={value}>
                  <label className="checkbox">
                    <input
                      type="radio"
                      name="content-style"
                      value={value}
                      checked={contentStyle === value}
                      onChange={() => edited(setContentStyle)(value)}
                      aria-describedby={`content-style-${value}`}
                    />
                    <span>{label}</span>
                  </label>
                  <span className="muted hint" id={`content-style-${value}`}>
                    {description}
                  </span>
                </div>
              ))}
            </fieldset>

            <div className="field">
              <label className="field">
                <span>Sample phrases</span>
                <textarea
                  ref={phrasesRef}
                  value={phrasesText}
                  onChange={(e) => edited(setPhrasesText)(e.target.value)}
                  rows={5}
                  placeholder={'Real talk:\nHere’s the thing nobody tells you…'}
                />
              </label>
              <VoiceInput
                fieldRef={phrasesRef}
                value={phrasesText}
                onChange={edited(setPhrasesText)}
                label="Sample phrases"
              />
              <span className="muted hint">
                One per line, up to {VOICE_LIMITS.phrases.maxItems}. Things you often say.
              </span>
            </div>

            <fieldset className="field">
              <legend>Words to avoid</legend>
              {words.length > 0 && (
                <ul className="chips" aria-label="Words to avoid">
                  {words.map((word) => (
                    <li key={word}>
                      <span className="chip word-chip">
                        {word}
                        <button
                          type="button"
                          className="chip-remove"
                          aria-label={`Remove ${word}`}
                          onClick={() => edited(setWords)(words.filter((w) => w !== word))}
                        >
                          ×
                        </button>
                      </span>
                    </li>
                  ))}
                </ul>
              )}
              <div className="add-other">
                <input
                  aria-label="Add words to avoid"
                  value={newWords}
                  onChange={(e) => setNewWords(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault()
                      addWords()
                    }
                  }}
                  placeholder="hustle, grind"
                />
                <button type="button" onClick={addWords} disabled={!newWords.trim()}>
                  Add
                </button>
              </div>
              <span className="muted hint">
                Separate with commas, up to {VOICE_LIMITS.words.maxItems}. Posts that still use
                one are flagged.
              </span>
            </fieldset>

            {error && (
              <p className="error" role="alert">
                {error}
              </p>
            )}
            {saved && (
              <p className="success" role="status">
                Saved. New plans and repurposed posts will use this voice.
              </p>
            )}

            <div className="actions">
              <button type="submit" className="primary" disabled={pending}>
                {pending ? 'Saving…' : 'Save voice'}
              </button>
              <button type="button" onClick={() => save({})} disabled={pending}>
                Clear voice
              </button>
              <Link className="button" to="/home">
                Back to studio
              </Link>
            </div>
          </>
        )}
      </form>
    </main>
  )
}

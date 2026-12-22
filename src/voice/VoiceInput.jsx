import { useEffect, useRef, useState } from 'react'
import { insertTranscript } from './insert.js'
import { VOICE_LANGUAGES, setVoiceLanguage, useVoiceLanguage } from './languages.js'
import {
  LIMIT_REACHED_MESSAGE,
  START_FAILED_MESSAGE,
  getSpeechRecognition,
  speechErrorMessage,
} from './speech.js'
import './voice.css'

export const MAX_LISTENING_MS = 60_000

// Only one recogniser can listen at a time, so starting one stops whichever was running.
// Holds the ref of the control that is listening.
let activeRecognition = null

function MicrophoneIcon() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" focusable="false">
      <path
        fill="currentColor"
        d="M12 15a3 3 0 0 0 3-3V6a3 3 0 0 0-6 0v6a3 3 0 0 0 3 3Zm5-3a5 5 0 0 1-10 0H5a7 7 0 0 0 6 6.92V22h2v-3.08A7 7 0 0 0 19 12h-2Z"
      />
    </svg>
  )
}

// A microphone button that dictates into a text field. Place it beside the field, not inside
// its <label>. `fieldRef` points at the <input> or <textarea>, `value` and `onChange(newValue)`
// are the field's own, and `label` names the field for assistive technology. Spoken text is
// added at the cursor; what has been typed is never removed. Renders nothing in a browser
// without speech recognition.
export function VoiceInput({ fieldRef, value, onChange, label, maxLength }) {
  const Recognition = getSpeechRecognition()
  const language = useVoiceLanguage()
  const [listening, setListening] = useState(false)
  const [status, setStatus] = useState('')
  const [interim, setInterim] = useState('')
  const [error, setError] = useState('')

  const recognitionRef = useRef(null)
  const timerRef = useRef(null)
  const timedOutRef = useRef(false)
  const valueRef = useRef(value)
  const insertAtRef = useRef(0)
  const pendingCursorRef = useRef(null)

  useEffect(() => {
    valueRef.current = value
    const cursor = pendingCursorRef.current
    const field = fieldRef.current
    if (cursor !== null && field && field.value === value) {
      field.setSelectionRange?.(cursor, cursor)
      pendingCursorRef.current = null
    }
  }, [value, fieldRef])

  // Leaving the page ends the recording without reporting anything.
  useEffect(
    () => () => {
      clearTimeout(timerRef.current)
      const recognition = recognitionRef.current
      if (recognition) {
        recognition.onend = recognition.onerror = recognition.onresult = recognition.onstart = null
        recognition.abort?.()
      }
      if (activeRecognition === recognitionRef) activeRecognition = null
    },
    [],
  )

  function stopRecognition() {
    recognitionRef.current?.stop()
  }

  function addSpoken(text) {
    const field = fieldRef.current
    // While the person is typing in the field, their cursor decides; otherwise the one noted at the start.
    const at = field && document.activeElement === field ? field.selectionEnd : insertAtRef.current
    const result = insertTranscript(valueRef.current, at, text, maxLength)
    if (result.truncated) setError(LIMIT_REACHED_MESSAGE)
    if (result.value === valueRef.current) return
    valueRef.current = result.value
    insertAtRef.current = result.cursor
    pendingCursorRef.current = result.cursor
    onChange(result.value)
  }

  function handleResult(event) {
    let finalText = ''
    let interimText = ''
    for (let i = event.resultIndex; i < event.results.length; i += 1) {
      const result = event.results[i]
      if (result.isFinal) finalText += result[0].transcript
      else interimText += result[0].transcript
    }
    setInterim(interimText)
    if (finalText.trim()) addSpoken(finalText)
  }

  function start() {
    if (activeRecognition && activeRecognition !== recognitionRef) activeRecognition.current?.stop()
    const field = fieldRef.current
    insertAtRef.current = field?.selectionEnd ?? valueRef.current.length
    timedOutRef.current = false
    setError('')
    setInterim('')

    const recognition = new Recognition()
    recognition.lang = language
    recognition.continuous = true
    recognition.interimResults = true
    recognition.onresult = handleResult
    recognition.onerror = (event) => {
      const message = speechErrorMessage(event.error)
      if (message) setError(message)
    }
    recognition.onend = () => {
      clearTimeout(timerRef.current)
      recognitionRef.current = null
      if (activeRecognition === recognitionRef) activeRecognition = null
      setListening(false)
      setInterim('')
      setStatus(timedOutRef.current ? 'Stopped. Voice input stops automatically after 60 seconds.' : 'Stopped')
    }

    try {
      recognition.start()
    } catch {
      setError(START_FAILED_MESSAGE)
      return
    }
    recognitionRef.current = recognition
    activeRecognition = recognitionRef
    setListening(true)
    setStatus('Listening')
    timerRef.current = setTimeout(() => {
      timedOutRef.current = true
      stopRecognition()
    }, MAX_LISTENING_MS)
  }

  if (!Recognition) return null

  return (
    <div className="voice-input">
      <div className="voice-controls">
        <button
          type="button"
          className="voice-button"
          aria-pressed={listening}
          aria-label={`Voice input for ${label}`}
          onClick={listening ? stopRecognition : start}
        >
          <MicrophoneIcon />
          <span>Voice input</span>
        </button>
        <select
          className="voice-language"
          aria-label={`Voice input language for ${label}`}
          value={language}
          disabled={listening}
          onChange={(event) => setVoiceLanguage(event.target.value)}
        >
          {VOICE_LANGUAGES.map(({ code, label: name }) => (
            <option key={code} value={code}>
              {name}
            </option>
          ))}
        </select>
      </div>

      <p className="muted voice-status" role="status" aria-live="polite">
        {status}
      </p>
      {interim && (
        <p className="voice-interim" aria-hidden="true">
          Hearing: {interim}
        </p>
      )}
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
    </div>
  )
}

import { useContext } from 'react'
import { AuthContext } from '../auth/context.js'
import { VOICE_LANGUAGES, setVoiceLanguage, useVoiceLanguage } from './languages.js'
import { TRANSCRIPTION_STYLES, VOICE_MODES, modeStore, styleStore } from './modes.js'
import { canRecord } from './recorder.js'
import { getSpeechRecognition } from './speech.js'
import { useBrowserDictation } from './useBrowserDictation.js'
import { useFieldInsertion } from './useFieldInsertion.js'
import { useRecordedDictation } from './useRecordedDictation.js'
import './voice.css'

export { MAX_LISTENING_MS } from './useBrowserDictation.js'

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

function Choice({ label, name, value, options, disabled, onChange }) {
  return (
    <label className="voice-select">
      <span>{label}</span>
      <select
        className="voice-language"
        aria-label={`Voice input ${label.toLowerCase()} for ${name}`}
        value={value}
        disabled={disabled}
        onChange={(event) => onChange(event.target.value)}
      >
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </label>
  )
}

// A microphone button that dictates into a text field. Place it beside the field, not inside
// its <label>. `fieldRef` points at the <input> or <textarea>, `value` and `onChange(newValue)`
// are the field's own, and `label` names the field for assistive technology. Spoken text is
// added at the cursor; what has been typed is never removed.
//
// Two modes, offered when the browser supports them:
//   Quick (browser)  the browser's own recognition, in English, Hindi or Telugu.
//   Recorded         a recording of up to 60 seconds, transcribed by CreatorKit, written in Roman
//                   letters, the native script or English. Needs a signed-in user.
// Renders nothing if neither is available.
export function VoiceInput({ fieldRef, value, onChange, label, maxLength }) {
  const auth = useContext(AuthContext)
  const language = useVoiceLanguage()
  const mode = modeStore.useValue()
  const style = styleStore.useValue()

  const insertion = useFieldInsertion({ fieldRef, value, onChange, maxLength })
  const browser = useBrowserDictation({ insertion, language })
  const recorded = useRecordedDictation({ insertion, style, withAuth: auth?.withAuth })

  const available = []
  if (getSpeechRecognition()) available.push('browser')
  if (canRecord() && auth) available.push('roman')
  if (available.length === 0) return null

  const active = available.includes(mode) ? mode : available[0]
  const isBrowser = active === 'browser'
  const engine = isBrowser ? browser : recorded
  const busy = browser.listening || recorded.phase !== 'idle'
  const pressed = isBrowser ? browser.listening : recorded.phase === 'recording'
  const waiting = !isBrowser && (recorded.phase === 'starting' || recorded.phase === 'transcribing')

  return (
    <div className="voice-input">
      <div className="voice-controls">
        <button
          type="button"
          className="voice-button"
          aria-pressed={pressed}
          aria-label={`Voice input for ${label}`}
          disabled={waiting}
          onClick={pressed ? engine.stop : engine.start}
        >
          <MicrophoneIcon />
          <span>Voice input</span>
        </button>

        {available.length > 1 && (
          <Choice
            label="Mode"
            name={label}
            value={active}
            options={VOICE_MODES.filter((option) => available.includes(option.value))}
            disabled={busy}
            onChange={modeStore.set}
          />
        )}
        {isBrowser ? (
          <Choice
            label="Language"
            name={label}
            value={language}
            options={VOICE_LANGUAGES.map(({ code, label: name }) => ({ value: code, label: name }))}
            disabled={busy}
            onChange={setVoiceLanguage}
          />
        ) : (
          <Choice
            label="Style"
            name={label}
            value={style}
            options={TRANSCRIPTION_STYLES}
            disabled={busy}
            onChange={styleStore.set}
          />
        )}
      </div>

      <p className="muted voice-status" role="status" aria-live="polite">
        {engine.status}
      </p>
      {isBrowser && browser.interim && (
        <p className="voice-interim" aria-hidden="true">
          Hearing: {browser.interim}
        </p>
      )}
      {engine.error && (
        <p className="error" role="alert">
          {engine.error}
        </p>
      )}
    </div>
  )
}

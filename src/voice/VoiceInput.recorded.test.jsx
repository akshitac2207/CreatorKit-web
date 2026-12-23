import { useRef, useState } from 'react'
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { AuthProvider } from '../auth/AuthProvider.jsx'
import { STORAGE_KEY } from '../auth/storage.js'
import { FakeMediaRecorder } from '../test/fakeRecorder.js'
import { FakeRecognition } from '../test/fakeSpeech.js'
import { callsTo, fullUser, jsonResponse, mockRoutes } from '../test/utils.jsx'
import { modeStore, styleStore } from './modes.js'
import { resetVoicePreferences } from './preferences.js'
import { MAX_AUDIO_BYTES, MAX_RECORDING_MS } from './recorder.js'
import { timing } from './transcribe.js'
import { VoiceInput } from './VoiceInput.jsx'

function Harness({ initial = '', maxLength }) {
  const [value, setValue] = useState(initial)
  const ref = useRef(null)
  return (
    <>
      <label>
        <span>Notes</span>
        <input ref={ref} value={value} maxLength={maxLength} onChange={(e) => setValue(e.target.value)} />
      </label>
      <VoiceInput fieldRef={ref} value={value} onChange={setValue} label="Notes" maxLength={maxLength} />
    </>
  )
}

const original = { ...timing }
const job = (status, extra = {}) => ({ id: 'j1', type: 'transcribe', status, result: null, ...extra })
const mic = () => screen.getByRole('button', { name: 'Voice input for Notes' })
const field = () => screen.getByLabelText('Notes')
const alertText = async () => (await screen.findByRole('alert')).textContent

function signedIn(ui) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify({ token: 'tok', user: fullUser }))
  return render(<AuthProvider>{ui}</AuthProvider>)
}

// `polls` are the answers to GET /jobs/j1, in turn; the last repeats.
function server({ polls = [job('done', { result: { text: 'namaste doston' } })], post } = {}) {
  let n = 0
  return mockRoutes([
    ['POST', '/api/voice/transcribe', post ?? (() => jsonResponse(201, { job: job('queued') }))],
    ['GET', '/api/jobs/j1', () => jsonResponse(200, { job: polls[Math.min(n++, polls.length - 1)] })],
  ])
}

// Records for a moment and stops, as a person would.
async function record(recorder = () => FakeMediaRecorder.last) {
  fireEvent.click(mic())
  await screen.findByText('Listening')
  recorder().hear(2000)
  fireEvent.click(mic())
}

let hardware
beforeEach(() => {
  hardware = FakeMediaRecorder.install()
  FakeRecognition.install({ supported: false }) // the browser mode is absent unless a test wants it
  resetVoicePreferences()
  Object.assign(timing, { pollMs: 5, stalledAfterMs: 60, maxWaitMs: 400, maxPollFailures: 3 })
})
afterEach(() => {
  vi.useRealTimers()
  Object.assign(timing, original)
  FakeMediaRecorder.uninstall()
})

describe('Roman letters mode: which modes are offered', () => {
  test('where only recording is possible, the control is shown with its style choice and no mode choice', () => {
    server()
    signedIn(<Harness />)
    expect(mic()).toBeTruthy()
    expect(screen.queryByRole('combobox', { name: /mode/i })).toBeNull()
    expect(screen.queryByRole('combobox', { name: /language/i })).toBeNull()
    const style = screen.getByRole('combobox', { name: 'Voice input style for Notes' })
    expect([...style.options].map((o) => [o.value, o.textContent])).toEqual([
      ['roman', 'Roman letters (Hinglish, Tenglish)'],
      ['native', 'Native script'],
      ['english', 'English only'],
    ])
    expect(style.value).toBe('roman')
  })

  test('where both are possible, a mode choice appears: Quick (browser) or Recorded', () => {
    FakeRecognition.install()
    server()
    signedIn(<Harness />)

    const mode = screen.getByRole('combobox', { name: 'Voice input mode for Notes' })
    expect([...mode.options].map((o) => o.textContent)).toEqual([
      'Quick (browser)',
      'Recorded (Roman letters, Hindi, Telugu)',
    ])
    expect(mode.value).toBe('browser')
    expect(screen.getByRole('combobox', { name: 'Voice input language for Notes' })).toBeTruthy()
    expect(screen.queryByRole('combobox', { name: /style/i })).toBeNull()

    fireEvent.change(mode, { target: { value: 'roman' } })

    expect(screen.queryByRole('combobox', { name: /language/i })).toBeNull()
    expect(screen.getByRole('combobox', { name: 'Voice input style for Notes' })).toBeTruthy()
    expect(localStorage.getItem('creatorkit.voiceMode')).toBe('roman')
  })

  test('remembers the mode and the style for the next visit', () => {
    FakeRecognition.install()
    server()
    const { unmount } = signedIn(<Harness />)
    fireEvent.change(screen.getByRole('combobox', { name: /mode/i }), { target: { value: 'roman' } })
    fireEvent.change(screen.getByRole('combobox', { name: /style/i }), { target: { value: 'native' } })
    expect(localStorage.getItem('creatorkit.voiceStyle')).toBe('native')
    unmount()
    resetVoicePreferences()

    signedIn(<Harness />)
    expect(screen.getByRole('combobox', { name: /mode/i }).value).toBe('roman')
    expect(screen.getByRole('combobox', { name: /style/i }).value).toBe('native')
  })

  test('is not offered without a signed-in user, because the recording goes through the API', () => {
    render(<Harness />)
    expect(screen.queryByRole('button', { name: /Voice input/ })).toBeNull()
  })

  test('is not offered where the browser cannot record', () => {
    FakeMediaRecorder.install({ recorder: false })
    signedIn(<Harness />)
    expect(screen.queryByRole('button', { name: /Voice input/ })).toBeNull()
  })

  test('falls back to the one available mode when the remembered one is not', () => {
    modeStore.set('browser') // remembered, but this browser has no speech recognition
    signedIn(<Harness />)
    expect(screen.getByRole('combobox', { name: /style/i })).toBeTruthy()
  })
})

describe('Roman letters mode: dictating', () => {
  test('records, shows Listening, then Transcribing while it polls, then inserts the text', async () => {
    const fetch = server({ polls: [job('queued'), job('running'), job('done', { result: { text: ' namaste doston ' } })] })
    signedIn(<Harness />)

    fireEvent.click(mic())
    await screen.findByText('Listening')
    expect(mic().getAttribute('aria-pressed')).toBe('true')
    expect(hardware.getUserMedia).toHaveBeenCalledWith({ audio: true })
    expect(screen.getByRole('status').getAttribute('aria-live')).toBe('polite')

    FakeMediaRecorder.last.hear(2000)
    fireEvent.click(mic())
    expect(await screen.findByText('Transcribing')).toBeTruthy()
    expect(mic().getAttribute('aria-pressed')).toBe('false')
    expect(mic().disabled).toBe(true)
    expect(hardware.track.stop).toHaveBeenCalled() // the microphone is released as soon as recording ends

    await waitFor(() => expect(field().value).toBe('namaste doston'))
    expect(screen.getByRole('status').textContent).toBe('Stopped')
    expect(mic().disabled).toBe(false)

    const [url, options] = callsTo(fetch, 'POST', '/api/voice/transcribe')[0]
    expect(url).toBe('/api/voice/transcribe')
    expect(options.body.get('style')).toBe('roman')
    expect(options.body.get('audio').type).toBe('audio/webm')
    expect(options.body.get('audio').size).toBe(2000)
    expect(options.headers.Authorization).toBe('Bearer tok')
  })

  test.each(['native', 'english'])('sends the %s style when that is chosen', async (style) => {
    const fetch = server()
    styleStore.set(style)
    signedIn(<Harness />)
    await record()
    await waitFor(() => expect(field().value).toBe('namaste doston'))
    expect(callsTo(fetch, 'POST', '/api/voice/transcribe')[0][1].body.get('style')).toBe(style)
  })

  test('inserts at the cursor, keeping the text on either side', async () => {
    server({ polls: [job('done', { result: { text: 'my' } })] })
    signedIn(<Harness initial="Grow followers" />)
    field().setSelectionRange(4, 4)

    await record()

    await waitFor(() => expect(field().value).toBe('Grow my followers'))
    expect(field().selectionStart).toBe(7)
  })

  test('cannot change mode or style while recording or transcribing', async () => {
    FakeRecognition.install()
    modeStore.set('roman')
    server({ polls: [job('running')] })
    signedIn(<Harness />)

    fireEvent.click(mic())
    await screen.findByText('Listening')
    expect(screen.getByRole('combobox', { name: /mode/i }).disabled).toBe(true)
    expect(screen.getByRole('combobox', { name: /style/i }).disabled).toBe(true)
  })

  test('stops by itself after 60 seconds, still transcribes, and says why it stopped', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] })
    server({ polls: [job('done', { result: { text: 'sixty seconds' } })] })
    signedIn(<Harness />)

    fireEvent.click(mic())
    await act(async () => {})
    FakeMediaRecorder.last.hear(2000)
    expect(screen.getByRole('status').textContent).toBe('Listening')

    await act(async () => {
      await vi.advanceTimersByTimeAsync(MAX_RECORDING_MS)
    })
    expect(screen.getByRole('status').textContent).toBe('Transcribing')
    expect(FakeMediaRecorder.last.state).toBe('inactive')

    await act(async () => {
      await vi.advanceTimersByTimeAsync(timing.pollMs * 3)
    })
    expect(field().value).toBe('sixty seconds')
    expect(screen.getByRole('status').textContent).toBe('Stopped. Recording stops automatically after 60 seconds.')
  })

  test('leaving the page stops the recording, releases the microphone and sends nothing', async () => {
    const fetch = server()
    const { unmount } = signedIn(<Harness />)
    fireEvent.click(mic())
    await screen.findByText('Listening')
    const recorder = FakeMediaRecorder.last

    unmount()

    expect(recorder.state).toBe('inactive')
    expect(hardware.track.stop).toHaveBeenCalled()
    await new Promise((resolve) => setTimeout(resolve, 30))
    expect(callsTo(fetch, 'POST', '/api/voice/transcribe')).toHaveLength(0)
  })

  test('is operable from the keyboard: a native button with aria-pressed', async () => {
    server()
    signedIn(<Harness />)
    mic().focus()
    expect(document.activeElement).toBe(mic())
    expect(mic().tagName).toBe('BUTTON')
    expect(mic().getAttribute('aria-pressed')).toBe('false')
  })
})

describe('Roman letters mode: errors', () => {
  test('microphone permission denied', async () => {
    hardware = FakeMediaRecorder.install({ microphone: 'denied' })
    server()
    signedIn(<Harness initial="Keep this" />)
    fireEvent.click(mic())

    expect(await alertText()).toBe(
      'Microphone access was denied. Allow microphone access for this site in your browser settings, then try again.',
    )
    expect(field().value).toBe('Keep this')
    expect(mic().getAttribute('aria-pressed')).toBe('false')
    expect(mic().disabled).toBe(false)
  })

  test('no microphone', async () => {
    FakeMediaRecorder.install({ microphone: 'missing' })
    server()
    signedIn(<Harness />)
    fireEvent.click(mic())
    expect(await alertText()).toBe('No microphone was found. Connect a microphone and try again.')
  })

  test('a recording larger than 5 MB is refused before anything is sent', async () => {
    const fetch = server()
    signedIn(<Harness initial="Keep this" />)
    fireEvent.click(mic())
    await screen.findByText('Listening')

    FakeMediaRecorder.last.hear({ size: MAX_AUDIO_BYTES + 1 })

    expect(await alertText()).toBe('The recording is larger than 5 MB. Please record a shorter clip.')
    expect(callsTo(fetch, 'POST', '/api/voice/transcribe')).toHaveLength(0)
    expect(field().value).toBe('Keep this')
    expect(hardware.track.stop).toHaveBeenCalled()
  })

  test('a recording that is too long for the API, as the API reports it', async () => {
    server({ post: () => jsonResponse(413, { error: 'Audio can be at most 5 MB' }) })
    signedIn(<Harness initial="Keep this" />)
    await record()

    expect(await alertText()).toBe('Audio can be at most 5 MB')
    expect(field().value).toBe('Keep this')
    expect(screen.getByRole('status').textContent).toBe('Stopped')
  })

  test('the API limit on voice uploads is reported in its own words', async () => {
    server({ post: () => jsonResponse(429, { error: 'Too many voice uploads: you can send at most 20 an hour.' }) })
    signedIn(<Harness />)
    await record()
    expect(await alertText()).toBe('Too many voice uploads: you can send at most 20 an hour.')
  })

  test('a failed job', async () => {
    server({ polls: [job('running'), job('failed', { result: { error: 'internal detail' } })] })
    signedIn(<Harness initial="Keep this" />)
    await record()

    expect(await alertText()).toBe('The transcription failed. Please try again, or type the text instead.')
    expect(field().value).toBe('Keep this')
    expect(mic().disabled).toBe(false)
  })

  test('a stopped agents service: the job never leaves the queue', async () => {
    server({ polls: [job('queued')] })
    signedIn(<Harness initial="Keep this" />)
    await record()

    expect(await alertText()).toBe('The transcription service does not appear to be running. Please try again later.')
    expect(field().value).toBe('Keep this')
    expect(mic().disabled).toBe(false)
  })

  test.each([
    ['an empty transcript', ''],
    ['a transcript of only spaces and line breaks', '  \n  '],
  ])('%s: says so and inserts nothing', async (name, text) => {
    server({ polls: [job('done', { result: { text } })] })
    signedIn(<Harness initial="Grow followers" />)
    field().setSelectionRange(4, 4)
    const changed = vi.spyOn(HTMLInputElement.prototype, 'setSelectionRange')

    await record()

    expect(await alertText()).toBe('No speech was detected. Please try again, closer to the microphone.')
    expect(field().value).toBe('Grow followers')
    expect(screen.getByRole('status').textContent).toBe('Stopped')
    expect(mic().disabled).toBe(false)
    expect(changed).not.toHaveBeenCalled() // the cursor was not moved either
  })

  test('text typed before and during the recording survives an error, and a new attempt clears the message', async () => {
    server({ polls: [job('failed')] })
    signedIn(<Harness initial="Typed" />)
    await record()
    await screen.findByRole('alert')
    expect(field().value).toBe('Typed')

    fireEvent.click(mic())
    await waitFor(() => expect(screen.queryByRole('alert')).toBeNull())
  })

  test('the field limit cuts the transcript short, keeps what was typed, and says so', async () => {
    server({ polls: [job('done', { result: { text: 'wonderful world' } })] })
    signedIn(<Harness initial="Hello" maxLength={12} />)
    field().setSelectionRange(5, 5)
    await record()

    await waitFor(() => expect(field().value).toBe('Hello wonder'))
    expect(screen.getByRole('alert').textContent).toMatch(/character limit/)
  })
})

describe('Roman letters mode: sharing the microphone', () => {
  test('starting a second control stops the first, which still delivers its transcript', async () => {
    server({ polls: [job('done', { result: { text: 'first' } })] })
    signedIn(
      <>
        <Harness />
        <Harness />
      </>,
    )
    const [first, second] = screen.getAllByRole('button', { name: 'Voice input for Notes' })
    fireEvent.click(first)
    await waitFor(() => expect(first.getAttribute('aria-pressed')).toBe('true'))
    FakeMediaRecorder.last.hear(1000)

    fireEvent.click(second)

    await waitFor(() => expect(first.getAttribute('aria-pressed')).toBe('false'))
    await waitFor(() => expect(within(document.body).getAllByLabelText('Notes')[0].value).toBe('first'))
  })
})

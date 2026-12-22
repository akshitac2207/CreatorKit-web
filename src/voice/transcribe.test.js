import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { ApiError } from '../api/client.js'
import { callsTo, jsonResponse, mockRoutes } from '../test/utils.jsx'
import { TranscriptionCancelled, TranscriptionError, timing, transcribeRecording } from './transcribe.js'

const withAuth = (call) => call('tok')
const file = new File(['audio'], 'voice.webm', { type: 'audio/webm' })
const job = (status, extra = {}) => ({ id: 'j1', type: 'transcribe', status, result: null, ...extra })
const original = { ...timing }

// Answers each GET /jobs/j1 with the next of `statuses`, repeating the last.
function setup(statuses, { post } = {}) {
  let polls = 0
  return mockRoutes([
    ['POST', '/api/voice/transcribe', post ?? (() => jsonResponse(201, { job: job('queued') }))],
    [
      'GET',
      '/api/jobs/j1',
      () => {
        const next = statuses[Math.min(polls, statuses.length - 1)]
        polls += 1
        return typeof next === 'function' ? next() : jsonResponse(200, { job: next })
      },
    ],
  ])
}

const run = (options = {}) => transcribeRecording({ file, style: 'roman', withAuth, ...options })
// Runs the call while time moves on, so that the polling waits pass.
async function finish(promise) {
  const outcome = promise.then(
    (value) => ({ value }),
    (error) => ({ error }),
  )
  await vi.advanceTimersByTimeAsync(timing.maxWaitMs + 5000)
  return outcome
}

beforeEach(() => vi.useFakeTimers())
afterEach(() => {
  vi.useRealTimers()
  Object.assign(timing, original)
})

describe('transcribeRecording', () => {
  test('posts the recording as multipart with its style, polls, and returns the text', async () => {
    const fetch = setup([job('queued'), job('running'), job('done', { result: { text: ' namaste doston ' } })])
    const phases = []

    const { value } = await finish(run({ onPhase: (phase) => phases.push(phase) }))

    expect(value).toBe('namaste doston')
    const [url, options] = callsTo(fetch, 'POST', '/api/voice/transcribe')[0]
    expect(url).toBe('/api/voice/transcribe')
    expect(options.body).toBeInstanceOf(FormData)
    expect(options.body.get('style')).toBe('roman')
    expect(options.body.get('audio').name).toBe('voice.webm')
    expect(options.headers.Authorization).toBe('Bearer tok')
    expect(options.headers['Content-Type']).toBeUndefined() // the browser adds the multipart boundary
    expect(phases).toEqual(['queued', 'running'])
  })

  test.each(['native', 'english'])('sends the %s style', async (style) => {
    const fetch = setup([job('done', { result: { text: 'x' } })])
    await finish(run({ style }))
    expect(callsTo(fetch, 'POST', '/api/voice/transcribe')[0][1].body.get('style')).toBe(style)
  })

  test("passes on the API's own message when it refuses the recording", async () => {
    setup([], { post: () => jsonResponse(413, { error: 'Audio can be at most 5 MB' }) })
    const { error } = await finish(run())
    expect(error).toBeInstanceOf(ApiError)
    expect(error).toMatchObject({ status: 413, message: 'Audio can be at most 5 MB' })
  })

  test('reports a failed job with a clear message', async () => {
    setup([job('running'), job('failed', { result: { error: 'Gemini quota exceeded' } })])
    const { error } = await finish(run())
    expect(error).toBeInstanceOf(TranscriptionError)
    expect(error.code).toBe('failed')
    expect(error.message).toBe('The transcription failed. Please try again, or type the text instead.')
    expect(error.message).not.toMatch(/Gemini quota/)
  })

  test('reports a stopped agents service when the job stays queued', async () => {
    setup([job('queued')])
    const { error } = await finish(run())
    expect(error.code).toBe('stopped')
    expect(error.message).toBe('The transcription service does not appear to be running. Please try again later.')
  })

  test('reports a job that keeps running too long', async () => {
    setup([job('running')])
    const { error } = await finish(run())
    expect(error.code).toBe('slow')
  })

  test('reports a transcript with no text as no speech', async () => {
    setup([job('done', { result: { text: '   ' } })])
    const { error } = await finish(run())
    expect(error.code).toBe('empty')
    expect(error.message).toBe('No speech was detected. Please try again, closer to the microphone.')
  })

  test('tolerates a failed poll, but gives up after three in a row', async () => {
    const down = () => jsonResponse(500, { error: 'Unavailable' })
    setup([down, job('done', { result: { text: 'ok' } })])
    expect((await finish(run())).value).toBe('ok')

    setup([down])
    const { error } = await finish(run())
    expect(error.code).toBe('unreachable')
  })

  test('stops waiting when cancelled', async () => {
    const fetch = setup([job('running')])
    const controller = new AbortController()
    const outcome = run({ signal: controller.signal }).then(
      () => 'finished',
      (err) => err,
    )
    await vi.advanceTimersByTimeAsync(timing.pollMs * 2)
    controller.abort()

    expect(await outcome).toBeInstanceOf(TranscriptionCancelled)
    const pollsThen = callsTo(fetch, 'GET', '/api/jobs/j1').length
    await vi.advanceTimersByTimeAsync(timing.pollMs * 5)
    expect(callsTo(fetch, 'GET', '/api/jobs/j1')).toHaveLength(pollsThen)
  })
})

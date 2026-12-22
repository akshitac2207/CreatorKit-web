import * as api from '../api/client.js'

// Mutable so that tests can shorten the waits.
export const timing = {
  pollMs: 1500,
  stalledAfterMs: 20_000, // still "queued" after this long: the agents service is probably not running
  maxWaitMs: 120_000,
  maxPollFailures: 3,
}

export const TRANSCRIBE_STYLES = ['roman', 'native', 'english']

export const TRANSCRIBE_MESSAGES = {
  failed: 'The transcription failed. Please try again, or type the text instead.',
  stopped: 'The transcription service does not appear to be running. Please try again later.',
  slow: 'The transcription is taking longer than expected. Please try again.',
  unreachable: 'The progress of the transcription could not be checked. Check your connection and try again.',
  empty: 'No speech was detected in the recording. Check that your microphone is working, then try again.',
}

export class TranscriptionError extends Error {
  constructor(code) {
    super(TRANSCRIBE_MESSAGES[code])
    this.name = 'TranscriptionError'
    this.code = code
  }
}

export class TranscriptionCancelled extends Error {
  constructor() {
    super('The transcription was cancelled.')
    this.name = 'TranscriptionCancelled'
  }
}

function pause(ms, signal) {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) return reject(new TranscriptionCancelled())
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort)
      resolve()
    }, ms)
    function onAbort() {
      clearTimeout(timer)
      reject(new TranscriptionCancelled())
    }
    signal?.addEventListener('abort', onAbort, { once: true })
  })
}

// Sends a recording for transcription and waits for the job to finish. `withAuth` is the
// authenticated-call wrapper from useAuth. `onPhase('queued' | 'running')` reports progress.
// Resolves with the text. Rejects with the API's own error (an ApiError) if the recording is
// refused, with a TranscriptionError for a failed, stalled or unreachable job, and with
// TranscriptionCancelled if `signal` aborts.
export async function transcribeRecording({ file, style, withAuth, signal, onPhase }) {
  const { job: created } = await withAuth((token) => api.transcribeVoice(token, file, style))
  const startedAt = Date.now()
  let failures = 0

  for (;;) {
    await pause(timing.pollMs, signal)

    let job
    try {
      ;({ job } = await withAuth((token) => api.getJob(token, created.id)))
      failures = 0
    } catch (err) {
      if (err.status === 401) throw err
      failures += 1
      if (failures >= timing.maxPollFailures) throw new TranscriptionError('unreachable')
      continue
    }

    if (job.status === 'done') {
      const text = (job.result?.text ?? '').trim()
      if (!text) throw new TranscriptionError('empty')
      return text
    }
    if (job.status === 'failed') throw new TranscriptionError('failed')

    onPhase?.(job.status)
    const waited = Date.now() - startedAt
    if (job.status === 'queued' && waited >= timing.stalledAfterMs) throw new TranscriptionError('stopped')
    if (waited >= timing.maxWaitMs) throw new TranscriptionError('slow')
  }
}

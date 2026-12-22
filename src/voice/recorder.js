export const MAX_RECORDING_MS = 60_000
export const MAX_AUDIO_BYTES = 5 * 1024 * 1024
const CHUNK_MS = 1000
const BITS_PER_SECOND = 32_000 // speech needs no more; a minute then comes to about 250 KB

// What the recorder is asked for, and the type the API is told (it accepts the bare types only).
const FORMATS = [
  { recorderType: 'audio/webm;codecs=opus', type: 'audio/webm', extension: 'webm' },
  { recorderType: 'audio/webm', type: 'audio/webm', extension: 'webm' },
  { recorderType: 'audio/mp4', type: 'audio/mp4', extension: 'mp4' },
  { recorderType: 'audio/ogg;codecs=opus', type: 'audio/ogg', extension: 'ogg' },
]

export const RECORDING_MESSAGES = {
  denied:
    'Microphone access was denied. Allow microphone access for this site in your browser settings, then try again.',
  'no-microphone': 'No microphone was found. Connect a microphone and try again.',
  unsupported: 'This browser cannot record audio in a format that can be transcribed.',
  failed: 'The recording could not be made. Please try again.',
  'too-large': 'The recording is larger than 5 MB. Please record a shorter clip.',
  empty: 'Nothing was recorded. Check that your microphone is working, then try again.',
}

export class RecordingError extends Error {
  constructor(code) {
    super(RECORDING_MESSAGES[code])
    this.name = 'RecordingError'
    this.code = code
  }
}

export function canRecord() {
  return typeof MediaRecorder !== 'undefined' && Boolean(navigator.mediaDevices?.getUserMedia)
}

function toRecordingError(err) {
  if (err?.name === 'NotAllowedError' || err?.name === 'SecurityError') return new RecordingError('denied')
  if (err?.name === 'NotFoundError' || err?.name === 'OverconstrainedError') return new RecordingError('no-microphone')
  return new RecordingError('failed')
}

function pickFormat() {
  const supports = (type) => MediaRecorder.isTypeSupported?.(type) ?? false
  return FORMATS.find((format) => supports(format.recorderType)) ?? null
}

// Starts recording the microphone. Resolves once recording has begun, with:
//   stop()    ends the recording and lets `result` resolve with the clip
//   cancel()  ends it and discards the clip (`result` resolves with null)
//   result    a promise of { file, stoppedAtLimit } or null; rejects with a RecordingError
// Recording ends by itself after `maxMs` (stoppedAtLimit is then true), and is refused if the
// clip passes `maxBytes`. The microphone is always released when it ends.
export async function startRecording({ maxMs = MAX_RECORDING_MS, maxBytes = MAX_AUDIO_BYTES } = {}) {
  let stream
  try {
    stream = await navigator.mediaDevices.getUserMedia({ audio: true })
  } catch (err) {
    throw toRecordingError(err)
  }
  const release = () => stream.getTracks().forEach((track) => track.stop())

  const format = pickFormat()
  if (!format) {
    release()
    throw new RecordingError('unsupported')
  }

  let recorder
  try {
    recorder = new MediaRecorder(stream, { mimeType: format.recorderType, audioBitsPerSecond: BITS_PER_SECOND })
  } catch {
    release()
    throw new RecordingError('failed')
  }

  const chunks = []
  let size = 0
  let cancelled = false
  let stoppedAtLimit = false
  let failure = null
  let settle
  const result = new Promise((resolve, reject) => {
    settle = { resolve, reject }
  })

  const timer = setTimeout(() => {
    stoppedAtLimit = true
    end()
  }, maxMs)

  function end() {
    if (recorder.state !== 'inactive') recorder.stop()
  }

  recorder.ondataavailable = (event) => {
    if (!event.data?.size) return
    chunks.push(event.data)
    size += event.data.size
    if (size > maxBytes) {
      failure = new RecordingError('too-large')
      end()
    }
  }
  recorder.onerror = () => {
    failure ??= new RecordingError('failed')
    end()
  }
  recorder.onstop = () => {
    clearTimeout(timer)
    release()
    if (cancelled) return settle.resolve(null)
    if (failure) return settle.reject(failure)
    if (size === 0) return settle.reject(new RecordingError('empty'))
    const file = new File(chunks, `voice.${format.extension}`, { type: format.type })
    settle.resolve({ file, stoppedAtLimit })
  }

  try {
    recorder.start(CHUNK_MS)
  } catch {
    clearTimeout(timer)
    release()
    throw new RecordingError('failed')
  }

  return {
    result,
    stop: end,
    cancel() {
      cancelled = true
      end()
    },
  }
}

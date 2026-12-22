import { useCallback, useEffect, useRef, useState } from 'react'
import { MAX_RECORDING_MS, startRecording } from './recorder.js'
import { LIMIT_REACHED_MESSAGE } from './speech.js'
import { TranscriptionCancelled, transcribeRecording } from './transcribe.js'
import { beginSession, endSession } from './voiceSession.js'

const FALLBACK_MESSAGE = 'The recording could not be transcribed. Please try again.'
const LIMIT_STATUS = `Stopped. Recording stops automatically after ${MAX_RECORDING_MS / 1000} seconds.`

// Dictation by recording the microphone and having the API transcribe it ("Roman letters" mode).
// phase: idle | starting | recording | transcribing. The text is inserted when the transcription
// finishes, at the cursor noted when recording began (or where the person is typing).
export function useRecordedDictation({ insertion, style, withAuth }) {
  const [phase, setPhase] = useState('idle')
  const [status, setStatus] = useState('')
  const [error, setError] = useState('')

  const recordingRef = useRef(null)
  const controllerRef = useRef(null)
  const mountedRef = useRef(false)
  const [session] = useState(() => ({ stop: () => recordingRef.current?.stop() }))

  const stop = useCallback(() => recordingRef.current?.stop(), [])

  useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
      recordingRef.current?.cancel()
      controllerRef.current?.abort()
      endSession(session)
    }
  }, [session])

  const start = useCallback(async () => {
    if (phase !== 'idle' || !withAuth) return
    beginSession(session)
    insertion.markStart()
    setError('')
    setStatus('')
    setPhase('starting')

    try {
      const recording = await startRecording()
      if (!mountedRef.current) return recording.cancel()
      recordingRef.current = recording
      setPhase('recording')
      setStatus('Listening')

      const recorded = await recording.result
      recordingRef.current = null
      if (!recorded || !mountedRef.current) return

      setPhase('transcribing')
      setStatus('Transcribing')
      const controller = new AbortController()
      controllerRef.current = controller
      const text = await transcribeRecording({ file: recorded.file, style, withAuth, signal: controller.signal })
      if (!mountedRef.current) return
      if (insertion.add(text)) setError(LIMIT_REACHED_MESSAGE)
      setStatus(recorded.stoppedAtLimit ? LIMIT_STATUS : 'Stopped')
    } catch (err) {
      if (!mountedRef.current || err instanceof TranscriptionCancelled) return
      setError(err.message || FALLBACK_MESSAGE)
      setStatus('Stopped')
    } finally {
      recordingRef.current = null
      controllerRef.current = null
      endSession(session)
      if (mountedRef.current) setPhase('idle')
    }
  }, [insertion, phase, session, style, withAuth])

  return { phase, status, error, start, stop }
}

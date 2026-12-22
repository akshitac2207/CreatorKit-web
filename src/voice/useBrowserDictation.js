import { useCallback, useEffect, useRef, useState } from 'react'
import { LIMIT_REACHED_MESSAGE, START_FAILED_MESSAGE, getSpeechRecognition, speechErrorMessage } from './speech.js'
import { beginSession, endSession } from './voiceSession.js'

export const MAX_LISTENING_MS = 60_000

// Dictation with the browser's own speech recognition (SpeechRecognition). Interim text is
// shown while speaking and only final text is inserted.
export function useBrowserDictation({ insertion, language }) {
  const [listening, setListening] = useState(false)
  const [status, setStatus] = useState('')
  const [interim, setInterim] = useState('')
  const [error, setError] = useState('')

  const recognitionRef = useRef(null)
  const timerRef = useRef(null)
  const timedOutRef = useRef(false)
  const [session] = useState(() => ({ stop: () => recognitionRef.current?.stop() }))

  const stop = useCallback(() => recognitionRef.current?.stop(), [])

  // Leaving the page ends the recording without reporting anything.
  useEffect(
    () => () => {
      clearTimeout(timerRef.current)
      const recognition = recognitionRef.current
      if (recognition) {
        recognition.onend = recognition.onerror = recognition.onresult = recognition.onstart = null
        recognition.abort?.()
      }
      endSession(session)
    },
    [session],
  )

  const start = useCallback(() => {
    const Recognition = getSpeechRecognition()
    if (!Recognition) return
    beginSession(session)
    insertion.markStart()
    timedOutRef.current = false
    setError('')
    setInterim('')

    const recognition = new Recognition()
    recognition.lang = language
    recognition.continuous = true
    recognition.interimResults = true
    recognition.onresult = (event) => {
      let finalText = ''
      let interimText = ''
      for (let i = event.resultIndex; i < event.results.length; i += 1) {
        const result = event.results[i]
        if (result.isFinal) finalText += result[0].transcript
        else interimText += result[0].transcript
      }
      setInterim(interimText)
      if (finalText.trim() && insertion.add(finalText)) setError(LIMIT_REACHED_MESSAGE)
    }
    recognition.onerror = (event) => {
      const message = speechErrorMessage(event.error)
      if (message) setError(message)
    }
    recognition.onend = () => {
      clearTimeout(timerRef.current)
      recognitionRef.current = null
      endSession(session)
      setListening(false)
      setInterim('')
      setStatus(timedOutRef.current ? 'Stopped. Voice input stops automatically after 60 seconds.' : 'Stopped')
    }

    try {
      recognition.start()
    } catch {
      endSession(session)
      setError(START_FAILED_MESSAGE)
      return
    }
    recognitionRef.current = recognition
    setListening(true)
    setStatus('Listening')
    timerRef.current = setTimeout(() => {
      timedOutRef.current = true
      recognition.stop()
    }, MAX_LISTENING_MS)
  }, [insertion, language, session])

  return { listening, status, interim, error, start, stop }
}

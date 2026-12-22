import { useSyncExternalStore } from 'react'

export const VOICE_LANGUAGES = [
  { code: 'en-IN', label: 'English (en-IN)' },
  { code: 'hi-IN', label: 'Hindi (hi-IN)' },
  { code: 'te-IN', label: 'Telugu (te-IN)' },
]

export const LANGUAGE_KEY = 'creatorkit.voiceLanguage'
const DEFAULT_LANGUAGE = 'en-IN'

const isSupported = (code) => VOICE_LANGUAGES.some((language) => language.code === code)
const listeners = new Set()
// Used when storage is unavailable (private mode, blocked): the choice lasts until reload.
let chosen = null

export function getVoiceLanguage() {
  if (chosen) return chosen
  try {
    const stored = localStorage.getItem(LANGUAGE_KEY)
    if (isSupported(stored)) return stored
  } catch {
    // Storage unavailable: fall through to the default.
  }
  return DEFAULT_LANGUAGE
}

export function setVoiceLanguage(code) {
  if (!isSupported(code)) return
  chosen = code
  try {
    localStorage.setItem(LANGUAGE_KEY, code)
  } catch {
    // Not remembered beyond this visit.
  }
  listeners.forEach((listener) => listener())
}

function subscribe(listener) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

// The chosen language, shared by every voice control on the page.
export const useVoiceLanguage = () => useSyncExternalStore(subscribe, getVoiceLanguage)

// For tests: forget the in-memory choice.
export function resetVoiceLanguage() {
  chosen = null
}

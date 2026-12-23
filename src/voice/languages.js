import { createChoiceStore } from './preferences.js'

export const VOICE_LANGUAGES = [
  { code: 'en-IN', label: 'English (en-IN)' },
  { code: 'hi-IN', label: 'Hindi (hi-IN)' },
  { code: 'te-IN', label: 'Telugu (te-IN)' },
]

export const LANGUAGE_KEY = 'creatorkit.voiceLanguage'

// The language of browser speech recognition.
const store = createChoiceStore({
  key: LANGUAGE_KEY,
  values: VOICE_LANGUAGES.map((language) => language.code),
  fallback: 'en-IN',
})

export const getVoiceLanguage = store.get
export const setVoiceLanguage = store.set
export const useVoiceLanguage = store.useValue
export const resetVoiceLanguage = store.reset

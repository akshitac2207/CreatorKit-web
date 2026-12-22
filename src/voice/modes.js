import { createChoiceStore } from './preferences.js'

// How speech is turned into text.
//   browser: the browser's own speech recognition, with a language to choose.
//   roman:   a recording sent through CreatorKit for transcription, with a style to choose.
export const VOICE_MODES = [
  { value: 'browser', label: 'Browser speech' },
  { value: 'roman', label: 'Roman letters' },
]

// What the transcription writes (the `style` of POST /voice/transcribe).
export const TRANSCRIPTION_STYLES = [
  { value: 'roman', label: 'Roman letters' },
  { value: 'native', label: 'Native script' },
  { value: 'english', label: 'English' },
]

export const modeStore = createChoiceStore({
  key: 'creatorkit.voiceMode',
  values: VOICE_MODES.map((mode) => mode.value),
  fallback: 'browser',
})

export const styleStore = createChoiceStore({
  key: 'creatorkit.voiceStyle',
  values: TRANSCRIPTION_STYLES.map((style) => style.value),
  fallback: 'roman',
})

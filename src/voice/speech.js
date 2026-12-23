// The browser's speech recogniser, or null where there is none (for example Firefox).
// Looked up on each call so that support is judged at the time of use.
export function getSpeechRecognition() {
  if (typeof window === 'undefined') return null
  return window.SpeechRecognition ?? window.webkitSpeechRecognition ?? null
}

export const START_FAILED_MESSAGE = 'Voice input could not be started. Please try again.'
export const LIMIT_REACHED_MESSAGE =
  'This field has reached its character limit, so some of the spoken text was not added.'

// A clear message for each error code the Web Speech API reports. Returns '' for a
// deliberate stop ("aborted"), which is not a fault.
export function speechErrorMessage(code) {
  switch (code) {
    case 'not-allowed':
    case 'service-not-allowed':
      return 'Microphone access was denied. Allow microphone access for this site in your browser settings, then try again.'
    case 'no-speech':
      return 'No speech was detected. Check that your microphone is working, then try again.'
    case 'network':
      return 'A network error prevented the speech from being transcribed. Check your connection and try again.'
    case 'language-not-supported':
      return 'The selected language is not supported by this browser. Please choose another language.'
    case 'audio-capture':
      return 'No microphone was found. Connect a microphone and try again.'
    case 'aborted':
      return ''
    default:
      return `Voice input stopped because of an error (${code}). Please try again.`
  }
}

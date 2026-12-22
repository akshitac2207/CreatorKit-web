import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { LANGUAGE_KEY, VOICE_LANGUAGES, getVoiceLanguage, resetVoiceLanguage, setVoiceLanguage } from './languages.js'
import { speechErrorMessage } from './speech.js'

beforeEach(() => resetVoiceLanguage())
afterEach(() => vi.restoreAllMocks())

describe('voice language', () => {
  test('offers English, Hindi and Telugu (India)', () => {
    expect(VOICE_LANGUAGES.map((l) => l.code)).toEqual(['en-IN', 'hi-IN', 'te-IN'])
  })

  test('defaults to en-IN', () => {
    expect(getVoiceLanguage()).toBe('en-IN')
  })

  test('remembers the choice in localStorage', () => {
    setVoiceLanguage('te-IN')
    expect(localStorage.getItem(LANGUAGE_KEY)).toBe('te-IN')
    resetVoiceLanguage()
    expect(getVoiceLanguage()).toBe('te-IN')
  })

  test('ignores a stored value it does not offer, and a choice it does not offer', () => {
    localStorage.setItem(LANGUAGE_KEY, 'fr-FR')
    expect(getVoiceLanguage()).toBe('en-IN')
    setVoiceLanguage('fr-FR')
    expect(getVoiceLanguage()).toBe('en-IN')
  })

  test('still works for this visit when storage is unavailable', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked')
    })
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('blocked')
    })
    expect(getVoiceLanguage()).toBe('en-IN')
    expect(() => setVoiceLanguage('hi-IN')).not.toThrow()
    expect(getVoiceLanguage()).toBe('hi-IN')
  })
})

describe('speechErrorMessage', () => {
  test.each([
    ['not-allowed', /Microphone access was denied/],
    ['service-not-allowed', /Microphone access was denied/],
    ['no-speech', /No speech was detected/],
    ['network', /network error/],
    ['language-not-supported', /language is not supported/],
    ['audio-capture', /No microphone was found/],
    ['something-new', /\(something-new\)/],
  ])('%s', (code, pattern) => {
    expect(speechErrorMessage(code)).toMatch(pattern)
  })

  test('a deliberate stop is not an error', () => {
    expect(speechErrorMessage('aborted')).toBe('')
  })

  test('messages use no exclamation marks', () => {
    for (const code of ['not-allowed', 'no-speech', 'network', 'language-not-supported', 'audio-capture', 'x']) {
      expect(speechErrorMessage(code)).not.toContain('!')
    }
  })
})

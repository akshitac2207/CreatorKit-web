import { afterEach, describe, expect, test, vi } from 'vitest'
import { screen } from '@testing-library/react'
import { renderApp } from '../test/utils.jsx'

describe('PrivacyPage', () => {
  afterEach(() => vi.unstubAllEnvs())

  test('is public and describes what is stored and the AI processing', () => {
    renderApp('/privacy')
    expect(screen.getByRole('heading', { name: 'Privacy Notice' })).toBeTruthy()
    expect(screen.getByText(/Your account\./)).toBeTruthy()
    expect(screen.getByText(/Content you create\./)).toBeTruthy()
    expect(screen.getByText(/Files you upload\./)).toBeTruthy()
    expect(screen.getAllByText(/Google\s+Gemini/).length).toBeGreaterThanOrEqual(1)
  })

  test('names every AI service text can go to, and what connecting Instagram stores', () => {
    renderApp('/privacy')
    const text = document.body.textContent.replace(/\s+/g, ' ')
    for (const name of ['Groq', 'OpenRouter', 'Google Gemini']) expect(text).toContain(name)
    expect(text).toContain('an encrypted access token')
    expect(text).toContain('only when you press Post now')
  })

  test('explains both voice input modes: browser speech, and Roman letters through Gemini', () => {
    renderApp('/privacy')
    expect(screen.getByRole('heading', { name: 'Voice input' })).toBeTruthy()
    const text = document.body.textContent.replace(/\s+/g, ' ')

    // Browser speech: the audio goes to the browser provider, not to CreatorKit.
    expect(text).toContain('Depending on your browser, the audio may be sent to the browser provider')
    expect(text).toContain('in Chrome, that service is provided by Google')
    expect(text).toContain('CreatorKit does not receive or store this audio')

    // Roman letters: the recording does pass through CreatorKit.
    expect(text).toContain(
      'Your recording is sent through CreatorKit to the Google Gemini service for transcription, and it is deleted afterwards.',
    )
  })

  test('does not say that CreatorKit receives no audio at all, which is untrue of Roman letters mode', () => {
    renderApp('/privacy')
    expect(document.body.textContent).not.toMatch(/CreatorKit does not receive or store the audio/)
  })

  test('shows the contact address from VITE_CONTACT_EMAIL', () => {
    vi.stubEnv('VITE_CONTACT_EMAIL', 'privacy@example.org')
    renderApp('/privacy')
    const link = screen.getByRole('link', { name: 'privacy@example.org' })
    expect(link.getAttribute('href')).toBe('mailto:privacy@example.org')
  })

  test('states no retention period', () => {
    renderApp('/privacy')
    expect(document.body.textContent).not.toMatch(/retain|retention|days|months/i)
  })
})

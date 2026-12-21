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
    expect(screen.getByText(/Google\s+Gemini/)).toBeTruthy()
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

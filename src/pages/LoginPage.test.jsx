import { describe, expect, test } from 'vitest'
import { fireEvent, screen } from '@testing-library/react'
import { fullUser, jsonResponse, mockFetch, newUser, renderApp } from '../test/utils.jsx'

function fillAndSubmit() {
  fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'creator@example.com' } })
  fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'correct-horse' } })
  fireEvent.click(screen.getByRole('button', { name: 'Log in' }))
}

describe('LoginPage', () => {
  test('shows the API message on bad credentials', async () => {
    mockFetch(jsonResponse(401, { error: 'Invalid email or password' }))
    renderApp('/login')
    fillAndSubmit()

    expect((await screen.findByRole('alert')).textContent).toBe('Invalid email or password')
  })

  test('a user with a complete profile lands on home', async () => {
    mockFetch(jsonResponse(200, { token: 'tok', user: fullUser }))
    renderApp('/login')
    fillAndSubmit()

    expect(await screen.findByRole('heading', { name: "You're all set" })).toBeTruthy()
    expect(screen.getByText('Home fitness')).toBeTruthy()
  })

  test('a user without a niche or goal lands on onboarding', async () => {
    mockFetch(jsonResponse(200, { token: 'tok', user: newUser }))
    renderApp('/login')
    fillAndSubmit()

    expect(await screen.findByRole('heading', { name: 'Tell us about your content' })).toBeTruthy()
  })
})

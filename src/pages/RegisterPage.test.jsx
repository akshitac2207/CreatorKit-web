import { describe, expect, test } from 'vitest'
import { fireEvent, screen } from '@testing-library/react'
import { STORAGE_KEY } from '../auth/storage.js'
import { jsonResponse, mockFetch, newUser, renderApp, requestBody } from '../test/utils.jsx'

function fillAndSubmit(email, password) {
  fireEvent.change(screen.getByLabelText('Email'), { target: { value: email } })
  fireEvent.change(screen.getByLabelText('Password'), { target: { value: password } })
  fireEvent.click(screen.getByRole('button', { name: 'Create account' }))
}

describe('RegisterPage', () => {
  test('blocks a short password before calling the API', async () => {
    const fetch = mockFetch()
    renderApp('/register')
    fillAndSubmit('creator@example.com', 'short')

    expect(await screen.findByRole('alert')).toHaveProperty(
      'textContent',
      'Password must be at least 8 characters.',
    )
    expect(fetch).not.toHaveBeenCalled()
  })

  test('registers, stores the session and goes to onboarding', async () => {
    const fetch = mockFetch(jsonResponse(201, { token: 'tok', user: newUser }))
    renderApp('/register')
    fillAndSubmit('  creator@example.com ', 'correct-horse')

    expect(await screen.findByRole('heading', { name: 'Tell us about your content' })).toBeTruthy()
    expect(requestBody(fetch)).toEqual({ email: 'creator@example.com', password: 'correct-horse' })
    expect(JSON.parse(localStorage.getItem(STORAGE_KEY))).toEqual({ token: 'tok', user: newUser })
  })

  test('shows the API error when the email is taken', async () => {
    mockFetch(jsonResponse(409, { error: 'Email is already registered' }))
    renderApp('/register')
    fillAndSubmit('creator@example.com', 'correct-horse')

    expect((await screen.findByRole('alert')).textContent).toBe('Email is already registered')
    expect(screen.getByRole('button', { name: 'Create account' }).disabled).toBe(false)
    expect(localStorage.getItem(STORAGE_KEY)).toBeNull()
  })
})

import { describe, expect, test } from 'vitest'
import { fireEvent, screen } from '@testing-library/react'
import { STORAGE_KEY } from '../auth/storage.js'
import { jsonResponse, mockFetch, newUser, renderApp, requestBody } from '../test/utils.jsx'

function fillAndSubmit(email, password, { code = 'PILOT-2026', consent = true } = {}) {
  fireEvent.change(screen.getByLabelText('Email'), { target: { value: email } })
  fireEvent.change(screen.getByLabelText('Password'), { target: { value: password } })
  fireEvent.change(screen.getByLabelText('Invitation code'), { target: { value: code } })
  const box = screen.getByRole('checkbox', { name: /Privacy Notice/ })
  if (consent !== box.checked) fireEvent.click(box)
  fireEvent.click(screen.getByRole('button', { name: 'Create account' }))
}

async function expectBlocked(fetch, message) {
  expect((await screen.findByRole('alert')).textContent).toBe(message)
  expect(fetch).not.toHaveBeenCalled()
}

describe('RegisterPage', () => {
  test('blocks a short password before calling the API', async () => {
    const fetch = mockFetch()
    renderApp('/register')
    fillAndSubmit('creator@example.com', 'short')
    await expectBlocked(fetch, 'Password must be at least 8 characters.')
  })

  test('blocks an empty invitation code before calling the API', async () => {
    const fetch = mockFetch()
    renderApp('/register')
    fillAndSubmit('creator@example.com', 'correct-horse', { code: '   ' })
    await expectBlocked(fetch, 'Enter your invitation code.')
  })

  test('requires consent to the Privacy Notice before calling the API', async () => {
    const fetch = mockFetch()
    renderApp('/register')
    fillAndSubmit('creator@example.com', 'correct-horse', { consent: false })
    await expectBlocked(fetch, 'You must accept the Privacy Notice to create an account.')
  })

  test('links the consent checkbox to the Privacy Notice', () => {
    mockFetch()
    renderApp('/register')
    const link = screen.getByRole('link', { name: 'Privacy Notice' })
    expect(link.getAttribute('href')).toBe('/privacy')
  })

  test('registers with the invitation code, stores the session and goes to onboarding', async () => {
    const fetch = mockFetch(jsonResponse(201, { token: 'tok', user: newUser }))
    renderApp('/register')
    fillAndSubmit('  creator@example.com ', 'correct-horse', { code: ' PILOT-2026 ' })

    expect(await screen.findByRole('heading', { name: 'Tell us about your content' })).toBeTruthy()
    expect(requestBody(fetch)).toEqual({
      email: 'creator@example.com',
      password: 'correct-horse',
      inviteCode: 'PILOT-2026',
      consent: true,
    })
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

  test.each([
    [400, 'The invitation code is not valid.'],
    [403, 'This invitation code has already been used the maximum number of times.'],
  ])("shows the API's error for a bad or used-up code (%i)", async (status, error) => {
    mockFetch(jsonResponse(status, { error }))
    renderApp('/register')
    fillAndSubmit('creator@example.com', 'correct-horse', { code: 'WRONG' })

    expect((await screen.findByRole('alert')).textContent).toBe(error)
    expect(localStorage.getItem(STORAGE_KEY)).toBeNull()
  })
})

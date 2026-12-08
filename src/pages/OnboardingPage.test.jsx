import { describe, expect, test } from 'vitest'
import { fireEvent, screen } from '@testing-library/react'
import { STORAGE_KEY } from '../auth/storage.js'
import { fullUser, jsonResponse, mockFetch, newUser, renderApp, requestBody } from '../test/utils.jsx'

const chip = (name) => screen.getByRole('button', { name })

describe('OnboardingPage', () => {
  test('prefills from the saved profile', () => {
    renderApp('/onboarding', { auth: { token: 'tok', user: fullUser } })

    expect(screen.getByLabelText('Niche').value).toBe('Home fitness')
    expect(screen.getByLabelText('Goal').value).toBe('Grow to 10k followers')
    expect(chip('TikTok').getAttribute('aria-pressed')).toBe('true')
    expect(chip('YouTube').getAttribute('aria-pressed')).toBe('false')
  })

  test('requires niche and goal before calling the API', async () => {
    const fetch = mockFetch()
    renderApp('/onboarding', { auth: { token: 'tok', user: newUser } })
    fireEvent.change(screen.getByLabelText('Niche'), { target: { value: 'Cooking' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save and continue' }))

    expect((await screen.findByRole('alert')).textContent).toBe('Add your niche and goal to continue.')
    expect(fetch).not.toHaveBeenCalled()
  })

  test('sends niche, goal, toggled and custom platforms, then goes home', async () => {
    const saved = { ...newUser, niche: 'Cooking', goal: 'Post daily', platforms: ['instagram', 'youtube', 'threads'] }
    const fetch = mockFetch(jsonResponse(200, { user: saved }))
    renderApp('/onboarding', { auth: { token: 'tok', user: newUser } })

    fireEvent.change(screen.getByLabelText('Niche'), { target: { value: '  Cooking ' } })
    fireEvent.change(screen.getByLabelText('Goal'), { target: { value: 'Post daily' } })
    fireEvent.click(chip('Instagram'))
    fireEvent.click(chip('YouTube'))
    fireEvent.click(chip('TikTok'))
    fireEvent.click(chip('TikTok')) // toggled back off
    fireEvent.change(screen.getByLabelText('Other platform'), { target: { value: ' Threads ' } })
    fireEvent.click(screen.getByRole('button', { name: 'Add' }))
    expect(chip('threads').getAttribute('aria-pressed')).toBe('true')

    fireEvent.click(screen.getByRole('button', { name: 'Save and continue' }))

    expect(await screen.findByRole('heading', { name: "You're all set" })).toBeTruthy()
    const [url, options] = fetch.mock.calls[0]
    expect(url).toBe('/api/profile')
    expect(options.headers.Authorization).toBe('Bearer tok')
    expect(requestBody(fetch)).toEqual({
      niche: 'Cooking',
      goal: 'Post daily',
      platforms: ['instagram', 'youtube', 'threads'],
    })
    expect(JSON.parse(localStorage.getItem(STORAGE_KEY)).user).toEqual(saved)
  })

  test('an expired token signs the user out', async () => {
    mockFetch(jsonResponse(401, { error: 'Unauthorized' }))
    renderApp('/onboarding', { auth: { token: 'old', user: fullUser } })
    fireEvent.click(screen.getByRole('button', { name: 'Save and continue' }))

    expect(await screen.findByRole('heading', { name: 'Welcome back' })).toBeTruthy()
    expect(localStorage.getItem(STORAGE_KEY)).toBeNull()
  })
})

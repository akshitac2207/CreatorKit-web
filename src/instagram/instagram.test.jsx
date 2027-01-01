import { beforeEach, describe, expect, test, vi } from 'vitest'
import { fireEvent, screen, waitFor } from '@testing-library/react'
import { callsTo, fullUser, jsonResponse, mockRoutes, renderApp } from '../test/utils.jsx'
import { browser } from './InstagramPage.jsx'
import { timing } from './PostToInstagram.jsx'

const auth = { token: 'tok', user: fullUser }
const account = { username: 'dance.hyd', canPublish: true, canReadResults: true, expiresAt: '2027-03-01T00:00:00Z' }
const ready = { configured: true, videosReachable: true, account }

describe('InstagramPage', () => {
  test('sends the browser to Instagram to connect', async () => {
    browser.goTo = vi.fn()
    mockRoutes([
      ['GET', '/api/instagram', () => jsonResponse(200, { ...ready, account: null })],
      ['POST', '/api/instagram/connect', () => jsonResponse(200, { url: 'https://www.instagram.com/oauth/authorize?x' })],
    ])
    renderApp('/settings/instagram', { auth })
    fireEvent.click(await screen.findByRole('button', { name: 'Connect Instagram' }))
    await waitFor(() => expect(browser.goTo).toHaveBeenCalledWith('https://www.instagram.com/oauth/authorize?x'))
  })

  test('says so when the server is not set up', async () => {
    mockRoutes([['GET', '/api/instagram', () => jsonResponse(200, { configured: false, videosReachable: false, account: null })]])
    renderApp('/settings/instagram', { auth })
    expect(await screen.findByText(/isn't set up on this server yet/)).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Connect Instagram' })).toBeNull()
  })

  test('the return page sends the code once and lands on the connected account', async () => {
    const fetch = mockRoutes([
      ['GET', '/api/instagram', () => jsonResponse(200, ready)],
      ['POST', '/api/instagram/callback', () => jsonResponse(200, { account })],
    ])
    renderApp('/instagram/callback?code=abc&state=xyz', { auth })
    expect(await screen.findByText('@dance.hyd')).toBeTruthy()
    const calls = callsTo(fetch, 'POST', '/api/instagram/callback')
    expect(calls).toHaveLength(1)
    expect(JSON.parse(calls[0][1].body)).toEqual({ code: 'abc', state: 'xyz' })
  })

  test('cancelling on Instagram is explained', async () => {
    mockRoutes([['GET', '/api/instagram', () => jsonResponse(200, { ...ready, account: null })]])
    renderApp('/instagram/callback?error=access_denied', { auth })
    expect((await screen.findByRole('alert')).textContent).toMatch(/You cancelled/)
  })
})

describe('posting from a calendar entry', () => {
  const entry = {
    id: 'e1',
    scheduledAt: new Date().toISOString(),
    reminderAt: null,
    post: { id: 'p1', idea: 'Turn drill', hook: 'H', script: 'S', caption: 'Hello', hashtags: ['#dance'], status: 'scheduled' },
  }
  const video = { id: 'v1', status: 'ready', durationSeconds: 12, createdAt: '2027-01-01T10:00:00Z' }
  let attempts

  function setup(status = ready) {
    return mockRoutes([
      ['GET', '/api/calendar/due', () => jsonResponse(200, { entries: [] })],
      ['GET', '/api/calendar?', () => jsonResponse(200, { entries: [entry] })],
      ['GET', '/api/analytics', () => jsonResponse(200, { logs: [] })],
      ['GET', '/api/videos', () => jsonResponse(200, { videos: [video] })],
      ['GET', /\/api\/instagram$/, () => jsonResponse(200, status)],
      ['GET', '/api/instagram/posts', () => jsonResponse(200, { post: attempts.length > 1 ? attempts.shift() : attempts[0] })],
      ['POST', '/api/instagram/posts', () => {
        attempts = [
          { id: 'a1', status: 'processing' },
          { id: 'a1', status: 'published', permalink: 'https://www.instagram.com/reel/abc/' },
        ]
        return jsonResponse(201, { post: attempts[0] })
      }],
      ['POST', '/api/instagram/posts/a1/results', () => jsonResponse(200, { saved: true, results: {} })],
    ])
  }
  beforeEach(() => {
    attempts = [null]
    timing.pollMs = 10
  })
  const openEntry = async () => fireEvent.click(await screen.findByText('Turn drill'))

  test('reviews the caption, posts, waits, links the reel and brings results back', async () => {
    const fetch = setup()
    renderApp('/calendar', { auth })
    await openEntry()
    const caption = await screen.findByLabelText('Caption on Instagram')
    expect(caption.value).toBe('Hello\n\n#dance')
    fireEvent.change(caption, { target: { value: 'Edited' } })
    expect(callsTo(fetch, 'POST', '/api/instagram/posts')).toHaveLength(0)
    fireEvent.click(screen.getByRole('button', { name: 'Post now to @dance.hyd' }))

    const link = await screen.findByRole('link', { name: 'Open it on Instagram' })
    expect(link.getAttribute('href')).toBe('https://www.instagram.com/reel/abc/')
    expect(JSON.parse(callsTo(fetch, 'POST', '/api/instagram/posts')[0][1].body)).toEqual({
      postId: 'p1', videoId: 'v1', caption: 'Edited',
    })
    expect(screen.getByLabelText('Published').checked).toBe(true)
    fireEvent.click(screen.getByRole('button', { name: 'Get results from Instagram' }))
    expect(await screen.findByText('Results saved below.')).toBeTruthy()
  })

  test('shows nothing until an account is connected', async () => {
    setup({ ...ready, account: null })
    renderApp('/calendar', { auth })
    await openEntry()
    expect(await screen.findByRole('dialog')).toBeTruthy()
    expect(screen.queryByRole('region', { name: 'Instagram' })).toBeNull()
  })

  test('explains why posting is off without S3 storage', async () => {
    setup({ ...ready, videosReachable: false })
    renderApp('/calendar', { auth })
    await openEntry()
    expect(await screen.findByText(/it needs S3 storage/)).toBeTruthy()
    expect(screen.queryByRole('button', { name: /Post now/ })).toBeNull()
  })
})

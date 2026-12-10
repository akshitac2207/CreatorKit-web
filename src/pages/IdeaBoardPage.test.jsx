import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import { timing } from '../jobs/usePlanJob.js'
import { STORAGE_KEY } from '../auth/storage.js'
import { callsTo, fullUser, jsonResponse, mockRoutes, newUser, renderApp } from '../test/utils.jsx'
import { fromInputs } from '../calendar/dates.js'

const auth = { token: 'tok', user: fullUser }
const JOB_KEY = `creatorkit.planJob.${fullUser.id}`

const posts = Array.from({ length: 7 }, (_, i) => ({
  day: 7 - i, // out of order on purpose; the board sorts by day
  platform: i % 2 ? 'instagram' : 'tiktok',
  idea: `Idea for day ${7 - i}`,
  hook: `Hook ${7 - i}`,
  script: `Script ${7 - i}`,
  call_to_action: 'Follow for more',
  caption: `Caption ${7 - i}`,
  hashtags: ['#fitness', '#homeworkout'],
  postId: `p${7 - i}`,
}))

const job = (status, extra = {}) => ({
  id: 'job1',
  type: 'plan',
  status,
  input: {},
  result: null,
  createdAt: '2026-12-08T10:00:00.000Z',
  updatedAt: '2026-12-08T10:00:30.000Z',
  ...extra,
})

// Answers POST /api/jobs and GET /api/jobs/:id; GETs walk through `statuses` in order.
function mockJobsApi({ create = jsonResponse(201, { job: job('queued') }), statuses = [] } = {}) {
  const gets = [...statuses]
  const fetch = vi.fn(async (url, options = {}) => {
    if (url === '/api/jobs' && options.method === 'POST') return create
    if (url.startsWith('/api/jobs/')) {
      const next = gets.length > 1 ? gets.shift() : gets[0]
      return typeof next === 'function' ? next() : next
    }
    throw new Error(`Unexpected request ${options.method ?? 'GET'} ${url}`)
  })
  vi.stubGlobal('fetch', fetch)
  return fetch
}

const calls = (fetch, method) =>
  fetch.mock.calls.filter(([, options = {}]) => (options.method ?? 'GET') === method)

let saved
beforeEach(() => {
  saved = { ...timing }
  Object.assign(timing, { pollMs: 5, slowAfterMs: 60_000, maxPollFailures: 3 })
})
afterEach(() => Object.assign(timing, saved))

describe('IdeaBoardPage', () => {
  test('a user without a niche and goal is sent to onboarding', () => {
    renderApp('/ideas', { auth: { token: 'tok', user: newUser } })
    expect(screen.getByRole('heading', { name: 'Tell us about your content' })).toBeTruthy()
  })

  test('home links to the idea board', () => {
    renderApp('/home', { auth })
    fireEvent.click(screen.getByRole('link', { name: 'Plan my week' }))
    expect(screen.getByRole('heading', { name: 'Idea board' })).toBeTruthy()
  })

  test('generates a week: creates a plan job, polls it and shows the posts by day', async () => {
    const fetch = mockJobsApi({
      statuses: [
        jsonResponse(200, { job: job('queued') }),
        jsonResponse(200, { job: job('running') }),
        jsonResponse(200, { job: job('done', { result: { posts } }) }),
      ],
    })
    renderApp('/ideas', { auth })

    fireEvent.click(screen.getByRole('button', { name: 'Generate my week' }))
    expect(await screen.findByRole('status')).toBeTruthy()

    const board = await screen.findByRole('region', { name: "This week's posts" })
    const cards = within(board).getAllByRole('article')
    expect(cards).toHaveLength(7)
    expect(within(cards[0]).getByText('Day 1')).toBeTruthy()
    expect(within(cards[0]).getByRole('heading').textContent).toBe('Idea for day 1')
    expect(within(cards[0]).getByText('“Hook 1”')).toBeTruthy()
    expect(within(cards[0]).getByText('Caption 1')).toBeTruthy()

    const [[url, options]] = calls(fetch, 'POST')
    expect(url).toBe('/api/jobs')
    expect(JSON.parse(options.body)).toEqual({ type: 'plan' })
    expect(options.headers.Authorization).toBe('Bearer tok')
    expect(calls(fetch, 'GET').length).toBeGreaterThanOrEqual(3)
    expect(localStorage.getItem(JOB_KEY)).toBe('job1')
  })

  test('shows the latest plan again after a reload without creating a job', async () => {
    localStorage.setItem(JOB_KEY, 'job1')
    const fetch = mockJobsApi({ statuses: [jsonResponse(200, { job: job('done', { result: { posts } }) })] })
    renderApp('/ideas', { auth })

    expect(await screen.findAllByRole('article')).toHaveLength(7)
    expect(calls(fetch, 'POST')).toHaveLength(0)
    expect(fetch.mock.calls[0][0]).toBe('/api/jobs/job1')
  })

  test('forgets a remembered job that no longer exists', async () => {
    localStorage.setItem(JOB_KEY, 'gone')
    mockJobsApi({ statuses: [jsonResponse(404, { error: 'Job not found' })] })
    renderApp('/ideas', { auth })

    expect(await screen.findByRole('button', { name: 'Generate my week' })).toBeTruthy()
    expect(localStorage.getItem(JOB_KEY)).toBeNull()
  })

  test('a failed job shows the reason and can be retried', async () => {
    localStorage.setItem(JOB_KEY, 'job1')
    const fetch = mockJobsApi({
      create: jsonResponse(201, { job: job('queued', { id: 'job2' }) }),
      statuses: [jsonResponse(200, { job: job('failed', { result: { error: 'APIError: quota exceeded' } }) })],
    })
    renderApp('/ideas', { auth })

    const alert = await screen.findByRole('alert')
    expect(alert.textContent).toContain('APIError: quota exceeded')

    fireEvent.click(within(alert).getByRole('button', { name: 'Try again' }))
    await waitFor(() => expect(calls(fetch, 'POST')).toHaveLength(1))
    await waitFor(() => expect(localStorage.getItem(JOB_KEY)).toBe('job2'))
  })

  test('says so when a job stays queued for a long time', async () => {
    timing.slowAfterMs = 30
    localStorage.setItem(JOB_KEY, 'job1')
    mockJobsApi({ statuses: [jsonResponse(200, { job: job('queued') })] })
    renderApp('/ideas', { auth })

    expect(await screen.findByText(/Is it running\?/)).toBeTruthy()
  })

  test('stops polling after repeated network errors and lets the user check again', async () => {
    localStorage.setItem(JOB_KEY, 'job1')
    const down = () => Promise.reject(new TypeError('Failed to fetch'))
    const fetch = mockJobsApi({
      statuses: [down, down, down, jsonResponse(200, { job: job('done', { result: { posts } }) })],
    })
    renderApp('/ideas', { auth })

    const alert = await screen.findByRole('alert')
    expect(alert.textContent).toContain('Lost touch with the server')
    expect(calls(fetch, 'GET')).toHaveLength(3)

    fireEvent.click(within(alert).getByRole('button', { name: 'Check again' }))
    expect(await screen.findAllByRole('article')).toHaveLength(7)
  })

  test('an expired token while creating a job signs the user out', async () => {
    mockJobsApi({ create: jsonResponse(401, { error: 'Unauthorized' }) })
    renderApp('/ideas', { auth })

    fireEvent.click(screen.getByRole('button', { name: 'Generate my week' }))
    expect(await screen.findByRole('heading', { name: 'Welcome back' })).toBeTruthy()
    expect(localStorage.getItem(STORAGE_KEY)).toBeNull()
  })

  test('shows the API error when a job cannot be created', async () => {
    mockJobsApi({ create: jsonResponse(400, { error: 'Set a niche and goal in your profile first' }) })
    renderApp('/ideas', { auth })

    fireEvent.click(screen.getByRole('button', { name: 'Generate my week' }))
    expect((await screen.findByRole('alert')).textContent).toBe('Set a niche and goal in your profile first')
    expect(screen.getByRole('button', { name: 'Generate my week' })).toBeTruthy()
  })
})

describe('Add week to calendar', () => {
  const doneJob = () => jsonResponse(200, { job: job('done', { result: { posts } }) })

  async function openForm(extraRoutes = []) {
    localStorage.setItem(JOB_KEY, 'job1')
    const fetch = mockRoutes([
      ['GET', '/api/jobs/', doneJob],
      ['POST', '/api/calendar', () => jsonResponse(201, { entries: [] })],
      ...extraRoutes,
    ])
    renderApp('/ideas', { auth })
    fireEvent.click(await screen.findByRole('button', { name: 'Add week to calendar' }))
    fireEvent.change(screen.getByLabelText('Start date'), { target: { value: '2027-01-04' } })
    fireEvent.change(screen.getByLabelText('Posting time'), { target: { value: '08:30' } })
    fireEvent.change(screen.getByLabelText('Reminder'), { target: { value: '15' } })
    return fetch
  }

  test('schedules day N on start date + N-1 at the chosen time, with reminders', async () => {
    const fetch = await openForm()
    fireEvent.click(screen.getByRole('button', { name: 'Add 7 posts' }))

    const status = await screen.findByText(/Added 7 posts to your calendar/)
    expect(within(status).getByRole('link', { name: 'Open calendar' }).getAttribute('href')).toBe(
      '/calendar?week=2027-01-04',
    )

    const { entries } = JSON.parse(callsTo(fetch, 'POST', '/api/calendar')[0][1].body)
    expect(entries).toHaveLength(7)
    const day3 = entries.find((e) => e.postId === 'p3')
    expect(day3.scheduledAt).toBe(fromInputs('2027-01-06', '08:30').toISOString())
    expect(day3.reminderAt).toBe(fromInputs('2027-01-06', '08:15').toISOString())
  })

  test('says so when the week is already on the calendar', async () => {
    await openForm([
      ['POST', '/api/calendar', () => jsonResponse(409, { error: 'Some of these posts are already on your calendar' })],
    ])
    fireEvent.click(screen.getByRole('button', { name: 'Add 7 posts' }))

    const alert = await screen.findByRole('alert')
    expect(alert.textContent).toContain('already on your calendar')
    expect(within(alert).getByRole('link', { name: 'Open calendar' })).toBeTruthy()
  })

  test('no reminder sends no reminderAt', async () => {
    const fetch = await openForm()
    fireEvent.change(screen.getByLabelText('Reminder'), { target: { value: '0' } })
    fireEvent.click(screen.getByRole('button', { name: 'Add 7 posts' }))

    await screen.findByText(/Added 7 posts/)
    const { entries } = JSON.parse(callsTo(fetch, 'POST', '/api/calendar')[0][1].body)
    expect(entries.every((e) => !('reminderAt' in e))).toBe(true)
  })
})

describe('Per-agent progress', () => {
  const steps = () => within(screen.getByRole('list', { name: 'Agent progress' })).getAllByRole('listitem')
  const progress = (step, completed) => ({ progress: { step, completed } })

  test('walks through the three agents as the job reports progress', async () => {
    localStorage.setItem(JOB_KEY, 'job1')
    const responses = [
      job('queued'),
      job('running', progress('trend-scout', [])),
      job('running', progress('script-writer', ['trend-scout'])),
      job('running', progress('caption', ['trend-scout', 'script-writer'])),
    ]
    let current = 0
    vi.stubGlobal('fetch', vi.fn(async () => jsonResponse(200, { job: responses[current] })))
    renderApp('/ideas', { auth })

    await screen.findByText('Queued. Waiting for the agents to start…')
    expect(steps().map((li) => li.textContent)).toEqual([
      '1Trend-scout · Finding 7 post ideas (waiting)',
      '2Script-writer · Writing hooks and scripts (waiting)',
      '3Caption agent · Writing captions and hashtags (waiting)',
    ])

    current = 1
    await screen.findByText('Trend-scout is working…')
    expect(steps()[0].className).toContain('active')

    current = 2
    await screen.findByText('Script-writer is working…')
    expect(steps().map((li) => li.className.split(' ')[1])).toEqual(['done', 'active', 'pending'])
    expect(steps()[0].textContent).toContain('✓')

    current = 3
    await screen.findByText('Caption agent is working…')
    expect(steps().map((li) => li.className.split(' ')[1])).toEqual(['done', 'done', 'active'])
    expect(steps()[2].textContent).toContain('(working now)')
  })

  test('a running job without progress still shows the steps', async () => {
    localStorage.setItem(JOB_KEY, 'job1')
    vi.stubGlobal('fetch', vi.fn(async () => jsonResponse(200, { job: job('running') })))
    renderApp('/ideas', { auth })

    await screen.findByText('Writing your week…')
    expect(steps()).toHaveLength(3)
  })

  test('a failed job says which agent stopped', async () => {
    localStorage.setItem(JOB_KEY, 'job1')
    const failed = job('failed', {
      result: { error: 'RuntimeError: model overloaded' },
      ...progress('script-writer', ['trend-scout']),
    })
    vi.stubGlobal('fetch', vi.fn(async () => jsonResponse(200, { job: failed })))
    renderApp('/ideas', { auth })

    expect(await screen.findByText('Stopped during the Script-writer step.')).toBeTruthy()
    expect(screen.getByText('RuntimeError: model overloaded')).toBeTruthy()
  })
})

test('post cards flag avoided words the agents used', async () => {
  localStorage.setItem(JOB_KEY, 'job1')
  const flagged = posts.map((p) => (p.day === 2 ? { ...p, voice_warnings: ['hustle', 'grind'] } : p))
  vi.stubGlobal('fetch', vi.fn(async () => jsonResponse(200, { job: job('done', { result: { posts: flagged } }) })))
  renderApp('/ideas', { auth })

  const cards = within(await screen.findByRole('region', { name: "This week's posts" })).getAllByRole('article')
  expect(within(cards[1]).getByText('Uses avoided words: hustle, grind')).toBeTruthy()
  expect(within(cards[0]).queryByText(/Uses avoided words/)).toBeNull()
})

test('post cards show thumbnail text ideas under the caption', async () => {
  localStorage.setItem(JOB_KEY, 'job1')
  const withThumbs = posts.map((p) =>
    p.day === 1 ? { ...p, thumbnail_ideas: ['5 minutes. That is it.', 'Start here', 'Save this'] } : p,
  )
  vi.stubGlobal('fetch', vi.fn(async () => jsonResponse(200, { job: job('done', { result: { posts: withThumbs } }) })))
  renderApp('/ideas', { auth })

  const cards = within(await screen.findByRole('region', { name: "This week's posts" })).getAllByRole('article')
  const terms = [...cards[0].querySelectorAll('dt')].map((dt) => dt.textContent)
  expect(terms.indexOf('Thumbnail text')).toBe(terms.indexOf('Caption') + 1)
  const list = cards[0].querySelector('.thumbnail-ideas')
  expect(within(list).getAllByRole('listitem').map((li) => li.textContent)).toEqual([
    '5 minutes. That is it.',
    'Start here',
    'Save this',
  ])
  // Posts without ideas (e.g. older jobs) show no thumbnail section.
  expect(within(cards[1]).queryByText('Thumbnail text')).toBeNull()
})

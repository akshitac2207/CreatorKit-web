import { describe, expect, test } from 'vitest'
import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import { fromInputs } from '../calendar/dates.js'
import { callsTo, fullUser, jsonResponse, mockRoutes, renderApp } from '../test/utils.jsx'

const auth = { token: 'tok', user: fullUser }
const local = (date, time) => fromInputs(date, time)

function entry(id, date, time, overrides = {}) {
  const scheduledAt = local(date, time)
  return {
    id,
    scheduledAt: scheduledAt.toISOString(),
    reminderAt: new Date(scheduledAt.getTime() - 60 * 60_000).toISOString(),
    post: {
      id: `post-${id}`,
      jobId: 'job1',
      idea: `Idea ${id}`,
      hook: `Hook ${id}`,
      script: `Script ${id}`,
      caption: `Caption ${id}`,
      hashtags: ['#fitness', '#homeworkout'],
      status: 'scheduled',
      ...overrides.post,
    },
    ...overrides.entry,
  }
}

const week = [entry('a', '2027-01-04', '09:00'), entry('b', '2027-01-06', '18:15')]

function setup({ entries = week, due = [], extra = [] } = {}) {
  return mockRoutes([
    ['GET', '/api/calendar?', () => jsonResponse(200, { entries })],
    ['GET', '/api/calendar/due', () => jsonResponse(200, { entries: due })],
    ['PATCH', '/api/calendar/', (url, body) => jsonResponse(200, { entry: { ...entries[0], ...body } })],
    ['DELETE', '/api/calendar/', () => ({ ok: true, status: 204, json: async () => ({}) })],
    ['GET', '/api/analytics', () => jsonResponse(200, { logs: [] })],
    ...extra,
  ])
}


describe('CalendarPage', () => {
  test('loads the week from the URL and places entries on their days', async () => {
    const fetch = setup()
    renderApp('/calendar?week=2027-01-06', { auth })

    expect(await screen.findByText('Idea a')).toBeTruthy()
    const [url] = callsTo(fetch, 'GET', '/api/calendar?')[0]
    const params = new URL(url, 'http://x').searchParams
    expect(params.get('from')).toBe(local('2027-01-04').toISOString()) // snapped to Monday
    expect(params.get('to')).toBe(local('2027-01-11').toISOString())

    const days = screen.getAllByRole('heading', { level: 2 })
    expect(days).toHaveLength(7)
    expect(within(days[0].parentElement).getByText('Idea a')).toBeTruthy()
    expect(within(days[2].parentElement).getByText('Idea b')).toBeTruthy()
    expect(within(days[1].parentElement).getByText('Nothing planned')).toBeTruthy()
  })

  test('moves between weeks', async () => {
    const fetch = setup()
    renderApp('/calendar?week=2027-01-04', { auth })
    await screen.findByText('Idea a')

    fireEvent.click(screen.getByRole('button', { name: 'Next week ›' }))
    await waitFor(() => expect(callsTo(fetch, 'GET', '/api/calendar?')).toHaveLength(2))
    const [url] = callsTo(fetch, 'GET', '/api/calendar?')[1]
    expect(new URL(url, 'http://x').searchParams.get('from')).toBe(local('2027-01-11').toISOString())
  })

  test('an empty week points to the idea board', async () => {
    setup({ entries: [] })
    renderApp('/calendar?week=2027-01-04', { auth })

    expect(await screen.findByText(/Nothing scheduled this week/)).toBeTruthy()
    expect(screen.getByRole('link', { name: 'idea board' }).getAttribute('href')).toBe('/ideas')
  })

  test('edits an entry: move, change reminder, edit text, mark published', async () => {
    const fetch = setup()
    renderApp('/calendar?week=2027-01-04', { auth })
    fireEvent.click(await screen.findByText('Idea a'))

    const dialog = screen.getByRole('dialog', { name: 'Idea a' })
    expect(within(dialog).getByLabelText('Date').value).toBe('2027-01-04')
    expect(within(dialog).getByLabelText('Time').value).toBe('09:00')
    expect(within(dialog).getByLabelText('Reminder').value).toBe('60')
    expect(within(dialog).getByLabelText('Hashtags').value).toBe('#fitness #homeworkout')

    fireEvent.change(within(dialog).getByLabelText('Date'), { target: { value: '2027-01-05' } })
    fireEvent.change(within(dialog).getByLabelText('Time'), { target: { value: '07:45' } })
    fireEvent.change(within(dialog).getByLabelText('Reminder'), { target: { value: '0' } })
    fireEvent.change(within(dialog).getByLabelText('Caption'), { target: { value: 'New caption' } })
    fireEvent.change(within(dialog).getByLabelText('Hashtags'), { target: { value: '#gym, stretch' } })
    fireEvent.click(within(dialog).getByLabelText('Published'))
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save changes' }))

    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    const [[url, options]] = callsTo(fetch, 'PATCH', '/api/calendar/')
    expect(url).toBe('/api/calendar/a')
    expect(JSON.parse(options.body)).toEqual({
      scheduledAt: local('2027-01-05', '07:45').toISOString(),
      reminderAt: null,
      post: {
        hook: 'Hook a',
        script: 'Script a',
        caption: 'New caption',
        hashtags: ['#gym', 'stretch'],
        status: 'published',
      },
    })
    expect(callsTo(fetch, 'GET', '/api/calendar?')).toHaveLength(2) // reloaded
  })

  test('shows API errors inside the editor', async () => {
    setup({
      extra: [['PATCH', '/api/calendar/', () => jsonResponse(400, { error: 'hook must be at most 300 characters' })]],
    })
    renderApp('/calendar?week=2027-01-04', { auth })
    fireEvent.click(await screen.findByText('Idea a'))
    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }))

    expect((await screen.findByRole('alert')).textContent).toBe('hook must be at most 300 characters')
    expect(screen.getByRole('dialog')).toBeTruthy()
  })

  test('removing an entry asks for confirmation, then deletes it', async () => {
    const fetch = setup()
    renderApp('/calendar?week=2027-01-04', { auth })
    fireEvent.click(await screen.findByText('Idea b'))

    fireEvent.click(screen.getByRole('button', { name: 'Remove from calendar' }))
    expect(callsTo(fetch, 'DELETE', '/api/calendar/')).toHaveLength(0)
    fireEvent.click(screen.getByRole('button', { name: 'Confirm remove' }))

    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(callsTo(fetch, 'DELETE', '/api/calendar/')[0][0]).toBe('/api/calendar/b')
  })

  test('Escape closes the editor without saving', async () => {
    const fetch = setup()
    renderApp('/calendar?week=2027-01-04', { auth })
    fireEvent.click(await screen.findByText('Idea a'))

    fireEvent.keyDown(document, { key: 'Escape' })
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(callsTo(fetch, 'PATCH', '/api/calendar/')).toHaveLength(0)
  })

  test('published posts show a badge instead of a reminder', async () => {
    setup({ entries: [entry('a', '2027-01-04', '09:00', { post: { status: 'published' } })] })
    renderApp('/calendar?week=2027-01-04', { auth })

    const card = (await screen.findByText('Idea a')).closest('button')
    expect(within(card).getByText('Published')).toBeTruthy()
    expect(within(card).queryByText(/Reminder/)).toBeNull()
  })
})

describe('Due reminders', () => {
  const due = [entry('d', '2027-01-04', '09:00')]

  test('lists due reminders and dismisses one', async () => {
    const fetch = setup({ due })
    renderApp('/calendar?week=2027-01-04', { auth })

    const banner = await screen.findByRole('region', { name: 'Due soon' })
    expect(within(banner).getByText('Idea d')).toBeTruthy()

    fireEvent.click(within(banner).getByRole('button', { name: 'Dismiss' }))
    await waitFor(() => expect(screen.queryByRole('region', { name: 'Due soon' })).toBeNull())
    const [[url, options]] = callsTo(fetch, 'PATCH', '/api/calendar/')
    expect(url).toBe('/api/calendar/d')
    expect(JSON.parse(options.body)).toEqual({ reminderAt: null })
  })

  test('marks a due post published', async () => {
    const fetch = setup({ due })
    renderApp('/calendar?week=2027-01-04', { auth })

    const banner = await screen.findByRole('region', { name: 'Due soon' })
    fireEvent.click(within(banner).getByRole('button', { name: 'Mark published' }))

    await waitFor(() => expect(callsTo(fetch, 'PATCH', '/api/calendar/')).toHaveLength(1))
    expect(JSON.parse(callsTo(fetch, 'PATCH', '/api/calendar/')[0][1].body)).toEqual({
      post: { status: 'published' },
    })
  })

  test('opens a due entry in the editor', async () => {
    setup({ due })
    renderApp('/calendar?week=2027-01-04', { auth })

    const banner = await screen.findByRole('region', { name: 'Due soon' })
    fireEvent.click(within(banner).getByRole('button', { name: 'Open entry' }))
    expect(screen.getByRole('dialog', { name: 'Idea d' })).toBeTruthy()
  })

  test('home shows due reminders with a link to their week', async () => {
    setup({ due })
    renderApp('/home', { auth })

    const banner = await screen.findByRole('region', { name: 'Due soon' })
    expect(within(banner).getByRole('link', { name: 'Open entry' }).getAttribute('href')).toBe(
      '/calendar?week=2027-01-04',
    )
  })

  test('nothing is shown when no reminders are due', async () => {
    const fetch = setup()
    renderApp('/home', { auth })
    await waitFor(() => expect(callsTo(fetch, 'GET', '/api/calendar/due')).toHaveLength(1))
    expect(screen.queryByRole('region', { name: 'Due soon' })).toBeNull()
  })
})

describe('Logging results on an entry', () => {
  const posted = entry('p', '2027-01-04', '09:00', { post: { status: 'published' } })
  const log = (id, views, extra = {}) => ({
    id,
    postId: 'post-p',
    views,
    likes: 40,
    comments: 5,
    notes: null,
    loggedAt: local('2027-01-05', '10:00').toISOString(),
    post: { id: 'post-p', idea: 'Idea p', hook: 'Hook p', status: 'published' },
    ...extra,
  })
  const results = () => within(screen.getByRole('dialog')).getByRole('region', { name: 'Results' })
  const fill = (values) => {
    for (const [label, value] of Object.entries(values)) {
      fireEvent.change(within(results()).getByLabelText(label), { target: { value } })
    }
  }

  test('mark as posted, then log results', async () => {
    const fetch = setup({
      extra: [['POST', '/api/analytics', (url, body) => jsonResponse(201, { log: log('l1', body.views, body) })]],
    })
    renderApp('/calendar?week=2027-01-04', { auth })
    fireEvent.click(await screen.findByText('Idea a'))

    expect(within(results()).queryByLabelText('Views')).toBeNull()
    fireEvent.click(within(results()).getByRole('button', { name: 'Mark as posted' }))

    await within(results()).findByLabelText('Views')
    const [[url, patch]] = callsTo(fetch, 'PATCH', '/api/calendar/')
    expect(url).toBe('/api/calendar/a')
    expect(JSON.parse(patch.body)).toEqual({ post: { status: 'published' } })
    // The edit form now agrees, so Save won't switch it back.
    expect(within(screen.getByRole('dialog')).getByLabelText('Published').checked).toBe(true)

    fill({ Views: '1200', Likes: '85', Comments: '0', Notes: '  Big share ' })
    fireEvent.click(within(results()).getByRole('button', { name: 'Log results' }))

    expect(await within(results()).findByText('Results logged.')).toBeTruthy()
    const [[, post]] = callsTo(fetch, 'POST', '/api/analytics')
    expect(JSON.parse(post.body)).toEqual({ postId: 'post-a', views: 1200, likes: 85, comments: 0, notes: 'Big share' })
    expect(within(results()).getByText('1,200 views · 85 likes · 0 comments')).toBeTruthy()
    expect(within(results()).getByLabelText('Views').value).toBe('')
  })

  for (const [name, values, message] of [
    ['an empty count', { Views: '', Likes: '1', Comments: '1' }, 'Views must be a whole number of 0 or more.'],
    ['a negative count', { Views: '10', Likes: '-1', Comments: '1' }, 'Likes must be a whole number of 0 or more.'],
    ['a decimal', { Views: '10', Likes: '1', Comments: '1.5' }, 'Comments must be a whole number of 0 or more.'],
  ]) {
    test(`blocks ${name} before any request`, async () => {
      const fetch = setup({ entries: [posted] })
      renderApp('/calendar?week=2027-01-04', { auth })
      fireEvent.click(await screen.findByText('Idea p'))
      await within(results()).findByLabelText('Views')

      fill(values)
      fireEvent.click(within(results()).getByRole('button', { name: 'Log results' }))

      expect(within(results()).getByRole('alert').textContent).toBe(message)
      expect(callsTo(fetch, 'POST', '/api/analytics')).toHaveLength(0)
    })
  }

  test('lists past logs for the post and corrects one with PUT', async () => {
    const fetch = setup({
      entries: [posted],
      extra: [
        ['GET', '/api/analytics', () => jsonResponse(200, { logs: [log('l2', 900, { notes: 'Day 2' }), log('l1', 300)] })],
        ['PUT', '/api/analytics/', (url, body) => jsonResponse(200, { log: log('l2', body.views, body) })],
      ],
    })
    renderApp('/calendar?week=2027-01-04', { auth })
    fireEvent.click(await screen.findByText('Idea p'))

    const history = await within(results()).findByRole('list', { name: 'Logged results' })
    expect(within(history).getAllByRole('listitem')).toHaveLength(2)
    expect(callsTo(fetch, 'GET', '/api/analytics')[0][0]).toBe('/api/analytics?postId=post-p')

    fireEvent.click(within(history).getAllByRole('button', { name: 'Correct log' })[0])
    expect(within(results()).getByLabelText('Views').value).toBe('900')
    expect(within(results()).getByLabelText('Notes').value).toBe('Day 2')
    fill({ Views: '950', Notes: '' })
    fireEvent.click(within(results()).getByRole('button', { name: 'Save correction' }))

    expect(await within(results()).findByText('Log corrected.')).toBeTruthy()
    const [[url, put]] = callsTo(fetch, 'PUT', '/api/analytics/')
    expect(url).toBe('/api/analytics/l2')
    expect(JSON.parse(put.body)).toEqual({ views: 950, likes: 40, comments: 5, notes: '' })
    expect(within(results()).getByText('950 views · 40 likes · 5 comments')).toBeTruthy()
  })

  test('shows an API error', async () => {
    setup({
      entries: [posted],
      extra: [['POST', '/api/analytics', () => jsonResponse(404, { error: 'Post not found' })]],
    })
    renderApp('/calendar?week=2027-01-04', { auth })
    fireEvent.click(await screen.findByText('Idea p'))
    await within(results()).findByLabelText('Views')

    fill({ Views: '1', Likes: '1', Comments: '1' })
    fireEvent.click(within(results()).getByRole('button', { name: 'Log results' }))

    expect((await within(results()).findByRole('alert')).textContent).toBe('Post not found')
  })
})

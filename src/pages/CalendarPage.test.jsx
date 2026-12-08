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
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save' }))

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
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))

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
    fireEvent.click(within(banner).getByRole('button', { name: 'Open' }))
    expect(screen.getByRole('dialog', { name: 'Idea d' })).toBeTruthy()
  })

  test('home shows due reminders with a link to their week', async () => {
    setup({ due })
    renderApp('/home', { auth })

    const banner = await screen.findByRole('region', { name: 'Due soon' })
    expect(within(banner).getByRole('link', { name: 'Open' }).getAttribute('href')).toBe(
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

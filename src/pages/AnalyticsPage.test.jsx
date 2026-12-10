import { describe, expect, test } from 'vitest'
import { fireEvent, screen, within } from '@testing-library/react'
import { callsTo, fullUser, jsonResponse, mockRoutes, renderApp } from '../test/utils.jsx'

const auth = { token: 'tok', user: fullUser }
const log = (id, idea, views, likes, comments, extra = {}) => ({
  id,
  postId: `post-${id}`,
  views,
  likes,
  comments,
  notes: null,
  loggedAt: '2027-01-05T10:00:00.000Z',
  post: { id: `post-${id}`, idea, hook: 'Hook', status: 'published' },
  ...extra,
})

function setup(logs) {
  return mockRoutes([
    ['GET', '/api/analytics', () => jsonResponse(200, { logs })],
    ['GET', '/api/calendar/due', () => jsonResponse(200, { entries: [] })],
  ])
}

describe('AnalyticsPage', () => {
  test('home links to it', async () => {
    setup([])
    renderApp('/home', { auth })
    fireEvent.click(screen.getByRole('link', { name: 'Analytics' }))
    expect(await screen.findByRole('heading', { name: 'Analytics' })).toBeTruthy()
  })

  test('shows each post with its latest numbers and engagement', async () => {
    const fetch = setup([
      log('a', 'Warm-up myths', 12500, 900, 100, { notes: 'Shared by a big account' }),
      log('b', 'Five-minute routine', 0, 0, 0),
    ])
    renderApp('/analytics', { auth })

    const rows = within(await screen.findByRole('table')).getAllByRole('row').slice(1)
    const cells = (row) => within(row).getAllByRole('cell').map((c) => c.textContent)

    expect(within(rows[0]).getByRole('rowheader').textContent).toContain('Warm-up myths')
    expect(within(rows[0]).getByText('Shared by a big account')).toBeTruthy()
    expect(cells(rows[0]).slice(0, 4)).toEqual(['12,500', '900', '100', '8%'])
    expect(cells(rows[1]).slice(0, 4)).toEqual(['0', '0', '0', '–'])
    expect(callsTo(fetch, 'GET', '/api/analytics')[0][0]).toBe('/api/analytics?latest=true')
  })

  test('an empty log points to the calendar', async () => {
    setup([])
    renderApp('/analytics', { auth })

    expect(await screen.findByRole('heading', { name: 'No results logged yet' })).toBeTruthy()
    expect(screen.getByRole('link', { name: 'calendar' }).getAttribute('href')).toBe('/calendar')
  })

  test('shows a load error', async () => {
    mockRoutes([['GET', '/api/analytics', () => jsonResponse(500, { error: 'Database is down' })]])
    renderApp('/analytics', { auth })
    expect((await screen.findByRole('alert')).textContent).toBe('Database is down')
  })
})

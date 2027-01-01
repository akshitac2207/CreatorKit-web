import { beforeEach, describe, expect, test } from 'vitest'
import { fireEvent, screen } from '@testing-library/react'
import { timing } from '../jobs/useAgentJob.js'
import { callsTo, fullUser, jsonResponse, mockRoutes, renderApp } from '../test/utils.jsx'

const auth = { token: 'tok', user: fullUser }
const drop = { status: 'drop', recentMedian: 250, earlierMedian: 1000, changePercent: -75 }
const log = {
  id: 'l', postId: 'p', views: 1, likes: 0, comments: 0, notes: null, loggedAt: '2027-01-01T10:00:00Z', post: null,
}
const done = {
  id: 'j1',
  type: 'recover',
  status: 'done',
  input: { drop: { recentMedian: 250, earlierMedian: 1000, changePercent: -75 } },
  result: {
    summary: 'Views fell after the format changed.',
    differences: [{ point: 'Shorter hooks', evidence: '250 views', posts: [] }],
    steps: [1, 2, 3].map((n) => ({ title: `Step ${n}`, detail: 'Do it' })),
  },
}

function setup(reach, bestTime = null) {
  return mockRoutes([
    ['GET', '/api/analytics', () => jsonResponse(200, { logs: [log] })],
    ['GET', '/api/insights', () => jsonResponse(200, { reach, bestTime })],
    ['POST', '/api/jobs', () => jsonResponse(201, { job: { ...done, status: 'queued', result: null } })],
    ['GET', '/api/jobs/j1', () => jsonResponse(200, { job: done })],
  ])
}

describe('ReachPanel', () => {
  beforeEach(() => {
    timing.pollMs = 5
  })

  test('explains a drop on request', async () => {
    const fetch = setup(drop)
    renderApp('/analytics', { auth })
    expect(await screen.findByText(/median of 250 views, against 1,000 before \(-75%\)/)).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Help me recover' }))
    expect(await screen.findByText('Views fell after the format changed.')).toBeTruthy()
    expect(screen.getByText('Step 3')).toBeTruthy()
    expect(JSON.parse(callsTo(fetch, 'POST', '/api/jobs')[0][1].body)).toEqual({ type: 'recover' })
  })

  test('hides advice about an older drop', async () => {
    localStorage.setItem('creatorkit.recoverJob.u1', 'j1')
    setup({ ...drop, recentMedian: 400, changePercent: -60 })
    renderApp('/analytics', { auth })
    expect(await screen.findByRole('button', { name: 'Help me recover' })).toBeTruthy()
    expect(screen.queryByText('Views fell after the format changed.')).toBeNull()
  })

  test('offers no recovery when reach is steady, and shows the best time in India', async () => {
    setup(
      { status: 'steady', recentMedian: 900, earlierMedian: 1000, changePercent: -10 },
      { name: 'evening', label: '4 pm to 8 pm', posts: 3, medianViews: 1200 },
    )
    renderApp('/analytics', { auth })
    expect(await screen.findByText('4 pm to 8 pm IST')).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Help me recover' })).toBeNull()
  })

  test('says how many more results it needs', async () => {
    setup({ status: 'needs_data', counted: 2, needed: 6 })
    renderApp('/analytics', { auth })
    expect(await screen.findByText(/2 of 6 posts measured/)).toBeTruthy()
  })
})

import { afterEach, beforeEach, describe, expect, test } from 'vitest'
import { fireEvent, screen, within } from '@testing-library/react'
import { timing } from '../jobs/useAgentJob.js'
import { callsTo, fullUser, jsonResponse, mockRoutes, renderApp } from '../test/utils.jsx'

const auth = { token: 'tok', user: fullUser }
const JOB_KEY = `creatorkit.reviewJob.${fullUser.id}`
const window = { from: '2027-01-03T12:00:00.000Z', to: '2027-01-10T12:00:00.000Z' }

const reviewResult = {
  needsLogs: false,
  window,
  review: {
    summary: 'You logged 3 results across 2 posts this week: 1,350 views.',
    what_worked: ['"Warm-up myths" did best, with 7.8% engagement.'],
    what_to_change: ['"Five-minute starter" reached only 150 views.'],
    suggestions: [
      {
        title: 'Reuse the hook from "Warm-up myths"',
        detail: 'Open two posts the same way.',
        evidence: '7.8% engagement on 1,200 views',
        post_ids: ['p1'],
        posts: [{ postId: 'p1', idea: 'Warm-up myths' }],
      },
      {
        title: 'Rework "Five-minute starter"',
        detail: 'Sharper first line.',
        evidence: '150 views, 4 likes, 0 comments',
        post_ids: ['p2'],
        posts: [{ postId: 'p2', idea: 'Five-minute starter' }],
      },
      {
        title: 'Log results for the rest',
        detail: 'So the next review can compare.',
        evidence: '1 post(s) with 0 results logged',
        post_ids: ['p3'],
        posts: [{ postId: 'p3', idea: 'Desk stretches' }],
      },
    ],
  },
  posts: [
    { postId: 'p1', idea: 'Warm-up myths', logs: 2, latest: { views: 1200, likes: 85, comments: 9 }, engagement: 7.8 },
    { postId: 'p2', idea: 'Five-minute starter', logs: 1, latest: { views: 150, likes: 4, comments: 0 }, engagement: 2.7 },
    { postId: 'p3', idea: 'Desk stretches', logs: 0, latest: null, engagement: null },
  ],
}

const job = (status, extra = {}) => ({
  id: 'rv1',
  type: 'review',
  status,
  input: { window, posts: [] },
  result: null,
  progress: null,
  createdAt: '2027-01-10T12:00:00.000Z',
  updatedAt: '2027-01-10T12:00:30.000Z',
  ...extra,
})

// GETs walk through `statuses`, then repeat the last one.
function setup(statuses) {
  const queue = [...statuses]
  return mockRoutes([
    ['POST', '/api/jobs', () => jsonResponse(201, { job: job('queued') })],
    ['GET', '/api/jobs/', () => jsonResponse(200, { job: queue.length > 1 ? queue.shift() : queue[0] })],
    ['GET', '/api/calendar/due', () => jsonResponse(200, { entries: [] })],
  ])
}

let saved
beforeEach(() => {
  saved = { ...timing }
  Object.assign(timing, { pollMs: 5 })
})
afterEach(() => Object.assign(timing, saved))

describe('ReviewPage', () => {
  test('home links to it', () => {
    setup([job('done')])
    renderApp('/home', { auth })
    fireEvent.click(screen.getByRole('link', { name: 'Weekly review' }))
    expect(screen.getByRole('heading', { name: 'Weekly review' })).toBeTruthy()
  })

  test('Review my week starts a review job, shows the Reviewer working, then the review', async () => {
    const fetch = setup([
      job('queued'),
      job('running', { progress: { step: 'reviewer', completed: [] } }),
      job('done', { result: reviewResult, progress: { step: null, completed: ['reviewer'] } }),
    ])
    renderApp('/review', { auth })

    fireEvent.click(screen.getByRole('button', { name: 'Review my week' }))

    expect(await screen.findByText(reviewResult.review.summary)).toBeTruthy()
    const [[, options]] = callsTo(fetch, 'POST', '/api/jobs')
    expect(JSON.parse(options.body)).toEqual({ type: 'review' })
    expect(localStorage.getItem(JOB_KEY)).toBe('rv1')

    expect(within(screen.getByRole('region', { name: 'What worked' })).getByText(/did best/)).toBeTruthy()
    expect(within(screen.getByRole('region', { name: 'What to change' })).getByText(/only 150 views/)).toBeTruthy()

    const cards = within(screen.getByRole('region', { name: 'Suggestions for next week' }))
      .getAllByRole('listitem')
      .filter((li) => li.classList.contains('suggestion'))
    expect(cards).toHaveLength(3)
    expect(within(cards[0]).getByRole('heading').textContent).toBe('Reuse the hook from "Warm-up myths"')
    expect(within(cards[0]).getByText('7.8% engagement on 1,200 views')).toBeTruthy()
    expect(within(within(cards[1]).getByRole('list', { name: 'Posts' })).getByText('Five-minute starter')).toBeTruthy()

    const rows = within(screen.getByRole('table', { name: "This week's posts" })).getAllByRole('row').slice(1)
    expect(within(rows[0]).getAllByRole('cell').map((c) => c.textContent)).toEqual(['1,200', '85', '9', '7.8%'])
    expect(within(rows[2]).getByText('No results logged')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Review my week' }).disabled).toBe(false)
  })

  test('shows the same progress panel while the Reviewer works', async () => {
    setup([job('running', { progress: { step: 'reviewer', completed: [] } })])
    renderApp('/review', { auth })

    fireEvent.click(screen.getByRole('button', { name: 'Review my week' }))

    expect(await screen.findByText('Reviewer is working…')).toBeTruthy()
    const steps = screen.getByRole('list', { name: 'Agent progress' })
    expect(within(steps).getByText('Reviewer')).toBeTruthy()
    expect(within(steps).getByText(/Reading your logged results/)).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Review my week' }).disabled).toBe(true)
  })

  test('shows the latest review again after a reload', async () => {
    localStorage.setItem(JOB_KEY, 'rv1')
    setup([job('done', { result: reviewResult })])
    renderApp('/review', { auth })
    expect(await screen.findByText(reviewResult.review.summary)).toBeTruthy()
  })

  test('asks for logged results instead of showing advice', async () => {
    localStorage.setItem(JOB_KEY, 'rv1')
    setup([
      job('done', {
        result: { needsLogs: true, message: 'Log some results first: open a posted entry.', window },
      }),
    ])
    renderApp('/review', { auth })

    expect(await screen.findByText('Nothing to review yet')).toBeTruthy()
    expect(screen.getByText('Log some results first: open a posted entry.')).toBeTruthy()
    expect(screen.getByRole('link', { name: 'calendar' }).getAttribute('href')).toBe('/calendar')
    expect(screen.queryByRole('region', { name: 'Suggestions for next week' })).toBeNull()
  })

  test('shows why a review failed', async () => {
    localStorage.setItem(JOB_KEY, 'rv1')
    setup([
      job('failed', {
        result: { error: "The Reviewer didn't tie its suggestions to your posts and numbers. Try again." },
        progress: { step: 'reviewer', completed: [] },
      }),
    ])
    renderApp('/review', { auth })

    const alert = await screen.findByRole('alert')
    expect(within(alert).getByText("We couldn't review your week.")).toBeTruthy()
    expect(within(alert).getByText('Stopped during the Reviewer step.')).toBeTruthy()
    expect(within(alert).getByText(/didn't tie its suggestions/)).toBeTruthy()
  })
})

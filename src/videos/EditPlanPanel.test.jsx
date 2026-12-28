import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import { timing } from '../jobs/useAgentJob.js'
import { formatRange, formatTime, planAsText } from './editPlan.js'
import { callsTo, fullUser, jsonResponse, mockRoutes, renderApp } from '../test/utils.jsx'

const auth = { token: 'tok', user: fullUser }
const JOB_KEY = `creatorkit.edit.v1Job.${fullUser.id}`

const video = {
  id: 'v1',
  contentType: 'video/mp4',
  sizeBytes: 5_000_000,
  durationSeconds: 14,
  status: 'ready',
  createdAt: '2026-12-22T12:00:00.000Z',
  expiresAt: '2026-12-29T12:00:00.000Z',
  thumbnailUrl: null,
  playbackUrl: '/videos/media?key=video&exp=1&sig=b',
}

const result = {
  videoId: 'v1',
  style: 'dance',
  summary: 'Fast, on the beat.',
  durationSeconds: 14,
  finalSeconds: 12.5,
  edits: [
    { kind: 'cut', start: 0, end: 1.5, instruction: 'Trim the walk-in.', text: '', reason: 'Nothing moves until 0:01.5.' },
    { kind: 'text', start: 1.5, end: 4, instruction: 'Add a hook at the top.', text: 'Wait for the spin', reason: 'The spin lands at 0:09.' },
    { kind: 'transition', start: 9, end: 9, instruction: 'Whip pan.', text: '', reason: 'The arm sweeps right.' },
  ],
}

const job = (status, extra = {}) => ({
  id: 'e1',
  type: 'edit',
  status,
  input: { videoId: 'v1', style: 'animation', notes: 'Keep the spin' },
  result: null,
  progress: null,
  ...extra,
})

function setup(statuses) {
  const queue = [...statuses]
  return mockRoutes([
    ['GET', '/api/calendar/due', () => jsonResponse(200, { entries: [] })],
    ['GET', '/api/videos', () => jsonResponse(200, { videos: [video], urlsExpireInSeconds: 900 })],
    ['POST', '/api/jobs', () => jsonResponse(201, { job: job('queued') })],
    ['GET', '/api/jobs/', () => jsonResponse(200, { job: queue.length > 1 ? queue.shift() : queue[0] })],
  ])
}

async function openPanel() {
  renderApp('/videos', { auth })
  fireEvent.click(await screen.findByRole('button', { name: /Plan the edit/ }))
  return within(screen.getByRole('region', { name: 'Edit plan' }))
}

const posted = (fetch, i = 0) => JSON.parse(callsTo(fetch, 'POST', '/api/jobs')[i][1].body)

let saved
beforeEach(() => {
  saved = { ...timing }
  Object.assign(timing, { pollMs: 5 })
})
afterEach(() => {
  Object.assign(timing, saved)
  vi.unstubAllGlobals()
})

describe('edit plan times', () => {
  test('show tenths only when needed', () => {
    expect([0, 7.5, 59.96, 65].map(formatTime)).toEqual(['0:00', '0:07.5', '1:00', '1:05'])
    expect(formatRange({ start: 9, end: 9 })).toBe('0:09')
    expect(formatRange({ start: 1.5, end: 4 })).toBe('0:01.5 – 0:04')
  })
})

describe('Edit plan on the Videos page', () => {
  test('plans an edit and lists every step with its time and reason', async () => {
    const fetch = setup([
      job('running', { progress: { step: 'editor', completed: ['watcher'] } }),
      job('done', { result }),
    ])
    const panel = await openPanel()
    fireEvent.change(panel.getByLabelText('Kind of video'), { target: { value: 'animation' } })
    fireEvent.change(panel.getByLabelText(/Anything to keep/), { target: { value: ' Keep the spin ' } })
    fireEvent.click(panel.getByRole('button', { name: 'Plan my edit' }))

    const items = within(await screen.findByRole('list', { name: 'Edits in time order' })).getAllByRole('listitem')
    expect(posted(fetch)).toEqual({ type: 'edit', videoId: 'v1', style: 'animation', notes: 'Keep the spin' })
    expect(localStorage.getItem(JOB_KEY)).toBe('e1')
    expect(items).toHaveLength(3)
    expect(items[0].textContent).toContain('0:00 – 0:01.5')
    expect(items[1].textContent).toContain('“Wait for the spin”')
    for (const edit of result.edits) expect(panel.getByText(edit.reason)).toBeTruthy()
    expect(panel.getByText(/0:12.5 \(now 0:14\)/)).toBeTruthy()
  })

  test('shows the agents at work while it runs', async () => {
    setup([job('running', { progress: { step: 'editor', completed: ['watcher'] } })])
    const panel = await openPanel()
    fireEvent.click(panel.getByRole('button', { name: 'Plan my edit' }))
    expect(await screen.findByText('Edit planner is working…')).toBeTruthy()
  })

  test('copies the plan as text', async () => {
    const writeText = vi.fn().mockResolvedValue()
    vi.stubGlobal('navigator', { ...navigator, clipboard: { writeText } })
    setup([job('done', { result })])
    const panel = await openPanel()
    fireEvent.click(panel.getByRole('button', { name: 'Plan my edit' }))
    fireEvent.click(await panel.findByRole('button', { name: 'Copy plan' }))

    expect(await panel.findByText('Plan copied.')).toBeTruthy()
    expect(writeText).toHaveBeenCalledWith(planAsText(result))
    expect(planAsText(result)).toContain('0:01.5 – 0:04  TEXT: Add a hook at the top. “Wait for the spin”')
  })

  test('Plan again keeps the style and notes and asks for a fresh plan', async () => {
    const fetch = setup([job('done', { result })])
    const panel = await openPanel()
    fireEvent.click(panel.getByRole('button', { name: 'Plan my edit' }))
    fireEvent.click(await panel.findByRole('button', { name: 'Plan again' }))

    await waitFor(() => expect(callsTo(fetch, 'POST', '/api/jobs')).toHaveLength(2))
    expect(posted(fetch, 1)).toMatchObject({ style: 'animation', notes: 'Keep the spin', fresh: true })
  })

  test('a failed plan shows the reason and can be tried again', async () => {
    setup([job('failed', { result: { error: 'The AI model is busy.' } })])
    const panel = await openPanel()
    fireEvent.click(panel.getByRole('button', { name: 'Plan my edit' }))
    expect((await screen.findByRole('alert')).textContent).toMatch(/busy/)
    expect(panel.getByRole('button', { name: 'Try again' })).toBeTruthy()
  })
})

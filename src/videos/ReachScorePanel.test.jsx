import { afterEach, beforeEach, describe, expect, test } from 'vitest'
import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import { timing } from '../jobs/useAgentJob.js'
import { callsTo, fullUser, jsonResponse, mockRoutes, renderApp } from '../test/utils.jsx'

const auth = { token: 'tok', user: fullUser }
const JOB_KEY = `creatorkit.analyze.v1Job.${fullUser.id}`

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
  reachScore: 66,
  summary: 'A tight dance reel.',
  hook: 'Opens mid-spin at 0:00.',
  disclaimer: 'A guide to a better-informed post, not a promise of views.',
  signals: [
    { signal: 'watch_time', label: 'Watch time', weight: 0.5, score: 80, reason: 'Loops cleanly at 0:14.', fix: 'Keep the loop.' },
    { signal: 'sends_per_reach', label: 'Sends per reach', weight: 0.3, score: 60, reason: 'Relatable fail at 0:06.', fix: 'Tag a partner.' },
    { signal: 'likes_per_reach', label: 'Likes per reach', weight: 0.2, score: 40, reason: 'Dim lighting.', fix: 'Film near a window.' },
  ],
}

const job = (status, extra = {}) => ({
  id: 'a1',
  type: 'analyze',
  status,
  input: { videoId: 'v1', caption: 'Send this to your partner' },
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
  fireEvent.click(await screen.findByRole('button', { name: /Get a Reach Score/ }))
  return within(screen.getByRole('region', { name: 'Reach Score' }))
}

let saved
beforeEach(() => {
  saved = { ...timing }
  Object.assign(timing, { pollMs: 5 })
})
afterEach(() => Object.assign(timing, saved))

describe('Reach Score on the Videos page', () => {
  test('analyses a reel with its caption and shows every score with its reason', async () => {
    const fetch = setup([
      job('running', { progress: { step: 'scorer', completed: ['watcher'] } }),
      job('done', { result, progress: { step: null, completed: ['watcher', 'scorer'] } }),
    ])
    const panel = await openPanel()

    fireEvent.change(panel.getByLabelText(/Caption you plan to post/), {
      target: { value: '  Send this to your partner ' },
    })
    fireEvent.click(panel.getByRole('button', { name: 'Analyse reel' }))

    expect(await screen.findByLabelText('Reach Score 66 out of 100')).toBeTruthy()
    const [[, options]] = callsTo(fetch, 'POST', '/api/jobs')
    expect(JSON.parse(options.body)).toEqual({ type: 'analyze', videoId: 'v1', caption: 'Send this to your partner' })
    expect(localStorage.getItem(JOB_KEY)).toBe('a1')

    expect(screen.getByText(result.disclaimer)).toBeTruthy()
    for (const signal of result.signals) {
      expect(screen.getByText(signal.reason)).toBeTruthy()
      expect(screen.getByText(signal.fix)).toBeTruthy()
      expect(screen.getByRole('meter', { name: `${signal.label} score` }).getAttribute('aria-valuenow')).toBe(
        String(signal.score),
      )
    }
  })

  test('shows the agents at work while it runs', async () => {
    setup([job('running', { progress: { step: 'scorer', completed: ['watcher'] } })])
    const panel = await openPanel()
    fireEvent.click(panel.getByRole('button', { name: 'Analyse reel' }))

    expect(await screen.findByText('Reach scorer is working…')).toBeTruthy()
    expect(within(screen.getByRole('list', { name: 'Agent progress' })).getByText('Reel watcher')).toBeTruthy()
  })

  test('Analyse again asks for a fresh analysis', async () => {
    const fetch = setup([job('done', { result })])
    const panel = await openPanel()
    fireEvent.click(panel.getByRole('button', { name: 'Analyse reel' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Analyse again' }))

    await waitFor(() => expect(callsTo(fetch, 'POST', '/api/jobs')).toHaveLength(2))
    expect(JSON.parse(callsTo(fetch, 'POST', '/api/jobs')[1][1].body)).toMatchObject({ fresh: true })
  })

  test('a failed analysis shows the reason and can be tried again', async () => {
    setup([job('failed', { result: { error: 'The uploaded file was not found. Upload it again.' } })])
    const panel = await openPanel()
    fireEvent.click(panel.getByRole('button', { name: 'Analyse reel' }))

    expect((await screen.findByRole('alert')).textContent).toMatch(/not found/)
    expect(screen.getByRole('button', { name: 'Try again' })).toBeTruthy()
  })
})

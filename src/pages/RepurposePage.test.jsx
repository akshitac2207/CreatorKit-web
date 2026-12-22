import { afterEach, beforeEach, describe, expect, test } from 'vitest'
import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import { timing } from '../jobs/useAgentJob.js'
import { callsTo, fullUser, jsonResponse, mockRoutes, renderApp } from '../test/utils.jsx'

const auth = { token: 'tok', user: fullUser }
const JOB_KEY = `creatorkit.repurposeJob.${fullUser.id}`
const KEY = `uploads/${fullUser.id}/0b6c6c0e-6f5e-4c58-9a51-6c1f4d0a9e11.srt`

const drafts = [2, 1, 3].map((n) => ({
  day: n,
  platform: 'tiktok',
  idea: `Cut ${n}`,
  hook: `Hook ${n}`,
  script: `Script ${n}`,
  call_to_action: 'Follow',
  caption: `Caption ${n}`,
  hashtags: ['#fitness'],
  postId: `p${n}`,
  sourceQuote: `Quote ${n} taken from the transcript`,
}))

const job = (status, extra = {}) => ({
  id: 'r1',
  type: 'repurpose',
  status,
  input: { count: 3 },
  result: null,
  progress: null,
  createdAt: '2026-12-08T10:00:00.000Z',
  updatedAt: '2026-12-08T10:00:30.000Z',
  ...extra,
})

// GETs walk through `statuses`, then repeat the last one.
function setup({ statuses = [job('done', { result: { posts: drafts } })], extra = [] } = {}) {
  const queue = [...statuses]
  return mockRoutes([
    ['POST', '/api/jobs', () => jsonResponse(201, { job: job('queued') })],
    ['GET', '/api/jobs/', () => jsonResponse(200, { job: queue.length > 1 ? queue.shift() : queue[0] })],
    [
      'POST',
      '/api/uploads',
      () =>
        jsonResponse(201, {
          upload: {
            key: KEY,
            fileName: 'Episode 1.srt',
            target: 'api',
            method: 'PUT',
            url: '/uploads/0b6c6c0e-6f5e-4c58-9a51-6c1f4d0a9e11.srt',
            headers: { 'Content-Type': 'application/x-subrip' },
          },
        }),
    ],
    ['PUT', '/api/uploads/', () => ({ ok: true, status: 204, json: async () => ({}) })],
    ...extra,
  ])
}

const chooseFile = (file) =>
  fireEvent.change(screen.getByLabelText(/^File/), { target: { files: [file] } })

let saved
beforeEach(() => {
  saved = { ...timing }
  Object.assign(timing, { pollMs: 5 })
})
afterEach(() => Object.assign(timing, saved))

describe('RepurposePage', () => {
  test('home links to it', () => {
    setup()
    renderApp('/home', { auth })
    fireEvent.click(screen.getByRole('link', { name: 'Repurpose content' }))
    expect(screen.getByRole('heading', { name: 'Repurpose' })).toBeTruthy()
  })

  test('pasted text: creates a repurpose job with the chosen count and shows the drafts', async () => {
    const fetch = setup({
      statuses: [
        job('running', { progress: { step: 'repurposer', completed: [] } }),
        job('running', { progress: { step: 'caption', completed: ['repurposer'] } }),
        job('done', { result: { posts: drafts } }),
      ],
    })
    renderApp('/repurpose', { auth })

    fireEvent.change(screen.getByLabelText('Transcript or blog post'), {
      target: { value: '  My long transcript.  ' },
    })
    fireEvent.change(screen.getByLabelText('Number of posts'), { target: { value: '3' } })
    fireEvent.click(screen.getByRole('button', { name: 'Create posts' }))

    expect(await screen.findByText('Repurposer is working…')).toBeTruthy()
    const board = await screen.findByRole('region', { name: 'Repurposed posts' })
    const cards = within(board).getAllByRole('article')
    expect(cards.map((c) => within(c).getByRole('heading').textContent)).toEqual(['Cut 1', 'Cut 2', 'Cut 3'])
    expect(within(cards[0]).getByText('Post 1')).toBeTruthy()
    expect(screen.getByText('3 posts from your text')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Add posts to calendar' })).toBeTruthy()

    const [[, options]] = callsTo(fetch, 'POST', '/api/jobs')
    expect(JSON.parse(options.body)).toEqual({ type: 'repurpose', count: 3, text: 'My long transcript.' })
    expect(localStorage.getItem(JOB_KEY)).toBe('r1')
  })

  test('shows each post\'s source quote beneath it, and nothing for a post without one', async () => {
    const withoutQuote = { ...drafts[2], sourceQuote: undefined } // day 3
    setup({ statuses: [job('done', { result: { posts: [drafts[1], drafts[0], withoutQuote] } })] })
    renderApp('/repurpose', { auth })
    fireEvent.change(screen.getByLabelText('Transcript or blog post'), { target: { value: 'My long transcript.' } })
    fireEvent.click(screen.getByRole('button', { name: 'Create posts' }))

    const board = await screen.findByRole('region', { name: 'Repurposed posts' })
    const [first, second, third] = within(board).getAllByRole('article')
    expect(within(first).getByText('“Quote 1 taken from the transcript”')).toBeTruthy()
    expect(within(first).getByText('Source quote')).toBeTruthy()
    expect(within(second).getByText('“Quote 2 taken from the transcript”')).toBeTruthy()
    expect(within(third).queryByText('Source quote')).toBeNull()
    // The quote comes after the post's own content.
    const quote = within(first).getByText('Source quote').closest('figure')
    expect(first.lastElementChild).toBe(quote)
  })

  test('file upload: reserves an upload, sends the file, then creates the job', async () => {
    const fetch = setup()
    renderApp('/repurpose', { auth })

    fireEvent.click(screen.getByLabelText('Upload a file'))
    const file = new File(['1\n00:00:01,000 --> 00:00:02,000\nHi\n'], 'Episode 1.srt')
    chooseFile(file)
    fireEvent.click(screen.getByRole('button', { name: 'Create posts' }))

    await screen.findByRole('region', { name: 'Repurposed posts' })
    const [[, reserve]] = callsTo(fetch, 'POST', '/api/uploads')
    expect(JSON.parse(reserve.body)).toEqual({ fileName: 'Episode 1.srt', size: file.size })

    const [[url, put]] = callsTo(fetch, 'PUT', '/api/uploads/')
    expect(url).toBe('/api/uploads/0b6c6c0e-6f5e-4c58-9a51-6c1f4d0a9e11.srt')
    expect(put.body).toBe(file)
    expect(put.headers).toEqual({ 'Content-Type': 'application/x-subrip', Authorization: 'Bearer tok' })

    const [[, create]] = callsTo(fetch, 'POST', '/api/jobs')
    expect(JSON.parse(create.body)).toEqual({
      type: 'repurpose',
      count: 5,
      sourceKey: KEY,
      fileName: 'Episode 1.srt',
    })
  })

  test('direct (S3) uploads go to the presigned URL without the API token', async () => {
    const fetch = setup({
      extra: [
        [
          'POST',
          '/api/uploads',
          () =>
            jsonResponse(201, {
              upload: {
                key: KEY,
                fileName: 'Episode 1.srt',
                target: 'direct',
                method: 'PUT',
                url: 'https://bucket.s3.amazonaws.com/x?X-Amz-Signature=abc',
                headers: { 'Content-Type': 'application/x-subrip' },
              },
            }),
        ],
        ['PUT', 'https://bucket.s3.amazonaws.com/', () => ({ ok: true, status: 200, json: async () => ({}) })],
      ],
    })
    renderApp('/repurpose', { auth })
    fireEvent.click(screen.getByLabelText('Upload a file'))
    chooseFile(new File(['hello'], 'Episode 1.srt'))
    fireEvent.click(screen.getByRole('button', { name: 'Create posts' }))

    await screen.findByRole('region', { name: 'Repurposed posts' })
    const [[, put]] = callsTo(fetch, 'PUT', 'https://bucket.s3.amazonaws.com/')
    expect(put.headers).toEqual({ 'Content-Type': 'application/x-subrip' })
  })

  for (const [name, act, message] of [
    ['empty text', () => {}, 'Paste a transcript or blog post first.'],
    [
      'an unsupported file',
      () => {
        fireEvent.click(screen.getByLabelText('Upload a file'))
        chooseFile(new File(['x'], 'talk.pdf'))
      },
      'Upload a .txt, .md, .srt or .vtt file.',
    ],
    [
      'a file over 2 MB',
      () => {
        fireEvent.click(screen.getByLabelText('Upload a file'))
        chooseFile(new File(['x'.repeat(2 * 1024 * 1024 + 1)], 'talk.txt'))
      },
      'Files can be at most 2 MB.',
    ],
  ]) {
    test(`blocks ${name} before any request`, () => {
      const fetch = setup()
      renderApp('/repurpose', { auth })
      act()
      fireEvent.click(screen.getByRole('button', { name: 'Create posts' }))

      expect(screen.getByRole('alert').textContent).toBe(message)
      expect(fetch).not.toHaveBeenCalled()
    })
  }

  test('shows an upload error and keeps the form', async () => {
    setup({
      extra: [['POST', '/api/uploads', () => jsonResponse(400, { error: 'Files can be at most 2 MB' })]],
    })
    renderApp('/repurpose', { auth })
    fireEvent.click(screen.getByLabelText('Upload a file'))
    chooseFile(new File(['hello'], 'talk.txt'))
    fireEvent.click(screen.getByRole('button', { name: 'Create posts' }))

    expect((await screen.findByRole('alert')).textContent).toBe('Files can be at most 2 MB')
    expect(screen.getByRole('button', { name: 'Create posts' })).toBeTruthy()
  })

  test('a failed job names the step and Try again returns to the form with the text kept', async () => {
    setup({
      statuses: [
        job('failed', {
          result: { error: 'The source is 61,000 characters after cleanup; the limit is 50,000.' },
          progress: { step: null, completed: [] },
        }),
      ],
    })
    renderApp('/repurpose', { auth })
    fireEvent.change(screen.getByLabelText('Transcript or blog post'), { target: { value: 'Long text.' } })
    fireEvent.click(screen.getByRole('button', { name: 'Create posts' }))

    expect(await screen.findByText(/the limit is 50,000/)).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(screen.getByLabelText('Transcript or blog post').value).toBe('Long text.')
    expect(localStorage.getItem(JOB_KEY)).toBeNull()
  })

  test('shows the latest drafts after a reload, and starts over on request', async () => {
    localStorage.setItem(JOB_KEY, 'r1')
    setup({ statuses: [job('done', { result: { posts: drafts, fileName: 'Episode 1.srt' } })] })
    renderApp('/repurpose', { auth })

    expect(await screen.findByText('3 posts from “Episode 1.srt”')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Repurpose something else' }))
    await waitFor(() => expect(screen.getByLabelText('Transcript or blog post')).toBeTruthy())
    expect(localStorage.getItem(JOB_KEY)).toBeNull()
  })
})

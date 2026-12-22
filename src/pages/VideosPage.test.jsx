import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import { FakeXhr } from '../test/fakeXhr.js'
import { callsTo, fullUser, jsonResponse, mockRoutes, renderApp } from '../test/utils.jsx'

const mocks = vi.hoisted(() => ({ readVideoMetadata: vi.fn() }))
vi.mock('../videos/inspect.js', () => ({ readVideoMetadata: mocks.readVideoMetadata }))

const auth = { token: 'tok', user: fullUser }
const MB = 1024 * 1024

// jsdom cannot make object URLs, and Node's own version rejects jsdom blobs. The real URL class
// stays in place because the router needs it.
URL.createObjectURL = () => 'blob:preview'
URL.revokeObjectURL = () => {}

function videoFile(name = 'clip.mp4', { type = 'video/mp4', size = 800 } = {}) {
  const file = new File(['x'], name, { type })
  Object.defineProperty(file, 'size', { value: size })
  return file
}
const frame = () => new Blob(['t'.repeat(200)], { type: 'image/jpeg' })

const readyVideo = {
  id: 'v1',
  contentType: 'video/mp4',
  sizeBytes: 12.5 * MB,
  durationSeconds: 65,
  status: 'ready',
  createdAt: '2026-12-22T12:00:00.000Z',
  expiresAt: '2026-12-29T12:00:00.000Z',
  thumbnailUrl: '/videos/media?key=thumb&exp=1&sig=a',
  playbackUrl: '/videos/media?key=video&exp=1&sig=b',
}
const reservation = {
  video: { id: 'new1', status: 'pending' },
  upload: { target: 'api', method: 'PUT', url: '/videos/new1/file', fields: {}, headers: { 'Content-Type': 'video/mp4' } },
  thumbnail: { target: 'api', method: 'PUT', url: '/videos/new1/thumbnail', fields: {}, headers: { 'Content-Type': 'image/jpeg' } },
}

// `state.videos` is what GET /videos returns; tests change it to simulate the server.
function setup({ videos = [], routes = [] } = {}) {
  const state = { videos }
  const fetch = mockRoutes([
    ['GET', '/api/calendar/due', () => jsonResponse(200, { entries: [] })],
    ['GET', '/api/videos', () => jsonResponse(200, { videos: state.videos, urlsExpireInSeconds: 900 })],
    ['POST', '/api/videos/upload-url', () => jsonResponse(201, reservation)],
    ['POST', '/api/videos/new1/complete', () => jsonResponse(200, { video: { ...readyVideo, id: 'new1' } })],
    ['DELETE', '/api/videos/', () => jsonResponse(204, {})],
    ...routes,
  ])
  return { fetch, state }
}

async function renderVideos(options) {
  const setupResult = setup(options)
  const { container } = renderApp('/videos', { auth })
  await screen.findByRole('heading', { name: 'Your videos' })
  await waitFor(() => expect(screen.queryByText('Loading your videos…')).toBeNull())
  return { ...setupResult, container }
}

const choose = (file) => fireEvent.change(screen.getByLabelText('Video file'), { target: { files: [file] } })
const alertText = async () => (await screen.findByRole('alert')).textContent
const row = () => within(within(screen.getByRole('list', { name: 'Your videos' })).getByRole('listitem'))
const uploadRequests = (fetch) => callsTo(fetch, 'POST', '/api/videos/upload-url')

beforeEach(() => {
  FakeXhr.install()
  mocks.readVideoMetadata.mockReset()
  mocks.readVideoMetadata.mockResolvedValue({ duration: 42, thumbnail: frame() })
})
afterEach(() => vi.unstubAllEnvs())

describe('VideosPage: limits and navigation', () => {
  test('is linked from the studio and states the limits', async () => {
    setup()
    renderApp('/home', { auth })
    fireEvent.click(screen.getByRole('link', { name: 'Videos' }))

    expect(await screen.findByRole('heading', { name: 'Videos' })).toBeTruthy()
    const limits = within(screen.getByRole('region', { name: 'Limits' }))
    expect(limits.getByText('Each video may be at most 100 MB.')).toBeTruthy()
    expect(limits.getByText('Each video may be at most 90 seconds long.')).toBeTruthy()
    expect(limits.getByText('You may keep at most 5 videos at a time.')).toBeTruthy()
    expect(limits.getByText('Each video is kept for 7 days and is then deleted automatically.')).toBeTruthy()
  })

  test('shows the size limit from VITE_MAX_VIDEO_MB', async () => {
    vi.stubEnv('VITE_MAX_VIDEO_MB', '50')
    await renderVideos()
    expect(screen.getByText('Each video may be at most 50 MB.')).toBeTruthy()
  })

  test('says so when there are no videos', async () => {
    await renderVideos()
    expect(screen.getByText('You have not uploaded any videos.')).toBeTruthy()
  })
})

describe('VideosPage: checks before uploading', () => {
  test('refuses a file that is not an MP4 or MOV, without reading it', async () => {
    const { fetch } = await renderVideos()
    choose(videoFile('notes.txt', { type: 'text/plain' }))

    expect(await alertText()).toBe('Choose an MP4 or MOV video.')
    expect(mocks.readVideoMetadata).not.toHaveBeenCalled()
    expect(uploadRequests(fetch)).toHaveLength(0)
  })

  test('refuses a video over the size limit', async () => {
    vi.stubEnv('VITE_MAX_VIDEO_MB', '1')
    const { fetch } = await renderVideos()
    choose(videoFile('big.mp4', { size: 2 * MB }))

    expect(await alertText()).toBe('The video is 2.0 MB. Videos may be at most 1 MB.')
    expect(uploadRequests(fetch)).toHaveLength(0)
  })

  test('refuses a video longer than 90 seconds with a clear message', async () => {
    mocks.readVideoMetadata.mockResolvedValue({ duration: 105, thumbnail: null })
    const { fetch } = await renderVideos()
    choose(videoFile())

    expect(await alertText()).toBe('The video is 1:45 long. Videos may be at most 90 seconds long.')
    expect(screen.queryByRole('button', { name: 'Upload video' })).toBeNull()
    expect(uploadRequests(fetch)).toHaveLength(0)
  })

  test('refuses another video when five are already stored', async () => {
    const videos = Array.from({ length: 5 }, (_, i) => ({ ...readyVideo, id: `v${i}` }))
    await renderVideos({ videos })
    choose(videoFile())

    expect(await alertText()).toBe('You already have 5 videos. Delete one before uploading another.')
  })

  test('accepts a file dropped on the drop zone', async () => {
    await renderVideos()
    fireEvent.drop(screen.getByText('Drag an MP4 or MOV video here, or').parentElement, {
      dataTransfer: { files: [videoFile('dropped.mov', { type: 'video/quicktime' })] },
    })

    expect(await screen.findByRole('button', { name: 'Upload video' })).toBeTruthy()
    expect(screen.getByText('dropped.mov')).toBeTruthy()
    expect(screen.getByText('0:42')).toBeTruthy()
  })

  test('lets a video the browser cannot read be uploaded, with an unknown duration and no thumbnail', async () => {
    mocks.readVideoMetadata.mockResolvedValue({ duration: null, thumbnail: null })
    FakeXhr.answerWith(204)
    const { fetch } = await renderVideos()
    choose(videoFile('phone.mov', { type: 'video/quicktime' }))

    expect(await screen.findByText(/could not read the video/)).toBeTruthy()
    expect(screen.getByText('Unknown')).toBeTruthy()
    expect(screen.getByRole('img', { name: 'Placeholder in place of a thumbnail' })).toBeTruthy()

    fireEvent.click(screen.getByRole('button', { name: 'Upload video' }))
    await screen.findByText('The video has been uploaded.')

    expect(JSON.parse(uploadRequests(fetch)[0][1].body)).toMatchObject({
      contentType: 'video/quicktime',
      durationSeconds: null,
    })
    expect(FakeXhr.instances.map((x) => x.url)).toEqual(['/api/videos/new1/file']) // no thumbnail sent
  })
})

describe('VideosPage: uploading', () => {
  test('uploads the video and thumbnail with a progress bar, completes, and refreshes the list', async () => {
    const { fetch, state } = await renderVideos()
    choose(videoFile())
    fireEvent.click(await screen.findByRole('button', { name: 'Upload video' }))

    await waitFor(() => expect(FakeXhr.instances).toHaveLength(1))
    const [video] = FakeXhr.instances
    expect(video.url).toBe('/api/videos/new1/file')
    expect(video.headers.Authorization).toBe('Bearer tok')

    video.progress(400, 800)
    const bar = await screen.findByRole('progressbar', { name: 'Upload progress' })
    await waitFor(() => expect(bar.getAttribute('aria-valuenow')).toBe('40'))
    expect(bar.getAttribute('aria-valuemin')).toBe('0')
    expect(bar.getAttribute('aria-valuemax')).toBe('100')
    expect(bar.getAttribute('aria-valuetext')).toBe('40 per cent')

    video.respond(204)
    await waitFor(() => expect(FakeXhr.instances).toHaveLength(2))
    const thumbnail = FakeXhr.instances[1]
    expect(thumbnail.url).toBe('/api/videos/new1/thumbnail')
    expect(thumbnail.headers['Content-Type']).toBe('image/jpeg')

    state.videos = [{ ...readyVideo, id: 'new1' }]
    thumbnail.respond(204)

    expect(await screen.findByText('The video has been uploaded.')).toBeTruthy()
    expect(callsTo(fetch, 'POST', '/api/videos/new1/complete')).toHaveLength(1)
    expect(await screen.findByText('Available until 29 December 2026')).toBeTruthy()
    expect(screen.queryByRole('progressbar')).toBeNull()
    expect(JSON.parse(uploadRequests(fetch)[0][1].body)).toEqual({
      contentType: 'video/mp4',
      sizeBytes: 800,
      durationSeconds: 42,
      thumbnailType: 'image/jpeg',
    })
  })

  test("shows the API's message when the upload is refused, and allows another attempt", async () => {
    const { fetch } = await renderVideos({
      routes: [['POST', '/api/videos/upload-url', () => jsonResponse(400, { error: 'Videos can be at most 100 MB' })]],
    })
    choose(videoFile())
    fireEvent.click(await screen.findByRole('button', { name: 'Upload video' }))

    expect(await alertText()).toBe('The upload failed. Videos can be at most 100 MB')
    expect(screen.getByRole('button', { name: 'Retry upload' })).toBeTruthy()
    expect(FakeXhr.instances).toHaveLength(0)
    expect(uploadRequests(fetch)).toHaveLength(1)
  })

  test('offers a retry after a network failure and resumes without a second reservation', async () => {
    const { fetch } = await renderVideos()
    choose(videoFile())
    fireEvent.click(await screen.findByRole('button', { name: 'Upload video' }))
    await waitFor(() => expect(FakeXhr.instances).toHaveLength(1))
    FakeXhr.instances[0].fail()

    expect(await alertText()).toMatch(/^The upload failed\. The upload could not be completed/)

    FakeXhr.answerWith(204)
    fireEvent.click(screen.getByRole('button', { name: 'Retry upload' }))

    expect(await screen.findByText('The video has been uploaded.')).toBeTruthy()
    expect(uploadRequests(fetch)).toHaveLength(1)
    expect(callsTo(fetch, 'POST', '/api/videos/new1/complete')).toHaveLength(1)
  })

  test('cancels an upload in progress and releases the reserved slot', async () => {
    const { fetch } = await renderVideos()
    choose(videoFile())
    fireEvent.click(await screen.findByRole('button', { name: 'Upload video' }))
    await waitFor(() => expect(FakeXhr.instances).toHaveLength(1))

    fireEvent.click(screen.getByRole('button', { name: 'Cancel upload' }))

    expect(await screen.findByText('The upload was cancelled.')).toBeTruthy()
    expect(FakeXhr.instances[0].aborted).toBe(true)
    expect(callsTo(fetch, 'DELETE', '/api/videos/new1')).toHaveLength(1)
    expect(callsTo(fetch, 'POST', '/api/videos/new1/complete')).toHaveLength(0)
    expect(screen.getByRole('button', { name: 'Upload again' })).toBeTruthy()
  })

  test('discarding a failed upload deletes the reservation and clears the form', async () => {
    const { fetch } = await renderVideos()
    choose(videoFile())
    fireEvent.click(await screen.findByRole('button', { name: 'Upload video' }))
    await waitFor(() => expect(FakeXhr.instances).toHaveLength(1))
    FakeXhr.instances[0].fail()
    await screen.findByRole('alert')

    fireEvent.click(screen.getByRole('button', { name: 'Discard' }))

    await waitFor(() => expect(screen.queryByRole('alert')).toBeNull())
    expect(callsTo(fetch, 'DELETE', '/api/videos/new1')).toHaveLength(1)
  })
})

describe('VideosPage: your videos', () => {
  test('lists thumbnail, duration, size and the date it is available until', async () => {
    await renderVideos({ videos: [readyVideo] })

    const item = row()
    expect(item.getByRole('img').getAttribute('src')).toBe('/api/videos/media?key=thumb&exp=1&sig=a')
    expect(item.getByText('1:05')).toBeTruthy()
    expect(item.getByText('12.5 MB')).toBeTruthy()
    expect(item.getByText('Available until 29 December 2026')).toBeTruthy()
  })

  test('shows a placeholder and an unknown duration when there is no thumbnail or length', async () => {
    await renderVideos({ videos: [{ ...readyVideo, thumbnailUrl: null, durationSeconds: null }] })
    const item = row()
    expect(item.getByRole('img', { name: /Placeholder/ })).toBeTruthy()
    expect(item.getByText('Unknown')).toBeTruthy()
  })

  test('plays a video in an inline player and closes it again', async () => {
    const { container } = await renderVideos({ videos: [readyVideo] })

    fireEvent.click(screen.getByRole('button', { name: /^Play the video uploaded on 22 December 2026/ }))
    const player = container.querySelector('video')
    expect(player.getAttribute('src')).toBe('/api/videos/media?key=video&exp=1&sig=b')
    expect(player.hasAttribute('controls')).toBe(true)

    fireEvent.click(screen.getByRole('button', { name: /^Close player/ }))
    expect(container.querySelector('video')).toBeNull()
  })

  test('shows a video whose upload never completed, so that it can be deleted', async () => {
    await renderVideos({ videos: [{ ...readyVideo, status: 'pending', playbackUrl: null, thumbnailUrl: null }] })
    expect(screen.getByText('Upload not completed')).toBeTruthy()
    expect(screen.queryByRole('button', { name: /^Play/ })).toBeNull()
  })

  test('asks for confirmation, and keeping the video deletes nothing', async () => {
    const { fetch } = await renderVideos({ videos: [readyVideo] })
    fireEvent.click(screen.getByRole('button', { name: /^Delete the video/ }))

    expect(screen.getByText('Delete this video permanently? This cannot be undone.')).toBeTruthy()
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Keep video' }))
    fireEvent.click(screen.getByRole('button', { name: 'Keep video' }))

    expect(screen.queryByText(/Delete this video permanently/)).toBeNull()
    expect(callsTo(fetch, 'DELETE', '/api/videos/')).toHaveLength(0)
  })

  test('deletes the video once confirmed', async () => {
    const { fetch } = await renderVideos({ videos: [readyVideo] })
    fireEvent.click(screen.getByRole('button', { name: /^Delete the video/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Delete video' }))

    expect(await screen.findByText('The video has been deleted.')).toBeTruthy()
    expect(callsTo(fetch, 'DELETE', '/api/videos/v1')).toHaveLength(1)
    expect(callsTo(fetch, 'DELETE', '/api/videos/v1')[0][1].headers.Authorization).toBe('Bearer tok')
    expect(screen.queryByRole('list', { name: 'Your videos' })).toBeNull()
    expect(screen.getByText('You have not uploaded any videos.')).toBeTruthy()
  })

  test("shows the API's error and keeps the video when deletion fails", async () => {
    await renderVideos({
      videos: [readyVideo],
      routes: [['DELETE', '/api/videos/v1', () => jsonResponse(500, { error: 'Deletion is unavailable' })]],
    })
    fireEvent.click(screen.getByRole('button', { name: /^Delete the video/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Delete video' }))

    expect(await alertText()).toBe('Deletion is unavailable')
    expect(screen.getByRole('list', { name: 'Your videos' })).toBeTruthy()
  })
})

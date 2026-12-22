import { beforeEach, describe, expect, test, vi } from 'vitest'
import { ApiError } from '../api/client.js'
import { FakeXhr } from '../test/fakeXhr.js'
import { callsTo, jsonResponse, mockRoutes } from '../test/utils.jsx'
import { discardUpload, newUploadJob, runUpload } from './uploadVideo.js'
import { UploadCancelled, sendWithProgress } from './xhrUpload.js'

const withAuth = (call) => call('tok')
const videoFile = new File(['v'.repeat(800)], 'clip.mp4', { type: 'video/mp4' })
const thumbBlob = new Blob(['t'.repeat(200)], { type: 'image/jpeg' })
const readyVideo = { id: 'v1', status: 'ready' }

const apiTarget = (path) => ({ target: 'api', method: 'PUT', url: path, fields: {}, headers: { 'Content-Type': 'video/mp4' } })
const reservation = {
  video: { id: 'v1', status: 'pending' },
  upload: apiTarget('/videos/v1/file'),
  thumbnail: { ...apiTarget('/videos/v1/thumbnail'), headers: { 'Content-Type': 'image/jpeg' } },
}

const newJob = (thumbnail = thumbBlob) =>
  newUploadJob({ file: videoFile, contentType: 'video/mp4', durationSeconds: 12.5, thumbnail })

function routes(overrides = []) {
  return mockRoutes([
    ['POST', '/api/videos/upload-url', () => jsonResponse(201, reservation)],
    ['POST', '/api/videos/v1/complete', () => jsonResponse(200, { video: readyVideo })],
    ['DELETE', '/api/videos/v1', () => jsonResponse(204, {})],
    ...overrides,
  ])
}

beforeEach(() => FakeXhr.install())

describe('sendWithProgress', () => {
  test('PUTs to the API with its headers and the token, and reports progress', async () => {
    const onProgress = vi.fn()
    const sent = sendWithProgress({ upload: apiTarget('/videos/v1/file'), blob: videoFile, token: 'tok', onProgress })
    const [xhr] = FakeXhr.instances
    xhr.progress(400, 800)
    xhr.respond(204)
    await sent

    expect(xhr.method).toBe('PUT')
    expect(xhr.url).toBe('/api/videos/v1/file')
    expect(xhr.headers).toEqual({ 'Content-Type': 'video/mp4', Authorization: 'Bearer tok' })
    expect(xhr.body).toBe(videoFile)
    expect(onProgress).toHaveBeenCalledWith(400, 800)
  })

  test('POSTs a presigned form straight to storage: fields first, the file last, no token', async () => {
    const upload = {
      target: 'direct',
      method: 'POST',
      url: 'https://bucket.s3.example.com/',
      fields: { key: 'uploads/u/v.mp4', 'Content-Type': 'video/mp4', Policy: 'p' },
      headers: {},
    }
    const sent = sendWithProgress({ upload, blob: videoFile, token: 'tok' })
    const [xhr] = FakeXhr.instances
    xhr.respond(204)
    await sent

    expect(xhr.url).toBe('https://bucket.s3.example.com/')
    expect(xhr.headers).toEqual({})
    expect([...xhr.body.keys()]).toEqual(['key', 'Content-Type', 'Policy', 'file'])
    expect(xhr.body.get('file')).toBeInstanceOf(File)
  })

  test("rejects with the API's message, and with a plain one when the body is not JSON", async () => {
    const first = sendWithProgress({ upload: apiTarget('/videos/v1/file'), blob: videoFile })
    FakeXhr.instances[0].respond(413, JSON.stringify({ error: 'Videos can be at most 100 MB' }))
    await expect(first).rejects.toMatchObject({ status: 413, message: 'Videos can be at most 100 MB' })

    const second = sendWithProgress({ upload: apiTarget('/videos/v1/file'), blob: videoFile })
    FakeXhr.instances[1].respond(403, '<Error><Code>AccessDenied</Code></Error>')
    await expect(second).rejects.toMatchObject({ status: 403, message: 'The upload failed (status 403).' })
  })

  test('rejects with a connection message on a network failure', async () => {
    const sent = sendWithProgress({ upload: apiTarget('/videos/v1/file'), blob: videoFile })
    FakeXhr.instances[0].fail()
    await expect(sent).rejects.toBeInstanceOf(ApiError)
    await expect(sent).rejects.toMatchObject({ status: 0 })
  })

  test('aborts the request when the signal fires', async () => {
    const controller = new AbortController()
    const sent = sendWithProgress({ upload: apiTarget('/videos/v1/file'), blob: videoFile, signal: controller.signal })
    controller.abort()
    await expect(sent).rejects.toBeInstanceOf(UploadCancelled)
    expect(FakeXhr.instances[0].aborted).toBe(true)
  })
})

describe('runUpload', () => {
  test('reserves, sends the video then the thumbnail, completes, and reports progress to 100', async () => {
    const fetch = routes()
    FakeXhr.answerWith(204)
    const progress = []
    const reserved = vi.fn()

    const video = await runUpload(newJob(), { withAuth, onProgress: (p) => progress.push(p), onReserved: reserved })

    expect(video).toEqual(readyVideo)
    expect(JSON.parse(callsTo(fetch, 'POST', '/api/videos/upload-url')[0][1].body)).toEqual({
      contentType: 'video/mp4',
      sizeBytes: 800,
      durationSeconds: 12.5,
      thumbnailType: 'image/jpeg',
    })
    expect(FakeXhr.instances.map((x) => x.url)).toEqual(['/api/videos/v1/file', '/api/videos/v1/thumbnail'])
    expect(callsTo(fetch, 'POST', '/api/videos/v1/complete')).toHaveLength(1)
    expect(reserved).toHaveBeenCalledWith('v1')
    expect(progress[0]).toBe(0)
    expect(progress).toContain(80) // the video is 800 of 1000 bytes
    expect(progress.at(-1)).toBe(100)
    expect([...progress].sort((a, b) => a - b)).toEqual(progress)
  })

  test('sends no thumbnail when there is none, and sends a null duration', async () => {
    const fetch = routes()
    FakeXhr.answerWith(204)
    const job = newUploadJob({ file: videoFile, contentType: 'video/mp4', durationSeconds: null, thumbnail: null })

    await runUpload(job, { withAuth })

    expect(FakeXhr.instances).toHaveLength(1)
    expect(JSON.parse(callsTo(fetch, 'POST', '/api/videos/upload-url')[0][1].body).durationSeconds).toBeNull()
  })

  test('a retry resumes the same reservation and resends only what failed', async () => {
    const fetch = routes()
    const job = newJob()
    FakeXhr.onSend = (xhr) =>
      queueMicrotask(() => (xhr.url.endsWith('/thumbnail') ? xhr.fail() : xhr.respond(204)))
    await expect(runUpload(job, { withAuth })).rejects.toMatchObject({ status: 0 })

    FakeXhr.answerWith(204)
    FakeXhr.instances = []
    await runUpload(job, { withAuth })

    expect(callsTo(fetch, 'POST', '/api/videos/upload-url')).toHaveLength(1)
    expect(FakeXhr.instances.map((x) => x.url)).toEqual(['/api/videos/v1/thumbnail'])
    expect(callsTo(fetch, 'POST', '/api/videos/v1/complete')).toHaveLength(1)
  })

  test('starts afresh when the reservation has gone (404)', async () => {
    const fetch = routes()
    const job = newJob()
    FakeXhr.onSend = (xhr) => queueMicrotask(() => xhr.respond(404, JSON.stringify({ error: 'Video not found' })))
    await expect(runUpload(job, { withAuth })).rejects.toMatchObject({ status: 404 })
    expect(job.reservation).toBeNull()

    FakeXhr.answerWith(204)
    await runUpload(job, { withAuth })
    expect(callsTo(fetch, 'POST', '/api/videos/upload-url')).toHaveLength(2)
  })

  test('surfaces the API error for a refused reservation', async () => {
    routes([['POST', '/api/videos/upload-url', () => jsonResponse(409, { error: 'You already have 5 videos.' })]])
    await expect(runUpload(newJob(), { withAuth })).rejects.toMatchObject({
      status: 409,
      message: 'You already have 5 videos.',
    })
    expect(FakeXhr.instances).toHaveLength(0)
  })

  test('cancelling aborts the transfer and never completes', async () => {
    const fetch = routes()
    const controller = new AbortController()
    const running = runUpload(newJob(), { withAuth, signal: controller.signal })
    await vi.waitFor(() => expect(FakeXhr.instances).toHaveLength(1))
    controller.abort()

    await expect(running).rejects.toBeInstanceOf(UploadCancelled)
    expect(callsTo(fetch, 'POST', '/api/videos/v1/complete')).toHaveLength(0)
  })
})

describe('discardUpload', () => {
  test('deletes the reservation and forgets it', async () => {
    const fetch = routes()
    FakeXhr.answerWith(204)
    const job = newJob()
    FakeXhr.onSend = (xhr) => queueMicrotask(() => xhr.fail())
    await expect(runUpload(job, { withAuth })).rejects.toBeDefined()

    await discardUpload(job, { withAuth })

    expect(callsTo(fetch, 'DELETE', '/api/videos/v1')).toHaveLength(1)
    expect(job.reservation).toBeNull()
  })

  test('does nothing without a reservation, and ignores a failed delete', async () => {
    const fetch = routes()
    await discardUpload(newJob(), { withAuth })
    expect(callsTo(fetch, 'DELETE', '/api/videos')).toHaveLength(0)

    const job = newJob()
    job.reservation = reservation
    routes([['DELETE', '/api/videos/v1', () => jsonResponse(500, { error: 'Unavailable' })]])
    await expect(discardUpload(job, { withAuth })).resolves.toBeUndefined()
  })
})

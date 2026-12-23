import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { captureThumbnail, readVideoMetadata } from './inspect.js'

const KB = 1024
const blobOf = (size) => ({ size, type: 'image/jpeg' })
const file = new File(['x'], 'clip.mp4', { type: 'video/mp4' })

// A stand-in <video>: tests choose which events it fires once `src` is set.
function fakeVideo({ duration = 30, width = 1280, height = 720, onSrc } = {}) {
  const listeners = {}
  const video = {
    duration,
    videoWidth: width,
    videoHeight: height,
    seekedTo: null,
    addEventListener: (name, fn) => (listeners[name] = fn),
    removeAttribute: vi.fn(),
    load: vi.fn(),
    emit: (name) => listeners[name]?.(),
    requestVideoFrameCallback: (callback) => queueMicrotask(callback),
    set currentTime(value) {
      video.seekedTo = value
      queueMicrotask(() => video.emit('seeked'))
    },
    set src(value) {
      onSrc?.(video, value)
    },
  }
  return video
}

function fakeCanvas(sizes) {
  const sizeByCall = [...sizes]
  const canvas = {
    width: 0,
    height: 0,
    qualities: [],
    getContext: () => ({ drawImage: vi.fn() }),
    toBlob: (callback, type, quality) => {
      canvas.qualities.push(quality)
      callback(sizeByCall.length ? blobOf(sizeByCall.shift()) : null)
    },
  }
  return canvas
}

function stubDocument({ video, canvas }) {
  const real = document.createElement.bind(document)
  vi.spyOn(document, 'createElement').mockImplementation((tag) =>
    tag === 'video' ? video : tag === 'canvas' ? canvas : real(tag),
  )
}

beforeEach(() => {
  vi.stubGlobal('URL', { createObjectURL: () => 'blob:video', revokeObjectURL: vi.fn() })
})
afterEach(() => vi.useRealTimers())

describe('readVideoMetadata', () => {
  test('reads the duration and captures a thumbnail about one second in', async () => {
    const canvas = fakeCanvas([100 * KB])
    const video = fakeVideo({ duration: 42.5, onSrc: (v) => queueMicrotask(() => v.emit('loadedmetadata')) })
    stubDocument({ video, canvas })

    const result = await readVideoMetadata(file)

    expect(result.duration).toBe(42.5)
    expect(result.thumbnail.size).toBe(100 * KB)
    expect(video.seekedTo).toBe(1)
    expect(canvas.width).toBe(640)
    expect(canvas.height).toBe(360)
  })

  test('waits until the frame can be drawn before taking the thumbnail', async () => {
    let frameArrived
    const canvas = fakeCanvas([10 * KB])
    const video = fakeVideo({ onSrc: (v) => queueMicrotask(() => v.emit('loadedmetadata')) })
    video.requestVideoFrameCallback = (callback) => (frameArrived = callback)
    stubDocument({ video, canvas })

    const pending = readVideoMetadata(file)
    await vi.waitFor(() => expect(frameArrived).toBeTypeOf('function'))
    expect(canvas.qualities).toEqual([])

    frameArrived()
    expect((await pending).thumbnail.size).toBe(10 * KB)
  })

  test('still takes the thumbnail when the browser does not announce the frame', async () => {
    const video = fakeVideo({ onSrc: (v) => queueMicrotask(() => v.emit('loadedmetadata')) })
    video.requestVideoFrameCallback = undefined
    stubDocument({ video, canvas: fakeCanvas([10 * KB]) })
    expect((await readVideoMetadata(file)).thumbnail.size).toBe(10 * KB)
  })

  test('seeks to the middle of a video shorter than one second', async () => {
    const video = fakeVideo({ duration: 0.6, onSrc: (v) => queueMicrotask(() => v.emit('loadedmetadata')) })
    stubDocument({ video, canvas: fakeCanvas([10 * KB]) })
    await readVideoMetadata(file)
    expect(video.seekedTo).toBeCloseTo(0.3)
  })

  test('lowers the JPEG quality until the thumbnail is at most 500 KB', async () => {
    const canvas = fakeCanvas([900 * KB, 600 * KB, 300 * KB])
    const video = fakeVideo({ onSrc: (v) => queueMicrotask(() => v.emit('loadedmetadata')) })
    stubDocument({ video, canvas })

    const result = await readVideoMetadata(file)

    expect(result.thumbnail.size).toBe(300 * KB)
    expect(canvas.qualities).toEqual([0.8, 0.6, 0.4])
  })

  test('gives no thumbnail if every quality is still too large', async () => {
    const video = fakeVideo({ onSrc: (v) => queueMicrotask(() => v.emit('loadedmetadata')) })
    stubDocument({ video, canvas: fakeCanvas([900 * KB, 800 * KB, 700 * KB]) })
    expect(await readVideoMetadata(file)).toEqual({ duration: 30, thumbnail: null })
  })

  test('does not capture a thumbnail for a video over 90 seconds', async () => {
    const video = fakeVideo({ duration: 120, onSrc: (v) => queueMicrotask(() => v.emit('loadedmetadata')) })
    stubDocument({ video, canvas: fakeCanvas([10 * KB]) })
    expect(await readVideoMetadata(file)).toEqual({ duration: 120, thumbnail: null })
    expect(video.seekedTo).toBeNull()
  })

  test('reports an unknown duration when the browser cannot decode the file', async () => {
    const video = fakeVideo({ onSrc: (v) => queueMicrotask(() => v.emit('error')) })
    stubDocument({ video, canvas: fakeCanvas([]) })
    expect(await readVideoMetadata(file)).toEqual({ duration: null, thumbnail: null })
  })

  test('treats an infinite or missing duration as unknown', async () => {
    const video = fakeVideo({ duration: Infinity, onSrc: (v) => queueMicrotask(() => v.emit('loadedmetadata')) })
    stubDocument({ video, canvas: fakeCanvas([]) })
    expect((await readVideoMetadata(file)).duration).toBeNull()
  })

  test('keeps the duration when the frame cannot be captured in time', async () => {
    vi.useFakeTimers()
    const video = fakeVideo({ duration: 20 })
    Object.defineProperty(video, 'currentTime', { set: () => {} }) // never fires "seeked"
    stubDocument({ video, canvas: fakeCanvas([]) })

    const pending = readVideoMetadata(file, { timeoutMs: 5000 })
    video.emit('loadedmetadata') // the listeners are registered synchronously
    await vi.advanceTimersByTimeAsync(5000)

    expect(await pending).toEqual({ duration: 20, thumbnail: null })
  })
})

describe('captureThumbnail', () => {
  test('returns null when the video has no picture', async () => {
    expect(await captureThumbnail({ videoWidth: 0, videoHeight: 0 })).toBeNull()
  })
})

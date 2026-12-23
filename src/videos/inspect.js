import { MAX_THUMBNAIL_BYTES, MAX_VIDEO_SECONDS } from './limits.js'

const READ_TIMEOUT_MS = 10_000
const FRAME_WAIT_MS = 500
const THUMBNAIL_WIDTH = 640
const THUMBNAIL_QUALITIES = [0.8, 0.6, 0.4]

const toBlob = (canvas, quality) =>
  new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', quality))

// Chrome can fire "seeked" just before the new frame can be drawn, and drawing then gives a black
// picture. Waits for the frame, or FRAME_WAIT_MS if the browser does not announce it.
function frameReady(video) {
  return new Promise((resolve) => {
    setTimeout(resolve, FRAME_WAIT_MS)
    video.requestVideoFrameCallback?.(() => resolve())
  })
}

// Draws the current frame into a JPEG of at most 500 KB, or returns null if that is not possible.
export async function captureThumbnail(video) {
  const { videoWidth, videoHeight } = video
  if (!videoWidth || !videoHeight) return null

  const scale = Math.min(1, THUMBNAIL_WIDTH / videoWidth)
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(videoWidth * scale)
  canvas.height = Math.round(videoHeight * scale)
  const context = canvas.getContext('2d')
  if (!context) return null

  try {
    context.drawImage(video, 0, 0, canvas.width, canvas.height)
    for (const quality of THUMBNAIL_QUALITIES) {
      const blob = await toBlob(canvas, quality)
      if (!blob) return null
      if (blob.size <= MAX_THUMBNAIL_BYTES) return blob
    }
  } catch {
    // A frame that cannot be drawn (for example a tainted canvas) means no thumbnail.
  }
  return null
}

// Reads the duration, and a thumbnail from about one second in, using a video element.
// Never rejects: a file the browser cannot decode (some HEVC phone videos) gives
// { duration: null, thumbnail: null }, and the video may still be uploaded.
export function readVideoMetadata(file, { timeoutMs = READ_TIMEOUT_MS } = {}) {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file)
    const video = document.createElement('video')
    let duration = null
    let finished = false

    function finish(thumbnail = null) {
      if (finished) return
      finished = true
      clearTimeout(timer)
      video.removeAttribute('src')
      video.load?.()
      URL.revokeObjectURL(url)
      resolve({ duration, thumbnail })
    }

    const timer = setTimeout(() => finish(), timeoutMs)

    video.preload = 'metadata'
    video.muted = true
    video.playsInline = true
    video.addEventListener('error', () => finish())
    video.addEventListener('loadedmetadata', () => {
      if (!Number.isFinite(video.duration) || video.duration <= 0) return finish()
      duration = video.duration
      // A video that is too long is refused, so a thumbnail would be wasted effort.
      if (duration > MAX_VIDEO_SECONDS) return finish()
      video.currentTime = duration > 1 ? 1 : duration / 2
    })
    video.addEventListener('seeked', async () => {
      await frameReady(video)
      if (!finished) finish(await captureThumbnail(video))
    })
    video.src = url
  })
}

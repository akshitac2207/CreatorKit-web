import * as api from '../api/client.js'
import { UploadCancelled, sendWithProgress } from './xhrUpload.js'

// Everything needed to upload one video, and to resume it after a failure. `reservation` is
// the answer from POST /videos/upload-url and `sent` records which parts have already arrived,
// so a retry does not reserve another slot or resend a part that went through.
export function newUploadJob({ file, contentType, durationSeconds, thumbnail }) {
  return { file, contentType, durationSeconds, thumbnail, reservation: null, sent: {} }
}

function stopIfCancelled(signal) {
  if (signal?.aborted) throw new UploadCancelled()
}

// Reserves the upload, sends the video and then the thumbnail, and completes it. `withAuth`
// is the authenticated-call wrapper from useAuth. `onProgress` gets a whole number from 0 to 100,
// counted over the bytes of both files. Resolves with the ready video.
export async function runUpload(job, { withAuth, onProgress, onReserved, signal }) {
  try {
    stopIfCancelled(signal)
    if (!job.reservation) {
      job.reservation = await withAuth((token) =>
        api.createVideoUpload(token, {
          contentType: job.contentType,
          sizeBytes: job.file.size,
          durationSeconds: job.durationSeconds,
        }),
      )
      onReserved?.(job.reservation.video.id)
    }
    const { video, upload, thumbnail: thumbnailTarget } = job.reservation

    const parts = [{ name: 'video', blob: job.file, target: upload }]
    if (job.thumbnail) parts.push({ name: 'thumbnail', blob: job.thumbnail, target: thumbnailTarget })
    const total = parts.reduce((sum, part) => sum + part.blob.size, 0)

    const loaded = Object.fromEntries(parts.map((part) => [part.name, job.sent[part.name] ? part.blob.size : 0]))
    const report = () => {
      const done = Object.values(loaded).reduce((sum, bytes) => sum + bytes, 0)
      onProgress?.(Math.min(100, Math.floor((done / total) * 100)))
    }
    report()

    for (const part of parts) {
      if (job.sent[part.name]) continue
      stopIfCancelled(signal)
      await withAuth((token) =>
        sendWithProgress({
          upload: part.target,
          blob: part.blob,
          token,
          signal,
          onProgress: (bytes, size) => {
            loaded[part.name] = Math.min(part.blob.size, Math.round((bytes / size) * part.blob.size))
            report()
          },
        }),
      )
      job.sent[part.name] = true
      loaded[part.name] = part.blob.size
      report()
    }

    stopIfCancelled(signal)
    const { video: ready } = await withAuth((token) => api.completeVideo(token, video.id))
    return ready
  } catch (err) {
    // A reservation that no longer exists cannot be resumed: the next attempt starts afresh.
    if (job.reservation && err.status === 404) resetReservation(job)
    throw err
  }
}

function resetReservation(job) {
  job.reservation = null
  job.sent = {}
}

// Gives the reserved slot back (after a cancellation or when the user gives up). Best effort.
export async function discardUpload(job, { withAuth }) {
  const reservation = job.reservation
  resetReservation(job)
  if (!reservation) return
  try {
    await withAuth((token) => api.deleteVideo(token, reservation.video.id))
  } catch {
    // The reservation expires of its own accord if it could not be deleted now.
  }
}

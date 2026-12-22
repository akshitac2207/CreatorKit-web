import { MAX_VIDEO_SECONDS, BYTES_PER_MB, maxVideoMb } from './limits.js'
import { formatDuration, formatSize } from './format.js'

const BY_EXTENSION = { '.mp4': 'video/mp4', '.mov': 'video/quicktime' }
const ALLOWED = Object.values(BY_EXTENSION)

// The content type the API expects, or null if the file is not an MP4 or MOV video. Some
// browsers report no type for a .mov file, so the extension is used only in that case.
export function videoContentType(file) {
  if (ALLOWED.includes(file.type)) return file.type
  if (file.type) return null
  const extension = (file.name.match(/\.[^.]+$/)?.[0] ?? '').toLowerCase()
  return BY_EXTENSION[extension] ?? null
}

// Returns a message describing the first problem with the file, or '' if it may be checked further.
export function checkFile(file) {
  if (!videoContentType(file)) return 'Choose an MP4 or MOV video.'
  if (file.size === 0) return 'That file is empty.'
  if (file.size > maxVideoMb() * BYTES_PER_MB) {
    return `The video is ${formatSize(file.size)}. Videos may be at most ${maxVideoMb()} MB.`
  }
  return ''
}

// `seconds` is null when the browser could not read the duration; the API then applies its own limits.
export function checkDuration(seconds) {
  if (seconds !== null && seconds > MAX_VIDEO_SECONDS) {
    return `The video is ${formatDuration(seconds)} long. Videos may be at most ${MAX_VIDEO_SECONDS} seconds long.`
  }
  return ''
}

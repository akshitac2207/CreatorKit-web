export const MAX_VIDEO_SECONDS = 90
export const MAX_VIDEOS = 5
export const KEEP_DAYS = 7
export const MAX_THUMBNAIL_BYTES = 500 * 1024
export const BYTES_PER_MB = 1024 * 1024

// The size limit in megabytes: VITE_MAX_VIDEO_MB, or 100 when it is unset or not a positive number.
export function maxVideoMb() {
  const value = Number(import.meta.env.VITE_MAX_VIDEO_MB)
  return Number.isFinite(value) && value > 0 ? value : 100
}

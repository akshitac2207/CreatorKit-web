import { BYTES_PER_MB } from './limits.js'

export function formatSize(bytes) {
  if (bytes < BYTES_PER_MB) return `${Math.max(1, Math.round(bytes / 1024))} KB`
  return `${(bytes / BYTES_PER_MB).toFixed(1)} MB`
}

// 65.4 -> "1:05"
export function formatDuration(seconds) {
  const whole = Math.round(seconds)
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, '0')}`
}

// "29 December 2026", in British English.
export function formatDate(value) {
  return new Date(value).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })
}

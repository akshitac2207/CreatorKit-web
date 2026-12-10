// Same limits as PUT /profile/voice in api/.
export const VOICE_LIMITS = {
  tone: 200,
  phrases: { maxItems: 10, maxLength: 200 },
  words: { maxItems: 30, maxLength: 50 },
}

/** Trimmed, non-empty, without case-insensitive duplicates (first spelling wins). */
export function uniqueItems(items) {
  const seen = new Set()
  return items
    .map((item) => item.trim())
    .filter((item) => {
      if (!item || seen.has(item.toLowerCase())) return false
      seen.add(item.toLowerCase())
      return true
    })
}

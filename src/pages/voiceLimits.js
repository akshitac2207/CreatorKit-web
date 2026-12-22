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

// The styles PUT /profile/voice accepts as `contentStyle`, with the line shown beside each.
export const DEFAULT_CONTENT_STYLE = 'english'
export const CONTENT_STYLES = [
  { value: 'english', label: 'English', description: 'Written in English.' },
  { value: 'hinglish', label: 'Hinglish', description: 'Hindi and English mixed, written in Roman letters.' },
  { value: 'tenglish', label: 'Tenglish', description: 'Telugu and English mixed, written in Roman letters.' },
  { value: 'hindi_script', label: 'Hindi script', description: 'Hindi written in the Devanagari script.' },
  { value: 'telugu_script', label: 'Telugu script', description: 'Telugu written in the Telugu script.' },
]

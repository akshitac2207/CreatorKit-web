// Inserts spoken `text` into `value` at position `at`, tidying the spacing either side.
// Nothing already typed is ever removed or replaced; if the field's `maxLength` leaves too
// little room, the spoken text is cut short instead (`truncated` is then true).
// Returns the new value and where the cursor belongs afterwards.
export function insertTranscript(value, at, text, maxLength = Infinity) {
  const position = Math.min(Math.max(at ?? value.length, 0), value.length)
  const before = value.slice(0, position)
  const after = value.slice(position)

  let spoken = text.trim()
  if (!spoken) return { value, cursor: position, truncated: false }
  if (before && !/\s$/.test(before)) spoken = ` ${spoken}`
  if (after && !/^[\s.,;:!?)\]]/.test(after)) spoken = `${spoken} `

  const room = Math.max(0, maxLength - value.length)
  const truncated = spoken.length > room
  if (truncated) spoken = spoken.slice(0, room)

  return { value: before + spoken + after, cursor: position + spoken.length, truncated }
}

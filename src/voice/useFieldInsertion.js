import { useCallback, useEffect, useMemo, useRef } from 'react'
import { insertTranscript } from './insert.js'

// Adds spoken text to a controlled <input> or <textarea> at the cursor, whichever way it was
// transcribed. Nothing already typed is removed. `markStart()` notes where the cursor is when
// listening begins; `add(text)` inserts and returns true if the field's limit cut the text short.
// Both are stable, so a long-running recogniser can keep using them.
export function useFieldInsertion({ fieldRef, value, onChange, maxLength }) {
  const valueRef = useRef(value)
  const insertAtRef = useRef(0)
  const pendingCursorRef = useRef(null)
  const latestRef = useRef({ onChange, maxLength })

  useEffect(() => {
    latestRef.current = { onChange, maxLength }
  })

  useEffect(() => {
    valueRef.current = value
    const cursor = pendingCursorRef.current
    const field = fieldRef.current
    if (cursor !== null && field && field.value === value) {
      field.setSelectionRange?.(cursor, cursor)
      pendingCursorRef.current = null
    }
  }, [value, fieldRef])

  const markStart = useCallback(() => {
    insertAtRef.current = fieldRef.current?.selectionEnd ?? valueRef.current.length
  }, [fieldRef])

  const add = useCallback(
    (text) => {
      const field = fieldRef.current
      // While the person is typing in the field, their cursor decides; otherwise the one noted at the start.
      const at = field && document.activeElement === field ? field.selectionEnd : insertAtRef.current
      const result = insertTranscript(valueRef.current, at, text, latestRef.current.maxLength)
      if (result.value !== valueRef.current) {
        valueRef.current = result.value
        insertAtRef.current = result.cursor
        pendingCursorRef.current = result.cursor
        latestRef.current.onChange(result.value)
      }
      return result.truncated
    },
    [fieldRef],
  )

  return useMemo(() => ({ markStart, add }), [markStart, add])
}

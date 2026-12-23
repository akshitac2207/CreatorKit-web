// Only one voice control can listen at a time, in either mode: the microphone is shared and
// browsers allow a single recogniser. Starting one stops whichever was active.
// A session is a stable object with a `stop()` method.
let active = null

export function beginSession(session) {
  if (active && active !== session) active.stop()
  active = session
}

export function endSession(session) {
  if (active === session) active = null
}

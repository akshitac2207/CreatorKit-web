export const EDIT_STYLES = [
  { value: 'dance', label: 'Dance' },
  { value: 'animation', label: 'Animation' },
]
export const MAX_NOTES = 300

export const KIND_LABEL = {
  cut: 'Cut',
  transition: 'Transition',
  effect: 'Effect',
  text: 'Text',
}

/** 7.5 -> "0:07.5", 65 -> "1:05". Tenths matter when placing an edit. */
export function formatTime(seconds) {
  const tenths = Math.round(seconds * 10)
  const minutes = Math.floor(tenths / 600)
  const rest = tenths % 600
  const whole = String(Math.floor(rest / 10)).padStart(2, '0')
  return `${minutes}:${whole}${rest % 10 ? `.${rest % 10}` : ''}`
}

/** "0:02 – 0:04.5", or one time for an edit at a single moment. */
export function formatRange({ start, end }) {
  return end > start ? `${formatTime(start)} – ${formatTime(end)}` : formatTime(start)
}

/** The plan as plain text, to keep beside an editing app. */
export function planAsText({ summary, edits }) {
  const lines = edits.map((edit) => {
    const words = edit.text ? ` “${edit.text}”` : ''
    return `${formatRange(edit)}  ${KIND_LABEL[edit.kind].toUpperCase()}: ${edit.instruction}${words}`
  })
  return [summary, '', ...lines].join('\n')
}

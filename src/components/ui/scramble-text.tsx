import * as React from "react"

/**
 * Scramble text: each letter flickers through symbols ( = / # ~ @ % ) before it
 * settles, left to right. With `loop`, the word holds, breaks back into symbols from
 * the right, vanishes and decodes again.
 *
 * Screen readers get the plain text once; the flicker is aria-hidden.
 */

const GLYPHS = "=/:#~[]{}@*|%&<>+.;!?^$"

const SCRAMBLE_CSS = `
.scramble-w { display: inline-block; white-space: pre; }
.scramble-sr { position: absolute; width: 1px; height: 1px; margin: -1px; padding: 0; overflow: hidden; clip: rect(0,0,0,0); white-space: nowrap; border: 0; }
.scramble-ch { display: inline-block; transition: opacity 0.12s; }
.scramble-ch[data-state="glyph"] { opacity: 0.55; }
`

export type ScrambleTextProps = {
  text: string
  /** Wait before the first decode, ms. */
  delay?: number
  /** Time between one letter starting and the next, ms. */
  stagger?: number
  /** How long each letter flickers before it settles, ms. */
  scramble?: number
  /** Decode, hold, scramble out, repeat. */
  loop?: boolean
  /** How long the settled word stays, ms (loop only). */
  hold?: number
  className?: string
}

/** What one letter shows at time t (ms since its cycle began). Exported for tests. */
export function scrambleCharState(
  i: number,
  n: number,
  t: number,
  o: { stagger: number; scramble: number; hold: number; loop: boolean },
): "blank" | "glyph" | "char" {
  const inStart = i * o.stagger
  const settled = inStart + o.scramble
  if (t < inStart) return "blank"
  if (t < settled) return "glyph"
  if (!o.loop) return "char"
  const allIn = (n - 1) * o.stagger + o.scramble
  const outStart = allIn + o.hold + (n - 1 - i) * o.stagger * 0.6
  if (t < outStart) return "char"
  if (t < outStart + o.scramble * 0.7) return "glyph"
  return "blank"
}

export function scrambleCycleLength(n: number, o: { stagger: number; scramble: number; hold: number }) {
  const allIn = (n - 1) * o.stagger + o.scramble
  return allIn + o.hold + (n - 1) * o.stagger * 0.6 + o.scramble * 0.7 + 450
}

export function ScrambleText({
  text,
  delay = 0,
  stagger = 70,
  scramble = 520,
  loop = false,
  hold = 2800,
  className,
}: ScrambleTextProps) {
  const refs = React.useRef([] as (HTMLSpanElement | null)[])
  const chars = Array.from(text)
  // Words are unbreakable groups; the spaces between them are ordinary, so a long line wraps.
  const words: { start: number; chars: string[] }[] = []
  chars.forEach((c, i) => {
    if (c === " ") return
    const last = words[words.length - 1]
    if (last && last.start + last.chars.length === i) last.chars.push(c)
    else words.push({ start: i, chars: [c] })
  })

  React.useEffect(() => {
    const still = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches
    const spans = refs.current
    const letters = Array.from(text)
    const show = (el: HTMLSpanElement, value: string, state: string) => {
      if (el.textContent !== value) el.textContent = value
      if (el.dataset.state !== state) el.dataset.state = state
    }
    if (still) {
      spans.forEach((el, i) => el && show(el, letters[i] === " " ? " " : letters[i], "char"))
      return
    }
    const opts = { stagger, scramble, hold, loop }
    const cycle = scrambleCycleLength(letters.length, opts)
    const start = performance.now() + delay
    let raf = 0, lastSwap = 0
    const tick = (now: number) => {
      let t = now - start
      if (loop && t > 0) t %= cycle
      const swap = now - lastSwap >= 40 // symbols change at 25 fps: flicker, but never below 24 fps
      if (swap) lastSwap = now
      spans.forEach((el, i) => {
        if (!el) return
        const c = letters[i]
        const state = c === " " ? "char" : scrambleCharState(i, letters.length, t, opts)
        if (state === "char") show(el, c === " " ? " " : c, "char")
        else if (state === "blank") show(el, " ", "blank")
        else if (swap || el.dataset.state !== "glyph") show(el, GLYPHS[Math.floor(Math.random() * GLYPHS.length)], "glyph")
      })
      if (loop || t < (letters.length - 1) * stagger + scramble + 50) raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [text, delay, stagger, scramble, loop, hold])

  return (
    <span className={"scramble" + (className ? " " + className : "")}>
      <style>{SCRAMBLE_CSS}</style>
      <span className="scramble-sr">{text}</span>
      <span aria-hidden="true">
        {words.map((w, wi) => (
          <React.Fragment key={w.start}>
            {wi > 0 ? " " : null}
            <span className="scramble-w">
              {w.chars.map((_, j) => (
                <span key={j} ref={(el) => { refs.current[w.start + j] = el }} className="scramble-ch" data-state="blank">
                  {" "}
                </span>
              ))}
            </span>
          </React.Fragment>
        ))}
      </span>
    </span>
  )
}

export default ScrambleText

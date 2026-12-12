import * as React from "react"

/**
 * Wavy marquee: a vertical ribbon of words that scrolls forever. Each word sits on its
 * own pill; a "goo" filter melts the pills into one blobby ribbon whose edge ripples as
 * the words pass. A second, unfiltered layer carries the text so it stays crisp.
 */

export type WavyMarqueeProps = {
  words: string[]
  /** Which way the words travel. */
  direction?: "up" | "down"
  /** Seconds for one full loop. */
  duration?: number
  /** Ribbon colour. */
  color?: string
  textColor?: string
  /** Font size in px. */
  size?: number
  className?: string
  style?: React.CSSProperties
}

const CSS = `
.wm { position: relative; overflow: hidden; pointer-events: none; }
.wm-track { position: absolute; left: 0; right: 0; top: 0; animation: wm-up var(--wm-dur) linear infinite; will-change: transform; }
.wm-down .wm-track { animation-name: wm-down; }
.wm-layer { display: flex; flex-direction: column; align-items: center; }
.wm-text { position: absolute; inset: 0; }
.wm-row { margin: calc(var(--wm-size) * -0.16) 0; transform: translateX(var(--wm-x)); }
.wm-pill { display: inline-block; padding: calc(var(--wm-size) * 0.18) calc(var(--wm-size) * 0.5); border-radius: calc(var(--wm-size) * 0.55); background: var(--wm-color); color: var(--wm-color); font: 700 var(--wm-size)/1.15 "Space Mono", "JetBrains Mono", ui-monospace, monospace; letter-spacing: 0.02em; text-transform: uppercase; white-space: nowrap; }
.wm-text .wm-pill { background: transparent; color: var(--wm-text); }
@keyframes wm-up { from { transform: translate3d(0, 0, 0); } to { transform: translate3d(0, -50%, 0); } }
@keyframes wm-down { from { transform: translate3d(0, -50%, 0); } to { transform: translate3d(0, 0, 0); } }
@media (prefers-reduced-motion: reduce) { .wm-track { animation: none; } }
`

/** Side-to-side offset of row i, so the ribbon's edge wanders like the reference. */
export const wavyOffset = (i: number) => Math.round(Math.sin(i * 1.35) * 9 + Math.sin(i * 0.55) * 7)

export function WavyMarquee({
  words,
  direction = "up",
  duration = 26,
  color = "#3e3cec",
  textColor = "#ffffff",
  size = 22,
  className,
  style,
}: WavyMarqueeProps) {
  const filterId = "wm-goo-" + React.useId().replace(/[^a-zA-Z0-9_-]/g, "")
  // repeat the words so one copy is always taller than the ribbon itself
  const rows = React.useMemo(() => {
    const out: string[] = []
    while (out.length < 18) out.push(...words)
    return out
  }, [words])

  const layer = (extra: string, filtered: boolean) => (
    <div className={"wm-layer " + extra} style={filtered ? { filter: `url(#${filterId})` } : undefined}>
      {[0, 1].map((copy) =>
        rows.map((w, i) => (
          <div key={copy + "-" + i} className="wm-row" style={{ ["--wm-x" as string]: wavyOffset(i) + "px" }}>
            <span className="wm-pill">{w}</span>
          </div>
        )),
      )}
    </div>
  )

  return (
    <div
      className={"wm" + (direction === "down" ? " wm-down" : "") + (className ? " " + className : "")}
      aria-hidden="true"
      style={{
        ...style,
        ["--wm-dur" as string]: duration + "s",
        ["--wm-color" as string]: color,
        ["--wm-text" as string]: textColor,
        ["--wm-size" as string]: size + "px",
      }}
    >
      <style>{CSS}</style>
      <svg width="0" height="0" style={{ position: "absolute" }} focusable="false">
        <filter id={filterId}>
          <feGaussianBlur in="SourceGraphic" stdDeviation={size * 0.32} result="blur" />
          <feColorMatrix in="blur" mode="matrix" values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 24 -11" result="goo" />
          <feComposite in="SourceGraphic" in2="goo" operator="atop" />
        </filter>
      </svg>
      <div className="wm-track">
        {layer("wm-goo", true)}
        {layer("wm-text", false)}
      </div>
    </div>
  )
}

export default WavyMarquee

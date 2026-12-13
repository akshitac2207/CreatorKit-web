import * as React from "react"

/**
 * Glass button: frosted, see-through, with a bright top edge and a light sheen that
 * sweeps across on hover. Works as a <button>, an <a> or any link component (`as`).
 *
 * Variants: "clear" (cream glass, for the dark ink sections), "accent" (tinted with the
 * CreatorKit red, the main action) and "ink" (dark glass, for light paper).
 * The `.glass-btn` class can also be put on any element directly.
 */

export const GLASS_CSS = `
.glass-btn { --gb-bg-top: rgba(246,236,214,0.26); --gb-bg-bottom: rgba(246,236,214,0.07); --gb-border: rgba(246,236,214,0.42); --gb-text: #f6ecd6; --gb-glow: rgba(246,236,214,0.55);
  position: relative; isolation: isolate; display: inline-flex; align-items: center; justify-content: center; gap: 10px;
  min-height: 48px; padding: 0 26px; border-radius: 999px; border: 1px solid var(--gb-border);
  background: linear-gradient(180deg, var(--gb-bg-top), var(--gb-bg-bottom));
  color: var(--gb-text); font: 700 14px/1 "Space Mono", ui-monospace, monospace; letter-spacing: 0.06em; text-transform: uppercase; text-decoration: none; white-space: nowrap; cursor: pointer;
  -webkit-backdrop-filter: blur(16px) saturate(170%); backdrop-filter: blur(16px) saturate(170%);
  box-shadow: inset 0 1px 0 var(--gb-glow), inset 0 -12px 22px -12px rgba(246,236,214,0.22), 0 12px 30px -14px rgba(11,10,9,0.55);
  overflow: hidden; transition: transform 0.35s cubic-bezier(.2,.8,.2,1), box-shadow 0.35s cubic-bezier(.2,.8,.2,1), background 0.35s; }
.glass-btn::before { content: ""; position: absolute; inset: 0; z-index: -1; border-radius: inherit; pointer-events: none;
  background: radial-gradient(120% 70% at 50% -10%, rgba(246,236,214,0.45), transparent 60%); opacity: 0.7; }
.glass-btn::after { content: ""; position: absolute; top: 0; bottom: 0; left: -60%; width: 45%; z-index: -1; pointer-events: none;
  background: linear-gradient(105deg, transparent, rgba(246,236,214,0.55), transparent); transform: skewX(-18deg) translateX(0); transition: transform 0.8s cubic-bezier(.2,.8,.2,1); }
.glass-btn:hover, .glass-btn:focus-visible { transform: translateY(-2px); box-shadow: inset 0 1px 0 var(--gb-glow), inset 0 -12px 22px -12px rgba(246,236,214,0.3), 0 18px 36px -14px rgba(11,10,9,0.6); }
.glass-btn:hover::after, .glass-btn:focus-visible::after { transform: skewX(-18deg) translateX(420%); }
.glass-btn:active { transform: translateY(0) scale(0.98); }
.glass-btn:focus-visible { outline: 2px solid #f6ecd6; outline-offset: 3px; }
.glass-btn[disabled] { opacity: 0.55; cursor: not-allowed; transform: none; }
.glass-btn--accent { --gb-bg-top: rgba(152,72,56,0.92); --gb-bg-bottom: rgba(113,26,17,0.88); --gb-border: rgba(214,170,150,0.75); --gb-glow: rgba(246,236,214,0.6); }
.glass-btn--ink { --gb-bg-top: rgba(40,36,30,0.72); --gb-bg-bottom: rgba(11,10,9,0.62); --gb-border: rgba(246,236,214,0.35); --gb-text: #f6ecd6; --gb-glow: rgba(246,236,214,0.4); }
.glass-btn--ink:focus-visible { outline-color: #a07b41; }
.glass-btn--ink { box-shadow: inset 0 1px 0 var(--gb-glow), inset 0 -12px 22px -12px rgba(246,236,214,0.22), 0 12px 30px -14px rgba(11,10,9,0.55); }
.glass-btn--ink:hover, .glass-btn--ink:focus-visible { box-shadow: inset 0 1px 0 var(--gb-glow), inset 0 -12px 22px -12px rgba(246,236,214,0.3), 0 18px 36px -14px rgba(11,10,9,0.6); }
.glass-btn--sm { min-height: 38px; padding: 0 18px; font-size: 14px; }
@media (prefers-reduced-motion: reduce) { .glass-btn, .glass-btn::after { transition: none; } .glass-btn:hover, .glass-btn:focus-visible { transform: none; } }
`

let injected = false
/** Adds the glass styles to the page once (so `.glass-btn` works anywhere). */
export function useGlassStyles() {
  React.useEffect(() => {
    if (injected || typeof document === "undefined" || document.querySelector("style[data-glass-btn]")) { injected = true; return }
    const el = document.createElement("style")
    el.setAttribute("data-glass-btn", "")
    el.textContent = GLASS_CSS
    document.head.appendChild(el)
    injected = true
  }, [])
}

export type GlassButtonProps = {
  as?: React.ElementType
  variant?: "clear" | "accent" | "ink"
  size?: "md" | "sm"
  className?: string
  children?: React.ReactNode
  [prop: string]: unknown
}

export function glassClass(variant: GlassButtonProps["variant"] = "clear", size: GlassButtonProps["size"] = "md") {
  return "glass-btn" + (variant !== "clear" ? " glass-btn--" + variant : "") + (size === "sm" ? " glass-btn--sm" : "")
}

export function GlassButton({ as: Comp = "button", variant = "clear", size = "md", className, children, ...rest }: GlassButtonProps) {
  useGlassStyles()
  const extra = Comp === "button" && rest.type === undefined ? { type: "button" } : {}
  return (
    <Comp className={glassClass(variant, size) + (className ? " " + className : "")} {...extra} {...rest}>
      {children}
    </Comp>
  )
}

export default GlassButton

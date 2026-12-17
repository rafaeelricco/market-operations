/*
A shared tooltip for controls with `data-tip` and optional `data-tip-key` shortcuts.

The control owns its accessible name. Mount `Tooltips` once for the document.
The bubble and its gap keep the preview visible without intercepting clicks on controls below it.

    mouse hover or visible focus
        |-- 1. `listenForTips`   delay the first tip and allow travel over neighboring controls
        +--> 2. `placementOf`    position the bubble below or above the control

Unmounting clears the pending timer and removes the document listeners.
*/

"use client"

export { Tooltips, overBubble }

import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from "react"
import { Kbd } from "@ui/kbd"
import { cn } from "@ui/utils"

type Tip = {
  target: HTMLElement
  label: string
  keys: readonly string[]
  instant: boolean
}
type Box = { top: number; bottom: number; left: number; width: number }
type Size = { width: number; height: number }

const SHOW_DELAY_MS = 200
const WARM_MS = 300
const GAP = 8

const tipTargetOf = (node: EventTarget | null): HTMLElement | null => (node instanceof Element ? node.closest<HTMLElement>("[data-tip]") : null)

const tipOf = (target: HTMLElement, instant: boolean): Tip => ({
  target,
  label: target.dataset.tip ?? "",
  keys: (target.dataset.tipKey ?? "").split(" ").filter(Boolean),
  instant,
})

const placementOf = (target: Box, bubble: Size, viewport: Size) => {
  const below = target.bottom + GAP + bubble.height <= viewport.height - GAP
  const center = target.left + target.width / 2
  const left = Math.min(Math.max(GAP, center - bubble.width / 2), viewport.width - bubble.width - GAP)
  const top = below ? target.bottom + GAP : target.top - GAP - bubble.height
  return { left, top, origin: `${center - left}px ${below ? "0" : "100%"}` }
}

function overBubble(bubble: HTMLElement | null, pointer: Pick<PointerEvent, "clientX" | "clientY">, gap = 0): boolean {
  if (!bubble) return false
  const box = bubble.getBoundingClientRect()
  return pointer.clientX >= box.left && pointer.clientX < box.right && pointer.clientY >= box.top - gap && pointer.clientY < box.bottom + gap
}

function listenForTips(root: Document, bubble: RefObject<HTMLDivElement | null>, show: (tip: Tip | null) => void): () => void {
  let timer: number | undefined
  let shown: HTMLElement | null = null
  let hovered: HTMLElement | null = null
  let closedAt = Number.NEGATIVE_INFINITY

  const open = (target: HTMLElement, instant: boolean) => {
    shown = target
    show(tipOf(target, instant))
  }
  const hide = () => {
    window.clearTimeout(timer)
    if (shown) closedAt = performance.now()
    shown = null
    show(null)
  }
  const want = (target: HTMLElement) => {
    if (target === shown) return
    window.clearTimeout(timer)
    if (shown || performance.now() - closedAt < WARM_MS) open(target, true)
    else timer = window.setTimeout(() => open(target, false), SHOW_DELAY_MS)
  }

  const moveTo = (target: HTMLElement | null) => {
    hovered = target
    if (target?.isConnected) want(target)
    else if (!shown?.matches(":focus-visible")) hide()
  }
  const onMove = (event: PointerEvent) => {
    if (event.pointerType !== "mouse") return
    const target = tipTargetOf(event.target)
    if (!shown) {
      if (target !== hovered) moveTo(target)
      return
    }
    window.clearTimeout(timer)
    if (target === shown || overBubble(bubble.current, event, GAP)) return
    timer = window.setTimeout(() => moveTo(target), SHOW_DELAY_MS)
  }
  const onLeave = () => {
    hovered = null
    hide()
  }
  const onFocus = (event: FocusEvent) => {
    const target = tipTargetOf(event.target)
    if (target && target === event.target && target.matches(":focus-visible")) want(target)
  }
  const onKey = (event: KeyboardEvent) => {
    if (event.isComposing) return
    if (event.key === "Escape" && shown) event.preventDefault()
    if (event.key === "Escape" || event.key === "Enter" || event.key === " ") {
      hide()
    }
  }

  const controller = new AbortController()
  const options = { signal: controller.signal }
  root.addEventListener("pointermove", onMove, options)
  root.addEventListener("pointerleave", onLeave, options)
  root.addEventListener("focusin", onFocus, options)
  root.addEventListener("focusout", hide, options)
  root.addEventListener("pointerdown", hide, options)
  root.addEventListener("keydown", onKey, { ...options, capture: true })
  root.addEventListener("scroll", hide, {
    ...options,
    capture: true,
    passive: true,
  })
  return () => {
    window.clearTimeout(timer)
    controller.abort()
  }
}

function Tooltips() {
  const [tip, setTip] = useState<Tip | null>(null)
  const bubble = useRef<HTMLDivElement>(null)

  useEffect(() => listenForTips(document, bubble, setTip), [])

  useLayoutEffect(() => {
    const el = bubble.current
    if (!tip || !el || !tip.target.isConnected) return
    const viewport = {
      width: document.documentElement.clientWidth,
      height: window.innerHeight,
    }
    const place = placementOf(tip.target.getBoundingClientRect(), { width: el.offsetWidth, height: el.offsetHeight }, viewport)
    el.style.left = `${place.left}px`
    el.style.top = `${place.top}px`
    el.style.transformOrigin = place.origin
  }, [tip])

  if (!tip) return null
  return (
    <div
      ref={bubble}
      key={tip.label}
      aria-hidden="true"
      className={cn(
        "pointer-events-none fixed top-0 left-0 z-60 flex min-h-6.5 max-w-[calc(100vw-1rem)] items-center gap-2 rounded-control bg-action px-2 py-1 text-xs/4 font-medium wrap-anywhere text-white shadow-floating forced-colors:border",
        tip.instant ? "transition-none" : "transition-[opacity,scale] ease-desk motion-reduce:transition-none starting:scale-97 starting:opacity-0"
      )}
    >
      {tip.label}
      {tip.keys.length > 0 && (
        <span className="-me-1 flex gap-1">
          {tip.keys.map((key) => (
            <Kbd key={key} tone="inverse">
              {key}
            </Kbd>
          ))}
        </span>
      )}
    </div>
  )
}

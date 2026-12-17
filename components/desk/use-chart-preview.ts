/*
Chart previews follow a market or month independently of its selection and focus outline.
Show the first mark immediately. While the pointer travels to its label, wait for it to settle
before switching marks. Escape dismisses the label even when focus is outside the chart.
WebKit can scroll a focused SVG mark after the first frame. Let it finish before revealing the label.
*/

export { useChartPreview }

import { useCallback, useEffect, useRef, useState, type FocusEvent, type PointerEvent } from "react"
import { overBubble } from "@ui/tooltip"

const SWITCH_DELAY_MS = 180

function useChartPreview<Id extends string>() {
  const bubble = useRef<HTMLSpanElement>(null)
  const timer = useRef<number | undefined>(undefined)
  const [focus, setFocus] = useState<{ id: Id; showPreview: boolean } | null>(null)
  const [hovered, setHovered] = useState<Id | null>(null)
  const point = hovered ?? (focus?.showPreview ? focus.id : null)
  const open = point !== null

  function cancelSwitch() {
    window.clearTimeout(timer.current)
  }

  const leave = useCallback(() => {
    cancelSwitch()
    setHovered(null)
  }, [])

  const dismiss = useCallback(() => {
    leave()
    setFocus((current) => current && { ...current, showPreview: false })
  }, [leave])

  useEffect(() => {
    if (!focus?.showPreview) return
    let frame = requestAnimationFrame(() => {
      frame = requestAnimationFrame(() => bubble.current?.scrollIntoView?.({ block: "nearest", inline: "nearest" }))
    })
    return () => cancelAnimationFrame(frame)
  }, [focus])

  useEffect(() => {
    if (!open) return
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape" && !event.isComposing && !event.defaultPrevented) dismiss()
    }
    document.addEventListener("keydown", onKey)
    return () => {
      cancelSwitch()
      document.removeEventListener("keydown", onKey)
    }
  }, [dismiss, open])

  function markProps(id: Id) {
    function hover(event: PointerEvent) {
      if (event.pointerType !== "mouse" || event.buttons) return
      cancelSwitch()
      if (point === id || (open && overBubble(bubble.current, event))) return
      if (open && bubble.current) timer.current = window.setTimeout(() => setHovered(id), SWITCH_DELAY_MS)
      else setHovered(id)
    }

    return {
      onPointerEnter: hover,
      onPointerMove: open ? hover : undefined,
      onPointerLeave: cancelSwitch,
      onFocus(event: FocusEvent) {
        if (!event.currentTarget.matches(":focus-visible")) return
        leave()
        setFocus({ id, showPreview: true })
      },
      onBlur() {
        leave()
        setFocus(null)
      },
    }
  }

  return { bubble, focused: focus?.id, point, markProps, leave, dismiss }
}

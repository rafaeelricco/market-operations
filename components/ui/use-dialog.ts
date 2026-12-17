/*
The mounted native dialog owns modal focus and returns it to its opener on close.
Focus the trigger before opening because a pointer click in WebKit can leave focus on the page body.
If the dialog removes its own trigger, return to the surrounding panel.
*/

export { dialogTrigger, useDialog }

import { useEffect, useRef, type MouseEventHandler } from "react"

const dialogTrigger =
  (open: () => void): MouseEventHandler<HTMLButtonElement> =>
  (event) => {
    event.currentTarget.focus({ preventScroll: true })
    open()
  }

function useDialog() {
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const element = dialog.current
    if (!element) return
    const opener = document.activeElement
    const fallback = opener?.closest("[data-dialog-fallback]")
    element.showModal()
    return () => {
      element.close()
      const target = opener?.isConnected ? opener : fallback
      if (target instanceof HTMLElement || target instanceof SVGElement) target.focus({ preventScroll: true })
    }
  }, [])
  return dialog
}

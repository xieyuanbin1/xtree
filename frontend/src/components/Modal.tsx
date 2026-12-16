import { useEffect, useRef, type ReactNode } from 'react'
import { createPortal } from 'react-dom'

const FOCUSABLE_SELECTOR = [
  'a[href]',
  'button:not([disabled])',
  'input:not([disabled]):not([type="hidden"])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(',')

function isUsableElement(el: HTMLElement): boolean {
  if (el.classList.contains('visually-hidden')) return false
  if (el.closest('[hidden], [aria-hidden="true"]')) return false
  return !el.hasAttribute('disabled')
}

function getFocusable(dialog: HTMLElement): HTMLElement[] {
  return Array.from(dialog.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)).filter(
    isUsableElement,
  )
}

interface ModalProps {
  title: string
  onClose?: () => void
  closeDisabled?: boolean
  className?: string
  children: ReactNode
}

export default function Modal({
  title,
  onClose,
  closeDisabled = false,
  className,
  children,
}: ModalProps) {
  const dialogRef = useRef<HTMLDivElement | null>(null)

  // Move focus into the dialog on mount and restore it on unmount.
  useEffect(() => {
    const dialog = dialogRef.current
    const previouslyFocused =
      document.activeElement instanceof HTMLElement ? document.activeElement : null

    if (dialog) {
      const preferred = dialog.querySelector<HTMLElement>('[data-modal-autofocus]')
      const focusables = getFocusable(dialog)
      const initial =
        preferred && isUsableElement(preferred) ? preferred : focusables[0]
      ;(initial ?? dialog).focus()
    }

    return () => {
      if (previouslyFocused && previouslyFocused.isConnected) {
        previouslyFocused.focus()
      }
    }
  }, [])

  // Escape to close and Tab/Shift+Tab focus trap.
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      const dialog = dialogRef.current
      if (!dialog) return
      const backdrop = dialog.closest('.modal-backdrop')
      const backdrops = document.querySelectorAll('.modal-backdrop')
      // Only the topmost dialog handles keyboard focus trapping/closing.
      if (!backdrop || backdrops[backdrops.length - 1] !== backdrop) return

      if (event.key === 'Escape') {
        if (event.defaultPrevented || closeDisabled) return
        event.preventDefault()
        event.stopPropagation()
        onClose?.()
        return
      }

      if (event.key !== 'Tab') return
      const focusables = getFocusable(dialog)
      if (focusables.length === 0) {
        event.preventDefault()
        dialog.focus()
        return
      }
      const first = focusables[0]
      const last = focusables[focusables.length - 1]
      const active = document.activeElement
      const inside = active instanceof HTMLElement && dialog.contains(active)
      if (!inside || active === dialog) {
        event.preventDefault()
        ;(event.shiftKey ? last : first).focus()
        return
      }
      if (event.shiftKey && active === first) {
        event.preventDefault()
        last.focus()
      } else if (!event.shiftKey && active === last) {
        event.preventDefault()
        first.focus()
      }
    }

    document.addEventListener('keydown', handleKeyDown)
    return () => document.removeEventListener('keydown', handleKeyDown)
  }, [closeDisabled, onClose])

  const backdrop = (
    <div
      className="modal-backdrop"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !closeDisabled) onClose?.()
      }}
    >
      <div
        ref={dialogRef}
        className={className ? `modal ${className}` : 'modal'}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        tabIndex={-1}
      >
        <div className="modal-header">
          <h3>{title}</h3>
        </div>
        {children}
      </div>
    </div>
  )

  // Render into document.body so the backdrop is not confined by a parent
  // stacking context (e.g. the toolbar's z-index).
  return typeof document === 'undefined'
    ? backdrop
    : createPortal(backdrop, document.body)
}

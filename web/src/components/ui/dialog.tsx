import { useId, useLayoutEffect, useRef, type KeyboardEvent, type ReactNode, type Ref } from 'react'
import { Dialog as DialogPrimitive } from 'react-aria-components/Dialog'
import { X } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Button } from './button'

// Keep Tab inside an open overlay even at the boundary with browser chrome.
// Recompute the edges for steps, disabled fields, hidden panels and busy forms.
export function containTab(event:KeyboardEvent<HTMLElement>) {
  if(event.key!=='Tab' || event.defaultPrevented || event.ctrlKey || event.altKey || event.metaKey) return
  const fields=Array.from(event.currentTarget.querySelectorAll<HTMLElement>(
    'button,a[href],input,select,textarea,[tabindex],[contenteditable="true"]'
  )).filter(item=>item.tabIndex>=0 && !item.matches(':disabled') && !item.closest('[inert]') &&
    item.getClientRects().length && getComputedStyle(item).visibility==='visible')
  const first=fields[0],last=fields.at(-1)
  if(!first || document.activeElement===(event.shiftKey ? first : last)) {
    event.preventDefault()
    const target=event.shiftKey ? last : first
    target?.focus()
  }
}

export function DialogSurface({labelledBy, onClose, children, className, dismissOnBackdrop = false, guardEscape = false}: {
  labelledBy: string, onClose: () => void, children: ReactNode, className?: string, dismissOnBackdrop?: boolean, guardEscape?: boolean,
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useLayoutEffect(() => {
    const node = ref.current!
    const trigger=document.activeElement
    node.showModal()
    node.querySelector<HTMLElement>('[data-focus]:not(:disabled)')?.focus()
    return () => {
      node.close()
      if (trigger instanceof HTMLElement && trigger.isConnected && trigger!==document.body) trigger.focus({preventScroll:true})
      // An action may have removed the launcher, e.g. after saving a new record.
      queueMicrotask(()=>{
        if(document.activeElement===document.body && !document.querySelector('dialog[open]')) {
          const main=document.querySelector<HTMLElement>('#workspace-content:not([inert])')
          const fallback=main ?? document.querySelector<HTMLElement>('#workspace-sidebar [aria-current]')
          fallback?.focus()
        }
      })
    }
  }, [])
  return <DialogPrimitive ref={ref} aria-labelledby={labelledBy} data-slot="dialog" className={className}
    render={({ref, ...props}) => <dialog {...props} ref={ref as Ref<HTMLDialogElement>} onKeyDown={event => {
        containTab(event)
        // Repeated native cancel events can be non-cancelable even after an edit.
        if (guardEscape && event.key === 'Escape' && !event.defaultPrevented && !event.nativeEvent.isComposing) {
          event.preventDefault()
          if (!event.repeat) onClose()
        }
      }}
      onCancel={event => {event.preventDefault(); onClose()}}
      onClick={event => {if (dismissOnBackdrop && event.target === event.currentTarget) onClose()}}/>}>
    {children}
  </DialogPrimitive>
}

export function Dialog({title, onClose, children, className, closeLabel = 'Schließen', guardEscape}: {
  title: string, onClose: () => void, children: ReactNode, className?: string, closeLabel?: string, guardEscape?: boolean,
}) {
  const heading = useId()
  return <DialogSurface labelledBy={heading} onClose={onClose} dismissOnBackdrop guardEscape={guardEscape}
    className={cn('modal tw:w-[min(550px,96vw)] tw:max-h-[94dvh] tw:rounded-[16px] tw:border-none tw:p-0 tw:text-inherit tw:[box-shadow:0_25px_85px_#0e233436]', className)}>
    <div data-slot="dialog-content" className="modal-body tw:p-[24px]">
      <div className="modal-head"><h2 id={heading}>{title}</h2><Button variant="ghost" aria-label={closeLabel} onPress={onClose}><X/></Button></div>
      {children}
    </div>
  </DialogSurface>
}

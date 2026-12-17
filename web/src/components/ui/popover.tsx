import { useEffect, useId, useLayoutEffect, useRef, useState, type ComponentProps, type ReactNode } from 'react'
import { Button as Trigger } from 'react-aria-components/Button'
import { Group } from 'react-aria-components/Group'
import { cn } from '@/lib/utils'
import { buttonVariants } from './button'

const popoverStyles = 'pop-content tw:absolute tw:top-[calc(100%+7px)] tw:z-[15] tw:max-h-[min(65dvh,520px)] tw:min-w-[200px] tw:overflow-auto tw:rounded-[11px] tw:border tw:border-solid tw:border-(--line) tw:bg-background tw:p-[5px] tw:whitespace-nowrap tw:[box-shadow:var(--floating)]'

export function PopoverContent({className, ...props}: Omit<ComponentProps<typeof Group>, 'className'> & {className?: string}) {
  return <Group data-slot="popover-content" className={cn(popoverStyles, className)} {...props}/>
}

// Keep the panel inside its toolbar or sidebar so it shares the local focus boundary and responsive placement.
export function Popover({button, label, children, className, align = 'right', variant = 'outline'}: {
  button: ReactNode, label: string, children: (close: () => void) => ReactNode, className?: string, align?: 'right'|'left', variant?: 'outline'|'unstyled',
}) {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  const panel=useId()
  const keyboard=useRef(false)
  const dismiss=()=>{
    setOpen(false)
    ref.current?.querySelector('button')?.focus()
  }
  useLayoutEffect(()=>{
    if(open && keyboard.current) {
      ref.current?.querySelector<HTMLElement>('.pop-content :is(a[href],button:enabled,input:enabled)')?.focus()
    }
  },[open])
  useEffect(() => {
    if (!open) return
    const pointer = (e: PointerEvent) => {if (!ref.current?.contains(e.target as Node)) setOpen(false)}
    document.addEventListener('pointerdown', pointer)
    return () => {
      document.removeEventListener('pointerdown', pointer)
    }
  }, [open])
  return <div className="popover tw:relative tw:shrink-0" data-slot="popover" ref={ref} onKeyDown={e=>{
    if(open && e.key==='Escape') {
      e.preventDefault()
      e.stopPropagation()
      dismiss()
    }
  }} onBlur={e => {
    if (e.relatedTarget && !e.currentTarget.contains(e.relatedTarget)) setOpen(false)
  }}>
    <Trigger type="button" data-slot="popover-trigger"
      className={cn(variant === 'outline' && buttonVariants({variant}), className)} aria-label={label} aria-expanded={open}
      aria-controls={open ? panel : undefined} onPress={event=>{
        keyboard.current=event.pointerType === 'keyboard' || event.pointerType === 'virtual'
        setOpen(o=>!o)
      }}>{button}</Trigger>
    {open && <PopoverContent id={panel} aria-label={label} className={align}>
      {children(dismiss)}
    </PopoverContent>}
  </div>
}

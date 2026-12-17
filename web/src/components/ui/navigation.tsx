import type { ComponentProps, KeyboardEvent } from 'react'
import { cn } from '@/lib/utils'

export function Sidebar({ className, onDismiss, ...props }: ComponentProps<'aside'> & { onDismiss?: () => void }) {
  return <>
    {onDismiss && <div className="scrim" aria-hidden="true" onClick={onDismiss}/>}
    <aside data-slot="sidebar" className={cn(
      'tw:z-[12] tw:flex tw:w-[244px] tw:max-w-full tw:flex-none tw:flex-col tw:[border-right:1px_solid_var(--line)] tw:bg-[#f8f9fc]', className,
    )} {...props}/>
  </>
}

function moveFocus(event: KeyboardEvent<HTMLElement>) {
  if(event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return
  const buttons=Array.from(event.currentTarget.querySelectorAll('button'))
  const index=buttons.indexOf(event.target as HTMLButtonElement)
  if(index<0) return
  const step=event.key==='ArrowDown'?1:event.key==='ArrowUp'?-1:0
  const dest=event.key==='Home'?0:event.key==='End'?buttons.length-1:
    step?(index+step+buttons.length)%buttons.length:undefined
  if(dest===undefined)return
  event.preventDefault()
  buttons[dest].focus()
}

export function Navigation({ keyboard, className, ...props }: ComponentProps<'nav'> & { keyboard?: boolean }) {
  return <nav data-slot="navigation" onKeyDown={keyboard ? moveFocus : undefined} className={cn('tw:grid tw:gap-[4px]', className)} {...props}/>
}

export function Pagination({ className, ...props }: ComponentProps<'nav'>) {
  return <nav data-slot="pagination" className={cn(
    'directory-pages tw:my-[16px] tw:flex tw:items-center tw:justify-center tw:gap-[14px]', className,
  )} {...props}/>
}

export function Kbd({ className, ...props }: ComponentProps<'kbd'>) {
  return <kbd data-slot="kbd" className={cn(
    'tw:ml-auto tw:flex tw:items-center tw:gap-[3px] tw:rounded-[5px] tw:border tw:border-solid tw:border-[#e8ebf1] tw:bg-[#f8f9fc] tw:px-[4px] tw:py-[2px] tw:text-[11px] tw:font-[500] tw:text-[#768094]', className,
  )} {...props}/>
}

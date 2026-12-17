import type { ComponentProps } from 'react'
import { cn } from '@/lib/utils'
import { cardStyles } from './card'

// Native details keeps fields mounted, supports find-in-page and fires the original toggle event.
export function Disclosure({ card, className, ...props }: ComponentProps<'details'> & { card?: boolean }) {
  return <details data-slot="disclosure" className={cn(card && cardStyles, className)} {...props}/>
}

export function DisclosureTrigger({ className, ...props }: ComponentProps<'summary'>) {
  return <summary data-slot="disclosure-trigger" className={cn('tw:cursor-pointer tw:focus-visible:outline-ring', className)} {...props}/>
}

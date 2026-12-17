import type { ComponentProps } from 'react'
import { cn } from '@/lib/utils'

export function Toast({ className, ...props }: ComponentProps<'div'>) {
  return <div data-slot="toast" role="status" className={cn(
    'toast tw:fixed tw:bottom-[22px] tw:left-1/2 tw:z-50 tw:flex tw:[transform:translateX(-50%)] tw:items-center tw:gap-[10px] tw:rounded-[10px] tw:bg-[#142036] tw:px-[20px] tw:py-[12px] tw:text-white tw:[box-shadow:var(--floating)]', className,
  )} {...props}/>
}

// Native elements preserve the module-specific track and fill styles.
export function Progress({ className, ...props }: ComponentProps<'progress'>) {
  return <progress data-slot="progress" className={cn('tw:accent-primary', className)} {...props}/>
}

export function Meter({ className, ...props }: ComponentProps<'meter'>) {
  return <meter data-slot="meter" className={cn('tw:max-w-full', className)} {...props}/>
}

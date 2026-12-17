import type { LucideIcon } from 'lucide-react'
import type { ComponentProps } from 'react'
import { cn } from '@/lib/utils'

export function Empty({ icon: Icon, children, className, ...props }: ComponentProps<'div'> & { icon: LucideIcon }) {
  return <div data-slot="empty"
    className={cn('empty tw:flex tw:min-h-[200px] tw:flex-col tw:items-center tw:justify-center tw:gap-[16px] tw:rounded-[12px] tw:border tw:border-dashed tw:border-border tw:bg-[#fbfcfe] tw:px-[16px] tw:py-[48px] tw:text-center tw:text-muted-foreground', className)}
    {...props}>
    <Icon aria-hidden size={28}/>{children}
  </div>
}

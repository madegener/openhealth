import { AlertCircle } from 'lucide-react'
import type { ComponentProps } from 'react'
import { cn } from '@/lib/utils'

export function Alert({ children, className, ...props }: ComponentProps<'div'>) {
  return <div data-slot="alert" role="alert"
    className={cn('error tw:flex tw:items-center tw:gap-[8px] tw:rounded-control tw:bg-[#fff0f2] tw:p-[11px] tw:text-[13px] tw:text-[#b7263a]', className)}
    {...props}>
    <AlertCircle aria-hidden size={16}/>{children}
  </div>
}

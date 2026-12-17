import type { ComponentProps } from 'react'
import { cn } from '@/lib/utils'
import { fieldStyles } from './input'

// Keep native option values, keyboard behavior and form registration.
export function NativeSelect({className, ...props}: ComponentProps<'select'>) {
  return <select data-slot="native-select"
    className={cn(fieldStyles, 'tw:cursor-pointer tw:pr-[6px] tw:text-ellipsis', className)} {...props}/>
}

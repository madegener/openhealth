import { Check, Minus } from 'lucide-react'
import type { ComponentProps, ReactNode } from 'react'
import { Checkbox as CheckboxPrimitive } from 'react-aria-components/Checkbox'
import { labelStyles } from './field'
import { cn } from '@/lib/utils'

type Props = Omit<ComponentProps<typeof CheckboxPrimitive>, 'className' | 'children'> & {
  className?: string
  children: ReactNode
}

export function Checkbox({ children, className, ...props }: Props) {
  return <CheckboxPrimitive data-slot="checkbox" className={cn(labelStyles,
    'tw:flex tw:cursor-pointer tw:items-center tw:gap-[11px] tw:data-disabled:cursor-default tw:data-disabled:opacity-55 tw:data-focus-visible:outline-2 tw:data-focus-visible:outline-[#639dff]', className,
  )} {...props}>
    {({ isSelected, isIndeterminate }) => {
      const Icon = isIndeterminate ? Minus : Check
      return <>
        <span aria-hidden data-slot="checkbox-indicator" className={cn(
          'tw:grid tw:size-[15px] tw:place-items-center tw:rounded-[4px] tw:border tw:border-solid tw:border-[var(--accent,var(--primary))]',
          isSelected || isIndeterminate ? 'tw:bg-[var(--accent,var(--primary))] tw:text-white' : 'tw:text-transparent',
        )}><Icon size={12} className="tw:stroke-[3]"/></span>
        {children}
      </>
    }}
  </CheckboxPrimitive>
}

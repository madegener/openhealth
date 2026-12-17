import type { ComponentProps } from 'react'
import { Group } from 'react-aria-components/Group'
import { cn } from '@/lib/utils'

export function ButtonGroup({ className, ...props }: Omit<ComponentProps<typeof Group>, 'className'> & { className?: string }) {
  return <Group data-slot="button-group" className={cn(
    'tabs tw:mt-[15px] tw:mb-[26px] tw:flex tw:gap-[25px] tw:overflow-auto tw:[border-bottom:1px_solid_var(--line)]', className,
  )} {...props}/>
}

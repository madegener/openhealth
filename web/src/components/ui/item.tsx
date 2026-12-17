import type { ComponentProps } from 'react'
import { cn } from '@/lib/utils'
import { Button } from './button'
import { panelStyles } from './card'

export function ItemGroup({ as: Tag = 'div', className, ...props }: Omit<ComponentProps<'section'>, 'ref'> & { as?: 'div' | 'dl' | 'ol' | 'ul' }) {
  return <Tag data-slot="item-group" className={cn('list', panelStyles, className)} {...props}/>
}

export const rowStyles = 'table-row tw:grid tw:min-h-[58px] tw:w-full tw:items-center tw:gap-[12px] tw:[border-top:1px_solid_var(--line)] tw:text-[color:var(--charcoal)] tw:px-[18px] tw:py-[10px] tw:text-left tw:text-[13.5px] tw:wrap-anywhere'

type ItemProps = Pick<ComponentProps<'div'>, 'children' | 'className' | 'aria-label' | 'aria-hidden'> & {
  onPress?: () => void
}

export function Item({ onPress, className, ...props }: ItemProps) {
  const styles = cn(rowStyles, className)
  return onPress
    ? <Button variant="plain" data-slot="item" onPress={onPress} className={styles} {...props}/>
    : <div data-slot="item" className={styles} {...props}/>
}

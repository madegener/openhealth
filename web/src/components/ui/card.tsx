import type { ComponentProps } from 'react'
import { cn } from '@/lib/utils'

export const panelStyles = 'tw:overflow-hidden tw:rounded-[12px] tw:border tw:border-solid tw:border-(--line) tw:bg-background tw:[box-shadow:var(--shadow)]'
export const cardStyles = cn('card tw:mb-[14px] tw:p-[22px] tw:wrap-anywhere', panelStyles)

const variants = {
  default: cardStyles,
  operations: 'ops-card tw:grid tw:min-w-0 tw:content-start tw:gap-[12px] tw:rounded-[12px] tw:border tw:border-solid tw:border-border tw:bg-[var(--surface,#fff)] tw:p-[20px]',
  pilot: 'pilot-card tw:min-w-0 tw:rounded-[14px] tw:border tw:border-solid tw:border-border tw:bg-background tw:p-[clamp(16px,2.1vw,26px)] tw:[box-shadow:var(--shadow)]',
}

export function Card({ as: Tag = 'div', variant = 'default', className, ...props }: ComponentProps<'div'> & {
  as?: 'div' | 'article' | 'section', variant?: keyof typeof variants,
}) {
  return <Tag data-slot="card" data-variant={variant} className={cn(variants[variant], className)} {...props}/>
}

export function SectionHeader({ as: Tag = 'div', className, ...props }: ComponentProps<'div'> & { as?: 'div' | 'header' }) {
  return <Tag data-slot="section-header" className={cn(
    'section-head tw:mb-[20px] tw:flex tw:items-center tw:justify-between tw:gap-[10px]', className,
  )} {...props}/>
}

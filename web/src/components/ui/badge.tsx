import { cva, type VariantProps } from 'class-variance-authority'
import type { ComponentProps } from 'react'
import { cn } from '@/lib/utils'

const badgeVariants = cva(
  'chip tw:inline-flex tw:shrink-0 tw:items-center tw:justify-center tw:rounded-[7px] tw:px-[9px] tw:py-[4px] tw:text-[12px] tw:font-[560] tw:bg-[var(--fill,#f1f3f8)] tw:text-[color:var(--ink,var(--muted))]',
  { variants: { variant: { default: '', blue: 'blue', green: 'green', violet: 'violet', orange: 'orange', pink: 'pink', red: 'red' } } },
)

export function Badge({ variant = 'default', as: Tag = 'span', className, ...props }: ComponentProps<'span'> & { as?: 'span' | 'code' } & VariantProps<typeof badgeVariants>) {
  return <Tag data-slot="badge" data-variant={variant} className={cn(badgeVariants({variant}), className)} {...props}/>
}

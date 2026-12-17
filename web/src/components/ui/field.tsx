import type { ComponentProps } from 'react'
import { Label as LabelPrimitive } from 'react-aria-components/Label'
import { cn } from '@/lib/utils'
import { buttonVariants } from './button'
import { cardStyles } from './card'

// Use a native form boundary for requestSubmit, FormData and React Hook Form refs.
export const fieldGrid = 'form-grid tw:grid tw:grid-cols-2 tw:gap-[16px]'

export function Form({ layout, className, ...props }: ComponentProps<'form'> & { layout?: 'grid' | 'card' }) {
  return <form data-slot="form" className={cn(layout === 'grid' && fieldGrid, layout === 'card' && cardStyles, className)} {...props}/>
}

export function FieldGroup({ className, ...props }: ComponentProps<'div'>) {
  return <div data-slot="field-group" className={cn(fieldGrid, className)} {...props}/>
}

export function FieldSet({ columns, className, ...props }: ComponentProps<'fieldset'> & { columns?: boolean }) {
  return <fieldset data-slot="fieldset" className={cn(columns && fieldGrid, className)} {...props}/>
}

export const labelStyles = 'tw:min-w-0 tw:text-[13px] tw:font-[550] tw:text-[color:var(--charcoal)]'

export function Label({ className, button, ...props }: ComponentProps<typeof LabelPrimitive> & {
  button?: 'default' | 'outline'
}) {
  return <LabelPrimitive data-slot="label" className={cn(button ? buttonVariants({variant:button}) : labelStyles, className)} {...props}/>
}

export function FormActions({ as: Tag = 'footer', className, ...props }: Omit<ComponentProps<'footer'>, 'ref'> & { as?: 'footer' | 'div' }) {
  return <Tag data-slot="form-actions" className={cn(
    'actions tw:col-span-full tw:flex tw:items-center tw:justify-between tw:gap-[10px] tw:[border-top:1px_solid_var(--line)] tw:bg-[#fafbfd] tw:px-[24px] tw:py-[16px]', className,
  )} {...props}/>
}

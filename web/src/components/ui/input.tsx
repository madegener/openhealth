import type { ComponentProps } from 'react'
import { Input as InputPrimitive } from 'react-aria-components/Input'
import { composeRenderProps } from 'react-aria-components/composeRenderProps'
import { cn } from '@/lib/utils'

const fieldStyles = 'tw:w-full tw:min-w-0 tw:min-h-field tw:rounded-control tw:border tw:border-solid tw:border-input tw:bg-background tw:px-[11px] tw:py-[8px] tw:text-[14px] tw:font-[430] tw:text-field tw:placeholder:text-(--soft)'

function Input({ className, ...props }: ComponentProps<typeof InputPrimitive>) {
  return <InputPrimitive data-slot="input"
    className={composeRenderProps(className, value => cn(fieldStyles, value))} {...props}/>
}

export { Input, fieldStyles }

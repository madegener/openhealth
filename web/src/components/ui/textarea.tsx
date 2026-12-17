import type { ComponentProps } from 'react'
import { TextArea as TextareaPrimitive } from 'react-aria-components/TextArea'
import { composeRenderProps } from 'react-aria-components/composeRenderProps'
import { cn } from '@/lib/utils'
import { fieldStyles } from './input'

export function Textarea({ className, ...props }: ComponentProps<typeof TextareaPrimitive>) {
  return <TextareaPrimitive data-slot="textarea"
    className={composeRenderProps(className, value => cn(fieldStyles, 'tw:resize-y tw:leading-[1.55]', value))}
    {...props}/>
}

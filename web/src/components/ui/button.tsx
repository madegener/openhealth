import { cva, type VariantProps } from 'class-variance-authority'
import type { ComponentProps } from 'react'
import { Button as ButtonPrimitive } from 'react-aria-components/Button'
import { ToggleButton } from 'react-aria-components/ToggleButton'
import { Link as LinkPrimitive } from 'react-aria-components/Link'
import { cn } from '@/lib/utils'

// shadcn/ui aria-nova. Keep the existing class hooks for responsive and module styles.
const buttonVariants = cva('', {
  variants: {
    variant: {
      plain: '',
      default: 'btn primary tw:bg-primary tw:text-primary-foreground tw:border-primary-border tw:[box-shadow:var(--primary-shadow)]',
      outline: 'btn tw:bg-background tw:text-button tw:border-border tw:[box-shadow:var(--shadow)]',
      ghost: 'icon tw:text-muted-foreground',
      link: 'link tw:text-primary tw:text-[13px] tw:font-[530]',
    },
    size: {
      plain: '',
      default: 'tw:h-button tw:gap-[8px] tw:rounded-control tw:border tw:border-solid tw:px-[13px] tw:whitespace-nowrap tw:text-[13px] tw:font-[540]',
      icon: 'tw:size-[34px] tw:rounded-control',
      'icon-xs': 'tiny tw:size-[25px] tw:rounded-[5px]',
      inline: 'tw:gap-[4px]',
    },
  },
  compoundVariants: [
    { size: ['default', 'icon', 'icon-xs', 'inline'], className: 'tw:inline-flex tw:shrink-0 tw:items-center tw:justify-center' },
  ],
  defaultVariants: { variant: 'default', size: 'default' },
})

type Variants = VariantProps<typeof buttonVariants> & { className?: string }

function defaultSize(variant: Variants['variant']) {
  if (variant === 'plain') return 'plain'
  return variant === 'link' ? 'inline' : variant === 'ghost' ? 'icon' : 'default'
}

function Button({ variant = 'default', size = defaultSize(variant), className, title, ...props }:
  Omit<ComponentProps<typeof ButtonPrimitive>, 'className'> & Variants & { title?: string }) {
  return <ButtonPrimitive data-slot="button" data-variant={variant} data-size={size}
    render={title ? attrs => <button {...attrs} title={title}/> : undefined}
    className={cn(buttonVariants({ variant, size }), className)} {...props}/>
}

function LinkButton({ variant = 'default', size = defaultSize(variant), className, ...props }:
  Omit<ComponentProps<typeof LinkPrimitive>, 'className'> & Variants) {
  return <LinkPrimitive data-slot="button" data-variant={variant} data-size={size}
    className={cn(buttonVariants({ variant, size }), className)} {...props}/>
}

function Toggle({ variant = 'outline', size = defaultSize(variant), className, ...props }:
  Omit<ComponentProps<typeof ToggleButton>, 'className'> & Variants) {
  return <ToggleButton data-slot="toggle" data-variant={variant} data-size={size}
    className={cn(buttonVariants({ variant, size }), className)} {...props}/>
}

export { Button, LinkButton, Toggle, buttonVariants }

import { cn } from '@/lib/utils'

export function Avatar({ name, size = 34, className }: { name: string, size?: number, className?: string }) {
  const parts = name.replace(/^Dr\.\s*/i, '').split(/\s+/)
  const initials = parts.map(w => w[0]).slice(0, 2).join('').toUpperCase()
  const hue = [217, 267, 171, 26, 335, 195][(initials.charCodeAt(0) + initials.charCodeAt(1) || 0) % 6]
  return <span aria-hidden="true" data-slot="avatar"
    className={cn('avatar tw:inline-flex tw:shrink-0 tw:items-center tw:justify-center tw:rounded-full tw:font-[650] tw:tracking-[-.02em]', className)}
    style={{width: size, height: size, fontSize: size * .34, background: 'hsl(' + hue + ' 76% 93%)', color: 'hsl(' + hue + ' 60% 35%)'}}>
    {initials}
  </span>
}

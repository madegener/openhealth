import type { ReactNode } from 'react'
import { Alert } from './alert'
import { Spinner } from './spinner'

export function Loading({ error, children = 'Wird geladen …' }: { error?: string, children?: ReactNode }) {
  return <div data-slot="loading" role="status"
    className="loading tw:flex tw:items-center tw:justify-center tw:gap-[8px] tw:px-[16px] tw:py-[48px] tw:text-center tw:text-muted-foreground">
    {error ? <Alert>{error}</Alert> : <><Spinner size={20}/>{children}</>}
  </div>
}

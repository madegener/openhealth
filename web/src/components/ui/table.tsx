import type { ComponentProps } from 'react'
import { cn } from '@/lib/utils'

export function Table({ className, ...props }: ComponentProps<'table'>) {
  return <table data-slot="table" className={cn('tw:w-full tw:border-collapse', className)} {...props}/>
}

export function TableHead(props: ComponentProps<'th'>) {
  return <th data-slot="table-head" scope="col" {...props}/>
}

export function TableRow(props: ComponentProps<'tr'>) {
  return <tr data-slot="table-row" {...props}/>
}

export function TableCell(props: ComponentProps<'td'>) {
  return <td data-slot="table-cell" {...props}/>
}

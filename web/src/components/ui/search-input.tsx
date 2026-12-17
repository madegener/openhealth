import { Search } from 'lucide-react'
import type { ComponentProps } from 'react'
import { Input } from './input'

export function SearchInput(props: ComponentProps<typeof Input>) {
  return <div data-slot="search-input" className="field-search tw:relative tw:w-full">
    <Search aria-hidden className="tw:pointer-events-none tw:absolute tw:top-1/2 tw:left-[12px] tw:w-[17px] tw:-translate-y-1/2 tw:text-muted-foreground"/>
    <Input type="search" autoComplete="off" {...props}/>
  </div>
}

import { useEffect, useState, type ComponentProps } from 'react'
import type { LucideIcon } from 'lucide-react'
import { SearchInput } from './search-input'
import { cn } from '@/lib/utils'

export function CommandList({ className, ...props }: ComponentProps<'div'>) {
  return <div data-slot="command-list" role="listbox" className={cn('tw:overflow-auto', className)} {...props}/>
}

// The input owns keyboard focus via aria-activedescendant. Pointer presses must not blur it.
export function CommandItem({ className, ...props }: ComponentProps<'button'>) {
  return <button data-slot="command-item" type="button" role="option" tabIndex={-1}
    onMouseDown={event => event.preventDefault()} className={cn('tw:text-left', className)} {...props}/>
}

type Action = { label: string, icon: LucideIcon, hint: string, run: () => void }

export function Command({ id, label, placeholder, help, resultsLabel, value, onChange, actions, empty }: {
  id: string, label: string, placeholder: string, help: string, resultsLabel: string,
  value: string, onChange: (value: string) => void, actions: Action[], empty: string,
}) {
  const [selected, select] = useState(0)
  const active = selected < actions.length ? selected : 0
  useEffect(() => {
    if (active) document.getElementById(id + '-' + active)?.scrollIntoView({block:'nearest'})
    else document.getElementById(id + '-results')?.scrollTo(0, 0)
  }, [active, id])
  return <>
    <SearchInput type="text" data-focus maxLength={120} aria-label={label} role="combobox" aria-expanded="true"
      aria-autocomplete="list" aria-controls={id + '-results'} aria-describedby={id + '-help'}
      aria-activedescendant={actions[active] ? id + '-' + active : undefined} placeholder={placeholder}
      value={value} onChange={event => { onChange(event.target.value); select(0) }}
      onKeyDown={event => {
        if (event.nativeEvent.isComposing) return
        if (event.key === 'Enter') { event.preventDefault(); actions[active]?.run() }
        if (actions.length && ['ArrowDown','ArrowUp'].includes(event.key)) {
          event.preventDefault()
          select((active + (event.key === 'ArrowDown' ? 1 : -1) + actions.length) % actions.length)
        }
      }}/>
    <small id={id + '-help'}>{help}</small>
    <CommandList className="commands" aria-label={resultsLabel} id={id + '-results'}>
      {actions.map(({label, icon:Icon, run, hint}, index) => <CommandItem key={index}
        id={id + '-' + index} aria-selected={index === active} className={index === active ? 'chosen' : ''} onClick={run}>
        <Icon/><span>{label}</span><small>{hint}</small>
      </CommandItem>)}
    </CommandList>
    {!actions.length && <p role="status">{empty}</p>}
  </>
}

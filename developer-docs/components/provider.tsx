'use client'

import type { ReactNode } from 'react'
import { RootProvider } from 'fumadocs-ui/provider/next'
import { useStaticSearch } from 'fumadocs-core/search/client'
import {
  SearchDialog, SearchDialogHeader, SearchDialogOverlay, SearchDialogIcon,
  SearchDialogContent, SearchDialogInput, SearchDialogList, SearchDialogClose
} from 'fumadocs-ui/components/dialog/search'
import type { SharedProps } from 'fumadocs-ui/contexts/search'

function StaticSearch(props: SharedProps) {
  const search = useStaticSearch({ from: '/search.json' })
  return <SearchDialog {...props} {...search} onOpenChange={open => {
    if (!open) search.onSearchChange('')
    props.onOpenChange(open)
  }}>
    <SearchDialogOverlay />
    <SearchDialogContent>
      <SearchDialogHeader><SearchDialogIcon /><SearchDialogInput /><SearchDialogClose /></SearchDialogHeader>
      <SearchDialogList defaultItems={[
        { type: 'page', id: 'demo', content: 'Run the demo', url: '/start/demo/' },
        { type: 'page', id: 'sdk', content: 'Build your first module', url: '/modules/quickstart/' },
        { type: 'page', id: 'api', content: 'API reference', url: '/api/reference/' },
      ]} />
    </SearchDialogContent>
  </SearchDialog>
}

export function Provider({ children }: { children: ReactNode }) {
  return <RootProvider search={{ SearchDialog: StaticSearch }}>{children}</RootProvider>
}

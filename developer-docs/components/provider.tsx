'use client'

import { usePathname } from 'next/navigation'
import type { ReactNode } from 'react'
import { RootProvider } from 'fumadocs-ui/provider/next'
import { useStaticSearch } from 'fumadocs-core/search/client'
import {
  SearchDialog, SearchDialogHeader, SearchDialogOverlay, SearchDialogIcon,
  SearchDialogContent, SearchDialogInput, SearchDialogList, SearchDialogClose
} from 'fumadocs-ui/components/dialog/search'
import type { SharedProps } from 'fumadocs-ui/contexts/search'

const de = {
  'Next Page(pagination)': 'Weiter',
  'Previous Page(pagination)': 'Zurück',
  'Search(search dialog)': 'Dokumentation durchsuchen',
  'Search(search trigger)': 'Suchen',
  'Open Search(search trigger)(aria-label)': 'Suche öffnen',
  'Close Search(search dialog)(aria-label)': 'Suche schließen',
  'No results found(search dialog)': 'Keine Treffer',
  'Search failed(search dialog)': 'Suche fehlgeschlagen',
  'Skip to Content(skip link)': 'Zum Inhalt',
  'Light(theme switcher)(aria-label)': 'Hell',
  'Dark(theme switcher)(aria-label)': 'Dunkel',
  'Toggle Theme(theme switcher)(aria-label)': 'Farbschema wechseln',
  'Show Sidebar(sidebar)': 'Navigation zeigen',
  'Hide Sidebar(sidebar)': 'Navigation ausblenden',
  'Open Sidebar(aria-label)': 'Navigation öffnen',
  'Close Sidebar(aria-label)': 'Navigation schließen',
  'Open Sidebar(sidebar)(aria-label)': 'Navigation öffnen',
  'Close Sidebar(sidebar)(aria-label)': 'Navigation schließen',
  'Collapse Sidebar(sidebar)(aria-label)': 'Navigation einklappen',
  'Copy Text(code block)(aria-label)': 'Text kopieren',
  'Copied Text(code block)(aria-label)': 'Text kopiert',
}

function useGerman() {
  const path = usePathname()
  return path === '/germany' || path.startsWith('/germany/')
}

function StaticSearch(props: SharedProps) {
  const german = useGerman()
  const search = useStaticSearch({ from: '/search.json' })
  return <SearchDialog {...props} {...search} onOpenChange={open => {
    if (!open) search.onSearchChange('')
    props.onOpenChange(open)
  }}>
    <SearchDialogOverlay />
    <SearchDialogContent>
      <SearchDialogHeader><SearchDialogIcon /><SearchDialogInput /><SearchDialogClose /></SearchDialogHeader>
      <SearchDialogList defaultItems={german ? [
        { type: 'page', id: 'checklist', content: 'Prüfliste und Nachweise', url: '/germany/' },
        { type: 'page', id: 'kbv', content: 'KBV-Zertifizierung', url: '/germany/kbv/' },
        { type: 'page', id: 'hmv', content: 'Heilmittelverordnung und Muster 13', url: '/germany/hmv/' },
      ] : [
        { type: 'page', id: 'demo', content: 'Run the demo', url: '/start/demo/' },
        { type: 'page', id: 'sdk', content: 'Build your first module', url: '/modules/quickstart/' },
        { type: 'page', id: 'api', content: 'API reference', url: '/api/reference/' },
      ]} />
    </SearchDialogContent>
  </SearchDialog>
}

export function Provider({ children }: { children: ReactNode }) {
  const german = useGerman()
  return <RootProvider i18n={{ translations: german ? de : undefined }} search={{ SearchDialog: StaticSearch }}>{children}</RootProvider>
}

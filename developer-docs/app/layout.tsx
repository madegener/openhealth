import type { ReactNode } from 'react'
import { DocsLayout } from 'fumadocs-ui/layouts/docs'
import { Provider } from '@/components/provider'
import { source, origin } from '@/lib/source'
import './globals.css'

export const metadata = {
  metadataBase: new URL(origin),
  title: { default: 'OpenHealth Developer Docs', template: '%s | OpenHealth Docs' },
}

export default function Layout({ children }: { children: ReactNode }) {
  return <html lang="en" suppressHydrationWarning>
    <body className="flex flex-col min-h-screen">
      <Provider>
        <DocsLayout tree={source.getPageTree()} tabs={false} nav={{ title:
          <span className="brand"><img src="/openhealth.svg" width="29" height="29" alt="" />OpenHealth <span>Docs</span></span>
        }}>
          {children}
        </DocsLayout>
      </Provider>
    </body>
  </html>
}

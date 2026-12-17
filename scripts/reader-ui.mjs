// SPDX-License-Identifier: AGPL-3.0-only
// Explicit allowlist for rebuilding offline readers from the distributed sources.
export const readerUiSources = [
  'scripts/reader-ui.mjs','web/src/lib/utils.ts',
  ...['button','card','disclosure','field','input','navigation'].map(name=>'web/src/components/ui/'+name+'.tsx'),
]

export const readerLicenses = ['react','react-dom','scheduler','lucide-react','zod','cn',
  'class-variance-authority','clsx','react-aria','react-aria-components','react-stately']

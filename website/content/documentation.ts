const configuredDocs = process.env.OPENHEALTH_DOCS_URL?.trim()
export const docs = configuredDocs?.startsWith('https://')
  ? configuredDocs.replace(/\/+$/, '') + '/'
  : 'https://docs.openhealth.whatifthis.works/'

export const offlineGuide = docs + 'start/offline/'

// Keep links to the former developer-page sections usable after the move.
export const walkthroughs = {
  praxiswechsel: offlineGuide + '#document-handover',
  home: offlineGuide + '#appointment-question',
  terminfragen: offlineGuide + '#patient-app',
  haushalt: offlineGuide + '#rescheduled-pickup',
  regel: offlineGuide + '#departure-rule',
  entlassung: offlineGuide + '#hospital-discharge',
  uebersicht: offlineGuide + '#patient-view',
  landesmodule: offlineGuide + '#country-profiles',
  'landesmodul-sdk': offlineGuide + '#profile-changes',
}

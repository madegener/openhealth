import { choices, contributions, features, perspectives, practice } from '../content/survey.ts'
import type { Entry } from './survey-admin.ts'

export const groups = [
  ['alle', 'Alle Kontakte'],
  ['gruendung', 'Gründung'],
  ['mitglied', 'Mitgliedschaft'],
  ['test', 'Testinteresse (Ja)'],
  ['mitarbeit', 'Mitarbeit'],
  ['entwicklung', 'Code oder Schnittstellen'],
] as const

export function contactList(entries: Entry[], group = 'alle') {
  // Entries arrive newest first. Show each address once with its latest opt-in.
  const seen = new Set<string>()
  return entries.filter(row => {
    const key = row.email.trim().toLowerCase()
    if (!row.contact || !key || seen.has(key)) return false
    seen.add(key)
    if (group === 'gruendung') return row.cooperative === choices.cooperative[0]
    if (group === 'mitglied') return row.cooperative === choices.cooperative[1]
    if (group === 'test') return row.testing === 'Ja'
    if (group === 'mitarbeit') return !!row.contributions?.length
    if (group === 'entwicklung') return row.contributions?.includes(contributions[0])
    return group === 'alle'
  })
}

// Earlier questionnaires always displayed the practice questions.
export function practiceResponses(entries: Entry[]) {
  return entries.filter(row => row.perspectives === undefined || row.perspectives.includes(practice))
}

export function selectionCounts(entries: Entry[], field: 'perspectives' | 'contributions') {
  const options = field === 'perspectives' ? perspectives : contributions
  return [
    ...options.map(label => ({
      label, count: entries.filter(row => row[field]?.some(value => value === label)).length,
    })),
    { label: 'Keine Angabe', count: entries.filter(row => !row[field]?.length).length },
  ]
}

export function distribution(entries: Entry[], field: keyof typeof choices) {
  return [...choices[field], ''].map(value => ({
    label: value || 'Keine Angabe',
    count: entries.filter(row => row[field] === value).length,
  }))
}

export function featureCounts(entries: Entry[]) {
  return [
    ...features.map(label => ({ label, count: entries.filter(row => row.features.includes(label)).length })),
    { label: 'Eigene Vorschläge', count: entries.filter(row => row.extra).length },
  ].sort((a, b) => b.count - a.count)
}

function cell(value: string) {
  // Quote delimiters and protect spreadsheet users against formula-like input.
  const prefix = /^[\s\u0000-\u001f]*[=+@\-＝＋＠－]/u.test(value) || /^[\t\r\n]/.test(value) ? "'" : ''
  return '"' + prefix + value.replaceAll('"', '""') + '"'
}

export function reportCsv(entries: Entry[], contacts: boolean, group = 'alle') {
  const header = contacts
    ? ['Eingang (UTC)', 'E-Mail', 'Bereich und Rolle', 'Testinstallation', 'Genossenschaft', 'Perspektiven', 'Mitarbeit']
    : ['Eingang (UTC)', 'Bereich und Rolle', 'Praxissoftware', 'Monatskosten', 'Ärgernisse', 'Wechselhindernisse',
       'Funktionen', 'Weitere Funktion', 'Bedarf', 'Testinstallation', 'Zahlungsbereitschaft', 'Genossenschaft', 'Kommentar',
       'Perspektiven', 'Mitarbeit', 'Wünsche', 'Einstieg in die Entwicklung']
  const rows = (contacts ? contactList(entries, group) : entries).map(row => {
    const date = new Date(row.created).toISOString()
    const interests = [row.perspectives?.join(', ') ?? '', row.contributions?.join(', ') ?? '']
    return contacts
      ? [date, row.email, row.role, row.testing, row.cooperative, ...interests]
      : [date, row.role, row.software, row.cost, row.pain, row.barrier, row.features.join(', '), row.extra,
         row.need, row.testing, row.services, row.cooperative, row.comment, ...interests, row.goal ?? '', row.developer ?? '']
  })
  return '\uFEFF' + [header, ...rows].map(row => row.map(cell).join(';')).join('\r\n') + '\r\n'
}

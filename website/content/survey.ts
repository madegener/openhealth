import { z } from 'zod'

export const features = [
  'Terminplanung', 'Patientenakte', 'Dokumentation', 'Abrechnung',
  'Online-Termine', 'Verordnungen', 'TI und KIM', 'Datenimport und Export',
  'Aufgaben im Team', 'Berichte und Briefe', 'Geräteanbindung', 'Patientenportal',
] as const

export const choices = {
  cost: ['Kostenlos', 'Unter 50 €', '50 bis unter 100 €', '100 bis unter 250 €', '250 bis unter 500 €', 'Ab 500 €', 'Weiß ich nicht'],
  need: ['Sehr hilfreich', 'Eher hilfreich', 'Eher nicht hilfreich', 'Gar nicht hilfreich', 'Kann ich noch nicht beurteilen'],
  testing: ['Ja', 'Vielleicht', 'Nein'],
  services: ['Ja', 'Je nach Preis und Leistung', 'Nein', 'Kann ich nicht entscheiden'],
  cooperative: ['Ich würde bei der Gründung mitarbeiten', 'Ich könnte mir eine Mitgliedschaft vorstellen',
    'Ich finde die Idee gut, möchte aber kein Mitglied werden', 'Ich bevorzuge eine andere Lösung', 'Ich bin noch unentschieden'],
} as const

export const questions = {
  role: 'In welchem Bereich arbeitest du und was ist deine Rolle?',
  software: 'Welche Praxissoftware nutzt ihr aktuell?',
  cost: 'Was kostet sie eure Praxis ungefähr pro Monat?',
  pain: 'Was nervt euch im Alltag am meisten?',
  barrier: 'Was hält euch von einem Wechsel ab?',
  features: 'Welche fünf Funktionen sind für euch unverzichtbar?',
  extra: 'Weitere Funktion',
  need: 'Wie hilfreich wäre eine offene Praxissoftware wie OpenHealth für euch?',
  testing: 'Würdet ihr eine Testinstallation mit erfundenen Daten begleiten?',
  services: 'Würdet ihr später für Hosting, Wartung oder Support bezahlen?',
  cooperative: 'Wie stehst du zu einer OpenHealth-Genossenschaft?',
  comment: 'Was möchtest du uns noch mitgeben?',
}

const short = z.string().trim().max(120)
const detail = z.string().trim().max(600)
export const survey = z.strictObject({
  role: short, software: short, cost: z.enum(choices.cost).or(z.literal('')),
  pain: detail, barrier: detail,
  features: z.array(z.enum(features)).max(5), extra: short,
  need: z.enum(choices.need).or(z.literal('')),
  testing: z.enum(choices.testing).or(z.literal('')),
  services: z.enum(choices.services).or(z.literal('')),
  cooperative: z.enum(choices.cooperative).or(z.literal('')),
  comment: detail,
  email: z.string().trim().max(254).pipe(z.email('Bitte prüfe deine E-Mail-Adresse.').or(z.literal(''))),
  contact: z.boolean(),
  consent: z.boolean().refine(Boolean, 'Bitte stimme der Auswertung zu, um teilzunehmen.'),
}).superRefine(({ features, extra, contact, email, ...answers }, ctx) => {
  if (new Set(features).size !== features.length || features.length + Number(!!extra) > 5)
    ctx.addIssue({ code: 'custom', path: ['features'], message: 'Wähle bis zu fünf verschiedene Funktionen.' })
  if (!features.length && !extra && !Object.values(answers).some(v => typeof v === 'string' && v))
    ctx.addIssue({ code: 'custom', path: ['comment'], message: 'Bitte beantworte mindestens eine inhaltliche Frage.' })
  if (contact !== !!email)
    ctx.addIssue({ code: 'custom', path: [contact ? 'email' : 'contact'],
      message: contact ? 'Bitte gib eine E-Mail-Adresse an.' : 'Bitte erlaube die Kontaktaufnahme oder entferne die Adresse.' })
})

export type Answers = z.infer<typeof survey>

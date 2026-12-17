import { z } from 'zod'

export const practice = 'Praxis oder Praxisteam'
export const development = 'Softwareentwicklung oder IT'
export const perspectives = [
  practice, development, 'Anderer Gesundheitsberuf', 'Studium oder Forschung',
  'Allgemeines Interesse', 'Andere Perspektive',
] as const
export const contributions = [
  'Code oder Schnittstellen', 'Design und Bedienbarkeit', 'Dokumentation',
  'Fachwissen aus dem Alltag', 'Feedback zur Demo', 'Organisation und Austausch',
] as const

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
  perspectives: 'Aus welcher Perspektive schaust du auf OpenHealth?',
  role: 'Möchtest du deinen Hintergrund näher beschreiben?',
  goal: 'Was sollte OpenHealth aus deiner Sicht verbessern?',
  developer: 'Was würde dir helfen, an OpenHealth mitzuentwickeln?',
  software: 'Welche Praxissoftware nutzt ihr aktuell?',
  cost: 'Was kostet sie eure Praxis ungefähr pro Monat?',
  pain: 'Was nervt euch im Alltag am meisten?',
  barrier: 'Was hält euch von einem Wechsel ab?',
  features: 'Welche Funktionen sind für euch unverzichtbar?',
  extra: 'Weitere Funktion',
  need: 'Wie hilfreich findest du die Idee einer offenen Praxissoftware?',
  contributions: 'Wo könntest du dir vorstellen mitzuhelfen?',
  testing: 'Würdest du eine Testinstallation mit erfundenen Daten begleiten?',
  services: 'Würdet ihr später für Hosting, Wartung oder Support bezahlen?',
  cooperative: 'Wie stehst du zu einer OpenHealth-Genossenschaft?',
  comment: 'Was möchtest du uns noch mitgeben?',
}

const short = z.string().trim().max(120)
const detail = z.string().trim().max(600)
const multiple = <T extends readonly string[]>(options: T) =>
  z.array(z.enum(options)).max(options.length).refine(items => new Set(items).size === items.length)

export const survey = z.strictObject({
  // Older forms sent none of these fields and always showed the practice questions.
  perspectives: multiple(perspectives).optional(),
  goal: detail.optional(), developer: detail.optional(),
  contributions: multiple(contributions).optional(),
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
}).transform(data => {
  // Discard answers to hidden questions, including after navigating back and changing perspective.
  if (data.perspectives && !data.perspectives.includes(practice)) {
    data.software = data.cost = data.pain = data.barrier = data.extra = data.services = ''
    data.features = []
  }
  if (!data.perspectives?.includes(development)) delete data.developer
  return data
}).superRefine(({ features, extra, contact, email, perspectives, contributions, ...answers }, ctx) => {
  if (new Set(features).size !== features.length || features.length + Number(!!extra) > 5)
    ctx.addIssue({ code: 'custom', path: ['features'], message: 'Wähle bis zu fünf verschiedene Funktionen.' })
  if (!perspectives?.length && !contributions?.length && !features.length && !extra && !Object.values(answers).some(v => typeof v === 'string' && v))
    ctx.addIssue({ code: 'custom', path: ['comment'], message: 'Bitte beantworte mindestens eine inhaltliche Frage.' })
  if (contact !== !!email)
    ctx.addIssue({ code: 'custom', path: [contact ? 'email' : 'contact'],
      message: contact ? 'Bitte gib eine E-Mail-Adresse an.' : 'Bitte erlaube die Kontaktaufnahme oder entferne die Adresse.' })
})

export type Answers = z.infer<typeof survey>

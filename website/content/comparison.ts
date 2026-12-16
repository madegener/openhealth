export const products = {
  openhealth: { name: 'OpenHealth', edition: '10.0 Alpha + Labor' },
  elefant: { name: 'Elefant', edition: 'HASOMED' },
  epikur: { name: 'EPIKUR', edition: 'e-therapie' },
  psyprax: { name: 'psyprax', edition: 'PVS' },
  red: { name: 'RED medical', edition: 'Psychotherapie' },
}

export type Product = keyof typeof products
export const productIds = Object.keys(products) as Product[]

export const areas = {
  setup: 'Betrieb',
  planning: 'Praxisalltag',
  therapy: 'Therapie & KI',
  billing: 'Abrechnung & TI',
}

export type Area = keyof typeof areas
export type Status = 'available' | 'extra' | 'test' | 'unknown' | 'planned'
type Cell = { text: string; status?: Status }
type Feature = { area: Area; label: string; proposal?: string } & Record<Product, Cell>

const available = (text: string): Cell => ({ text, status: 'available' })
const extra = (text: string): Cell => ({ text, status: 'extra' })
const test = (text: string): Cell => ({ text, status: 'test' })
const unknown: Cell = { text: 'Keine Angabe', status: 'unknown' }

// Snapshot of the releases and vendor documentation listed on /vergleich/.
// Keep the edition and review date fixed until the comparison is checked again.
export const features: Feature[] = [
  {
    area: 'setup', label: 'Installation',
    openhealth: { text: 'Im Browser, eigener Server im Praxisnetz' },
    elefant: { text: 'Windows 11 oder Windows Server' },
    epikur: { text: 'Windows, macOS oder Linux' },
    psyprax: { text: 'Windows, lokal oder auf einem Server' },
    red: { text: 'Cloud, ohne eigenen Praxisserver' },
  },
  {
    area: 'setup', label: 'Lizenzmodell',
    openhealth: { text: 'Open Source unter AGPL-3.0' },
    elefant: { text: 'Abo mit Zusatzmodulen' },
    epikur: { text: 'Vier Tarife von PRIVAT bis ONLINE' },
    psyprax: { text: 'Praxislizenz für KV- oder Privatpraxis' },
    red: { text: 'Monatlicher Tarif für Psychotherapie' },
  },
  {
    area: 'planning', label: 'Terminplanung', proposal: '10.1',
    openhealth: test('Serien, Räume und Wegezeiten'),
    elefant: available('Raumplanung und Leistungen im Kalender'),
    epikur: available('Serientermine und Terminsuche'),
    psyprax: available('Räume und Gruppentermine'),
    red: available('Serien und Gruppen per Drag-and-drop'),
  },
  {
    area: 'planning', label: 'Warteliste', proposal: '10.1',
    openhealth: test('Vorschläge nach Zeit, Raum und Fachkraft'),
    elefant: available('Direkt im Terminplan'),
    epikur: available('Eigene Kriterien fürs Nachrücken'),
    psyprax: available('Integrierte Warteliste'),
    red: available('Integrierte Warteliste'),
  },
  {
    area: 'planning', label: 'Videosprechstunde', proposal: '13.1',
    openhealth: test('Lokaler Videotermin mit Wartezimmer und Protokoll'),
    elefant: extra('Über das Zusatzmodul webPRAX'),
    epikur: extra('Im Tarif ONLINE'),
    psyprax: extra('Über die Schnittstelle zu webPRAX'),
    red: available('RED connect direkt in der Praxissoftware'),
  },
  {
    area: 'therapy', label: 'Patientenakte', proposal: '12.3',
    openhealth: test('Verlauf, Nachträge und befristete Vertretung'),
    elefant: available('Reiter für Leistungen und Therapieverlauf'),
    epikur: available('Digitale Akte mit Zugriffsrechten'),
    psyprax: available('Stammdaten und Sitzungsprotokolle'),
    red: available('Kontingente und Pinnwand für Notizen'),
  },
  {
    area: 'therapy', label: 'Anträge und Kontingente', proposal: '10.2',
    openhealth: test('Offene Anträge und freie Einheiten'),
    elefant: available('Antragsdaten in die Akte übernehmen'),
    epikur: extra('Antragsformulare ab BASIS'),
    psyprax: available('Erinnerung bei ausgeschöpftem Kontingent'),
    red: available('Bewilligung aus PTV 2 anlegen'),
  },
  {
    area: 'therapy', label: 'Dokumentation', proposal: '10.4',
    openhealth: test('Persönliche Sitzungs- und Berichtsentwürfe'),
    elefant: available('Textbausteine und eigene Briefvorlagen'),
    epikur: available('Strukturierte Protokolle und Briefvorlagen'),
    psyprax: available('Sitzungsprotokolle und Kurzbriefe'),
    red: available('Spracheingabe und Stift am Tablet'),
  },
  {
    area: 'therapy', label: 'KI-Schreibhilfe', proposal: '14.1',
    openhealth: test('Lokales Diktat und Sitzungsprotokoll mit Quellenprüfung'),
    elefant: extra('KI-Doku-Assistent mit Transkript im Zusatzabo'),
    epikur: test('Protokolle mit TINA im Tarif ONLINE'),
    psyprax: unknown,
    red: { text: 'KI für Sitzungsprotokolle angekündigt', status: 'planned' },
  },
  {
    area: 'billing', label: 'Privatrechnungen', proposal: '10.5',
    openhealth: test('Entwürfe, Teilzahlungen und Stornos'),
    elefant: available('Zahlungseingänge und Mahnungen'),
    epikur: available('Ratenzahlungen und Mahnungen'),
    psyprax: available('Rechnungsdruck und PAD-Export'),
    red: available('Eigene Rechnungsvorlagen'),
  },
  {
    area: 'billing', label: 'KV-Abrechnung', proposal: '11.1',
    openhealth: test('Lokale Simulation ohne Einreichung'),
    elefant: available('Abrechnungsassistent mit Prüfmodul'),
    epikur: extra('Ab BASIS mit KBV-Prüfmodul'),
    psyprax: extra('Mit KV-Praxislizenz und Prüfhinweisen'),
    red: available('KV-Abrechnung mit Warnhinweisen'),
  },
  {
    area: 'billing', label: 'KIM-Nachrichten', proposal: '12.1',
    openhealth: test('Testbriefe, Quittungen und Antworten ohne TI-Anschluss'),
    elefant: available('Arztbriefe über KIM versenden'),
    epikur: available('Arztbriefe über KIM austauschen'),
    psyprax: available('Postfach direkt in psyprax'),
    red: available('KIM in der Praxissoftware'),
  },
]

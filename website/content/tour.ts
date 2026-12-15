type Step = {
  id: string
  short: string
  title: string
  text: string
  focus: [number, number]
  note: string
  alt: string
}

export const tour: Step[] = [
  {
    id: 'aufnahme', short: 'Akte', title: 'Die richtige Akte finden',
    text: 'Maja bringt eine Verordnung für sechs Einheiten Krankengymnastik mit. Das Team sucht ihre Testakte und gleicht vor dem Öffnen das Geburtsdatum ab.',
    focus: [71.5, 56.9], note: 'Die Suche zeigt Name und Geburtsdatum zusammen. Strg + K öffnet sie aus dem Kalender.',
    alt: 'Suche nach Maja Testfall mit einem Treffer in OpenHealth',
  },
  {
    id: 'verordnung', short: 'Verordnung', title: 'Die Verordnung erfassen',
    text: 'Am Empfang trägt Lena die Nummer, das Ausstellungsdatum und das Heilmittel ein. Sie prüft die Angaben mit Maja, bevor sie die Verordnung speichert.',
    focus: [70, 42], note: 'Die sechs verordneten Einheiten sind die Grundlage für die Terminserie.',
    alt: 'Neue Verordnung mit sechs Einheiten Krankengymnastik und Abgleich der Personalien',
  },
  {
    id: 'planung', short: 'Terminserie', title: 'Sechs Termine planen',
    text: 'Maja kommt montags um neun. Lena wählt eine wöchentliche Wiederholung, ordnet die Termine Lukas und Raum 1 zu und prüft die vorgeschlagenen Daten.',
    focus: [68.5, 54], note: 'Die Vorschau listet alle sechs Montage auf. Bei einer Überschneidung stoppt die Buchung der gesamten Serie.',
    alt: 'Vorschau der sechs wöchentlichen Termine ab dem 6. Januar in Raum 1',
  },
  {
    id: 'sitzung', short: 'Sitzung', title: 'Die erste Sitzung festhalten',
    text: 'Lukas öffnet den ersten Termin, dokumentiert Ziel und Verlauf und hinterlegt ein Übungsblatt für zu Hause. Zum Schluss prüft er den Leistungsnachweis.',
    focus: [76, 80], note: 'Eine Einheit zählt erst dann als bestätigt, wenn ihr Nachweis vorliegt.',
    alt: 'Sitzungsdokumentation mit Ziel, Verlauf, Übungen und Leistungsnachweis',
  },
  {
    id: 'ersatz', short: 'Ersatztermin', title: 'Eine Absage auffangen',
    text: 'Am zweiten Montag hat Maja keine Zeit. Lena erfasst die Absage und findet für Dienstag einen Ersatztermin bei Julia in Raum 2.',
    focus: [72.5, 57], note: 'Der Ersatztermin bleibt mit der Absage verknüpft. Julia erhält separat eine befristete Freigabe für die Akte.',
    alt: 'Ersatztermin für den 14. Januar mit Vertretung in Raum 2',
  },
  {
    id: 'abschluss', short: 'Abschluss', title: 'Die Serie abschließen',
    text: 'Nach dem letzten Termin gleicht Lukas den Abschlussbericht mit der Leistungsliste ab. Die sechs Einheiten sind bestätigt. Auch Julias Nachtrag zum Ersatztermin bleibt sichtbar.',
    focus: [73.8, 24], note: 'Die Absage zählt nicht als Leistung. Deshalb stehen hier trotz der Verschiebung genau sechs bestätigte Termine.',
    alt: 'Abschlussdialog mit sechs bestätigten Leistungen, Nachtrag und Bericht',
  },
]

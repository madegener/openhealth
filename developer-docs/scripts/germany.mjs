import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const read = file => readFileSync('content/docs/germany/' + file, 'utf8')

// The same reviewed tables power the repository, the site and the download.
export function prescriptionCases() {
  const matrix = readFileSync('../docs/heilmittelverordnung-pruefmatrix.md', 'utf8')
  const rows = matrix.split('\n').filter(line => /^\| P[123]-\d+ \|/.test(line))
  const steps = matrix.split('\n').filter(line => /^\| PF\d{2}\.\d+ \|/.test(line))
  assert.equal(rows.length, 39)
  assert.equal(steps.length, 23)
  const sections = [
    '---',
    'title: Muster 13 im Prüflabor',
    'description: Alle 39 Pflichtfunktionen und die 23 Schritte der acht Prüffälle aus der OpenHealth-Prüfmatrix.',
    'icon: ListChecks',
    '---',
    '',
    'Die Tabellen zeigen die **internen Prüferwartungen**. Die Seitenzahlen beziehen sich auf den [Anforderungskatalog 2.7](https://update.kbv.de/ita-update/Verordnungen/Heilmittel/EXT_ITA_VGEX_Anforderungskatalog_Heilmittel.pdf) und das [Prüfpaket 2.5](https://update.kbv.de/ita-update/Verordnungen/Heilmittel/KBV_ITA_AHEX_Pruefpaket_Heilmittel.pdf). Für die Einreichung alle Unterpunkte und Meldungstexte im gültigen Original prüfen.',
    '',
    'Zuerst [Prüfprofil und Testpersonen vorbereiten](/germany/hmv/). PF06 lässt sich einzeln üben. Für PF08 die Fälle 01 bis 07 mit leerer Ausgangshistorie vollständig wiederholen. Die Endung .1 bei Einzelanweisungen dient der internen Zuordnung.',
  ]
  const cases = ['Physiotherapie', 'Podologie', 'Stimmtherapie', 'Ergotherapie', 'Diagnosekombination', 'Blankoverordnung', 'Ernährungstherapie', 'Statistik und Filter']
  for (const [i, title] of cases.entries()) {
    const id = 'PF0' + (i + 1)
    const group = steps.filter(line => line.startsWith('| ' + id + '.'))
    assert.ok(group.length, id)
    sections.push('', '## ' + id + ' · ' + title, '', '| Schritt | Seite | Handlung und Erwartung | Beleg |', '| --- | --- | --- | --- |', ...group)
  }
  for (const [i, title] of ['Grundeinstellungen', 'Stammdaten', 'Verordnungsablauf'].entries()) {
    const id = 'P' + (i + 1)
    const group = rows.filter(line => line.startsWith('| ' + id + '-'))
    sections.push('', '## ' + id + ' · ' + title + ' (' + group.length + ')', '',
      'Die Fallnummern geben an, wo das Prüfpaket die Funktion ausdrücklich nennt. OpenHealth prüft die übrigen Funktionen mit eigenen Tests.', '',
      '| ID | Seite | Fall | Prüfziel |', '| --- | --- | --- | --- |', ...group)
  }
  return sections.join('\n') + '\n'
}

// The site and the editable handbook share both the questions and the evidence matrix.
export function germanyHandbook(version) {
  const { pages } = JSON.parse(read('meta.json'))
  const evidence = new Map()
  const chapters = new Map()
  for (const slug of pages.filter(page => !page.startsWith('---'))) {
    const source = read(slug + '.mdx')
    const title = source.match(/^title: (.+)$/m)[1]
    assert.ok(!chapters.has(slug), 'Duplicate German chapter ' + slug)
    const body = source.replace(/^---\n[\s\S]*?\n---\n/, '')
      .replace(/^<a href="\/downloads\/germany-certification\.md".*<\/a>\n*/gm, '')
      .replace(/\]\(\/germany\/(?:([\w-]+)\/)?\)/g, (_, key) => '](#' + (key || 'index') + ')')
      .replaceAll('](/api/', '](https://docs.openhealth.whatifthis.works/api/')
      .replace(/^## /gm, '### ').trim()
    chapters.set(slug, '<a id="' + slug + '"></a>\n\n## ' + title + '\n\n' + body)
    for (const [, id, when, lead, proof] of body.matchAll(/^\| ([A-Z]\d+) \| ([^|\n]+) \| ([^|\n]+) \| ([^|\n]+) \|$/gm)) {
      assert.ok(!evidence.has(id), 'Duplicate evidence row ' + id)
      evidence.set(id, { when, lead, proof })
    }
  }

  const checklist = chapters.get('index')
  assert.ok(checklist.includes('OpenHealth ' + version), 'Review the German pilot scope for this release')
  const ids = [...checklist.matchAll(/^- \[ \] \*\*([A-Z]\d+)\*\*/gm)].map(([, id]) => id)
  assert.deepEqual([...evidence.keys()].sort(), ids.slice().sort(), 'Each checklist item needs one evidence row')
  const log = [
    '<a id="evidence-log"></a>',
    '',
    '## Internes Nachweisregister',
    '',
    'Eine geschützte Kopie anlegen. Die Zuständigkeiten und Nachweise sind Vorschläge. Entscheidungen mit Beleg oder begründetem Ausschluss dokumentieren.',
    '',
    'Standort und Version ________  Umfang und Ausschlüsse ________  Verantwortliche Person ________',
    '',
    '| ID | Status | Zuständig / geprüft durch | Zeitpunkt / Frist | Geforderter Beleg und Begründung | Quelle und Version | Aktenzeichen / Prüfdatum | Ablauf / Wiedervorlage |',
    '| --- | --- | --- | --- | --- | --- | --- | --- |',
    ...ids.map(id => {
      const { when, lead, proof } = evidence.get(id)
      return '| ' + id + ' | Offen | ' + lead + ' / ___ | ' + when + ' | ' + proof + ' | | | |'
    }),
    '',
    'Entscheidung und Grenzen ________  Unterschrift ________  Datum ________  Abbruchkriterien und Rückfallplan ________',
  ]
  chapters.delete('index')
  const contents = '[Prüfliste](#index) · [Internes Nachweisregister](#evidence-log) · [Marktzugang](#market-access) · [KBV](#kbv) · [Physiotherapie](#physiotherapy)'
  return ['# OpenHealth – Zertifizierung in Deutschland', contents, checklist, log.join('\n'), ...chapters.values()].join('\n\n') + '\n'
}

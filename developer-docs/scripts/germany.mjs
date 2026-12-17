import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const read = file => readFileSync('content/docs/germany/' + file, 'utf8')
const reviewed = 'https://github.com/whatifthisworks/openhealth/blob/b440f9a885acf4c04bf85913914278caa1d2025f/'

// The same reviewed tables power the repository, the site and the download.
export function prescriptionCases() {
  const matrix = readFileSync('../docs/heilmittelverordnung-pruefmatrix.md', 'utf8')
  const rows = matrix.split('\n').filter(line => /^\| P[123]-\d+ \|/.test(line))
  const steps = matrix.split('\n').filter(line => /^\| PF\d{2}\.\d+ \|/.test(line))
  assert.equal(rows.length, 39)
  assert.equal(steps.length, 23)
  const tests = new Map()
  const findings = new Map()
  function collect(path, pattern, result) {
    readFileSync('../' + path, 'utf8').split('\n').forEach((line, index) => {
      const id = line.match(pattern)?.[1]
      if (id) {
        assert.ok(!result.has(id), 'Duplicate requirement ' + id)
        result.set(id, reviewed + path + '#L' + (index + 1))
      }
    })
    assert.equal(result.size, rows.length)
  }
  collect('server/modules/hmv-catalog.test.ts', /^\s*test\('([A-Z]\d-\d+) ·/, tests)
  collect('docs/heilmittelverordnung-abnahme.md', /^\| (P[123]-\d+) \|/, findings)
  function addEvidence(row) {
    const id = row.split(' | ')[0].slice(2)
    assert.ok(tests.has(id) && findings.has(id), 'Missing evidence for ' + id)
    return row + ' [Einzeltest](' + tests.get(id) + ') · [Befund](' + findings.get(id) + ') |'
  }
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
    '',
    '**39 von 39 Einzeltests bestanden** · [Interner Lauf vom 17.12.2026](' + reviewed + 'docs/hmv-einreichung.md). Alle acht Fälle wurden aufgezeichnet. [H2 bleibt teilweise erfüllt](/germany/#h2), unter anderem wegen der ausstehenden Druckvermessung und unabhängigen fachlichen Prüfung.',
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
      '| ID | Seite | Fall | Prüfziel | Eigenprüfung |', '| --- | --- | --- | --- | --- |', ...group.map(addEvidence))
  }
  return sections.join('\n') + '\n'
}

// Pin evidence to the exact input archives and output bytes. A new run must
// match docs/dmp-schema-bericht.json before its results become public.
function dmpEvidence(quote) {
  const data = file => JSON.parse(readFileSync('../' + file, 'utf8'))
  const sources = data('shared/dmp-sources.json')
  const report = data('docs/dmp-schema-bericht.json')
  const packets = data('docs/dmp-prueffaelle.json')
  assert.equal(report.xpm, false)
  assert.equal(report.submitted, false)
  assert.equal(report.scenarios.length, 30)
  assert.equal(new Set(report.scenarios.map(row => row.code)).size, 30)
  assert.equal(packets.length, 14)
  assert.equal(sources.length, 14)
  const proof = [
    '# OpenHealth · E1 bis E14 · Schematest vom 17.12.2026',
    'Interner Abgleich mit synthetischen Testköpfen. Keine Freigabe. Kein XPM-Lauf und keine Übertragung.',
    'SHA-256 der lokalen laborprofile.json · ' + report.profileHash,
    'Pro Dokumentart erzeugt OpenHealth den Befund neu und vergleicht ihn mit dem Beispiel. Ein zweiter Lauf ändert einen Wert. Eine dritte Fassung ohne das erste Parameterelement muss scheitern.',
    'Für E7 wurde der Versionsverweis XSD_EHI in beiden Laborbeispielen von 1.03 auf 1.04 berichtigt. Das Originalarchiv bleibt unverändert.',
    'Reproduktion im Projekt nach Installation von Node und Python mit lxml · npm run dmp:data und npm run test:dmp. Versionsabweichungen vor einer neuen Prüfung klären.',
  ]
  const cases = [['Prüfpunkt', 'Programm', 'Schnittstelle', 'Prüfpaket', 'Kapitel', 'Fall', 'Seite', 'Bedingung laut Inhaltsverzeichnis',
    'Quelle', 'SHA-256 des Prüfpakets', 'Laborstand', 'Anwendbarkeit', 'Prüfschritt', 'Soll', 'Ist', 'Nachweis und SHA-256',
    'Gegenprüfung', 'Datum', 'Entscheidung']]
  const keys = new Set()
  for (const [i, packet] of packets.entries()) {
    const source = sources[i]
    const id = 'E' + (i + 1)
    assert.equal(packet.id, id)
    assert.equal(source.id, id)
    const group = report.scenarios.filter(row => row.source.id === id)
    assert.equal(group.length, id === 'E14' ? 4 : 2)
    assert.match(packet.sha256, /^[a-f0-9]{64}$/)
    const pdf = 'https://update.kbv.de/ita-update/' + packet.pdf
    const zip = 'https://update.kbv.de/ita-update/Medizinische-Dokumentationen/' + source.path
    proof.push('## ' + id + ' · ' + source.name,
      '[Schnittstelle ' + source.version + '](' + zip + ') · SHA-256 ' + source.sha256,
      '[Prüfpaket ' + packet.version + '](' + pdf + ') · SHA-256 ' + packet.sha256)
    for (const row of group) {
      assert.deepEqual(row.source, source)
      assert.ok(row.matchesReference && row.editValid && row.missingParameterRejected)
      assert.equal(row.correctedXsdVersion, id === 'E7')
      for (const hash of [row.xmlSha256, row.editSha256]) assert.match(hash, /^[a-f0-9]{64}$/)
      assert.notEqual(row.xmlSha256, row.editSha256)
      proof.push('### ' + row.code + ' · ' + row.schema + ' · Beispieldatum ' + row.date,
        'Referenz und Änderung gültig. Fehlender Parameter abgewiesen.',
        'XML SHA-256 · ' + row.xmlSha256, 'Änderung SHA-256 · ' + row.editSha256)
    }
    for (const item of packet.cases) {
      const key = id + '/' + item.no
      assert.ok(!keys.has(key) && item.page > 0 && /^2\.\d+(\.\d+)?$/.test(item.section), key)
      keys.add(key)
      const state = id !== 'E14' ? 'Einzelprüfung offen' :
        item.no === '8005' ? 'Teilprobe zu Fehlern 3–7' : item.no === '8006' ? 'Entwurf erneut bearbeitet' :
          'Nur Befundwerte mit abweichendem Testkopf'
      cases.push([id, source.name, source.version, packet.version, item.section, item.no, String(item.page),
        item.conditional ? 'Konditional' : 'Im Original prüfen', pdf + '#page=' + item.page, packet.sha256, state,
        '', '', '', '', '', '', '', 'Ausstehend'])
    }
  }
  assert.equal(keys.size, 94)
  return {
    'germany-dmp-nachweis.md': proof.join('\n\n') + '\n',
    'germany-dmp-faelle.csv': '\ufeff' + cases.map(row => {
      assert.equal(row.length, cases[0].length)
      return row.map(quote).join(';')
    }).join('\r\n') + '\r\n',
  }
}

// Read the human-reviewed findings and match them with the evidence tables.
// A project finding never populates the independent decision field.
export function germanyFiles(version) {
  const { pages } = JSON.parse(read('meta.json'))
  const review = readFileSync('../docs/pruefakte-acht.md', 'utf8')
  const cases = [...review.matchAll(/^## ([A-Z]\d+)$/gm)].map(m => m[1])
  assert.deepEqual(cases, ['R2', 'I2', 'S3', 'B2', 'M2', 'M3', 'M4', 'M7'])
  assert.ok(review.includes('OpenHealth ' + version))
  const evidence = new Map()
  const chapters = new Map()
  for (const slug of pages.filter(page => !page.startsWith('---'))) {
    const source = read(slug + '.mdx')
    const title = source.match(/^title: (.+)$/m)[1]
    assert.ok(!chapters.has(slug), 'Duplicate German chapter ' + slug)
    const body = source.replace(/^---\n[\s\S]*?\n---\n/, '')
      .replace(/^<a href="\/downloads\/germany-[\w-]+\.(?:md|csv)".*<\/a>\n*/gm, '')
      .replace(/\]\(\/germany\/(?:([\w-]+)\/)?\)/g, (_, key) => '](#' + (key || 'index') + ')')
      .replaceAll('](/germany/#', '](#')
      .replaceAll('](/downloads/germany-', '](https://docs.openhealth.whatifthis.works/downloads/germany-')
      .replaceAll('](/api/', '](https://docs.openhealth.whatifthis.works/api/')
      .replace(/^### ([A-Z]\d+)$/gm, (_, id) => '<a id="' + id.toLowerCase() + '"></a>\n\n#### ' + id)
      .replace(/^## /gm, '### ').trim()
    chapters.set(slug, '<a id="' + slug + '"></a>\n\n## ' + title + '\n\n' + body)
    const row = /^\| \[([A-Z]\d+) · ([^\]]+)\]\(#(\w+)\) \| ([^|\n]+) \| ([^|\n]+) \| ([^|\n]+) \|$/gm
    for (const [, id, status, target, when, lead, proof] of body.matchAll(row)) {
      assert.equal(target, id.toLowerCase())
      assert.ok(!evidence.has(id), 'Duplicate evidence row ' + id)
      evidence.set(id, { status, when, lead, proof, title, slug })
    }
  }

  const checklist = chapters.get('index')
  assert.ok(checklist.includes('OpenHealth ' + version), 'Review the German pilot scope for this release')
  const pattern = /^#### ([A-Z]\d+)\n\n\*\*(✓ Im Test belegt|◐ Teilweise|○ Offen)\*\* · (.+)\n\n(.+)\n\n\*\*Nächster Schritt\*\* · (.+)\n\n\*\*Fundstellen\*\* · (.+)$/gm
  const rows = [...checklist.matchAll(pattern)].map(([, id, status, question, finding, next, links]) => {
    const expected = evidence.get(id)
    assert.equal(status, expected?.status, 'Review status in both places for ' + id)
    const lab = /^E([1-9]|1[0-4])$/.test(id)
    const sources = lab ? [...links.matchAll(/\]\((https:\/\/docs\.openhealth\.whatifthis\.works\/downloads\/germany-dmp-(?:nachweis\.md|faelle\.csv))\)/g)].map(m=>m[1]) :
      [...links.matchAll(/\]\((https:\/\/(?:github\.com\/whatifthisworks\/openhealth\/blob\/[a-f0-9]{40}\/[^)]+|docs\.openhealth\.whatifthis\.works\/downloads\/germany-pruefakte\.md))\)/g)].map(m => m[1])
    assert.equal(links.includes('[Prüfakte ' + id + '](https://docs.openhealth.whatifthis.works/downloads/germany-pruefakte.md)'), cases.includes(id), id)
    assert.ok(sources.length && sources.length === links.split(' · [').length, id)
    return { ...expected, id, question, finding, next, sources }
  })
  assert.equal(rows.length, 81)
  assert.deepEqual([...evidence.keys()].sort(), rows.map(r => r.id).sort(), 'Each checklist item needs one evidence row')
  const count = icon => rows.filter(r => r.status.startsWith(icon)).length
  assert.ok(checklist.includes(count('✓') + ' im Test belegt · ' + count('◐') + ' teilweise · ' + count('○') + ' offen'), 'Update status totals')
  const log = [
    '<a id="evidence-log"></a>',
    '',
    '## Internes Nachweisregister',
    '',
    'Eine geschützte Kopie anlegen. Die Zuständigkeiten und Nachweise sind Vorschläge. Entscheidungen mit Beleg oder begründetem Ausschluss dokumentieren.',
    '',
    'Standort und Version ________  Umfang und Ausschlüsse ________  Verantwortliche Person ________',
    '',
    '| ID | Projektstand | Entscheidung | Zuständig / geprüft durch | Zeitpunkt / Frist | Geforderter Beleg und Begründung | Quelle und Version | Aktenzeichen / Prüfdatum | Ablauf / Wiedervorlage |',
    '| --- | --- | --- | --- | --- | --- | --- | --- | --- |',
    ...rows.map(({ id, status, when, lead, proof }) =>
      '| ' + id + ' | ' + status + ' | Ausstehend | ' + lead + ' / ___ | ' + when + ' | ' + proof + ' | | | |'),
    '',
    'Entscheidung und Grenzen ________  Unterschrift ________  Datum ________  Abbruchkriterien und Rückfallplan ________',
  ]
  chapters.delete('index')
  const contents = '[Prüfliste](#index) · [Internes Nachweisregister](#evidence-log) · [Marktzugang](#market-access) · [KBV](#kbv) · [Physiotherapie](#physiotherapy)'
  const handbook = ['# OpenHealth – Zertifizierung in Deutschland', contents, checklist, log.join('\n'), ...chapters.values()].join('\n\n') + '\n'
  const columns = ['ID', 'Verfahren', 'Prüfpunkt', 'Projektstand', 'Befund', 'Fundstellen', 'Nächster Schritt', 'Zuständig', 'Zeitpunkt', 'Sollbeleg',
    'Version', 'Stand', 'Variante', 'Anwendbarkeit und Begründung', 'Prüfperson', 'Beleg und SHA-256', 'Aktenzeichen', 'Übermittlung', 'Eingangsbeleg', 'Frist', 'Entscheidung', 'Gültig bis', 'Wiedervorlage']
  const values = rows.map(r => [r.id, r.title, r.question, r.status, r.finding, r.sources.join(' '), r.next, r.lead, r.when, r.proof,
    version, '17.12.2026', '', '', '', '', '', '', '', '', 'Ausstehend', '', ''])
  const quote = value => {
    assert.doesNotMatch(value, /^\s*[=+\-@]|[\r\n]/)
    return '"' + value.replaceAll('"', '""') + '"'
  }
  const csv = '\ufeff' + [columns, ...values].map(line => {
    assert.equal(line.length, columns.length)
    return line.map(quote).join(';')
  }).join('\r\n') + '\r\n'
  const dossier = [
    '# OpenHealth ' + version + ' · Arbeitsmappe für Deutschland · 17.12.2026',
    'Interner Entwurf für synthetische Übungen. Keine Abgabe oder Erklärung. Pro Variante und Verfahren eine geschützte Kopie anlegen. Die benötigten Kapitel auswählen. Jedes DMP und jeden Vertrag getrennt führen.',
    '## Deckblatt',
    'Antragsteller und Rechtsform ________  Adresse ________  Vertretung ________  Kostenstelle ________',
    'Fachkontakt und Vertretung ________  Pflege und Support ________  Freigabeverantwortung ________',
    'Produkt und Modulversionen ________  Quellstand und Build-Hash ________  Clients und Geräte ________',
    'Zweck, Fachgruppe, Standort ________  Datenwege und Partner ________  Ausschlüsse und technische Sperren ________',
    'Stelle und Kontakt ________  Prüfauftrag ________  Originalformular und Fassung ________  Zielquartal ________',
    '## Voranfragen je Variante',
    'Therapiepraxis · OpenHealth ' + version + ' mit Physiotherapie 1.1.0. Lokale Erfassung vorhandener Verordnungen. HVS-Kategorie, Anforderungs-IDs, ePA und Anschlussfristen mit dem KIG klären. Partner für § 302, IK, Kostenträgerdatei und Testannahme ________',
    'Ärztliches PVS · Fachgruppe ________  KV und Fallarten ________  KVDT-Quartal ________  Eingesetzte Fremdmodule ________  DMP je Indikation ________  HZV je Vertrag und Kasse ________',
    'Muster 13 · OpenHealth ' + version + ' / Heilmittel verordnen 1.0.0. [Originalantrag 4.3](https://update.kbv.de/ita-update/Verordnungen/Heilmittel/KBV_ITA_FMEX_AAZ_HMV.pdf) prüfen. Nicht zugeteilte Identnummer und Erklärung 2.1 freilassen. Katalog 2.7 und Prüfpaket 2.5 gegen den Auftrag abgleichen.',
    'Auslegungen PF01.7–9, PF06.3–4 und PF08.3 ________  Drucker und Maßprobe P3-38 ________  Kartenleser ________  Sichtprüfung der acht PDFs und acht Filme ________  Handbuch ________  Frist nach bestätigtem Antrag oder Fehlerbrief ________',
    '## Anlagen je Themenbereich',
    ...[...chapters.keys()].flatMap(slug => {
      const group = rows.filter(r => r.slug === slug)
      if (!group.length) return []
      return ['### [' + group[0].title + '](https://docs.openhealth.whatifthis.works/germany/' + slug + '/)',
        ...group.map(r => '- [ ] [' + r.id + '](https://docs.openhealth.whatifthis.works/germany/#' + r.id.toLowerCase() + ') · ' + r.proof +
          ' (' + r.lead + ', ' + r.when + ')\n  - ' + r.status + ' · ' + r.next + '\n  - Datei, Fassung, Prüfsumme, Gegenprüfung oder Ausschlussgrund ________')]
    }),
    '## Abgabe und Rückmeldung',
    'Antragsbestätigung ________  Fristbeginn und Grundlage ________  Fällig am ________  Vertretung ________',
    'Originalanforderung und Version ________  Test-ID ________  Erwartung / Ist ________  Abweichung und Nachtest ________',
    'Dateiname und SHA-256 ________  Prüfung auf Fremddaten ________  Fachliche Gegenprüfung ________',
    'Autorisierte Person ________  Übertragungsweg und Datum ________  Eingangsbeleg ________  Vorgangsnummer ________',
    'Fehlerbrief ________  Nachfrist ________  Änderung, Ersatzpaket und Eingangsbeleg ________',
    'Bescheid und Prüfnummer ________  Version, Auflagen und Grenzen ________  Gültigkeit ________  Wiedervorlage ________',
    '## Entscheidungen mit Datum und Unterschrift',
    ...['Marktzugang', 'TI-Anschluss', 'Abrechnung', 'Betrieb am Standort'].map(name =>
      '- [ ] ' + name + ' · Umfang ________  Entscheidung und Beleg ________  Sperren ________  Verantwortliche Person ________'),
    'Fehlende Pflichtbelege sperren die betroffene Nutzung. Aktuelle Formulare und Einreichungswege der jeweiligen Stelle verwenden.',
  ].join('\n\n') + '\n'
  return { ...dmpEvidence(quote), 'germany-pruefakte.md': review, 'germany-certification.md': handbook, 'germany-pruefregister.csv': csv, 'germany-einreichung.md': dossier }
}

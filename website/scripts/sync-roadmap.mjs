// Run explicitly in the full repository. The website imports only the checked-in JSON.
import { readFileSync, writeFileSync } from 'node:fs'

const output = new URL('../content/roadmap.json', import.meta.url)
const readSource = file => readFileSync(new URL('../../' + file, import.meta.url), 'utf8').replace(/\r\n?/g, '\n')

// Short navigation labels for the proposal sections whose source headings only
// contain numbers. Later sections carry their own descriptive headings.
const labels = {
  '1.6': 'Der Praxistag auf einen Blick',
  '2.0': 'Praxisprofile weitergeben',
  '3.0': 'Eine Behandlung an zwei Standorten',
  '4.0': 'IT-Betreuung wechseln',
  '5.0': 'Fachmodule gemeinsam pflegen',
  '6.0': 'Unterlagen beim Praxiswechsel',
  '7.0': 'Das nächste Gespräch vorbereiten',
  '8.0': 'Termin und Fahrt abstimmen',
  '9.0': 'Nach der Klinik nach Hause',
}

// Editorial summaries for the website. Steps, trials and caveats come from the plans.
const benefits = {
  '1.6': 'Empfang und Behandlung finden offene Termine, Wiedervorlagen und eigene Entwürfe an einem Ort.',
  '2.0': 'Eine zweite Praxis kann bewährte Abläufe übernehmen und an ihre eigenen Räume und Rollen anpassen.',
  '3.0': 'Auch bei einem Wechsel des Behandlungsorts bleiben Termine, Übungen und Nachweise derselben Serie zugeordnet.',
  '4.0': 'Die Praxis kann mit einem neuen IT-Team auf einem Ersatzgerät weiterarbeiten und alte Zugänge sperren.',
  '5.0': 'Ein externes Team kann ein Modul weiterentwickeln, ohne Zugriff auf die Akten der Praxis zu erhalten.',
  '6.0': 'Wer umzieht, kann ausgewählte Unterlagen mitnehmen und spätere Berichtigungen gezielt nachreichen.',
  '7.0': 'Aus dem persönlichen Tagebuch lässt sich eine einzelne Frage auswählen, während der Rest privat bleibt.',
  '8.0': 'Nach einer Umbuchung lassen sich Abholung und persönliche Erinnerung auf die neue Uhrzeit verschieben.',
  '9.0': 'Die Patientin weiß, wer den ersten Pflegebesuch, eine Rückfrage zum Plan und den ausstehenden Befund klärt.',
  '10.0': 'Zwei Testpraxen vergleichen Noras Belege für Deutschland und die erfundene Insel Auen. Beide zählen sechs Sitzungen. Die Prüfung durch unabhängige Teams steht aus.',
  '11.0': 'Das Team übernimmt Sitzungsdaten aus dem Kalender in Anträge, Vorlagen und Privatrechnungen. Bei Teilzahlung bleibt nur der Restbetrag zur Mahnung offen.',
  '12.0': 'Aus dem simulierten Quartal soll eine KVDT-Testdatei werden. Eine unabhängige Stelle prüft zehn Fälle und den Korrekturlauf.',
  '13.0': 'Im KIM-Postfach lassen sich Testbriefe freigeben, zustellen und beantworten. Der TI-Anschluss steht aus.',
  '14.0': 'Im Kalender öffnet die Praxis den lokalen Videotest. Nach einem Abbruch kann sie die Sitzung fortsetzen und einmal dokumentieren.',
  '15.0': 'Im Akteneditor prüft die Fachkraft jede vorgeschlagene Passage am Original. Wie viel Zeit das spart, sollen zwanzig Fallpaare zeigen.',
  '16.0': 'Menschen können Termine mit ihren Hilfsmitteln und in ihrer Sprache selbst prüfen, korrigieren und bestätigen.',
  '17.0': 'Bei einer Leitungsstörung kann eine Zweigstelle Ankünfte und Entwürfe vor Ort erfassen und später abgleichen.',
  '18.0': 'Das Team kann ein neues lokales Schreibmodell prüfen und bei Fehlern zur bisherigen Fassung zurückkehren.',
  '19.0': 'Praxen können gemeinsam prüfen, ob der Empfang schneller auf Absagen reagiert, ohne Einzeltermine weiterzugeben.',
  '20.0': 'Bei einer Praxisübergabe bleibt für jede Akte nachvollziehbar, wer sie übernimmt oder wo sie später lesbar ist.',
}

function check(condition, message) {
  if (!condition) throw new Error(message)
}

function plain(text) {
  const cleaned = text
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/[*\x60]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
  check(cleaned && !/[\[\]<>\\/]|(?:https?:|www\.)|\.md\b/.test(cleaned), 'Kein reiner Text in „' + text + '“.')
  return cleaned
}

function paragraphs(body) {
  return body.trim().split(/\n\s*\n|\n(?=\d+\. )/).map(line => plain(line.replace(/^\d+\. /, '')))
}

// Only the three-column proposal tables are input. Fail on schema drift, so
// broken rows cannot disappear from the site when the Markdown changes.
function proposal(body, versions) {
  const lines = body.split('\n')
  const divider = lines.findIndex(line => /^\| --- \| --- \| --- \|$/.test(line))
  check(divider > 0, 'Vorschlagstabelle fehlt für ' + versions[0] + '.')
  const rows = lines.filter(line => line.startsWith('|'))
  check(rows.length === versions.length + 2 && rows[0] === lines[divider - 1],
    'Unerwartete Tabellenlänge ab ' + versions[0] + '.')
  const steps = rows.slice(2).map((row, i) => {
    const cells = row.split('|')
    check(cells.length === 5 && cells[4].trim() === '', 'Ungültige Tabellenzeile für ' + versions[i] + '.')
    const match = /^(\d+\.\d+) · (.+)$/.exec(plain(cells[1]))
    check(match?.[1] === versions[i], 'Stufe fehlt, ist doppelt oder steht an falscher Stelle. Erwartet wird ' + versions[i] + '.')
    return { version: match[1], title: match[2], action: plain(cells[2]), test: plain(cells[3]) }
  })
  return {
    steps,
    intro: lines.slice(0, divider - 1).join('\n'),
    after: lines.slice(divider + steps.length + 1).join('\n'),
  }
}

function sections(source) {
  const headings = [...source.matchAll(/^#{2,3} (.+)$/gm)]
  return headings.map((heading, i) => ({
    title: heading[1].trim(),
    body: source.slice(heading.index + heading[0].length, headings[i + 1]?.index).trim(),
  }))
}

function labSteps(source, release, major, start, count) {
  const tables = source.filter(section => section.title === 'Laborstand ' + release)
  check(tables.length === 1, 'Genau ein Laborstand für ' + release + ' erwartet.')
  const rows = tables[0].body.split('\n').filter(line => line.startsWith('|'))
  check(rows[0] === '| Schritt | Anleitung | Im Labor |' && rows[1] === '| --- | --- | --- |' && rows.length === count + 2,
    'Spalten und Anzahl der Laborstufen für ' + release + ' prüfen.')
  return rows.slice(2).map((row, i) => {
    const cells = row.split('|')
    const stage = major + '.' + (start + i)
    check(cells.length === 5 && cells[1].trim() === stage && !cells[4].trim(), 'Laborstand fehlt oder ist falsch zugeordnet für ' + stage + '.')
    return [stage, plain(cells[3])]
  })
}

function generate() {
  const { version } = JSON.parse(readSource('package.json'))
  check(typeof version === 'string' && /^\d+\.\d+\.\d+(?:-[\w.-]+)?$/.test(version), 'Ungültige Projektversion.')
  const roadmap = readSource('ROADMAP.md')
  const longTerm = readSource('docs/roadmap-10-20.md')
  const date = roadmap.match(/^\*\*Planungsstand (.+?)\*\*/m)?.[1]
  check(date, 'Planungsstand fehlt.')
  const main = sections(roadmap)
  const history = main.find(s => s.title.startsWith('01 '))?.body.split('\n')
    .filter(line => /^\| \d+\./.test(line))
    .map(line => {
      const [, label, , description] = line.split('|')
      return { label: plain(label), description: plain(description) }
    })
  check(history?.length === 13 && history.at(-1).label === '1.5 Alpha' && version.startsWith('10.0.0-alpha.'),
    'Bitte bisherigen Entwicklungsstand und Übergang zu den Vorschlägen prüfen.')
  const report = readSource('docs/roadmap-stand.md')
  const schema = Number(report.match(/OpenHealth [\w.-]+ · Schema (\d+) ·/)?.[1])
  const release = roadmap.match(/^\*\*Aktueller Entwicklungsstand\*\*.*$/m)?.[0]
  check(schema === 17 && report.includes('OpenHealth ' + version + ' · Schema ' + schema + ' ·') &&
    release?.includes(version) && Number(release.match(/Schema (\d+)/)?.[1]) === schema,
    'Projektversion und Datenbankschema in Roadmap und Laborstand abgleichen.')
  const status = sections(report)
  const lab = new Map([
    ...labSteps(status, '1.6 Alpha', 1, 6, 12),
    ...labSteps(status, '3.0 Alpha', 2, 1, 6),
    ...labSteps(status, '4.0 Alpha', 3, 1, 7),
    ...labSteps(status, '5.0 Alpha', 4, 1, 6),
    ...labSteps(status, '6.0 Alpha', 5, 1, 6),
    ...labSteps(status, '7.0 Alpha', 6, 1, 6),
    ...labSteps(status, '8.0 Alpha', 7, 1, 6),
    ...labSteps(status, '9.0 Alpha', 8, 1, 6),
    ...labSteps(status, '10.0 Alpha', 9, 1, 6),
  ])
  const proposals = main.filter(s => s.title.startsWith('Vorschlag ab '))
  const targets = main.filter(s => s.title.startsWith('Zielbild '))
  const later = sections(longTerm).filter(s => /^\d+\.0 · /.test(s.title))
  check(proposals.length === 9 && targets.length === 8 && later.length === 11, 'Die Roadmap-Abschnitte haben sich geändert.')

  const groups = Array.from({ length: 20 }, (_, i) => {
    const id = i === 0 ? '1.6' : (i + 1) + '.0'
    const start = i === 0 ? 6 : i === 1 ? 12 : 1
    const versions = Array.from({ length: id === '4.0' ? 7 : 6 }, (_, j) => Math.max(1, i) + '.' + (start + j))
    const section = i < 9 ? proposals[i] : later[i - 9]
    const heading = i < 9 ? 'Vorschlag ab ' + versions[0] : id + ' · '
    check(i < 9 ? section.title === heading : section.title.startsWith(heading), 'Überschrift fehlt für ' + id + '.')
    const title = plain(labels[id] ?? section.title.slice(heading.length))
    const summary = plain(benefits[id])
    const { steps, intro, after } = proposal(section.body, versions)
    steps.forEach(step => {
      step.lab = lab.get(step.version) ?? null
    })
    let goal
    if (i === 0) {
      // The first proposal has no separate Zielbild. Explain the priorities
      // without duplicating the trial which already appears under 1.6.
      const [opening, caveat] = paragraphs(intro)
      const priority = after.trim().split(/\n\s*\n/)[0]
      check(caveat && steps[0].title === 'Heute' && priority.startsWith('**Was die Reihenfolge'),
        'Einstieg und Planungshinweis für 1.6 prüfen.')
      goal = [opening, plain(priority), caveat]
    } else if (i < 9) {
      const target = targets[i - 1]
      check(target.title === 'Zielbild ' + id, 'Zielbild fehlt für ' + id + '.')
      goal = paragraphs(target.body)
    } else {
      const trial = '**Zielprobe ' + id + '** '
      const open = '**Offen** '
      const blocks = after.trim().split(/\n\s*\n/)
      check(blocks.length === 2 && blocks[0].startsWith(trial) && blocks[1].startsWith(open),
        'Zielprobe oder offene Voraussetzungen prüfen für ' + id + '.')
      goal = [plain(intro), plain(blocks[0].slice(trial.length)), plain(blocks[1].slice(open.length))]
    }
    return { id, title, summary, steps, goal }
  })
  const stages = groups.flatMap(group => group.steps.map(step => step.version))
  check(lab.size === 61 && [...lab.keys()].every(stage => stages.includes(stage)), 'Die 61 Laborstufen müssen in der Roadmap vorkommen.')
  check(stages.length === 121 && new Set(stages).size === 121, 'Erwartet werden 121 eindeutige Stufen.')
  // Catch proposals moved or copied outside the recognized sections too.
  const allRows = [...(roadmap + '\n' + longTerm).matchAll(/^\| \*\*(\d+\.\d+) · /gm)]
  check(allRows.length === stages.length && allRows.every((row, i) => row[1] === stages[i]),
    'Die Reihenfolge der veröffentlichten Stufen stimmt mit den Quelldateien nicht überein.')
  return JSON.stringify({ date, version, schema, history, groups }, null, 2) + '\n'
}

try {
  const args = process.argv.slice(2)
  check(args.length === 0 || (args.length === 1 && args[0] === '--check'), 'Aufruf · node scripts/sync-roadmap.mjs [--check]')
  const content = generate()
  if (args.length) {
    check(readFileSync(output, 'utf8') === content, 'content/roadmap.json ist veraltet. Bitte node scripts/sync-roadmap.mjs ausführen.')
  } else {
    writeFileSync(output, content)
  }
  console.log('Roadmap mit 20 Zielen, 121 Stufen und 61 Laborbeschreibungen ' + (args.length ? 'geprüft.' : 'aktualisiert.'))
} catch (error) {
  console.error(error.message)
  process.exitCode = 1
}

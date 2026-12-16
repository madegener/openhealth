import PDFDocument, * as pdfkit from 'pdfkit'
import { toBlob } from 'pdfkit/output'
import regular from 'pdfkit/standard-fonts/Helvetica'
import bold from 'pdfkit/standard-fonts/HelveticaBold'
import { documentPreview, type DemoDocument } from './demo-data'
import type { ChartDocument } from '../../shared/documents'

const { registerStdFonts } = pdfkit as typeof pdfkit & { registerStdFonts(...fonts: typeof regular[]): void }
registerStdFonts(regular, bold)

export async function makeFile(form: DemoDocument) {
  const { id, author, createdAt, source, filename } = form
  const { title, person, date } = documentPreview(form)
  const doc = new PDFDocument({
    size: 'A4', margin: 48, info: { Title: title + ' · Demo', Author: 'OpenHealth', CreationDate: new Date(createdAt) },
  })
  const output = toBlob(doc)
  const ink = '#172d4a', blue = '#1c55ba', muted = '#4c607a'
  doc.rect(48, 48, 499, 3).fill(blue)
  doc.font('Helvetica-Bold').fontSize(13).fillColor(blue).text(source, 48, 70)
  doc.fontSize(10).text('OPENHEALTH   /   DEMO', 360, 72, { width: 187, align: 'right' })
  doc.fontSize(26).fillColor(ink).text(title, 48, 122)
  doc.roundedRect(48, 171, 499, 66, 6).fill('#eff5ff')
  doc.fontSize(10).fillColor(muted).text('Patientenakte', 64, 185).text('Dokumentdatum', 411, 185)
  doc.fontSize(12).fillColor(ink).text(person, 64, 205).text(date, 411, 205)
  let y = 273
  for (const [label, value] of form.fields) {
    doc.font('Helvetica-Bold').fontSize(11).fillColor(blue).text(label, 48, y)
    doc.font('Helvetica').fontSize(12).fillColor(ink).text(value, 48, y + 20, { width: 475, lineGap: 4 })
    y = doc.y + 28
  }
  doc.rect(48, 730, 499, 1).fill('#d1dce9')
  doc.font('Helvetica-Bold').fontSize(10).fillColor(muted).text('Fiktives Beispieldokument', 48, 748)
  doc.font('Helvetica').text('Nur zur Ansicht in der Online-Demo. Nicht für die Behandlung.', 48, 765)
  doc.text('1 / 1', 500, 765, { width: 47, align: 'right' })
  doc.end()

  const blob = await output
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', await blob.arrayBuffer()))
  const metadata: ChartDocument = {
    id, filename, mime: blob.type, bytes: blob.size, createdAt, authorId: author.id, authorName: author.name,
    state: 'released', issue: null, version: 1, revision: 1, seriesId: id, source,
    reviewer: author.name, reviewedAt: createdAt, sha256: Array.from(hash, byte => byte.toString(16).padStart(2, '0')).join(''),
  }
  return { metadata, blob }
}

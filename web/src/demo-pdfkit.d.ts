// The PDFKit 0.21 browser exports are missing from @types/pdfkit.
declare module 'pdfkit/standard-fonts/*' {
  const font: { name: string }
  export default font
}

declare module 'pdfkit/output' {
  export function toBlob(doc: PDFKit.PDFDocument): Promise<Blob>
}

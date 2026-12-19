import { parseDocument } from 'yaml'

// JSON.parse alone silently accepts duplicate keys (including identity fields).
// Use the original JSON values, never the secondary parser's interpretation.
export function strictJson(text:string):unknown {
  const data:unknown = JSON.parse(text)
  const doc = parseDocument(text,{schema:'json',uniqueKeys:true})
  if (doc.errors.length || doc.warnings.length) throw new SyntaxError('Mehrdeutiges JSON-Dokument.')
  return data
}

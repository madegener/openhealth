// The same fields, in the same order, are used for both study arms.
export const protocolFields = {
  ziel: 'Anliegen und Ziel',
  verlauf: 'Sitzungsverlauf',
  vereinbarung: 'Vereinbarung und offene Fragen',
}
export type ProtocolField = keyof typeof protocolFields
export const protocolKeys = Object.keys(protocolFields) as ProtocolField[]
export const manualProtocol = protocolKeys.map(key => protocolFields[key] + '\n').join('\n')
export type ProtocolSource = {kind:'note', text:string} | {kind:'entry', id:string}
export type ProtocolPassage = {field:ProtocolField, text:string, token:string, lines:number[]}
export type ProtocolResult = {original:string[], passages:ProtocolPassage[]} | {gap:string}
export type ProtocolAcceptance = Pick<ProtocolPassage, 'text'|'token'> & {corrected:boolean}

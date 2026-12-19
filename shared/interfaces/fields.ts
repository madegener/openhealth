// The ASCII subset has one byte per character, including CR and LF.
// Preserve repetitions and order until the individual profile checks them.
export function readFields(text:string) {
  if(typeof text!=='string' || !text.length || text.length>32768 || !text.endsWith('\r\n'))
    throw new Error('Ungültige Länge oder fehlendes CRLF.')
  return text.slice(0,-2).split('\r\n').map((line,i)=>{
    if(!/^\d{7}[\x20-\x7e]+$/.test(line) || Number(line.slice(0,3))!==line.length+2 || !line.slice(7).trim())
      throw new Error('Ungültiges Feld in Zeile '+(i+1)+'.')
    return {code:line.slice(3,7),value:line.slice(7)}
  })
}

export function uniqueFields(text:string,order:string[]) {
  const fields=readFields(text)
  if(fields.length!==order.length || fields.some(({code,value},i)=>
    code!==order[i] || value.trim()!==value || value.length>60))
    throw new Error('Feldfolge oder Inhalt passt nicht zum Teilprofil.')
  return Object.fromEntries(fields.map(({code,value})=>[code,value]))
}

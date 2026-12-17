// Only mutations backed by the local operation ledger may be retried.
// A login change clears all retry state. Never persist patient input.
const pending = new Map<string,string>()
export function resetRetries() { pending.clear() }

const localMutations = [
  /^\/portal-staff\/requests\/[a-f0-9-]+\/move$/,
  /^\/modules\/[a-z0-9-]+\/patients\/[a-f0-9-]+\/quota-drafts\/[a-f0-9-]+\/(?:session|report)$/,
  /^\/modules\/remedies\/patients\/[a-f0-9-]+\/review$/,
  /^\/pilots(?:\/[a-f0-9-]+(?:\/(?:report|stop))?)?$/,
  /^\/imports\/commit$/,
  /^\/desk\/(?:settings|handover)$/,
  /^\/rehearsals(?:\/[a-f0-9-]+(?:\/report)?)?$/,
  /^\/patients(?:\/[a-f0-9-]+(?:\/(?:entries|draft|amendments|links(?:\/[a-f0-9-]+)?|documents(?:\/[a-f0-9-]+\/(?:review|reassign))?))?)?$/,
  /^\/(?:appointments(?:\/[a-f0-9-]+)?|practice|tasks\/[a-f0-9-]+|workflows\/(?:new|[a-f0-9-]+))$/,
  /^\/appointments\/(?:repeat|[a-f0-9-]+\/cancel|(?:absences|waitlist)(?:\/[a-f0-9-]+)?)$/,
  /^\/modules\/[a-z0-9-]+\/patients\/[a-f0-9-]+\/(?:entries|series|billing|reservations)$/,
  /^\/coverage\/[a-f0-9-]+(?:\/grants(?:\/[a-f0-9-]+)?)?$/,
  /^\/treatment\/[a-f0-9-]+(?:\/(?:assignments|exceptions)(?:\/[a-f0-9-]+(?:\/review)?)?)?$/,
]

function retryable(path:string,body:RequestInit['body']) {
  // Only these staff commands have an operation ledger. A lost invitation
  // must be withdrawn, never replayed to expose its secret again.
  if(/^\/patients\/[a-f0-9-]+\/network$/.test(path) && typeof body==='string') {
    try {return ['answer','note','withdraw'].includes(JSON.parse(body).action)}
    catch {return false}
  }
  return localMutations.some(pattern=>pattern.test(path))
}

async function digest(input:string|File) {
  const bytes = typeof input==='string' ? new TextEncoder().encode(input) : await input.arrayBuffer()
  return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))).join('-')
}

export async function sendRequest<T>(
  url:string, options:RequestInit, current:()=>boolean, receive:(r:Response)=>Promise<T>
) {
  const method = options.method ?? 'GET'
  const headers = new Headers(options.headers)
  const id = headers.get('X-OpenHealth-Session')
  let signature:string|undefined
  if (method!=='GET' && id && retryable(url.split('?')[0],options.body)) {
    const body = options.body as string | File | undefined
    signature = await digest(JSON.stringify([id,method,url,headers.get('X-OpenHealth-Filename'),await digest(body ?? '')]))
    if (!current()) throw new Error('Die Sitzung wurde gewechselt.')
    const key = pending.get(signature) ?? crypto.randomUUID()
    pending.set(signature,key)
    headers.set('Idempotency-Key',key)
  }
  for (let attempt=0;;attempt++) {
    let response:Response|undefined
    try {
      response=await fetch('/api/v1'+url,{...options,headers})
      const result = await receive(response)
      if (!current() && url!=='/lock' && url!=='/logout') throw new Error('Die Sitzung wurde gewechselt.')
      if (signature) pending.delete(signature)
      return result
    } catch (e) {
      // Keep the key for an explicit retry after a broken connection. A
      // confirmed rejection (including a revision conflict) ends the attempt.
      if (response && !response.ok) {
        if (signature && response.status<500) pending.delete(signature)
        throw e
      }
      if (options.signal?.aborted || !current()) throw e
      if (signature && attempt===0) continue
      if (response) throw e
      throw new Error(signature
        ? 'Speicherung nicht bestätigt. Bitte dieselbe Eingabe erneut speichern.'
        : 'Verbindung zum Praxisserver fehlgeschlagen.')
    }
  }
}

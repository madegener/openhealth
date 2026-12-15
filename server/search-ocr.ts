import {readFile} from 'node:fs/promises'
import {request} from 'node:https'
import {z} from 'zod'
import type {PageText} from '../shared/search.js'
import {ApiError} from './helpers.js'

export const ocrEnabled=()=>process.env.OPENHEALTH_OCR==='local-v1'

// Only a selected, already released document. Requests cannot specify the host,
// protocol, credentials, filename, command or callback. No redirects or retries.
export async function recognize(data:Buffer,page:number):Promise<PageText> {
  if(!ocrEnabled()) throw new ApiError(503,'Die lokale Texterkennung ist nicht eingerichtet.')
  try {
    const [ca,key,cert]=await Promise.all(['ocr_ca','ocr_app_key','ocr_app_certificate']
      .map(name=>readFile('/run/secrets/'+name)))
    return await new Promise<PageText>((resolve,reject)=>{
      const job=request({hostname:'ocr',port:8082,path:'/v1/page',method:'POST',
        agent:false,ca,key,cert,minVersion:'TLSv1.3',rejectUnauthorized:true,
        signal:AbortSignal.timeout(40000),
        headers:{'Content-Type':'application/octet-stream','Content-Length':data.length,'X-Page':page}},
      res=>{
        res.on('error',reject)
        if(res.statusCode!==200 || res.headers['content-type']!=='application/json') {
          res.destroy()
          reject()
          return
        }
        const chunks:Buffer[]=[]
        let size=0
        res.on('data',(chunk:Buffer)=>{
          size+=chunk.length
          if(size>200000) {res.destroy(); reject(); return}
          chunks.push(chunk)
        })
        res.on('end',()=>{
          try {
            const result=JSON.parse(Buffer.concat(chunks).toString('utf8'))
            resolve(z.strictObject({page:z.literal(page),text:z.string().max(30000)}).parse(result))
          } catch {reject()}
        })
      })
      job.on('error',reject)
      job.end(data)
    })
  } catch {
    throw new ApiError(502,'Seite nicht erkannt. Bitte Seitenzahl und lokalen OCR-Dienst prüfen.')
  }
}

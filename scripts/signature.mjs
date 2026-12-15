// Detached Ed25519 signatures. The trust anchor is always supplied separately.
import {createPrivateKey,createPublicKey,generateKeyPairSync,sign,verify} from 'node:crypto'
import {readFileSync,writeFileSync,lstatSync} from 'node:fs'

const [command,key,filename,signature]=process.argv.slice(2)
function create(path,data,mode=0o600) {
  writeFileSync(path,data,{flag:'wx',mode})
}
try {
  if(command==='keygen') {
    const pair=generateKeyPairSync('ed25519')
    create(key,pair.privateKey.export({format:'pem',type:'pkcs8'}))
    create(key+'.pub',pair.publicKey.export({format:'pem',type:'spki'}),0o644)
  } else {
    const info=lstatSync(key)
    if(!info.isFile() || (command==='sign' && (info.mode & 0o077))) throw Error()
    const bytes=readFileSync(filename)
    const pem=readFileSync(key,'utf8')
    if(command==='sign') {
      const privateKey=createPrivateKey(pem)
      if(privateKey.asymmetricKeyType!=='ed25519') throw Error()
      create(signature,sign(null,bytes,privateKey))
    } else {
      if(command!=='verify' || !pem.startsWith('-----BEGIN PUBLIC KEY-----')) throw Error()
      const publicKey=createPublicKey(pem)
      if(publicKey.asymmetricKeyType!=='ed25519'||!verify(null,bytes,publicKey,readFileSync(signature))) throw Error()
    }
  }
} catch {
  console.error('Signaturprüfung oder Schlüsseloperation fehlgeschlagen.')
  process.exitCode=1
}

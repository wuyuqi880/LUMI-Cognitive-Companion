// Run locally. Store outputs in a password manager / service secrets; never commit them.
import {randomBytes} from 'node:crypto'
import {writeFileSync} from 'node:fs'
const pair=await crypto.subtle.generateKey({name:'ECDSA',namedCurve:'P-256'},true,['sign','verify'])
const publicKey=Buffer.from(await crypto.subtle.exportKey('raw',pair.publicKey)).toString('base64url')
const privateJwk=await crypto.subtle.exportKey('jwk',pair.privateKey)
const destination=process.argv[2]
if(!destination)throw Error('Pass a path outside the repository to save the secret JSON.')
writeFileSync(destination,JSON.stringify({LUMI_VAPID_PUBLIC_KEY:publicKey,LUMI_VAPID_PRIVATE_JWK:JSON.stringify(privateJwk),LUMI_PUSH_CRON_TOKEN:randomBytes(32).toString('hex')},null,2),{flag:'wx',mode:0o600})
console.log('New keys saved. Keep the private JWK and cron token out of source control.')

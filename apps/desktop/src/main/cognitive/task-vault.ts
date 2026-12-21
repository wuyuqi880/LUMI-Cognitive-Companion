import { existsSync, statSync, unlinkSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'
import { atomicWrite, readBounded, MAX_DATA_BYTES } from './data-crypto.ts'

export type Protector = { available:()=>boolean; encrypt:(text:string)=>Buffer; decrypt:(data:Buffer)=>string }
export const assertDatabase = (db:DatabaseSync):void => {
  const integrity=db.prepare('PRAGMA quick_check').all()
  if(integrity.length!==1||Object.values(integrity[0])[0]!=='ok'||db.prepare('PRAGMA foreign_key_check').all().length)
    throw new Error('Task database integrity check failed.')
}
export class TaskVault {
  readonly path:string
  private legacyImage?:Buffer
  readonly legacyPath:string; private protector:Protector
  constructor(legacyPath:string, protector:Protector){
    this.legacyPath=legacyPath;this.protector=protector
    this.path=legacyPath+'.enc'
  }
  available():boolean {return this.protector.available()}
  load():Uint8Array|undefined {
    if(!this.available())throw new Error('OS encryption is unavailable. Task data was not opened or changed.')
    if(existsSync(this.legacyPath)){
      // Refuse active/unclean older SQLite profiles; do not discard journals or WAL files.
      for(const suffix of ['-wal','-shm','-journal'])if(existsSync(this.legacyPath+suffix))
        throw new Error('Close the older LUMI completely and allow its SQLite recovery before migrating.')
      if(statSync(this.legacyPath).size>MAX_DATA_BYTES)throw new Error('Legacy database exceeds the supported size.')
      const legacy=new DatabaseSync(this.legacyPath,{readOnly:true})
      try{assertDatabase(legacy);this.legacyImage=Buffer.from(legacy.serialize())}finally{legacy.close()}
    }
    if(existsSync(this.path)){
      const saved=this.read()
      if(this.legacyImage&&!this.legacyImage.equals(saved))
        throw new Error('Both encrypted and legacy task data exist and differ. Neither was overwritten. Close older versions and recover the legacy data separately.')
      return saved
    }
    return this.legacyImage
  }
  private read():Buffer {
    const data=this.protector.decrypt(readBounded(this.path,MAX_DATA_BYTES*2))
    if(!data.startsWith('LUMI-SQLITE-V1:'))throw new Error('Invalid encrypted task database.')
    const bytes=Buffer.from(data.slice(15),'base64')
    if(bytes.length>MAX_DATA_BYTES||bytes.subarray(0,16).toString()!=='SQLite format 3\0')throw new Error('Invalid encrypted task database.')
    return bytes
  }
  save(image:Uint8Array):void {
    if(!this.available())throw new Error('OS encryption is unavailable. The task change was not saved.')
    if(image.length>MAX_DATA_BYTES)throw new Error('Task database exceeds the supported size.')
    const plaintext='LUMI-SQLITE-V1:'+Buffer.from(image).toString('base64');const encrypted=this.protector.encrypt(plaintext)
    if(this.protector.decrypt(encrypted)!==plaintext)throw new Error('Encryption verification failed. Existing data unchanged.')
    atomicWrite(this.path,encrypted)
  }
  initialize(db:DatabaseSync):void {
    assertDatabase(db)
    const expected=Buffer.from(db.serialize())
    this.save(expected)
    const saved=this.read()
    if(!saved.equals(expected))throw new Error('Encrypted migration verification failed.')
    // Verify the committed encrypted copy can really be opened before removing the legacy file.
    const verification=new DatabaseSync(':memory:')
    try{verification.deserialize(saved);assertDatabase(verification)}finally{verification.close()}
    if(this.legacyImage){
      // Recheck original bytes after the read/verification; never remove changed legacy data.
      const legacy=new DatabaseSync(this.legacyPath,{readOnly:true})
      try{if(!Buffer.from(legacy.serialize()).equals(this.legacyImage))throw new Error('Legacy database changed during migration. No legacy data removed.')}finally{legacy.close()}
      unlinkSync(this.legacyPath)
      this.legacyImage=undefined
    }
  }
  status(){return {encrypted:this.available()&&existsSync(this.path),bytes:existsSync(this.path)?statSync(this.path).size:0,legacyRemaining:existsSync(this.legacyPath)}}
}

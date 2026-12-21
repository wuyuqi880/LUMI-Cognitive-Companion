import { createCipheriv, createDecipheriv, randomBytes, randomUUID, scryptSync } from 'node:crypto'
import { closeSync, existsSync, fsyncSync, openSync, readFileSync, renameSync, statSync, unlinkSync, writeFileSync } from 'node:fs'

export const MAX_DATA_BYTES = 40 * 1024 * 1024
export type DataCategory = 'tasks' | 'chats' | 'memories'
export type BackupPayload = { category: DataCategory; data: unknown }
const MAGIC = Buffer.from('LUMI-BACKUP-V1\0')
export function validCategory(value: unknown): value is DataCategory {
  return value === 'tasks' || value === 'chats' || value === 'memories'
}
function password(value: unknown): string {
  if (typeof value !== 'string' || value.length < 12 || value.length > 256 || !value.trim())
    throw new Error('Use a backup password of 12–256 characters.')
  return value
}
function derive(pass: unknown, salt: Buffer): Buffer {
  return scryptSync(password(pass), salt, 32, { N: 32768, r: 8, p: 1, maxmem: 64 * 1024 * 1024 })
}
export function encodeBackup(payload: BackupPayload, pass: unknown): Buffer {
  if (!validCategory(payload.category)) throw new Error('Invalid backup category.')
  const plain = Buffer.from(JSON.stringify(payload))
  if (plain.length > MAX_DATA_BYTES) throw new Error('Backup exceeds the size limit.')
  const salt = randomBytes(16), iv = randomBytes(12), key = derive(pass, salt)
  try {
    const cipher = createCipheriv('aes-256-gcm', key, iv)
    cipher.setAAD(MAGIC)
    const body = Buffer.concat([cipher.update(plain), cipher.final()])
    return Buffer.concat([MAGIC, salt, iv, cipher.getAuthTag(), body])
  } finally { key.fill(0); plain.fill(0) }
}
export function decodeBackup(input: Buffer, pass: unknown): BackupPayload {
  const n = MAGIC.length
  if (input.length < n + 45 || input.length > MAX_DATA_BYTES + 100 || !input.subarray(0,n).equals(MAGIC))
    throw new Error('Not a supported LUMI backup.')
  const salt = input.subarray(n,n+16), iv = input.subarray(n+16,n+28), tag = input.subarray(n+28,n+44)
  const key = derive(pass, salt)
  try {
    const decipher = createDecipheriv('aes-256-gcm', key, iv)
    decipher.setAAD(MAGIC); decipher.setAuthTag(tag)
    const plain = Buffer.concat([decipher.update(input.subarray(n+44)), decipher.final()])
    try {
      const value = JSON.parse(plain.toString('utf8'))
      if (!value || !validCategory(value.category) || !Object.hasOwn(value,'data')) throw new Error('Invalid backup.')
      return {category:value.category,data:value.data}
    } finally { plain.fill(0) }
  } catch { throw new Error('Incorrect password, damaged backup, or unsupported backup contents.') }
  finally { key.fill(0) }
}
export function readBounded(path:string, max=MAX_DATA_BYTES+100):Buffer {
  if (statSync(path).size > max) throw new Error('Data file is too large.')
  const bytes = readFileSync(path)
  if(bytes.length > max) throw new Error('Data file is too large.')
  return bytes
}
// Write then flush a same-directory temporary file and atomically replace the destination.
// On failure before replacement the previous payload remains intact.
export function atomicWrite(path: string, data: Uint8Array): void {
  const temp = path + '.' + randomUUID() + '.tmp'
  let fd: number | undefined
  try {
    fd = openSync(temp,'wx',0o600)
    writeFileSync(fd,data); fsyncSync(fd); closeSync(fd); fd=undefined
    renameSync(temp,path)
  } finally {
    if (fd!==undefined) closeSync(fd)
    if (existsSync(temp)) unlinkSync(temp)
  }
}

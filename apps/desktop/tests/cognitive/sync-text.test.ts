import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { syncAdvice } from '../../src/shared/sync-text.ts'

test('every sync error is explained with a next step, and nothing internal leaks through', () => {
  const source = readFileSync(new URL('../../src/shared/life-sync.ts', import.meta.url), 'utf8')
  const upload = source.slice(source.indexOf('export async function syncRecords'), source.indexOf('export async function encryptBackup'))
  const messages = [...upload.matchAll(/Error\('([^']+)'/g)].map(m => m[1])
  assert.ok(messages.length >= 8, 'found ' + messages.length + ' messages')
  for (const message of messages) {
    const advice = syncAdvice("Error invoking remote method 'life:sync': Error: " + message)!
    assert.equal(advice.tone, 'warn', message)
    assert.ok(advice.title && advice.next, message)
    assert.ok(!/remote method|Error:/.test(advice.title + advice.next), message)
  }
})
test('the account password and the encryption passphrase are never confused', () => {
  assert.match(syncAdvice('Could not decrypt existing sync records. Check passphrase; nothing uploaded.')!.title, /passphrase/)
  assert.match(syncAdvice('Could not sign in to the sync project.')!.next, /not the encryption passphrase/)
  assert.match(syncAdvice('Use a shared passphrase with at least 12 characters.')!.title, /too short/)
})
test('quiet states say nothing and success is not a warning', () => {
  for (const quiet of ['', 'Sync off', 'Connecting…', 'Encrypting and syncing…']) assert.equal(syncAdvice(quiet), null)
  assert.equal(syncAdvice('Synced successfully')!.tone, 'ok')
  assert.equal(syncAdvice('TypeError: Failed to fetch')!.title, 'Your project could not be reached.')
  assert.equal(syncAdvice('Something new')!.next, 'Something new')
})

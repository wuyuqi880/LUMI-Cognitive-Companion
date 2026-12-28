/** Wording for private sync, shared by Windows, web and phone. It explains; it decides nothing. */
export const syncIntro = 'Connects LUMI on your computer and your phone through your own Supabase project. Records are locked with your passphrase on this device before anything is uploaded.'
export const syncSteps = [
  { title: 'Your project', text: 'From Supabase, under Project Settings. The public key is meant to be shared with apps and is not a password.' },
  { title: 'Sign in', text: 'The account you created in that project. It proves who you are to the server.' },
  { title: 'Unlock your records', text: 'A separate secret that never leaves your devices. Use the same one on every device. If it is lost, uploaded records cannot be opened again, so keep it somewhere safe.' }
] as const
export const passphraseHint = 'At least 12 characters, different from the account password.'

export type SyncAdvice = { tone: 'ok' | 'warn'; title: string; next: string }
/** Turns a technical sync message into what happened and what to do next. Null when there is nothing to say. */
export function syncAdvice(message: string): SyncAdvice | null {
  const m = message.replace(/^Error invoking remote method '[^']*': (?:Error: )?/, '').trim()
  if (!m || /^sync off$|^connecting|^encrypting/i.test(m)) return null
  const warn = (title: string, next: string): SyncAdvice => ({ tone: 'warn', title, next })
  if (/^synced|^sync complete/i.test(m)) return { tone: 'ok', title: 'Everything is in sync.', next: '' }
  if (/already running|still preparing/i.test(m)) return warn('LUMI is busy for a moment.', 'Try again when it has finished.')
  if (/sync conflict/i.test(m)) return warn('Two devices changed the same record.', 'Nothing was overwritten. Choose which version to keep below, then connect again.')
  if (/at least 12/i.test(m)) return warn('The passphrase is too short.', passphraseHint)
  if (/passphrase|decrypt/i.test(m)) return warn('The encryption passphrase does not match.', 'Nothing was uploaded. Use exactly the passphrase from your other device; the account password does not work here.')
  if (/sign[ -]?in/i.test(m)) return warn('Signing in did not work.', 'Check the email and the account password of your Supabase project. This is not the encryption passphrase.')
  if (/https/i.test(m)) return warn('The project address is not complete.', 'It looks like https://your-project.supabase.co.')
  if (/table unavailable|schema/i.test(m)) return warn('The project is not prepared for LUMI yet.', 'Run LUMI’s schema.sql once in the SQL editor of your Supabase project, then connect again.')
  if (/changed during sync/i.test(m)) return warn('Something changed while LUMI was syncing.', 'Nothing was lost. Connect again.')
  if (/upload stopped/i.test(m)) return warn('The upload stopped half-way.', 'Your records are safe on this device. Connect again to finish.')
  if (/failed to fetch|network|fetch failed|timed? ?out|enotfound|econn|offline/i.test(m)) return warn('Your project could not be reached.', 'Check the connection. LUMI keeps working without it.')
  return warn('Sync stopped.', m)
}

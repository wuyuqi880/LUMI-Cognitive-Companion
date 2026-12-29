/** Sound as LUMI sends it: one channel, 16 bits, 16 000 samples a second, as a WAV file. */
export function encodeWav(chunks: Float32Array[], sampleRate: number): Uint8Array {
  const count = chunks.reduce((sum, chunk) => sum + chunk.length, 0)
  const input = new Float32Array(count)
  let offset = 0
  for (const chunk of chunks) {
    input.set(chunk, offset)
    offset += chunk.length
  }
  const ratio = sampleRate / 16000,
    length = Math.floor(input.length / ratio)
  const raw = new ArrayBuffer(44 + length * 2),
    view = new DataView(raw)
  const tag = (at: number, s: string): void => {
    for (let i = 0; i < s.length; i++) view.setUint8(at + i, s.charCodeAt(i))
  }
  tag(0, 'RIFF')
  view.setUint32(4, 36 + length * 2, true)
  tag(8, 'WAVE')
  tag(12, 'fmt ')
  view.setUint32(16, 16, true)
  view.setUint16(20, 1, true)
  view.setUint16(22, 1, true)
  view.setUint32(24, 16000, true)
  view.setUint32(28, 32000, true)
  view.setUint16(32, 2, true)
  view.setUint16(34, 16, true)
  tag(36, 'data')
  view.setUint32(40, length * 2, true)
  for (let i = 0; i < length; i++) {
    const a = Math.floor(i * ratio),
      b = Math.min(input.length, Math.max(a + 1, Math.floor((i + 1) * ratio)))
    let sum = 0
    for (let j = a; j < b; j++) sum += input[j]
    const value = Math.max(-1, Math.min(1, sum / (b - a)))
    view.setInt16(44 + i * 2, value < 0 ? value * 32768 : value * 32767, true)
  }
  return new Uint8Array(raw)
}

/** Base64 without Node, so that Windows and the browser share one Live connection. */
export function toBase64(bytes: Uint8Array): string {
  let text = ''
  for (let i = 0; i < bytes.length; i += 32768)
    text += String.fromCharCode(...bytes.subarray(i, i + 32768))
  return btoa(text)
}
export const fromBase64 = (text: string): Uint8Array =>
  Uint8Array.from(atob(text.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0))

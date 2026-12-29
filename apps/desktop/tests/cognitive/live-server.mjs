/**
 * A stand-in for the Live server, for the interface tests of Windows, web and phone. Its text is
 * sent into the main process or the page and runs there: it replaces WebSocket, answers like the
 * real server and writes down what it received. Nothing leaves this computer.
 */
export const liveServer = () => {
  const server = { talks: [], refuse: false, now: null }
  globalThis.WebSocket = class extends EventTarget {
    static OPEN = 1
    readyState = 0
    bufferedAmount = 0
    constructor(url) {
      super()
      this.talk = { host: new URL(url).host, setup: null, sound: 0, silence: 0, closed: false }
      server.talks.push(this.talk)
      server.now = this
      setTimeout(() => {
        if (server.refuse) return this.dispatchEvent(new Event('error'))
        this.readyState = 1
        this.dispatchEvent(new Event('open'))
      }, 30)
    }
    send(text) {
      const message = JSON.parse(text)
      if (message.setup) {
        this.talk.setup = message.setup
        setTimeout(() => this.say({ setupComplete: {} }), 400)
        return
      }
      const raw = atob(message.realtimeInput.audio.data)
      let peak = 0
      for (let i = 0; i < raw.length; i += 2) {
        const value = raw.charCodeAt(i) | (raw.charCodeAt(i + 1) << 8)
        peak = Math.max(peak, value > 32767 ? 65536 - value : value)
      }
      this.talk[peak > 300 ? 'sound' : 'silence']++
    }
    say(message) {
      this.dispatchEvent(new MessageEvent('message', { data: JSON.stringify(message) }))
    }
    close() {
      if (this.readyState === 3) return
      this.readyState = 3
      this.talk.closed = true
      this.dispatchEvent(new Event('close'))
    }
  }
  globalThis.liveServer = server
}

/** LUMI's voice as the server sends it: a soft tone, as long as you like. */
export const spoken = (seconds) => {
  const pcm = Buffer.alloc(Math.round(24000 * seconds) * 2)
  for (let i = 0; i < pcm.length / 2; i++)
    pcm.writeInt16LE(Math.round(Math.sin(i / 18) * 5000), i * 2)
  const inlineData = { mimeType: 'audio/pcm;rate=24000', data: pcm.toString('base64') }
  return { serverContent: { modelTurn: { parts: [{ inlineData }] } } }
}

// A whole Live talk in the real app: the button, the consent, the ball, the words, mute, and every way it ends.
// No cloud and no real microphone. A stand-in for the Live server replaces WebSocket in the main process.
import { spawn } from 'node:child_process'
import { mkdir, writeFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import assert from 'node:assert/strict'

const cwd = process.cwd()
const root = resolve(cwd, '.lumi-test-temp', 'live-ui-' + Date.now())
await mkdir(root, { recursive: true })
const port = 41500 + Math.floor(Math.random() * 500)
const inspector = port + 1000
const child = spawn(
  join(cwd, 'node_modules', 'electron', 'dist', 'electron.exe'),
  [
    '--inspect=127.0.0.1:' + inspector,
    '.',
    '--disable-renderer-backgrounding',
    '--disable-background-timer-throttling',
    '--use-fake-device-for-media-stream',
    '--use-fake-ui-for-media-stream',
    '--remote-debugging-port=' + port,
    '--remote-debugging-address=127.0.0.1',
    '--user-data-dir=' + root
  ],
  { cwd, windowsHide: true, stdio: 'ignore' }
)
const pause = (ms) => new Promise((done) => setTimeout(done, ms))
const sockets = []

const connect = async (at, choose) => {
  let target
  for (let i = 0; i < 100 && !target; i++) {
    try {
      target = (await (await fetch('http://127.0.0.1:' + at + '/json/list')).json()).find(choose)
    } catch {
      /* still starting */
    }
    if (!target) await pause(150)
  }
  assert.ok(target, 'LUMI started')
  const socket = new WebSocket(target.webSocketDebuggerUrl)
  sockets.push(socket)
  await new Promise((done, fail) => {
    socket.addEventListener('open', done, { once: true })
    socket.addEventListener('error', fail, { once: true })
  })
  let id = 0
  const waiting = new Map()
  socket.addEventListener('message', (event) => {
    const message = JSON.parse(event.data)
    waiting.get(message.id)?.(message)
    waiting.delete(message.id)
  })
  const cdp = (method, params = {}) =>
    new Promise((done, fail) => {
      const n = ++id
      waiting.set(n, (message) =>
        message.error ? fail(new Error(message.error.message)) : done(message.result)
      )
      socket.send(JSON.stringify({ id: n, method, params }))
      setTimeout(() => {
        if (waiting.delete(n)) fail(new Error('No answer to ' + method))
      }, 20000).unref()
    })
  const run = async (expression) => {
    const answer = await cdp('Runtime.evaluate', {
      expression,
      awaitPromise: true,
      returnByValue: true
    })
    if (answer.exceptionDetails)
      throw new Error(
        answer.exceptionDetails.exception?.description ?? answer.exceptionDetails.text
      )
    return answer.result.value
  }
  return { cdp, run }
}

/** Runs inside the main process. It answers like the Live server and writes down what it received. */
const liveServer = () => {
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
      const pcm = Buffer.from(message.realtimeInput.audio.data, 'base64')
      let peak = 0
      for (let i = 0; i < pcm.length; i += 2) peak = Math.max(peak, Math.abs(pcm.readInt16LE(i)))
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

try {
  const app = await connect(port, (page) => page.type === 'page')
  const main = await connect(inspector, () => true)
  const { cdp, run } = app
  await main.run('(' + liveServer + ')()')
  const talks = () => main.run('liveServer.talks')
  const talk = async () => (await talks()).at(-1)
  const say = (message) => main.run('liveServer.now.say(' + JSON.stringify(message) + ')')
  const words = (who, text) =>
    say({
      serverContent: { [who === 'you' ? 'inputTranscription' : 'outputTranscription']: { text } }
    })
  /** A soft tone, as long as you like, in the format of LUMI's voice. */
  const voice = (seconds) => {
    const pcm = Buffer.alloc(Math.round(24000 * seconds) * 2)
    for (let i = 0; i < pcm.length / 2; i++)
      pcm.writeInt16LE(Math.round(Math.sin(i / 18) * 5000), i * 2)
    return say({
      serverContent: {
        modelTurn: {
          parts: [
            { inlineData: { mimeType: 'audio/pcm;rate=24000', data: pcm.toString('base64') } }
          ]
        }
      }
    })
  }

  const wait = async (query, message) => {
    for (let i = 0; i < 90; i++) {
      if (await run(query)) return
      await pause(110)
    }
    const seen = await run(
      'document.querySelector(".lh-hero,.l3-chat-page,.l3-quick-pet")?.innerText ?? document.body.innerText'
    )
    assert.fail(message + '. On the page: ' + seen.replace(/\s+/g, ' ').slice(0, 400))
  }
  const shown = (selector) => run('!!document.querySelector(' + JSON.stringify(selector) + ')')
  const text = (selector) =>
    run('document.querySelector(' + JSON.stringify(selector) + ')?.textContent ?? ""')
  const click = (selector) =>
    run(
      '(()=>{const e=document.querySelector(' +
        JSON.stringify(selector) +
        ');if(!e)throw Error("Missing: "+' +
        JSON.stringify(selector) +
        ');e.click()})()'
    )
  const nav = async (label) => {
    await click('.l3-nav-btn[title=' + label + ']')
    await pause(200)
  }
  const shot = async (name) => {
    const picture = await cdp('Page.captureScreenshot', { format: 'png' })
    await writeFile(join(root, name + '.png'), Buffer.from(picture.data, 'base64'))
  }
  const height = () =>
    run('Math.round(document.querySelector(".lh-hero").getBoundingClientRect().height)')
  const status = (expected) =>
    wait(
      'document.querySelector(".lv-state")?.textContent===' + JSON.stringify(expected),
      'Live says ' + expected
    )
  const start = async () => {
    await click('.lv-live')
    await wait(
      'document.querySelector("dialog[open]")?.innerText.includes("microphone audio")',
      'Consent before the microphone opens'
    )
    await click('dialog[open] .l3-consent-primary')
    await status('Listening…')
  }
  const ended = async (message) => {
    await wait(
      '!!document.querySelector(".l3-chat-form input")&&!document.querySelector(".lo-ball")',
      message
    )
    for (let i = 0; i < 20 && !(await talk()).closed; i++) await pause(50)
    assert.equal((await talk()).closed, true, message + ': the connection is closed')
  }

  await wait('!!window.api&&!!document.querySelector(".lh-hero .lv-live")', 'Home shows Live')
  await run('localStorage.setItem("lumi-intro-dismissed","1")')

  // 1. Private Mode: no question, no connection, just the reason and the way to change it.
  await nav('Chat')
  const mode = async (value) => {
    await run(
      '(()=>{const s=document.querySelector(\'select[aria-label="Chat mode"]\');s.value=' +
        JSON.stringify(value) +
        ';s.dispatchEvent(new Event("change",{bubbles:true}))})()'
    )
    await pause(300)
  }
  await run('window.api.aiSetKey("fictional-live-test-key-00000000")')
  await mode('offline')
  await nav('Home')
  const rest = await height()
  await click('.lh-hero .lv-live')
  await wait(
    'document.querySelector(".lv-note")?.textContent.includes("Private Mode")',
    'Live explains why it is off'
  )
  assert.equal(await shown('dialog[open]'), false)
  assert.equal(await height(), rest, 'The hint does not push Home down')
  assert.equal((await talks()).length, 0)
  await shot('home-hint')
  await click('.lh-hero .lv-live')
  assert.equal(await shown('.lv-note'), false, 'A second click takes the hint away')

  // 2. Smart Mode: it asks first, and "Cancel" opens nothing.
  await nav('Chat')
  await mode('hybrid')
  await nav('Home')
  await click('.lh-hero .lv-live')
  await wait('!!document.querySelector("dialog[open]")', 'Consent')
  await click('dialog[open] .l3-consent-buttons button:not(.l3-consent-primary)')
  await pause(200)
  assert.equal((await talks()).length, 0, 'Cancel starts nothing')

  // 3. A talk on Home.
  await start()
  assert.equal(await shown('.lh-hero.live .lo-ball'), true)
  assert.equal(await height(), rest, 'Live keeps the height of the block')
  const first = await talk()
  assert.equal(first.host, 'generativelanguage.googleapis.com')
  assert.deepEqual(first.setup.generationConfig.responseModalities, ['AUDIO'])
  await wait('document.querySelector(".lv-time").textContent!=="0:00"', 'The clock runs')
  for (let i = 0; i < 30 && !(await talk()).sound; i++) await pause(100)
  assert.ok((await talk()).sound > 0, 'The microphone reaches the server')
  await words('you', 'What should I ')
  await words('you', 'do first?')
  await wait(
    'document.querySelector(".lo-you").textContent==="What should I do first?"',
    'Your words'
  )
  await status('Thinking…')
  await shot('home-thinking')
  await words('lumi', 'Start with the report, ')
  await words('lumi', 'it is due tomorrow.')
  await voice(1.6)
  await status('LUMI is speaking')
  await wait(
    'document.querySelector(".lo-lumi").textContent==="Start with the report, it is due tomorrow."',
    "LUMI's words"
  )
  await pause(400)
  await shot('home-speaking')
  await say({ serverContent: { turnComplete: true } })
  await status('Listening…')

  // 4. The same talk goes on in Chat.
  await nav('Chat')
  await wait(
    '!!document.querySelector(".l3-chat-page .lo-ball")',
    'The ball is on the Chat page too'
  )
  assert.equal((await talks()).length, 1, 'Still the first talk')
  assert.equal((await talk()).closed, false)
  assert.equal(await text('.lo-lumi'), 'Start with the report, it is due tomorrow.')
  await shot('chat-live')

  // 5. Mute sends silence, and only silence.
  await click('.lv-mute')
  await status('You are muted')
  await pause(300)
  const muted = await talk()
  await pause(1500)
  const later = await talk()
  assert.equal(later.sound, muted.sound, 'Nothing you say leaves the computer while muted')
  assert.ok(later.silence > muted.silence, 'The talk stays open')
  await click('.lv-mute')
  for (let i = 0; i < 30 && (await talk()).sound === later.sound; i++) await pause(100)
  assert.ok((await talk()).sound > later.sound, 'The microphone is back')

  // 6. You can interrupt LUMI.
  await voice(5)
  await status('LUMI is speaking')
  await say({ serverContent: { interrupted: true } })
  await status('Listening…')

  // 7. The end button. The words stay in the conversation.
  await click('.lv-end')
  await ended('End Live')
  const feed = await text('.l3-chat-feed')
  assert.ok(
    feed.includes('What should I do first?') &&
      feed.includes('Start with the report, it is due tomorrow.'),
    'The talk is in the conversation'
  )
  await shot('chat-after')

  // 8. A page without the talk closes the microphone.
  await nav('Home')
  await start()
  assert.equal(await text('.lo-you'), '', 'A new talk starts with an empty stage')
  await shot('home-live-new')
  await nav('Tasks')
  for (let i = 0; i < 20 && !(await talk()).closed; i++) await pause(50)
  assert.equal((await talk()).closed, true, 'Leaving Home and Chat ends the talk')
  await nav('Home')
  await ended('The message bar is back')

  // 9. Three minutes are the limit. The clock of the page is moved, not the test.
  await start()
  const talking = await height()
  await run('(()=>{const now=Date.now;window.realNow=now;Date.now=()=>now()+178500})()')
  await main.run('liveServer.now.close()')
  await wait(
    'document.querySelector(".lv-note")?.textContent.includes("3 minutes")',
    'It says why it ended'
  )
  await run('Date.now=window.realNow')
  await ended('After three minutes')
  assert.equal(await height(), talking, 'The note does not move the page')
  await shot('home-limit')

  // 10. The server is not there: one plain sentence, and you can try again.
  await main.run('liveServer.refuse=true')
  await click('.lh-hero .lv-live')
  await click('dialog[open] .l3-consent-primary')
  await wait(
    '/failed|unavailable/.test(document.querySelector(".lv-note")?.textContent??"")',
    'It says that Live failed'
  )
  await ended('After a failed start')
  await main.run('liveServer.refuse=false')
  await start()
  await click('.lv-end')
  await ended('A new start works')

  // 11. The small box beside the desktop pet.
  await run(
    'Array.from(document.querySelectorAll(".l3-header-actions button")).find(b=>b.textContent.includes("Desktop pet")).click()'
  )
  await wait('!!document.querySelector(".l3-app.is-pet")&&innerWidth<=300', 'Desktop pet')
  await pause(450)
  await click('#livePetCanvas')
  await wait(
    '!!document.querySelector(".l3-quick-pet .lv-live")',
    'One click opens the small box with Live'
  )
  await pause(300)
  await run(
    '(()=>{const i=document.querySelector(".l3-chat-form input");Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,"value").set.call(i,"Remind me to study tomorrow at 5 PM");i.dispatchEvent(new Event("input",{bubbles:true}))})()'
  )
  await pause(100)
  await run('document.querySelector(".l3-chat-form").requestSubmit()')
  await wait(
    'document.querySelector(".l3-chat-actions .yes")?.textContent==="Save task"',
    'A task waits for an answer'
  )
  await wait('!!document.querySelector(".lv-live:not(:disabled)")', 'Live is free again')
  await start()
  assert.equal(
    await shown('.l3-chat-actions'),
    false,
    'No buttons that you cannot press while you talk'
  )
  await words('you', 'Hello')
  await words('lumi', 'Hi there!')
  await wait(
    'document.querySelector(".l3-quick-pet .lo-lumi")?.textContent==="Hi there!"',
    'The words in the small box'
  )
  await voice(1)
  await pause(400)
  await shot('pet-live')
  await click('.l3-quick-pet [aria-label="Close quick panel"]')
  await wait('!document.querySelector(".l3-quick-pet")', 'The small box is closed')
  for (let i = 0; i < 20 && !(await talk()).closed; i++) await pause(50)
  assert.equal((await talk()).closed, true, 'Closing the small box ends the talk')

  // 12. Closing the window ends it as well, also when LUMI stays in the tray.
  await run('window.api.backgroundSet(true)')
  await pause(300)
  await click('#livePetCanvas')
  await wait('!!document.querySelector(".l3-quick-pet .lv-live")', 'The small box again')
  await pause(300)
  assert.equal(
    await text('.l3-chat-actions .yes'),
    'Save task',
    'The task still waits, under the same words'
  )
  await start()
  const count = (await talks()).length
  await run('setTimeout(()=>window.api.closeWindow(),50)')
  for (let i = 0; i < 40 && !(await talk().catch(() => ({ closed: 'gone' }))).closed; i++)
    await pause(50)
  assert.ok(
    (await talk().catch(() => ({ closed: 'gone' }))).closed,
    'Closing the window ends the talk'
  )
  console.log(
    'Live passed: consent, private hint, words, thinking, voice, one talk on Home and Chat, mute, interruption, end, leaving, 3 minutes, failure, small box, window closed.',
    count,
    'talks'
  )
  console.log('Screenshots:', root)
} finally {
  sockets.forEach((socket) => socket.close())
  child.kill()
}

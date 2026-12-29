// Opens the built desktop app with an empty profile and drives it through its debugging port.
// A pretend microphone, no cloud. Used by the interface tests of the chat and of Live.
import { spawn } from 'node:child_process'
import { mkdir, writeFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import assert from 'node:assert/strict'

export const pause = (ms) => new Promise((done) => setTimeout(done, ms))

export async function openDesktop(name) {
  const cwd = process.cwd()
  const root = resolve(cwd, '.lumi-test-temp', name + '-' + Date.now())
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
  const sockets = []
  const close = () => {
    sockets.forEach((socket) => socket.close())
    child.kill()
  }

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

  try {
    const { cdp, run } = await connect(port, (page) => page.type === 'page')
    const main = await connect(inspector, () => true)
    const at = (selector) => 'document.querySelector(' + JSON.stringify(selector) + ')'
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
    const click = (selector) =>
      run(
        '(()=>{const e=' +
          at(selector) +
          ';if(!e)throw Error("Missing: "+' +
          JSON.stringify(selector) +
          ');e.click()})()'
      )
    return {
      root,
      close,
      cdp,
      run,
      main,
      wait,
      click,
      shown: (selector) => run('!!' + at(selector)),
      text: (selector) => run(at(selector) + '?.textContent ?? ""'),
      nav: async (label) => {
        await click('.l3-nav-btn[title=' + label + ']')
        await pause(200)
      },
      shot: async (file) => {
        const picture = await cdp('Page.captureScreenshot', { format: 'png' })
        await writeFile(join(root, file + '.png'), Buffer.from(picture.data, 'base64'))
      }
    }
  } catch (error) {
    close()
    throw error
  }
}

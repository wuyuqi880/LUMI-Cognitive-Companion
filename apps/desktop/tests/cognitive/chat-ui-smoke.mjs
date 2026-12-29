// The written chat in the real app: short task lists that open what they name, saving and undoing,
// and the small box beside the desktop pet, which keeps the whole answer in words.
import assert from 'node:assert/strict'
import { openDesktop, pause } from './desktop-window.mjs'

const app = await openDesktop('chat-ui')
try {
  const { run, wait, click, shown, text, nav, shot } = app
  await wait('!!window.api&&!!document.querySelector(".lh-hero .l3-chat-form")', 'Home is open')
  await run('localStorage.setItem("lumi-intro-dismissed","1")')
  const seeded = await run(`(async()=>{
    const names=['Read two pages','Pack the bag','Return the books','Write the log','Pay the fee','Plan the picnic']
    for(const [i,title] of names.entries()){
      const due=new Date();due.setDate(due.getDate()+1+i);due.setHours(17,0,0,0)
      const draft=await window.api.cognitivePreview({title,dueAt:due.toISOString(),importance:i===4?5:3,workloadHours:1})
      await window.api.cognitiveConfirm(draft.previewId,[60])
    }
    return (await window.api.cognitiveListTasks()).length
  })()`)
  assert.equal(seeded, 6)
  await run('location.reload()')
  await wait('!!document.querySelector(".lh-hero .l3-chat-form")', 'Home again')

  const tasks = () => run('window.api.cognitiveListTasks().then(all=>all.map(t=>t.title))')
  const say = async (words) => {
    const before = await run('document.querySelectorAll(".l3-message.lumi").length')
    await run(
      '(()=>{const i=document.querySelector(".l3-chat-form input");Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,"value").set.call(i,' +
        JSON.stringify(words) +
        ');i.dispatchEvent(new Event("input",{bubbles:true}))})()'
    )
    await pause(80)
    await run('document.querySelector(".l3-chat-form").requestSubmit()')
    await answer(before)
  }
  const answer = (before) =>
    wait(
      'document.querySelectorAll(".l3-message.lumi").length>' +
        before +
        '&&!document.querySelector(".l3-live-typing")',
      'LUMI answers'
    )
  const press = async (selector) => {
    const before = await run('document.querySelectorAll(".l3-message.lumi").length')
    await click(selector)
    await answer(before)
  }
  const last = '.l3-message:nth-last-child(1 of .l3-message) '
  const rows = () =>
    run(
      '[...document.querySelectorAll("' + last + '.lh-tasks strong")].map(row=>row.textContent)'
    )

  // 1. Home shows the first three and says where the rest is.
  await say('Show my tasks')
  assert.equal(await text(last + 'p'), '6 tasks are open.')
  assert.deepEqual(await rows(), ['Read two pages', 'Pack the bag', 'Return the books'])
  assert.equal(await text(last + '.more'), '3 more in Chat')
  await shot('home-list')
  await click(last + '.more')
  await wait('!!document.querySelector(".l3-chat-page")', 'The Chat page')
  assert.equal((await rows()).length, 6, 'Chat shows them all')
  await shot('chat-list')

  // 2. A row opens its task.
  await click(last + '.lh-tasks button')
  await wait(
    '[...document.querySelectorAll("dialog[open] input,.l3-modal input")].some(i=>i.value==="Read two pages")',
    'The task opens'
  )
  await run(
    '[...document.querySelectorAll("dialog[open] button,.l3-modal button")].find(b=>/close|cancel/i.test(b.getAttribute("aria-label")??b.textContent)).click()'
  )
  await wait('!document.querySelector("dialog[open],.l3-modal")', 'The task is closed')

  // 3. “Why” is answered in plain words, the most urgent first, and a row leads to the reasoning.
  await say('Why is this my priority?')
  const why = await text(last + 'p')
  assert.match(why, /^.+ comes first\. .*deadline.*, .+ importance, .+ effort\.$/i)
  assert.doesNotMatch(await text(last), /FZ-|activation/)
  const top = (await rows())[0]
  assert.ok(why.startsWith(top))
  await click(last + '.lh-tasks button')
  await wait(
    '!!document.querySelector(".l3-nav-btn.active[title=Reasoning]")&&document.querySelector(".l3-main").innerText.includes(' +
      JSON.stringify(top) +
      ')',
    'The reasoning of that task'
  )

  // 4. Two tasks at once: one button saves both, Undo takes both back.
  await nav('Home')
  await say('Remind me to call grandma tomorrow at 9 AM; remind me to buy milk tomorrow at 6 PM')
  assert.equal(await text('.l3-chat-actions .yes'), 'Save tasks')
  assert.equal(await text('.l3-chat-actions .no'), 'Not now')
  assert.equal((await tasks()).length, 6, 'Nothing is saved before the yes')
  await press('.l3-chat-actions .yes')
  assert.equal((await tasks()).length, 8)
  assert.equal(await text('.l3-chat-actions .no'), 'Undo')
  await shot('home-saved')
  await press('.l3-chat-actions .no')
  assert.equal((await tasks()).length, 6)

  // 5. “Not now” leaves nothing behind.
  await say('Remind me to water the plants tomorrow at 8 PM')
  assert.equal(await text('.l3-chat-actions .yes'), 'Save task')
  await press('.l3-chat-actions .no')
  assert.equal((await tasks()).length, 6)
  assert.equal(await shown('.l3-chat-actions'), false)

  // 6. The small box beside the pet reads as before: words, no list.
  await run(
    'Array.from(document.querySelectorAll(".l3-header-actions button")).find(b=>b.textContent.includes("Desktop pet")).click()'
  )
  await wait('!!document.querySelector(".l3-app.is-pet")&&innerWidth<=300', 'Desktop pet')
  await pause(450)
  await click('#livePetCanvas')
  await wait('!!document.querySelector(".l3-quick-pet .l3-chat-form")', 'The small box')
  await pause(300)
  await say('Show my tasks')
  assert.equal(await shown('.l3-quick-pet .lh-tasks'), false)
  assert.match(await text('.l3-quick-pet ' + last + 'p'), /Read two pages — .+Pay the fee — /s)
  await shot('pet-list')
  console.log('Chat passed: lists on Home and Chat, open a task, why, save two, undo, not now, small box.')
  console.log('Screenshots:', app.root)
} finally {
  app.close()
}

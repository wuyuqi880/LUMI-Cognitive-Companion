/**
 * The letter editor shared by LUMI for Windows, the web app and the phone. It draws one page in its
 * own units and scales it, so a letter looks the same on every screen and in the exported file.
 * It owns arranging (drag, touch, keyboard, zoom, layers, undo); the host owns loading and saving.
 */
import { iconMarkup, type IconName } from '../../../shared/design/icons.ts'
import type { JournalLayout, JournalPlace, JournalText } from '../../../shared/life.ts'
import {
  History, fitView, fitScale, lineOffset, movePlace, moveText, newText, pageSize, photoBox, restack, scalePlace, settleView,
  sizeText, sortPhotos, stack, textStyle, turnPlace, zoomView, type Size, type View
} from '../../../shared/journal-layout.ts'
import './paper.css'

export type PaperPhoto = { id: string; kind: string; caption: string; src: string }
export type PaperValue = { layout: JournalLayout; texts: JournalText[] }
export type PaperItem = { kind: 'text' | 'photo'; id: string }
export type PaperOptions = {
  onChange: (value: PaperValue) => void
  /** A text box or photo was picked, or nothing is. `tap` means a finger touched it to open it. */
  onSelect?: (item: PaperItem | null, how: 'tap' | 'other') => void
  /** A larger copy of a photo for close-up viewing. */
  sharp?: (id: string) => Promise<string | null>
}
type Drag = { mode: 'move' | 'resize' | 'scale' | 'turn' | 'pan'; item: PaperItem | null; x: number; y: number; base: PaperValue; view: View; touch: boolean; moved: boolean; again: boolean; tap: PaperItem | null }

const papers: [JournalLayout['style'], string][] = [['cotton', 'Cotton'], ['lace', 'Blue lace'], ['linen', 'Linen']]
const button = (attrs: string, icon: IconName | '', label: string, text = ''): string =>
  `<button type="button" ${attrs} aria-label="${label}" title="${label}">${icon ? iconMarkup(icon, 17, 2) : ''}${text}</button>`
const keyOf = (item: PaperItem): string => item.kind + ':' + item.id
const step = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] } as Record<string, [number, number]>

export class PaperEditor {
  private readonly host: HTMLElement
  private readonly options: PaperOptions
  private readonly frame: HTMLElement
  private readonly page: HTMLElement
  /** Outline and handles of the selected item. They lie above every layer, so a photo under text stays reachable. */
  private readonly grips: HTMLElement
  private readonly tray: HTMLElement
  private readonly bar: HTMLElement
  private readonly status: HTMLElement
  private readonly nodes = new Map<string, HTMLElement>()
  private readonly natural = new Map<string, Size>()
  private readonly sharpened = new Set<string>()
  private readonly pointers = new Map<number, { x: number; y: number }>()
  private readonly sized: ResizeObserver
  private history: History<PaperValue>
  /** What is on screen now; differs from history.now only while something is being dragged. */
  private live: PaperValue
  private photos: PaperPhoto[] = []
  private selected: PaperItem | null = null
  private view: View = { k: 1, x: 0, y: 0 }
  private atFit = true
  private space: Size = { w: 0, h: 0 }
  private drag: Drag | null = null
  private pinch: { distance: number; view: View; x: number; y: number } | null = null
  private lastMove: PointerEvent | null = null
  private tapped: PaperItem | null = null
  private raf = 0

  constructor(host: HTMLElement, options: PaperOptions) {
    this.host = host
    this.options = options
    this.live = { layout: { style: 'cotton', orientation: 'landscape', ruled: true, photos: {} }, texts: [] }
    this.history = new History(this.live)
    host.classList.add('paper-editor')
    host.innerHTML =
      '<div class="paper-tools" role="toolbar" aria-label="Letter design">' +
        '<div class="journal-style-picker" role="group" aria-label="Paper">' + papers.map(([id, name]) => `<button type="button" class="paper-option ${id}" data-paper="${id}">${name}</button>`).join('') + '</div>' +
        '<div class="journal-format" role="group" aria-label="Page"><span class="paper-pair"><button type="button" data-turn-page="portrait">Portrait</button><button type="button" data-turn-page="landscape">Landscape</button></span>' +
        '<span class="paper-pair"><button type="button" data-lines="on">Ruled</button><button type="button" data-lines="off">Blank</button></span></div>' +
        '<div class="paper-actions">' + button('class="journal-add-text" data-do="add"', 'text', 'Add a text box', 'Text') + button('data-do="undo"', 'undo', 'Undo') + button('class="flip" data-do="redo"', 'undo', 'Redo') + '</div>' +
      '</div>' +
      '<div class="paper-frame"><div class="journal-paper"><div class="journal-rules" aria-hidden="true"></div><div class="paper-grips" hidden></div></div></div>' +
      '<div class="paper-foot"><div class="paper-bar" role="toolbar" aria-label="Selected item"></div>' +
        '<div class="paper-zoom" role="group" aria-label="Zoom">' + button('data-do="out"', 'minus', 'Zoom out') + '<button type="button" data-do="fit" aria-label="Fit the page" title="Fit the page"></button>' + button('data-do="in"', 'plus', 'Zoom in') + '</div></div>' +
      '<div class="paper-tray" hidden></div><span class="paper-status" role="status"></span>'
    const find = (selector: string): HTMLElement => host.querySelector<HTMLElement>(selector)!
    this.frame = find('.paper-frame'); this.page = find('.journal-paper'); this.grips = find('.paper-grips'); this.tray = find('.paper-tray'); this.bar = find('.paper-bar'); this.status = find('.paper-status')
    host.addEventListener('click', this.onClick)
    host.addEventListener('input', this.onInput)
    host.addEventListener('keydown', this.onKey)
    host.addEventListener('focusin', this.onFocus)
    this.frame.addEventListener('pointerdown', this.onDown)
    // A drag keeps following the pointer when it leaves the page.
    window.addEventListener('pointermove', this.onMove)
    window.addEventListener('pointerup', this.onUp)
    window.addEventListener('pointercancel', this.onCancel)
    this.frame.addEventListener('dblclick', this.onDouble)
    this.frame.addEventListener('wheel', this.onWheel, { passive: false })
    this.frame.addEventListener('scroll', this.onScroll)
    this.sized = new ResizeObserver(() => this.measure())
    this.sized.observe(this.frame)
    this.measure()
  }

  // ---- For the host ---------------------------------------------------------------------
  /** Opens a letter. Undo starts again from here. */
  load(value: PaperValue, photos: PaperPhoto[]): void {
    this.history = new History(value)
    this.live = value
    this.photos = photos
    this.selected = null
    this.atFit = true
    this.drag = this.pinch = null
    this.draw()
    this.place(fitView(this.space, this.size))
  }
  setPhotos(photos: PaperPhoto[]): void { this.photos = photos; this.draw() }
  setText(id: string, text: string): void { this.edit({ ...this.live, texts: this.live.texts.map(t => t.id === id ? { ...t, text } : t) }, 'type:' + id) }
  addText(x?: number, y?: number, focus = true): string | null {
    if (this.live.texts.length >= 40) { this.say('A letter can hold 40 text boxes.'); return null }
    const text = newText(crypto.randomUUID(), this.live.texts.length, x, y)
    this.edit({ ...this.live, texts: [...this.live.texts, text] })
    this.select({ kind: 'text', id: text.id })
    if (focus) this.nodes.get('text:' + text.id)?.querySelector<HTMLElement>('textarea')?.focus({ preventScroll: true })
    return text.id
  }
  get value(): PaperValue { return this.live }
  undo(): void { if (this.history.undo()) this.restore('Undone') }
  redo(): void { if (this.history.redo()) this.restore('Redone') }
  destroy(): void {
    cancelAnimationFrame(this.raf)
    this.sized.disconnect()
    window.removeEventListener('pointermove', this.onMove)
    window.removeEventListener('pointerup', this.onUp)
    window.removeEventListener('pointercancel', this.onCancel)
    for (const [type, listener] of [['click', this.onClick], ['input', this.onInput], ['keydown', this.onKey], ['focusin', this.onFocus]] as [string, EventListener][]) this.host.removeEventListener(type, listener)
    this.host.replaceChildren()
    this.host.classList.remove('paper-editor')
  }

  // ---- State -----------------------------------------------------------------------------
  private get size(): Size { return pageSize(this.live.layout.orientation) }
  private restore(message: string): void {
    this.live = this.history.now
    if (this.selected && !this.exists(this.selected)) this.selected = null
    this.draw()
    this.place(this.atFit ? fitView(this.space, this.size) : settleView(this.view, this.space, this.size))
    this.say(message)
    this.options.onChange(this.live)
  }
  private edit(next: PaperValue, key = ''): void {
    this.history.push(next, key)
    this.live = next
    this.draw()
    this.options.onChange(next)
  }
  private exists(item: PaperItem): boolean {
    return item.kind === 'text' ? this.live.texts.some(t => t.id === item.id) : sortPhotos(this.live.layout, this.photos).onPage.some(p => p.photo.id === item.id)
  }
  private placeFor(id: string): JournalPlace | undefined { return sortPhotos(this.live.layout, this.photos).onPage.find(p => p.photo.id === id)?.place }
  private withPlace(value: PaperValue, id: string, place: JournalPlace): PaperValue { return { ...value, layout: { ...value.layout, photos: { ...value.layout.photos, [id]: place } } } }
  private withText(value: PaperValue, text: JournalText): PaperValue { return { ...value, texts: value.texts.map(t => t.id === text.id ? text : t) } }
  private say(message: string): void { this.status.textContent = ''; requestAnimationFrame(() => { this.status.textContent = message }) }
  private select(item: PaperItem | null, how: 'tap' | 'other' = 'other'): void {
    const same = item?.id === this.selected?.id && item?.kind === this.selected?.kind
    if (same && how === 'other') return
    this.selected = item
    this.draw()
    this.options.onSelect?.(item, how)
  }

  // ---- Actions on the selected item --------------------------------------------------------
  private change(item: PaperItem, action: string, dx = 0, dy = 0): void {
    const key = action + ':' + item.id
    if (['up', 'down', 'front', 'back'].includes(action)) {
      const { onPage } = sortPhotos(this.live.layout, this.photos)
      const layer = restack(stack(onPage.map(p => ({ id: p.photo.id, place: p.place })), this.live.texts), item.id, action as 'up')
      if (layer === null) { this.say(action === 'up' ? 'Already in front.' : 'Already at the back.'); return }
      const place = this.placeFor(item.id), text = this.live.texts.find(t => t.id === item.id)
      if (item.kind === 'photo' && place) this.edit(this.withPlace(this.live, item.id, { ...place, layer }))
      else if (text) this.edit(this.withText(this.live, { ...text, layer }))
      this.say(action === 'up' ? 'Moved forward.' : 'Moved back.')
      return
    }
    if (item.kind === 'text') {
      const text = this.live.texts.find(t => t.id === item.id)
      if (!text) return
      if (action === 'remove') { this.edit({ ...this.live, texts: this.live.texts.filter(t => t.id !== item.id) }); this.select(null); this.say('Text box removed. Undo brings it back.') }
      if (action === 'move') this.edit(this.withText(this.live, moveText(text, dx, dy)), key)
      if (action === 'resize') this.edit(this.withText(this.live, sizeText(text, dx, dy)), key)
      if (action === 'fit') {
        const field = this.nodes.get(keyOf(item))?.querySelector('textarea')
        if (field) this.edit(this.withText(this.live, sizeText(text, 0, (field.scrollHeight + 2 - field.clientHeight) / this.size.h)))
      }
      return
    }
    const place = this.placeFor(item.id)
    if (!place) return
    if (action === 'remove') { this.edit(this.withPlace(this.live, item.id, { ...place, off: true })); this.select(null); this.say('Photo taken off the page. It stays in the album.') }
    if (action === 'move') this.edit(this.withPlace(this.live, item.id, movePlace(place, dx, dy)), key)
    if (action === 'bigger' || action === 'smaller') this.edit(this.withPlace(this.live, item.id, scalePlace(place, action === 'bigger' ? 1.12 : 1 / 1.12)), 'scale:' + item.id)
    if (action === 'left' || action === 'right') this.edit(this.withPlace(this.live, item.id, turnPlace(place, action === 'left' ? -5 : 5)), 'turn:' + item.id)
    if (action === 'reset') this.edit(this.withPlace(this.live, item.id, { x: place.x, y: place.y, ...(place.layer === undefined ? {} : { layer: place.layer }) }))
  }

  private readonly onClick = (event: MouseEvent): void => {
    if (this.tapped) { const item = this.tapped; this.tapped = null; this.select(item, 'tap'); return }
    const target = (event.target as Element).closest<HTMLElement>('button')
    if (!target) return
    const d = target.dataset, layout = this.live.layout
    if (d.paper) this.edit({ ...this.live, layout: { ...layout, style: d.paper as JournalLayout['style'] } })
    if (d.turnPage && d.turnPage !== layout.orientation) {
      this.edit({ ...this.live, layout: { ...layout, orientation: d.turnPage as JournalLayout['orientation'] } })
      this.atFit = true
      this.place(fitView(this.space, this.size))
    }
    if (d.lines) this.edit({ ...this.live, layout: { ...layout, ruled: d.lines === 'on' } })
    if (d.do === 'add') this.addText(undefined, undefined, !matchMedia('(pointer: coarse)').matches)
    if (d.do === 'undo') this.undo()
    if (d.do === 'redo') this.redo()
    if (d.do === 'in' || d.do === 'out') this.zoom(d.do === 'in' ? 1.3 : 1 / 1.3, { x: this.space.w / 2, y: this.space.h / 2 }, true)
    if (d.do === 'fit') { this.atFit = true; this.place(fitView(this.space, this.size), true) }
    if (d.change && this.selected) this.change(this.selected, d.change)
    if ('removeText' in d && this.selected) this.change(this.selected, 'remove')
    if (d.fitText) this.change({ kind: 'text', id: d.fitText }, 'fit')
    if (d.bring) {
      const { off: _off, ...place } = layout.photos[d.bring] ?? { x: 0.5, y: 0.5 }
      this.edit(this.withPlace(this.live, d.bring, place))
      this.select({ kind: 'photo', id: d.bring })
    }
  }
  private readonly onInput = (event: Event): void => {
    const field = event.target as HTMLTextAreaElement, id = field.closest<HTMLElement>('.journal-text-box')?.dataset.id
    // A title wraps like the printed page, but stays one paragraph.
    if (id) this.setText(id, field.classList.contains('journal-title') ? field.value.replace(/\s*\n\s*/g, ' ') : field.value)
  }
  private readonly onFocus = (event: FocusEvent): void => {
    const node = (event.target as Element).closest<HTMLElement>('[data-paper-item]')
    if (!node) return
    this.select({ kind: node.dataset.paperItem as PaperItem['kind'], id: node.dataset.id! })
    // Writing needs readable text, so a small page moves closer to the box that was opened.
    if ((event.target as Element).matches('textarea') && this.view.k * textStyle.body.size < 10.5) this.closeUp(node, 1)
  }
  private readonly onKey = (event: KeyboardEvent): void => {
    const mod = event.ctrlKey || event.metaKey, target = event.target as Element, letter = event.key.toLowerCase()
    if (mod && !event.altKey && (letter === 'z' || letter === 'y')) { event.preventDefault(); if (letter === 'y' || event.shiftKey) this.redo(); else this.undo(); return }
    if (mod && ['=', '+', '-', '0'].includes(event.key)) {
      event.preventDefault()
      if (event.key === '0') { this.atFit = true; this.place(fitView(this.space, this.size), true) }
      else this.zoom(event.key === '-' ? 1 / 1.3 : 1.3, { x: this.space.w / 2, y: this.space.h / 2 }, true)
      return
    }
    const node = target.closest<HTMLElement>('[data-paper-item]')
    if (!node || mod || target.matches('textarea')) return
    const item: PaperItem = { kind: node.dataset.paperItem as PaperItem['kind'], id: node.dataset.id! }
    const move = step[event.key], far = event.shiftKey ? 0.05 : 0.01
    let action = ''
    if (move) action = event.altKey ? item.kind === 'text' ? 'resize' : move[0] + move[1] > 0 ? 'bigger' : 'smaller' : 'move'
    else if (event.key === 'Delete' || event.key === 'Backspace') action = 'remove'
    else if (event.key === '+' || event.key === '=') action = item.kind === 'photo' ? 'bigger' : ''
    else if (event.key === '-') action = item.kind === 'photo' ? 'smaller' : ''
    else if (event.key === ',' || event.key === '.') action = item.kind === 'photo' ? event.key === ',' ? 'left' : 'right' : ''
    else if (event.key === 'PageUp') action = 'up'
    else if (event.key === 'PageDown') action = 'down'
    else if (event.key === 'Enter' && item.kind === 'text' && !target.matches('button[data-remove-text],button[data-fit-text]')) { event.preventDefault(); node.querySelector<HTMLElement>('textarea')?.focus(); return }
    if (!action) return
    event.preventDefault()
    this.change(item, action, (move?.[0] ?? 0) * far, (move?.[1] ?? 0) * far)
  }

  // ---- Mouse, pen and touch ------------------------------------------------------------------
  private readonly onDown = (event: PointerEvent): void => {
    const target = event.target as Element, touch = event.pointerType === 'touch'
    if (event.isPrimary) this.pointers.clear()
    this.tapped = null
    this.pointers.set(event.pointerId, { x: event.clientX, y: event.clientY })
    if (this.pointers.size === 2) {
      // A second finger always means zoom; a drag that had begun is taken back.
      if (this.drag) { this.live = this.drag.base; this.drag = null; this.draw() }
      const [a, b] = [...this.pointers.values()]
      this.pinch = { distance: Math.hypot(a.x - b.x, a.y - b.y), view: this.view, ...this.local((a.x + b.x) / 2, (a.y + b.y) / 2) }
      event.preventDefault()
      return
    }
    if (event.button > 1 || this.pointers.size > 2) return
    const handle = target.closest<HTMLElement>('[data-mode]'), node = target.closest<HTMLElement>('[data-paper-item]')
    const under: PaperItem | null = node && event.button === 0 ? { kind: node.dataset.paperItem as PaperItem['kind'], id: node.dataset.id! } : null
    if (under && !handle && target.closest('button')) return
    if (under?.kind === 'text' && !handle && !touch) return // A mouse click in text is for writing.
    // Text covers much of a small page, so a finger moves it only after a tap has chosen it.
    // Until then the same movement scrolls or pans, as it would anywhere else.
    const item = touch && under?.kind === 'text' && node !== this.grips ? null : under
    if (!item && this.atFit && !touch) { this.select(null); return }
    const mode = item ? (handle?.dataset.mode as Drag['mode'] | undefined) ?? 'move' : 'pan'
    this.drag = { mode, item, x: event.clientX, y: event.clientY, base: this.live, view: this.view, touch, moved: false, again: !!item && item.id === this.selected?.id, tap: under }
    if (!touch) event.preventDefault()
    if (item && !touch) { this.select(item); (handle ?? this.nodes.get(keyOf(item)))?.focus({ preventScroll: true }) }
  }
  private readonly onMove = (event: PointerEvent): void => {
    if (!this.pointers.has(event.pointerId)) return
    this.pointers.set(event.pointerId, { x: event.clientX, y: event.clientY })
    if (!this.drag && !this.pinch) return
    if (this.drag && !this.drag.moved && Math.hypot(event.clientX - this.drag.x, event.clientY - this.drag.y) < (this.drag.touch ? 6 : 3)) return
    if (this.drag) this.drag.moved = true
    this.lastMove = event
    // At most one redraw per frame, however fast the pointer reports.
    if (!this.raf) this.raf = requestAnimationFrame(() => { this.raf = 0; this.follow() })
  }
  private follow(): void {
    const event = this.lastMove
    if (!event) return
    this.lastMove = null
    if (this.pinch && this.pointers.size >= 2) {
      const [a, b] = [...this.pointers.values()], middle = this.local((a.x + b.x) / 2, (a.y + b.y) / 2), start = this.pinch
      const zoomed = zoomView(start.view, Math.hypot(a.x - b.x, a.y - b.y) / Math.max(1, start.distance), start, this.space, this.size)
      this.place(settleView({ ...zoomed, x: zoomed.x + middle.x - start.x, y: zoomed.y + middle.y - start.y }, this.space, this.size))
      return
    }
    const drag = this.drag
    if (!drag) return
    const dx = event.clientX - drag.x, dy = event.clientY - drag.y
    if (drag.mode === 'pan') { this.place(settleView({ k: drag.view.k, x: drag.view.x + dx, y: drag.view.y + dy }, this.space, this.size)); return }
    const item = drag.item!, fx = dx / (this.view.k * this.size.w), fy = dy / (this.view.k * this.size.h)
    if (item.kind === 'text') {
      const text = drag.base.texts.find(t => t.id === item.id)
      if (text) this.live = this.withText(drag.base, drag.mode === 'resize' ? sizeText(text, fx, fy) : moveText(text, fx, fy))
    } else {
      const place = sortPhotos(drag.base.layout, this.photos).onPage.find(p => p.photo.id === item.id)?.place
      if (!place) return
      const box = this.boxOf(item.id, place), at = this.local(event.clientX, event.clientY)
      const cx = this.view.x + (box.x + box.w / 2) * this.view.k, cy = this.view.y + (box.y + box.h / 2) * this.view.k, from = this.local(drag.x, drag.y)
      if (drag.mode === 'move') this.live = this.withPlace(drag.base, item.id, movePlace(place, fx, fy))
      if (drag.mode === 'scale') this.live = this.withPlace(drag.base, item.id, scalePlace(place, Math.hypot(at.x - cx, at.y - cy) / Math.max(8, Math.hypot(from.x - cx, from.y - cy))))
      if (drag.mode === 'turn') {
        const turned = turnPlace(place, (Math.atan2(at.y - cy, at.x - cx) - Math.atan2(from.y - cy, from.x - cx)) * 180 / Math.PI)
        this.live = this.withPlace(drag.base, item.id, event.shiftKey ? { ...turned, angle: Math.round((turned.angle ?? 0) / 15) * 15 } : turned)
      }
    }
    this.draw()
  }
  private readonly onUp = (event: PointerEvent): void => {
    if (this.raf) { cancelAnimationFrame(this.raf); this.raf = 0 }
    if (this.lastMove) this.follow()
    this.pointers.delete(event.pointerId)
    if (this.pinch) { if (this.pointers.size < 2) this.pinch = null; return }
    const drag = this.drag
    this.drag = null
    if (!drag) return
    if (drag.moved && drag.mode !== 'pan' && this.live !== drag.base) {
      const next = this.live
      this.live = drag.base
      this.edit(next)
    }
    if (!drag.moved && drag.again && drag.item?.kind === 'photo') {
      // A second click on a chosen photo reaches the text that lies over it.
      const under = document.elementsFromPoint(event.clientX, event.clientY).find(e => e.matches('.journal-text-box,.journal-title,.journal-body')), box = under?.closest<HTMLElement>('.journal-text-box')
      if (box) { if (drag.touch) this.tapped = { kind: 'text', id: box.dataset.id! }; else box.querySelector('textarea')!.focus({ preventScroll: true }); return }
    }
    // The click that follows a tap opens the item: earlier, the browser would take the focus away again.
    if (drag.touch && drag.moved && drag.item) this.select(drag.item)
    if (drag.touch && !drag.moved && drag.tap) this.tapped = drag.tap
    else if (!drag.item && !drag.moved) this.select(null)
  }
  private readonly onCancel = (event: PointerEvent): void => {
    this.pointers.delete(event.pointerId)
    if (this.pointers.size < 2) this.pinch = null
    if (this.drag) { this.live = this.drag.base; this.drag = null; this.lastMove = null; this.draw() }
  }
  private readonly onDouble = (event: MouseEvent): void => {
    if (event.target !== this.page && event.target !== this.page.firstElementChild) return
    const at = this.local(event.clientX, event.clientY)
    this.addText((at.x - this.view.x) / this.view.k / this.size.w, (at.y - this.view.y) / this.view.k / this.size.h)
  }
  private readonly onWheel = (event: WheelEvent): void => {
    if (event.ctrlKey || event.metaKey) {
      event.preventDefault()
      this.zoom(Math.exp(-event.deltaY * (Math.abs(event.deltaY) < 40 ? 0.012 : 0.0022)), this.local(event.clientX, event.clientY))
      return
    }
    if (this.atFit) return
    const field = (event.target as Element).closest('textarea')
    if (field && field === document.activeElement && field.scrollHeight > field.clientHeight + 2) return
    event.preventDefault()
    const across = event.shiftKey && !event.deltaX
    this.place(settleView({ k: this.view.k, x: this.view.x - (across ? event.deltaY : event.deltaX), y: this.view.y - (across ? 0 : event.deltaY) }, this.space, this.size))
  }

  /** The browser scrolls a clipped frame to show the caret or a focused item. Take that over as a pan. */
  private readonly onScroll = (): void => {
    const { scrollLeft: x, scrollTop: y } = this.frame
    if (!x && !y) return
    this.frame.scrollTo(0, 0)
    this.place(settleView({ k: this.view.k, x: this.view.x - x, y: this.view.y - y }, this.space, this.size))
  }

  // ---- Zoom -----------------------------------------------------------------------------------
  private local(clientX: number, clientY: number): { x: number; y: number } { const box = this.frame.getBoundingClientRect(); return { x: clientX - box.left - this.frame.clientLeft, y: clientY - box.top - this.frame.clientTop } }
  private zoom(factor: number, at: { x: number; y: number }, glide = false): void { this.place(zoomView(this.view, factor, at, this.space, this.size), glide) }
  /** Brings one item to the middle at the given scale. */
  private closeUp(node: HTMLElement, k: number): void {
    const x = node.offsetLeft + node.offsetWidth / 2, y = node.offsetTop + Math.min(node.offsetHeight, this.space.h / k) / 2
    this.place(settleView({ k, x: this.space.w / 2 - x * k, y: this.space.h / 2 - y * k }, this.space, this.size), true)
  }
  private measure(): void {
    const w = this.frame.clientWidth, h = this.frame.clientHeight
    if (!w || !h) return
    this.space = { w, h }
    this.place(this.atFit ? fitView(this.space, this.size) : settleView(this.view, this.space, this.size))
  }
  private place(view: View, glide = false): void {
    this.view = view
    this.atFit = view.k <= fitScale(this.space, this.size) * 1.004
    this.page.classList.toggle('gliding', glide)
    this.page.style.transform = `translate(${view.x}px,${view.y}px) scale(${view.k})`
    this.page.style.setProperty('--unscale', String(1 / view.k))
    this.frame.classList.toggle('zoomed', !this.atFit)
    this.host.querySelector('[data-do=fit]')!.textContent = Math.round(view.k * 100) + '%'
    this.sharpen()
  }
  /** Replaces the small preview with the stored picture once a photo is shown large. */
  private sharpen(): void {
    if (!this.options.sharp) return
    for (const photo of this.photos) {
      const node = this.nodes.get('photo:' + photo.id)
      if (!node || this.sharpened.has(photo.id) || node.offsetWidth * this.view.k * devicePixelRatio < 340) continue
      this.sharpened.add(photo.id)
      void this.options.sharp(photo.id).then(src => { if (src) node.querySelector('img')!.src = src }).catch(() => { this.sharpened.delete(photo.id) })
    }
  }

  // ---- Drawing --------------------------------------------------------------------------------
  private boxOf(id: string, place: JournalPlace): { x: number; y: number; w: number; h: number } { return photoBox(place, this.natural.get(id) ?? { w: 4, h: 3 }, this.size) }
  private draw(): void {
    const { layout, texts } = this.live, size = this.size, { onPage, beside } = sortPhotos(layout, this.photos)
    this.page.className = 'journal-paper ' + layout.style + ' ' + layout.orientation + (layout.ruled ? ' ruled' : ' plain') + (this.page.classList.contains('gliding') ? ' gliding' : '')
    this.page.style.width = size.w + 'px'
    this.page.style.height = size.h + 'px'
    this.host.dataset.page = layout.orientation
    const order = new Map(stack(onPage.map(p => ({ id: p.photo.id, place: p.place })), texts).map((l, i) => [l.kind + ':' + l.id, i + 2]))
    const seen = new Set<string>()
    for (const text of texts) { const key = 'text:' + text.id; seen.add(key); this.drawText(this.node(key, () => this.makeText(text)), text, order.get(key)!) }
    for (const { photo, place } of onPage) {
      const key = 'photo:' + photo.id, node = this.node(key, () => this.makePhoto(photo)), box = this.boxOf(photo.id, place)
      seen.add(key)
      Object.assign(node.style, { left: box.x + 'px', top: box.y + 'px', width: box.w + 'px', height: box.h + 'px', rotate: (place.angle ?? 0) + 'deg', zIndex: String(order.get(key)) })
    }
    for (const [key, node] of this.nodes) if (!seen.has(key)) { node.remove(); this.nodes.delete(key); this.sharpened.delete(key.slice(6)) }
    for (const b of this.host.querySelectorAll<HTMLElement>('.paper-tools button')) {
      const d = b.dataset, on = d.paper ? d.paper === layout.style : d.turnPage ? d.turnPage === layout.orientation : d.lines ? (d.lines === 'on') === layout.ruled : null
      if (on !== null) b.setAttribute('aria-pressed', String(on))
    }
    this.host.querySelector<HTMLButtonElement>('[data-do=undo]')!.disabled = !this.history.canUndo
    this.host.querySelector<HTMLButtonElement>('[data-do=redo]')!.disabled = !this.history.canRedo
    this.drawBar()
    this.drawGrips()
    const waiting = beside.map(p => p.id).join()
    if (this.tray.dataset.ids !== waiting) {
      this.tray.dataset.ids = waiting
      this.tray.hidden = !beside.length
      this.tray.innerHTML = beside.length ? '<span>Beside the page</span>' : ''
      for (const photo of beside) {
        const b = document.createElement('button'), img = document.createElement('img')
        b.type = 'button'; b.dataset.bring = photo.id; b.title = 'Put on the page'; b.setAttribute('aria-label', 'Put ' + (photo.caption || 'photo') + ' on the page')
        img.src = photo.src; img.alt = ''; b.append(img); this.tray.append(b)
      }
    }
  }
  private drawGrips(): void {
    const item = this.selected, from = item && this.nodes.get(keyOf(item)), grips = this.grips
    grips.hidden = !item || !from
    if (!item || !from) return
    if (grips.dataset.paperItem !== item.kind) {
      grips.dataset.paperItem = item.kind
      grips.className = 'paper-grips ' + item.kind
      grips.innerHTML = item.kind === 'text'
        ? '<div class="journal-text-actions">' + button('class="journal-text-move" data-mode="move"', 'grip', 'Move text box. Drag it, or use the arrow keys.') + button('data-remove-text', 'close', 'Remove text box') + '</div>' + button('class="journal-text-resize" data-mode="resize" tabindex="-1"', 'corner', 'Resize text box')
        : button('class="photo-turn" data-mode="turn" tabindex="-1"', 'turn-right', 'Turn') + button('class="photo-size" data-mode="scale" tabindex="-1"', 'corner', 'Change size')
    }
    grips.dataset.id = item.id
    for (const key of ['left', 'top', 'width', 'height', 'rotate'] as const) grips.style[key] = from.style[key]
    grips.classList.toggle('near-top', from.offsetTop * this.view.k < 32)
  }
  private drawBar(): void {
    const kind = this.selected?.kind ?? 'none'
    if (this.bar.dataset.kind === kind) return
    this.bar.dataset.kind = kind
    const layers = button('data-change="up"', 'layer-up', 'Bring forward') + button('data-change="down"', 'layer-down', 'Send back')
    this.bar.innerHTML = kind === 'photo'
      ? button('data-change="smaller"', 'minus', 'Smaller') + button('data-change="bigger"', 'plus', 'Bigger') + button('data-change="left"', 'turn-left', 'Turn left') + button('data-change="right"', 'turn-right', 'Turn right') + layers + button('data-change="reset"', '', 'Original size and angle', 'Reset') + button('class="danger" data-change="remove"', 'close', 'Take off the page')
      : kind === 'text' ? layers + button('class="danger" data-change="remove"', 'trash', 'Remove text box')
        : '<small>' + (matchMedia('(pointer: coarse)').matches ? 'Drag to arrange. Pinch to zoom.' : 'Double-click the page to write. Drag photos to arrange them.') + '</small>'
  }
  private node(key: string, make: () => HTMLElement): HTMLElement {
    let node = this.nodes.get(key)
    if (!node) { node = make(); this.nodes.set(key, node); this.page.append(node) }
    return node
  }
  private makeText(text: JournalText): HTMLElement {
    const box = document.createElement('div'), title = text.kind === 'title', field = document.createElement('textarea')
    box.className = 'journal-text-box kind-' + text.kind
    box.dataset.paperItem = 'text'
    box.dataset.id = text.id
    field.className = title ? 'journal-title' : 'journal-body'
    field.placeholder = title ? 'Title' : 'Write here…'
    field.spellcheck = false
    field.setAttribute('aria-label', title ? 'Journal title' : 'Journal text')
    box.append(field)
    box.insertAdjacentHTML('beforeend', `<button type="button" class="journal-text-more" data-fit-text="${text.id}" hidden>Fit text</button>`)
    return box
  }
  private drawText(box: HTMLElement, text: JournalText, z: number): void {
    const field = box.querySelector<HTMLTextAreaElement>('.journal-title,.journal-body')!, { texts, layout } = this.live
    Object.assign(box.style, { left: text.x * 100 + '%', top: text.y * 100 + '%', width: text.w * 100 + '%', height: text.h * 100 + '%', zIndex: String(z) })
    box.style.setProperty('--line-offset', lineOffset(text, this.size, layout.ruled) + 'px')

    // Leaving an equal value alone keeps the caret where the writer put it.
    if (field.value !== text.text) field.value = text.text
    field.maxLength = text.kind === 'title' ? 120 : Math.max(text.text.length, 30000 - texts.reduce((n, t) => n + (t.kind === 'body' && t.id !== text.id ? t.text.length + 1 : 0), 0))
    if (text.kind === 'body') box.querySelector<HTMLElement>('.journal-text-more')!.hidden = field.scrollHeight <= field.clientHeight + 2 || text.y + text.h > 0.955
  }
  private makePhoto(photo: PaperPhoto): HTMLElement {
    const box = document.createElement('div'), img = document.createElement('img')
    box.className = 'journal-photo ' + photo.kind
    box.tabIndex = 0
    box.setAttribute('role', 'group')
    box.setAttribute('aria-label', (photo.caption || 'Photo') + '. Arrow keys move it, plus and minus change its size, comma and full stop turn it.')
    box.dataset.paperItem = 'photo'
    box.dataset.id = photo.id
    box.dataset.journalPhoto = photo.id
    img.className = 'life-photo ' + photo.kind
    img.draggable = false
    img.alt = photo.caption || 'Journal photo'
    img.onload = () => { const old = this.natural.get(photo.id); if (!old || Math.abs(old.w / old.h - img.naturalWidth / img.naturalHeight) > 0.02) { this.natural.set(photo.id, { w: img.naturalWidth, h: img.naturalHeight }); this.draw() } }
    img.src = photo.src
    box.append(img)
    return box
  }
}

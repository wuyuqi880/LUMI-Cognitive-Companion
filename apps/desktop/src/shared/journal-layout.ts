/**
 * Geometry of a LUMI letter: one page size, one set of type metrics and one stacking order for the
 * Windows editor, the web and phone editor, and the PDF/PNG export. Pure functions, no DOM.
 */
import { journalTextBlocks, normalizeJournalLayout, type JournalEntry, type JournalLayout, type JournalPlace, type JournalText } from './life.ts'

export type Size = { w: number; h: number }
/** The page in its own units. Screens scale it; the export draws it three times larger. */
export const pageSize = (orientation: JournalLayout['orientation']): Size => orientation === 'portrait' ? { w: 600, h: 800 } : { w: 800, h: 600 }
export const textStyle = {
  title: { size: 22, line: 26, weight: 700 },
  body: { size: 15, line: 21, weight: 500 },
  inset: 3
} as const
export const letterFont = "LumiNunito,'Segoe UI','PingFang SC','Microsoft YaHei',sans-serif"
export const rules = { start: 54, step: 21, margin: 26 } as const
/** Photos beyond this many wait beside the page until they are put on it. */
export const autoPlaced = 8

const clamp = (value: number, low: number, high: number): number => Math.max(low, Math.min(high, value))

/** How far text moves so that it rests on the nearest printed line. Zero on blank paper. */
export function lineOffset(text: Pick<JournalText, 'kind' | 'y'>, page: Size, ruled: boolean): number {
  if (!ruled) return 0
  const baseline = text.y * page.h + textStyle.inset + textStyle[text.kind].size
  const line = rules.start + Math.max(0, Math.round((baseline + 4 - rules.start) / rules.step)) * rules.step - 4
  return line - baseline
}

/** Where a photo sits. Photos never placed by hand keep the arrangement LUMI always used. */
export const placeOf = (layout: JournalLayout, id: string, index: number): JournalPlace =>
  layout.photos[id] ?? { x: 0.15 + (index % 4) * 0.23, y: Math.min(0.9, 0.64 + Math.floor(index / 4) * 0.13) }
/** Pixel box of a photo on the page, kept inside the margins, before rotation around its center. */
export function photoBox(place: JournalPlace, natural: Size, page: Size): { x: number; y: number; w: number; h: number } {
  const fit = Math.min(page.w * 0.2 / natural.w, page.h * 0.19 / natural.h) * (place.scale ?? 1)
  const limit = Math.min(fit, (page.w - 40) / natural.w, (page.h - 48) / natural.h)
  const w = natural.w * limit, h = natural.h * limit
  return { w, h, x: clamp(place.x * page.w - w / 2, 20, page.w - 20 - w), y: clamp(place.y * page.h - h / 2, 24, page.h - 24 - h) }
}
/** Photos shown on the page, and the ones waiting beside it. */
export function sortPhotos<T extends { id: string }>(layout: JournalLayout, photos: T[]): { onPage: { photo: T; place: JournalPlace }[]; beside: T[] } {
  const onPage: { photo: T; place: JournalPlace }[] = [], beside: T[] = []
  let free = 0
  photos.forEach((photo, index) => {
    const saved = layout.photos[photo.id]
    if (saved?.off || (!saved && free >= autoPlaced)) { beside.push(photo); return }
    if (!saved) free++
    onPage.push({ photo, place: placeOf(layout, photo.id, index) })
  })
  return { onPage, beside }
}

/** Keeps automatic spots for good once a letter is saved, so adding or removing a photo later moves nothing else. */
export function pinPlaces(layout: JournalLayout, photos: { id: string }[]): JournalLayout {
  return { ...layout, photos: { ...layout.photos, ...Object.fromEntries(sortPhotos(layout, photos).onPage.map(p => [p.photo.id, p.place])) } }
}

/** The page to open for a day: a saved letter exactly as it was, or a fresh one with room to write. */
export function openLetter(entry: JournalEntry | undefined, day: string, photoCount: number, orientation: JournalLayout['orientation'] = 'landscape'): { layout: JournalLayout; texts: JournalText[] } {
  const written = entry && (entry.layout || entry.title || entry.body)
  if (written) { const { texts: _texts, ...layout } = normalizeJournalLayout(entry.layout); return { layout, texts: journalTextBlocks(entry) } }
  const [title, body] = journalTextBlocks({ day, title: '', body: '', mood: '', book: '' })
  const { texts: _texts, ...layout } = normalizeJournalLayout({ orientation })
  return { layout, texts: [title, photoCount ? body : { ...body, h: 0.68 }] }
}
/** The saved form of a page. `title` and `body` stay filled for search, lists and older versions. */
export function closeLetter(value: { layout: JournalLayout; texts: JournalText[] }, photos: { id: string }[]): { title: string; body: string; layout: JournalLayout } {
  const { layout, texts } = value
  return {
    title: texts.find(t => t.kind === 'title')?.text ?? '',
    body: texts.filter(t => t.kind === 'body').map(t => t.text).join('\n'),
    layout: { ...(texts.some(t => t.text.trim()) ? pinPlaces(layout, photos) : layout), texts }
  }
}

export const movePlace = <P extends JournalPlace>(p: P, dx: number, dy: number): P => ({ ...p, x: clamp(p.x + dx, 0.08, 0.92), y: clamp(p.y + dy, 0.08, 0.92) })
export const scalePlace = <P extends JournalPlace>(p: P, factor: number): P => ({ ...p, scale: clamp((p.scale ?? 1) * factor, 0.4, 4.5) })
export function turnPlace<P extends JournalPlace>(p: P, degrees: number): P {
  const angle = ((p.angle ?? 0) + degrees + 540) % 360 - 180
  return { ...p, angle: Math.abs(angle) < 1.5 ? 0 : angle }
}
export const moveText = (t: JournalText, dx: number, dy: number): JournalText => ({ ...t, x: clamp(t.x + dx, 0.03, 0.97 - t.w), y: clamp(t.y + dy, 0.04, 0.96 - t.h) })
export const sizeText = (t: JournalText, dw: number, dh: number): JournalText => ({ ...t, w: clamp(t.w + dw, 0.2, 0.97 - t.x), h: clamp(t.h + dh, 0.1, 0.96 - t.y) })
export function newText(id: string, count: number, x = 0.34 + (count % 3) * 0.12, y = 0.48 + (count % 4) * 0.065): JournalText {
  return { id, kind: 'body', text: '', x: clamp(x, 0.03, 0.7), y: clamp(y, 0.04, 0.76), w: 0.27, h: 0.18 }
}

export type Layer = { kind: 'photo' | 'text'; id: string; layer: number }
/** Paint order, back to front. Without saved layers, photos lie under text in their listed order. */
export function stack(photos: { id: string; place: JournalPlace }[], texts: JournalText[]): Layer[] {
  return [
    ...photos.map((p, i): Layer => ({ kind: 'photo', id: p.id, layer: p.place.layer ?? i })),
    ...texts.map((t, i): Layer => ({ kind: 'text', id: t.id, layer: t.layer ?? 1000 + i }))
  ].sort((a, b) => a.layer - b.layer)
}
/** The new layer value that moves one item a step (or all the way) up or down; null when it cannot move. */
export function restack(order: Layer[], id: string, direction: 'up' | 'down' | 'front' | 'back'): number | null {
  const at = order.findIndex(l => l.id === id), last = order.length - 1
  if (at < 0) return null
  if (direction === 'up' || direction === 'front') {
    if (at === last) return null
    if (direction === 'front' || at === last - 1) return order[last].layer + 1
    return (order[at + 1].layer + order[at + 2].layer) / 2
  }
  if (at === 0) return null
  if (direction === 'back' || at === 1) return order[0].layer - 1
  return (order[at - 1].layer + order[at - 2].layer) / 2
}

/** Scale and position of the page inside its frame, in frame pixels. */
export type View = { k: number; x: number; y: number }
export const fitScale = (frame: Size, page: Size): number => Math.max(0.1, Math.min(frame.w / page.w, frame.h / page.h))
export function settleView(view: View, frame: Size, page: Size): View {
  const k = clamp(view.k, fitScale(frame, page), 4)
  const axis = (offset: number, inside: number, whole: number): number => whole <= inside ? (inside - whole) / 2 : clamp(offset, inside - whole, 0)
  return { k, x: axis(view.x, frame.w, page.w * k), y: axis(view.y, frame.h, page.h * k) }
}
export const fitView = (frame: Size, page: Size): View => settleView({ k: 0, x: 0, y: 0 }, frame, page)
/** Zooms while keeping the page point under `at` (frame pixels) where it is. */
export function zoomView(view: View, factor: number, at: { x: number; y: number }, frame: Size, page: Size): View {
  const k = clamp(view.k * factor, fitScale(frame, page), 4)
  return settleView({ k, x: at.x - (at.x - view.x) * k / view.k, y: at.y - (at.y - view.y) * k / view.k }, frame, page)
}

/** Undo history. Quick changes with the same key, such as typing or holding an arrow key, count as one step. */
export class History<T> {
  now: T
  private past: T[] = []
  private future: T[] = []
  private key = ''
  private at = 0
  constructor(start: T) { this.now = start }
  push(next: T, key = '', time = Date.now()): void {
    if (!key || key !== this.key || time - this.at > 900) { this.past.push(this.now); if (this.past.length > 100) this.past.shift() }
    this.now = next
    this.key = key
    this.at = time
    this.future = []
  }
  undo(): boolean {
    const last = this.past.pop()
    if (last === undefined) return false
    this.future.push(this.now)
    this.now = last
    this.key = ''
    return true
  }
  redo(): boolean {
    const next = this.future.pop()
    if (next === undefined) return false
    this.past.push(this.now)
    this.now = next
    this.key = ''
    return true
  }
  get canUndo(): boolean { return this.past.length > 0 }
  get canRedo(): boolean { return this.future.length > 0 }
}

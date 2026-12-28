import test from 'node:test'
import assert from 'node:assert/strict'
import { normalizeJournalLayout, journalTextBlocks } from '../../src/shared/life.ts'
import { History, autoPlaced, fitView, lineOffset, movePlace, moveText, newText, pageSize, photoBox, placeOf, restack, rules, scalePlace, sizeText, sortPhotos, stack, turnPlace, textStyle, zoomView } from '../../src/shared/journal-layout.ts'

const near = (a: number, b: number, e = 1e-9): void => assert.ok(Math.abs(a - b) <= e, a + ' is not close to ' + b)

test('letters saved before sizes and layers existed are unchanged by loading', () => {
  const old = { style: 'lace', orientation: 'portrait', ruled: true, photos: { a: { x: 0.3, y: 0.4 } }, texts: [{ id: 'title', kind: 'title', text: 'Hi', x: 0.06, y: 0.07, w: 0.88, h: 0.12 }] }
  assert.deepEqual(normalizeJournalLayout(old), old)
  assert.deepEqual(normalizeJournalLayout(normalizeJournalLayout(undefined)).photos, {})
  assert.equal(journalTextBlocks({ day: '2026-01-02', title: 'T', body: 'B', mood: '', book: '' }).length, 2)
})
test('new placement fields survive a save, are limited, and bad values are dropped', () => {
  const l = normalizeJournalLayout({ photos: { a: { x: 0.5, y: 0.5, scale: 99, angle: -400, layer: 3.5, off: true }, b: { x: 0.5, y: 0.5, scale: Number.NaN, angle: 'x', layer: Infinity, off: 'yes' } } })
  assert.deepEqual(l.photos, { a: { x: 0.5, y: 0.5, scale: 4.5, angle: -180, layer: 3.5, off: true }, b: { x: 0.5, y: 0.5 } })
})
test('photos keep their earlier default spots, and extra ones wait beside the page', () => {
  const layout = normalizeJournalLayout({ photos: { p2: { x: 0.8, y: 0.2 }, p3: { x: 0.5, y: 0.5, off: true } } })
  const photos = Array.from({ length: 12 }, (_, i) => ({ id: 'p' + i }))
  const { onPage, beside } = sortPhotos(layout, photos)
  assert.equal(onPage.length, autoPlaced + 1)
  assert.deepEqual(beside.map(p => p.id), ['p3', 'p10', 'p11'])
  near(placeOf(layout, 'p5', 5).x, 0.15 + 0.23)
  near(placeOf(layout, 'p5', 5).y, 0.77)
})
test('a photo box follows size, keeps its proportions and stays inside the page', () => {
  const page = pageSize('landscape'), wide = { w: 1200, h: 800 }
  const normal = photoBox({ x: 0.5, y: 0.5 }, wide, page), large = photoBox({ x: 0.5, y: 0.5, scale: 2 }, wide, page)
  near(normal.w, 160); near(large.w, 320); near(large.w / large.h, 1.5, 1e-6)
  const edge = photoBox({ x: 0.92, y: 0.92, scale: 4.5 }, wide, page)
  assert.ok(edge.x >= 20 && edge.y >= 24 && edge.x + edge.w <= page.w - 20 + 1e-6 && edge.y + edge.h <= page.h - 24 + 1e-6)
})
test('moving, sizing and turning stop at the same limits as saved data', () => {
  const p = scalePlace(movePlace({ x: 0.5, y: 0.5 }, 3, -3), 100)
  assert.deepEqual(p, { x: 0.92, y: 0.08, scale: 4.5 })
  assert.equal(turnPlace({ x: 0, y: 0, angle: 170 }, 20).angle, -170)
  assert.equal(turnPlace({ x: 0, y: 0, angle: 4 }, -5).angle, 0)
  const t = sizeText(moveText(newText('n', 0), -5, 5), 5, 5)
  const saved = normalizeJournalLayout({ texts: [t] }).texts![0]
  for (const key of ['x', 'y', 'w', 'h'] as const) near(saved[key], t[key], 1e-9)
})
test('text rests on the printed lines of ruled paper and is untouched on blank paper', () => {
  const page = pageSize('landscape')
  for (const y of [0.05, 0.123, 0.31, 0.77]) for (const kind of ['title', 'body'] as const) {
    const offset = lineOffset({ kind, y }, page, true), baseline = y * page.h + textStyle.inset + textStyle[kind].size + offset
    near((baseline + 4 - rules.start) % rules.step, 0, 1e-6)
    assert.ok(Math.abs(offset) <= rules.step || y * page.h < rules.start)
    assert.equal(lineOffset({ kind, y }, page, false), 0)
  }
})
test('items can be moved one step or all the way through the stack', () => {
  const photos = [{ id: 'a', place: { x: 0, y: 0 } }, { id: 'b', place: { x: 0, y: 0 } }], texts = [newText('t', 0)]
  const ids = (list = stack(photos, texts)): string[] => list.map(l => l.id)
  assert.deepEqual(ids(), ['a', 'b', 't'])
  const lift = (id: string, way: Parameters<typeof restack>[2]): string[] => {
    const layer = restack(stack(photos, texts), id, way)!
    return ids(stack(photos.map(p => p.id === id ? { ...p, place: { ...p.place, layer } } : p), texts.map(t => t.id === id ? { ...t, layer } : t)))
  }
  assert.deepEqual(lift('a', 'up'), ['b', 'a', 't'])
  assert.deepEqual(lift('a', 'front'), ['b', 't', 'a'])
  assert.deepEqual(lift('t', 'back'), ['t', 'a', 'b'])
  assert.deepEqual(lift('t', 'down'), ['a', 't', 'b'])
  assert.equal(restack(stack(photos, texts), 't', 'up'), null)
  assert.equal(restack(stack(photos, texts), 'a', 'down'), null)
})
test('zoom keeps the point under the pointer and never loses the page', () => {
  const frame = { w: 640, h: 480 }, page = pageSize('landscape'), start = fitView(frame, page), at = { x: 200, y: 100 }
  near(start.k, 0.8)
  const zoomed = zoomView(start, 2, at, frame, page)
  near((at.x - zoomed.x) / zoomed.k, (at.x - start.x) / start.k, 1e-6)
  near((at.y - zoomed.y) / zoomed.k, (at.y - start.y) / start.k, 1e-6)
  assert.deepEqual(zoomView(zoomed, 0.01, at, frame, page), start)
  assert.equal(zoomView(start, 100, at, frame, page).k, 4)
})
test('undo groups quick edits of the same kind and redo is cleared by a new change', () => {
  const h = new History('')
  h.push('a', 'type', 1000); h.push('ab', 'type', 1300); h.push('abc', 'type', 3000); h.push('moved', 'move', 3100)
  assert.equal(h.now, 'moved')
  assert.ok(h.undo()); assert.equal(h.now, 'abc')
  assert.ok(h.undo()); assert.equal(h.now, 'ab')
  assert.ok(h.redo()); assert.equal(h.now, 'abc')
  h.push('new'); assert.equal(h.canRedo, false)
  while (h.undo()); assert.equal(h.now, '')
})

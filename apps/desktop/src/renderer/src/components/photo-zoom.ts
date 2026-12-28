/**
 * Close-up viewing for the picture in front of a photo viewer, on Windows and on the web.
 * Pinch, Ctrl + wheel and double-click zoom; once zoomed, the wheel zooms and a drag moves the picture.
 * The picture reads --zoom, --pan-x and --pan-y, so each viewer keeps its own layout.
 */
export class PhotoZoom {
  private readonly stage: HTMLElement
  private readonly picture: () => HTMLElement | null
  private readonly changed: (zoomed: boolean) => void
  private readonly pointers = new Map<number, { x: number; y: number }>()
  private k = 1
  private x = 0
  private y = 0
  private tap = { time: 0, x: 0, y: 0 }
  private toggled = 0
  private from: { x: number; y: number; panX: number; panY: number; k: number; distance: number } | null = null
  /** True right after a drag, so the click that ends it does not open or close anything. */
  moved = false

  constructor(stage: HTMLElement, picture: () => HTMLElement | null, changed: (zoomed: boolean) => void = () => undefined) {
    this.stage = stage
    this.picture = picture
    this.changed = changed
    stage.addEventListener('wheel', this.onWheel, { passive: false })
    stage.addEventListener('dblclick', this.onDouble)
    stage.addEventListener('pointerdown', this.onDown)
    window.addEventListener('pointermove', this.onMove)
    window.addEventListener('pointerup', this.onUp)
    window.addEventListener('pointercancel', this.onUp)
  }
  destroy(): void {
    this.stage.removeEventListener('wheel', this.onWheel)
    this.stage.removeEventListener('dblclick', this.onDouble)
    this.stage.removeEventListener('pointerdown', this.onDown)
    window.removeEventListener('pointermove', this.onMove)
    window.removeEventListener('pointerup', this.onUp)
    window.removeEventListener('pointercancel', this.onUp)
  }
  get zoomed(): boolean { return this.k > 1.01 }
  reset(): void { this.set(1, 0, 0) }
  /** Zooms by a factor around a point measured from the middle of the stage. */
  by(factor: number, atX = 0, atY = 0): void {
    const k = Math.max(1, Math.min(6, this.k * factor))
    this.set(k, atX - (atX - this.x) * k / this.k, atY - (atY - this.y) * k / this.k)
  }
  private set(k: number, x: number, y: number): void {
    const node = this.picture(), was = this.zoomed
    this.k = k
    if (node) {
      const spareX = Math.max(0, (node.offsetWidth * k - this.stage.clientWidth) / 2), spareY = Math.max(0, (node.offsetHeight * k - this.stage.clientHeight) / 2)
      this.x = Math.max(-spareX, Math.min(spareX, x))
      this.y = Math.max(-spareY, Math.min(spareY, y))
    } else this.x = this.y = 0
    this.stage.style.setProperty('--zoom', String(this.k))
    this.stage.style.setProperty('--pan-x', this.x + 'px')
    this.stage.style.setProperty('--pan-y', this.y + 'px')
    this.stage.classList.toggle('zoomed', this.zoomed)
    if (was !== this.zoomed) this.changed(this.zoomed)
  }
  private at(x: number, y: number): [number, number] { const box = this.stage.getBoundingClientRect(); return [x - box.left - box.width / 2, y - box.top - box.height / 2] }
  private begin(): void {
    const [a, b] = [...this.pointers.values()]
    this.from = b ? { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, panX: this.x, panY: this.y, k: this.k, distance: Math.hypot(a.x - b.x, a.y - b.y) } : a ? { x: a.x, y: a.y, panX: this.x, panY: this.y, k: this.k, distance: 0 } : null
  }
  private readonly onWheel = (event: WheelEvent): void => {
    if (!event.ctrlKey && !event.metaKey && !this.zoomed) return
    event.preventDefault()
    event.stopImmediatePropagation()
    this.by(Math.exp(-event.deltaY * (Math.abs(event.deltaY) < 40 ? 0.012 : 0.0026)), ...this.at(event.clientX, event.clientY))
  }
  private readonly onDouble = (event: MouseEvent): void => this.toggle(event.clientX, event.clientY)
  private toggle(x: number, y: number): void {
    // Some phones report a double tap twice: as two taps and as a double click.
    if (performance.now() - this.toggled < 350) return
    this.toggled = performance.now()
    if (this.zoomed) this.reset()
    else this.by(2.5, ...this.at(x, y))
  }
  private readonly onDown = (event: PointerEvent): void => {
    if (event.isPrimary) { this.pointers.clear(); this.moved = false }
    if (event.button > 0) return
    this.pointers.set(event.pointerId, { x: event.clientX, y: event.clientY })
    this.begin()
    if (this.zoomed && event.pointerType === 'mouse') event.preventDefault()
  }
  private readonly onMove = (event: PointerEvent): void => {
    if (!this.pointers.has(event.pointerId) || !this.from) return
    this.pointers.set(event.pointerId, { x: event.clientX, y: event.clientY })
    const [a, b] = [...this.pointers.values()], from = this.from
    if (b && from.distance) {
      const k = Math.max(1, Math.min(6, from.k * Math.hypot(a.x - b.x, a.y - b.y) / from.distance)), [fx, fy] = this.at(from.x, from.y), [mx, my] = this.at((a.x + b.x) / 2, (a.y + b.y) / 2)
      this.moved = true
      this.set(k, mx - (fx - from.panX) * k / from.k, my - (fy - from.panY) * k / from.k)
    } else if (this.zoomed) {
      if (Math.hypot(event.clientX - from.x, event.clientY - from.y) > 4) this.moved = true
      this.set(this.k, from.panX + event.clientX - from.x, from.panY + event.clientY - from.y)
    }
  }
  private readonly onUp = (event: PointerEvent): void => {
    if (!this.pointers.delete(event.pointerId)) return
    this.begin()
    if (event.type !== 'pointerup' || event.pointerType !== 'touch' || this.moved || this.pointers.size) return
    const last = this.tap
    this.tap = { time: event.timeStamp, x: event.clientX, y: event.clientY }
    if (event.timeStamp - last.time < 320 && Math.hypot(event.clientX - last.x, event.clientY - last.y) < 28) this.toggle(event.clientX, event.clientY)
  }
}

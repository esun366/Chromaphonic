import type { VisualParams } from '../mapping/soundToVisual'
import type { VisualMode } from './modes/types'

/**
 * Owns the canvas, DPR-aware sizing, and the requestAnimationFrame loop.
 * Delegates per-frame drawing to the active VisualMode.
 */
export class Renderer {
  private readonly ctx: CanvasRenderingContext2D
  private mode: VisualMode
  private w = 0
  private h = 0
  private dpr = 1
  private rafId = 0
  private lastTs = 0
  private running = false

  /** Called each frame to fetch the latest visual params. */
  frameSource: (dt: number) => VisualParams

  constructor(
    private readonly canvas: HTMLCanvasElement,
    mode: VisualMode,
    frameSource: (dt: number) => VisualParams,
  ) {
    const ctx = canvas.getContext('2d', { alpha: false })
    if (!ctx) throw new Error('2D canvas context unavailable')
    this.ctx = ctx
    this.mode = mode
    this.frameSource = frameSource
    this.resize()
    window.addEventListener('resize', () => this.resize())
  }

  setMode(mode: VisualMode): void {
    this.mode = mode
    mode.resize(this.w, this.h)
    mode.reset?.()
    // Clear so the previous mode's trails don't bleed into the new one.
    this.ctx.fillStyle = '#000'
    this.ctx.fillRect(0, 0, this.w, this.h)
  }

  start(): void {
    if (this.running) return
    this.running = true
    this.lastTs = 0
    this.rafId = requestAnimationFrame(this.loop)
  }

  stop(): void {
    this.running = false
    cancelAnimationFrame(this.rafId)
  }

  private resize(): void {
    this.dpr = Math.min(window.devicePixelRatio || 1, 2)
    this.w = window.innerWidth
    this.h = window.innerHeight
    this.canvas.width = Math.round(this.w * this.dpr)
    this.canvas.height = Math.round(this.h * this.dpr)
    this.canvas.style.width = `${this.w}px`
    this.canvas.style.height = `${this.h}px`
    this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0)
    this.mode.resize(this.w, this.h)
  }

  private readonly loop = (ts: number): void => {
    if (!this.running) return
    if (this.lastTs === 0) this.lastTs = ts
    // Clamp dt so a tab regaining focus doesn't produce one giant jump.
    const dt = Math.min((ts - this.lastTs) / 1000, 1 / 20)
    this.lastTs = ts
    const params = this.frameSource(dt)
    this.mode.draw(this.ctx, params, dt, this.w, this.h)
    this.rafId = requestAnimationFrame(this.loop)
  }
}

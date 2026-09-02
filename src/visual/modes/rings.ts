import type { VisualParams } from '../../mapping/soundToVisual'
import type { VisualMode } from './types'

/**
 * A radial spectrum: frequency bins wrapped into a polar "bloom" with
 * kaleidoscope symmetry. Bass drives the core radius, treble the petal
 * detail, and onsets snap-rotate the whole figure.
 */
export class RadialBloom implements VisualMode {
  readonly id = 'rings'
  readonly name = 'Bloom'

  private rotation = 0
  private spin = 0.15

  reset(): void {
    this.rotation = 0
    this.spin = 0.15
  }

  resize(): void {}

  draw(ctx: CanvasRenderingContext2D, p: VisualParams, dt: number, w: number, h: number): void {
    ctx.fillStyle = `hsla(${(p.hue + 180) % 360}, ${Math.round(p.saturation * 40)}%, 5%, 0.22)`
    ctx.fillRect(0, 0, w, h)

    const cx = w / 2
    const cy = h / 2
    const baseR = Math.min(w, h) * (0.1 + p.bass * 0.12)
    const reach = Math.min(w, h) * 0.34

    // Onsets give a rotational kick; spin eases back to a slow idle drift.
    if (p.onset) this.spin += p.onsetStrength * 2.2
    this.spin += (0.15 - this.spin) * Math.min(1, dt * 1.5)
    this.rotation += this.spin * dt

    const spectrum = p.features.spectrum
    const usable = Math.floor(spectrum.length * 0.55)
    const petals = 72
    const symmetry = 6
    const step = usable / petals

    ctx.save()
    ctx.translate(cx, cy)
    ctx.globalCompositeOperation = 'lighter'

    for (let s = 0; s < symmetry; s++) {
      ctx.save()
      ctx.rotate(this.rotation + (s / symmetry) * Math.PI * 2)
      ctx.beginPath()
      for (let i = 0; i <= petals; i++) {
        let sum = 0
        const from = Math.floor(i * step)
        const to = Math.floor((i + 1) * step)
        for (let j = from; j < to; j++) sum += spectrum[j]
        const v = sum / Math.max(1, to - from) / 255
        const a = (i / petals) * (Math.PI * 2 / symmetry)
        const rr = baseR + Math.pow(v, 1.3) * reach * (0.5 + p.treble)
        const x = Math.cos(a) * rr
        const y = Math.sin(a) * rr
        i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)
      }
      ctx.closePath()
      const light = 50 + p.beat * 30
      ctx.strokeStyle = `hsla(${(p.hue + s * 8) % 360}, ${Math.round(p.saturation * 100)}%, ${light}%, 0.75)`
      ctx.lineWidth = 1.5 + p.energy * 2.5
      ctx.stroke()
      ctx.fillStyle = `hsla(${p.accentHue}, ${Math.round(p.saturation * 100)}%, ${light}%, ${0.06 + p.beat * 0.12})`
      ctx.fill()
      ctx.restore()
    }

    ctx.restore()
    ctx.globalCompositeOperation = 'source-over'
  }
}

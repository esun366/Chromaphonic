import type { VisualParams } from '../../mapping/soundToVisual'
import type { VisualMode } from './types'

/**
 * Baseline sanity-check mode: mirrored frequency bars plus the raw waveform.
 * Proves the audio pipeline works and doubles as a clean "scope" aesthetic.
 */
export class SpectrumMode implements VisualMode {
  readonly id = 'spectrum'
  readonly name = 'Spectrum'

  resize(): void {}

  draw(ctx: CanvasRenderingContext2D, p: VisualParams, _dt: number, w: number, h: number): void {
    ctx.fillStyle = `hsl(${p.hue}, ${Math.round(p.saturation * 40)}%, 5%)`
    ctx.fillRect(0, 0, w, h)

    const spectrum = p.features.spectrum
    // Only the lower ~60% of bins carry musical content worth showing.
    const usable = Math.floor(spectrum.length * 0.6)
    const bars = 96
    const step = usable / bars
    const barW = w / bars
    const midY = h * 0.62

    for (let i = 0; i < bars; i++) {
      // Average the bins that fall into this bar for a smoother envelope.
      let sum = 0
      const from = Math.floor(i * step)
      const to = Math.floor((i + 1) * step)
      for (let j = from; j < to; j++) sum += spectrum[j]
      const v = sum / Math.max(1, to - from) / 255
      const barH = Math.pow(v, 1.4) * h * 0.5
      const hue = (p.hue + i * 1.4) % 360
      const light = 45 + v * 35
      ctx.fillStyle = `hsl(${hue}, ${Math.round(p.saturation * 100)}%, ${light}%)`
      ctx.fillRect(i * barW, midY - barH, barW - 1, barH)
      // Reflection below the axis, dimmer.
      ctx.globalAlpha = 0.25
      ctx.fillRect(i * barW, midY, barW - 1, barH * 0.5)
      ctx.globalAlpha = 1
    }

    // Waveform overlay.
    const wave = p.features.waveform
    ctx.beginPath()
    ctx.lineWidth = 2
    ctx.strokeStyle = `hsla(${p.accentHue}, 90%, ${65 + p.beat * 25}%, 0.9)`
    const waveY = h * 0.85
    const amp = h * 0.12 * (0.6 + p.energy)
    for (let i = 0; i < wave.length; i += 2) {
      const x = (i / wave.length) * w
      const y = waveY + wave[i] * amp
      i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)
    }
    ctx.stroke()
  }
}

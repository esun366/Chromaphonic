import type { VisualParams } from '../../mapping/soundToVisual'
import type { VisualMode } from './types'

interface Particle {
  x: number
  y: number
  vx: number
  vy: number
  life: number
  maxLife: number
  size: number
  hue: number
}

/**
 * The flagship synesthetic mode. A field of particles drifts under a gentle
 * curl-noise flow; treble spawns fine sparks, bass swells their size, and
 * every onset fires a radial burst from center in the accent color.
 */
export class ParticleField implements VisualMode {
  readonly id = 'particles'
  readonly name = 'Particles'

  private particles: Particle[] = []
  private w = 0
  private h = 0
  private t = 0
  private readonly max = 900

  resize(w: number, h: number): void {
    this.w = w
    this.h = h
  }

  reset(): void {
    this.particles = []
  }

  draw(ctx: CanvasRenderingContext2D, p: VisualParams, dt: number, w: number, h: number): void {
    this.w = w
    this.h = h
    this.t += dt

    // Trailing fade instead of a hard clear — leaves motion streaks. Fade
    // faster when the music is busy so trails don't smear into mush.
    const fade = 0.10 + p.energy * 0.16
    ctx.fillStyle = `hsla(${p.hue}, ${Math.round(p.saturation * 50)}%, 4%, ${fade})`
    ctx.fillRect(0, 0, w, h)

    // Ambient spawn scales with treble; onsets add a burst.
    const ambient = Math.floor(p.treble * 6 + p.energy * 3)
    for (let i = 0; i < ambient; i++) this.spawnAmbient(p)
    if (p.onset) this.burst(p)

    ctx.globalCompositeOperation = 'lighter'
    const cx = w / 2
    const cy = h / 2
    const flowSpeed = 40 + p.energy * 160
    const sizeBoost = 1 + p.bass * 1.6

    for (let i = this.particles.length - 1; i >= 0; i--) {
      const pt = this.particles[i]
      // Curl-ish flow field from layered sines — cheap, organic motion.
      const angle =
        Math.sin(pt.x * 0.004 + this.t * 0.6) * 2 +
        Math.cos(pt.y * 0.005 - this.t * 0.4) * 2 +
        p.mid * 3
      pt.vx += Math.cos(angle) * flowSpeed * dt
      pt.vy += Math.sin(angle) * flowSpeed * dt
      // Mild pull to center keeps the field composed.
      pt.vx += (cx - pt.x) * 0.02 * dt
      pt.vy += (cy - pt.y) * 0.02 * dt
      pt.vx *= 0.96
      pt.vy *= 0.96
      pt.x += pt.vx * dt
      pt.y += pt.vy * dt
      pt.life -= dt

      if (pt.life <= 0 || pt.x < -50 || pt.x > w + 50 || pt.y < -50 || pt.y > h + 50) {
        this.particles.splice(i, 1)
        continue
      }

      const lifeT = pt.life / pt.maxLife
      const r = pt.size * sizeBoost * (0.4 + lifeT * 0.6)
      const alpha = lifeT * 0.9
      const light = 55 + p.beat * 25
      ctx.fillStyle = `hsla(${pt.hue}, ${Math.round(p.saturation * 100)}%, ${light}%, ${alpha})`
      ctx.beginPath()
      ctx.arc(pt.x, pt.y, r, 0, Math.PI * 2)
      ctx.fill()
    }
    ctx.globalCompositeOperation = 'source-over'

    // Central glow that breathes with the bass/beat.
    const glow = p.bass * 0.5 + p.beat * 0.5
    if (glow > 0.02) {
      const rad = Math.min(w, h) * (0.15 + glow * 0.35)
      const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, rad)
      g.addColorStop(0, `hsla(${p.accentHue}, 100%, 65%, ${glow * 0.5})`)
      g.addColorStop(1, `hsla(${p.accentHue}, 100%, 65%, 0)`)
      ctx.fillStyle = g
      ctx.fillRect(0, 0, w, h)
    }
  }

  private spawnAmbient(p: VisualParams): void {
    if (this.particles.length >= this.max) return
    const edge = Math.random()
    // Spawn mostly from the sides, drifting inward.
    const x = edge < 0.5 ? Math.random() * this.w : Math.random() < 0.5 ? 0 : this.w
    const y = edge < 0.5 ? (Math.random() < 0.5 ? 0 : this.h) : Math.random() * this.h
    this.particles.push({
      x,
      y,
      vx: (Math.random() - 0.5) * 20,
      vy: (Math.random() - 0.5) * 20,
      life: 1.5 + Math.random() * 2,
      maxLife: 3.5,
      size: 1 + Math.random() * 2 + p.treble * 2,
      hue: (p.hue + (Math.random() - 0.5) * 40 + 360) % 360,
    })
  }

  private burst(p: VisualParams): void {
    const cx = this.w / 2
    const cy = this.h / 2
    const count = Math.floor(20 + p.onsetStrength * 60)
    const speed = 120 + p.onsetStrength * 340
    for (let i = 0; i < count; i++) {
      if (this.particles.length >= this.max) break
      const a = (i / count) * Math.PI * 2 + Math.random() * 0.3
      const s = speed * (0.6 + Math.random() * 0.6)
      this.particles.push({
        x: cx,
        y: cy,
        vx: Math.cos(a) * s,
        vy: Math.sin(a) * s,
        life: 0.8 + Math.random() * 0.8,
        maxLife: 1.6,
        size: 1.5 + Math.random() * 2.5,
        hue: (p.accentHue + (Math.random() - 0.5) * 30 + 360) % 360,
      })
    }
  }
}

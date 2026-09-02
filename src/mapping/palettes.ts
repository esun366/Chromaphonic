/**
 * Palettes bias the color mapping. Each palette maps the audio's spectral
 * centroid (dark → bright sound) onto a hue range, plus accent behavior for
 * onsets. Hues are in degrees (0..360); the mapping layer adds bass-driven
 * rotation on top of these anchors.
 */
export interface Palette {
  id: string
  name: string
  /** Hue (deg) for the darkest/dullest sound. */
  coolHue: number
  /** Hue (deg) for the brightest/sharpest sound. Wraps if > coolHue path crosses 360. */
  warmHue: number
  /** Base background saturation, 0..1 */
  saturation: number
  /** Accent hue offset (deg) applied to onset bursts. */
  accentShift: number
}

export const PALETTES: readonly Palette[] = [
  { id: 'aurora', name: 'Aurora', coolHue: 200, warmHue: 320, saturation: 0.72, accentShift: 40 },
  { id: 'ember', name: 'Ember', coolHue: 280, warmHue: 40, saturation: 0.85, accentShift: -30 },
  { id: 'spectrum', name: 'Spectrum', coolHue: 240, warmHue: 60, saturation: 0.9, accentShift: 120 },
  { id: 'mono', name: 'Ivory', coolHue: 210, warmHue: 190, saturation: 0.12, accentShift: 20 },
  { id: 'reef', name: 'Reef', coolHue: 170, warmHue: 300, saturation: 0.8, accentShift: 60 },
]

export function paletteById(id: string): Palette {
  return PALETTES.find((p) => p.id === id) ?? PALETTES[0]
}

/**
 * Interpolate a hue along the palette's cool→warm arc, taking the shorter
 * rotational path so palettes that cross the 0/360 seam (e.g. Ember) stay smooth.
 */
export function paletteHue(p: Palette, t: number): number {
  const delta = ((p.warmHue - p.coolHue + 540) % 360) - 180
  return (p.coolHue + delta * clamp01(t) + 360) % 360
}

function clamp01(x: number): number {
  return x < 0 ? 0 : x > 1 ? 1 : x
}

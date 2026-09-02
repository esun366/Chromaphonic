import type { VisualParams } from '../../mapping/soundToVisual'

/** A self-contained visual style. Modes own their own particle/state buffers. */
export interface VisualMode {
  readonly id: string
  readonly name: string
  /** Called on canvas resize; w/h are CSS pixels (context is already DPR-scaled). */
  resize(w: number, h: number): void
  /** Draw one frame. dt is seconds since the previous frame. */
  draw(ctx: CanvasRenderingContext2D, p: VisualParams, dt: number, w: number, h: number): void
  /** Optional reset when the mode becomes active. */
  reset?(): void
}

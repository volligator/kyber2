/** Frame rate the game aims for. */
export const TARGET_FPS = 60;

const STEP = 0.1;
const MIN_SCALE = 0.6;
/** Seconds of play that make one measurement. */
const WINDOW = 1;
const SLOW_FPS = TARGET_FPS * 0.92;
const FAST_FPS = TARGET_FPS * 0.97;
/** Good seconds in a row before trying a higher resolution. Doubles after each failed try. */
const FIRST_RETRY = 10;
const MAX_RETRY = 160;
/** Longer frames come from loading or a hidden tab, not from slow rendering. */
const STALL = 0.25;

/**
 * Lowers the render resolution when the game can't hold the target frame rate and
 * raises it again when it can. If a lower resolution doesn't help, the graphics chip
 * isn't the limit, so it goes back to full resolution and stays there.
 */
export class ResolutionScaler {
  scale = 1;
  private frames = 0;
  private elapsed = 0;
  private slow = 0;
  private fast = 0;
  private retry = FIRST_RETRY;
  private justRaised = false;
  private fpsAtFull = 0;
  private stopped = false;

  /** Call once per frame. Returns true when `scale` changed. */
  sample(frameTime: number): boolean {
    if (this.stopped) return false;
    if (frameTime > STALL) {
      this.frames = this.elapsed = this.slow = 0;
      return false;
    }
    this.frames += 1;
    this.elapsed += frameTime;
    if (this.elapsed < WINDOW) return false;

    const fps = this.frames / this.elapsed;
    this.frames = this.elapsed = 0;
    this.slow = fps < SLOW_FPS ? this.slow + 1 : 0;
    this.fast = fps >= FAST_FPS ? this.fast + 1 : 0;

    if (this.slow >= 2) return this.lower(fps);
    if (this.fast >= this.retry && this.scale < 1) {
      this.justRaised = true;
      return this.set(this.scale + STEP);
    }
    if (this.fast >= 3) this.justRaised = false;
    return false;
  }

  private lower(fps: number): boolean {
    if (this.scale === 1) this.fpsAtFull = fps;
    if (this.justRaised) this.retry = Math.min(this.retry * 2, MAX_RETRY);
    this.justRaised = false;

    if (this.scale > MIN_SCALE) return this.set(this.scale - STEP);
    if (fps >= this.fpsAtFull * 1.1) return false;
    this.stopped = true;
    return this.set(1);
  }

  private set(scale: number): boolean {
    this.scale = Math.round(Math.min(1, Math.max(MIN_SCALE, scale)) * 10) / 10;
    this.slow = this.fast = 0;
    return true;
  }
}

import type { Point } from "./index.js";

export interface PettingSample {
  /** Normalized comfort impulse in (0, 1] */
  intensity: number;
  /** Head-local point in [-1, 1]^2 where the rub occurred */
  point: Point;
}

/**
 * Pure gesture detector for stroking/petting a pet silhouette.
 * Detects gentle oscillating rubs over the pet without triggering on a single straight pass-through.
 */
export class PettingDetector {
  private lastX = 0;
  private lastY = 0;
  private lastTime = -1;
  private lastDirX = 0;
  private lastDirY = 0;
  private travel = 0;
  private reversals = 0;
  private over = false;

  /**
   * Feed a pointer sample in CSS pixels (or any uniform screen units) plus optional normalized hit point.
   * Returns a petting impulse when the gesture looks like affectionate rubbing over the pet.
   */
  feed(
    x: number,
    y: number,
    timeSec: number,
    hitPoint: Point | undefined,
  ): PettingSample | null {
    if (!hitPoint) {
      this.reset();
      return null;
    }
    if (!this.over || this.lastTime < 0 || timeSec - this.lastTime > 0.65) {
      this.over = true;
      this.lastX = x;
      this.lastY = y;
      this.lastTime = timeSec;
      this.lastDirX = 0;
      this.lastDirY = 0;
      this.travel = 0;
      this.reversals = 0;
      return null;
    }

    const dt = Math.max(0.004, timeSec - this.lastTime);
    const dx = x - this.lastX;
    const dy = y - this.lastY;
    const dist = Math.hypot(dx, dy);
    if (dist < 2.5) return null;

    this.lastX = x;
    this.lastY = y;
    this.lastTime = timeSec;

    const speed = dist / dt;
    // Too frantic = flick/shake, not gentle petting
    if (speed > 1800) {
      this.reversals = Math.max(0, this.reversals - 1);
      return null;
    }

    const dirX = Math.abs(dx) >= 3 ? Math.sign(dx) : 0;
    const dirY = Math.abs(dy) >= 3 ? Math.sign(dy) : 0;
    if (
      (dirX !== 0 && this.lastDirX !== 0 && dirX !== this.lastDirX) ||
      (dirY !== 0 && this.lastDirY !== 0 && dirY !== this.lastDirY)
    ) {
      this.reversals++;
    }
    if (dirX !== 0) this.lastDirX = dirX;
    if (dirY !== 0) this.lastDirY = dirY;
    this.travel += dist;

    // Require either a direction reversal (classic rub) or sustained curved stroking inside silhouette
    if (this.reversals >= 1 || this.travel >= 72) {
      const intensity = Math.max(
        0.18,
        Math.min(1, (dist / 42) * (this.reversals >= 2 ? 1.15 : 0.85)),
      );
      if (this.travel >= 72) this.travel = 42;
      return { intensity, point: hitPoint };
    }
    return null;
  }

  reset() {
    this.over = false;
    this.lastTime = -1;
    this.lastDirX = 0;
    this.lastDirY = 0;
    this.travel = 0;
    this.reversals = 0;
  }
}

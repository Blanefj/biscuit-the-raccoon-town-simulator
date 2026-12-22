import type { Container } from 'pixi.js';
import { CONFIG } from '../config';
import { WORLD, type Pt } from '../sim/town';

const { followZoom, minZoom, maxZoom } = CONFIG.camera;

/** Follows Biscuit until the viewer drags; `follow` hands it back. */
export class Camera {
  following = true;
  /** Screen pixels to keep him clear of whatever is covering the view. */
  nudge: Pt = { x: 0, y: 0 };
  private eased: Pt = { x: 0, y: 0 };
  zoom: number;
  private target: number;
  private x = 0;
  private y = 0;
  private ready = false;
  private touches = new Map<number, Pt>();

  constructor(private world: Container, private canvas: HTMLCanvasElement, private onChange: () => void, private onTap: (at: Pt) => void) {
    this.zoom = this.target = Math.min(followZoom, Math.max(1.15, innerWidth / 800));
    let down: Pt = { x: 0, y: 0 };
    canvas.addEventListener('pointerup', (e) => {
      if (this.touches.size === 1 && Math.hypot(e.clientX - down.x, e.clientY - down.y) < 7) this.onTap(this.toWorld(e.clientX, e.clientY));
    });
    canvas.addEventListener('pointerdown', (e) => {
      down = { x: e.clientX, y: e.clientY };
      canvas.setPointerCapture(e.pointerId);
      this.touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
    });
    canvas.addEventListener('pointermove', (e) => this.drag(e));
    for (const type of ['pointerup', 'pointercancel'] as const) canvas.addEventListener(type, (e) => this.touches.delete(e.pointerId));
    canvas.addEventListener('wheel', (e) => {
      e.preventDefault();
      this.zoomAt(Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0014)), e.clientX, e.clientY);
    }, { passive: false });
  }

  toWorld(x: number, y: number): Pt {
    return { x: (x - this.world.x) / this.zoom, y: (y - this.world.y) / this.zoom };
  }
  get view(): { x: number; y: number; w: number; h: number } {
    return { ...this.toWorld(0, 0), w: this.canvas.clientWidth / this.zoom, h: this.canvas.clientHeight / this.zoom };
  }
  /** Cut straight to him instead of gliding across the map. */
  jump(): void { if (this.following) this.ready = false; }
  follow(): void { this.following = true; this.onChange(); }
  zoomBy(k: number): void { this.target = this.clampZoom(this.target * k); }

  private clampZoom(z: number): number {
    const cover = Math.max(this.canvas.clientWidth / WORLD.w, this.canvas.clientHeight / WORLD.h);
    return Math.max(cover, minZoom, Math.min(maxZoom, z));
  }

  private drag(e: PointerEvent): void {
    const prev = this.touches.get(e.pointerId);
    if (!prev) return;
    const now = { x: e.clientX, y: e.clientY };
    const other = [...this.touches].find(([id]) => id !== e.pointerId)?.[1];
    if (other) {
      const before = Math.hypot(prev.x - other.x, prev.y - other.y);
      const after = Math.hypot(now.x - other.x, now.y - other.y);
      if (before > 0) this.zoomAt(after / before, (now.x + other.x) / 2, (now.y + other.y) / 2);
    } else {
      if (this.following && Math.hypot(now.x - prev.x, now.y - prev.y) < 6) return;
      if (this.following) { this.following = false; this.onChange(); }
      this.x -= (now.x - prev.x) / this.zoom;
      this.y -= (now.y - prev.y) / this.zoom;
    }
    this.touches.set(e.pointerId, now);
  }

  private zoomAt(k: number, sx: number, sy: number): void {
    const next = this.clampZoom(this.zoom * k);
    if (!this.following) {
      // Keep whatever is under the pointer where it is.
      const ox = sx - this.canvas.clientWidth / 2;
      const oy = sy - this.canvas.clientHeight / 2;
      this.x += ox / this.zoom - ox / next;
      this.y += oy / this.zoom - oy / next;
      this.zoom = next;
    }
    this.target = next;
    if (this.following) this.zoom = next;
  }

  update(dt: number, subject: Pt): void {
    const w = this.canvas.clientWidth;
    const h = this.canvas.clientHeight;
    this.target = this.clampZoom(this.target);
    this.zoom += (this.target - this.zoom) * (1 - Math.exp(-dt * 6));
    this.zoom = this.clampZoom(this.zoom);
    if (this.following) {
      const k = this.ready ? 1 - Math.exp(-dt * 3.2) : 1;
      this.eased.x += (this.nudge.x - this.eased.x) * k;
      this.eased.y += (this.nudge.y - this.eased.y) * k;
      this.x += (subject.x + this.eased.x / this.zoom - this.x) * k;
      this.y += (subject.y - 25 + this.eased.y / this.zoom - this.y) * k;
    }
    this.ready = true;
    const hw = w / 2 / this.zoom;
    const hh = h / 2 / this.zoom;
    this.x = Math.max(hw, Math.min(WORLD.w - hw + Math.max(0, this.eased.x) / this.zoom, this.x));
    this.y = Math.max(hh, Math.min(WORLD.h - hh + Math.max(0, this.eased.y) / this.zoom, this.y));
    this.world.scale.set(this.zoom);
    this.world.position.set(w / 2 - this.x * this.zoom, h / 2 - this.y * this.zoom);
  }
}

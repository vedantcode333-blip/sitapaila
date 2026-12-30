/**
 * Full map screen. Open it from the small map. Click a road on it to pick a
 * place, then start the game there or set it as the navigation target.
 */

export interface MapRoad { coords: [number, number][]; highway?: string; name?: string; }
export interface MapLandmark { name: string; x: number; z: number; }

export interface MapPanelOptions {
  roads: MapRoad[];
  landmarks: MapLandmark[];
  bounds: { minX: number; maxX: number; minZ: number; maxZ: number };
  player: () => { x: number; z: number; yaw: number };
  onStart: (x: number, z: number, yaw: number) => void;
  onRoute: (x: number, z: number) => void;
  onOpenChange?: (open: boolean) => void;
}

const MAJOR = new Set(["trunk", "primary", "secondary", "tertiary", "trunk_link", "primary_link", "secondary_link", "tertiary_link"]);

interface Picked { x: number; z: number; yaw: number; road: string; }

export class MapPanel {
  private opts: MapPanelOptions;
  private root: HTMLDivElement;
  private panel: HTMLDivElement;
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private bg: HTMLCanvasElement;
  private info: HTMLDivElement;
  private startBtn: HTMLButtonElement;
  private routeBtn: HTMLButtonElement;
  private open_ = false;
  private raf = 0;
  private size = 600;
  private center = { x: 0, z: 0 };
  private scale = 0.1; // pixels per metre
  private minScale = 0.05;
  private maxScale = 4;
  private picked: Picked | null = null;
  private drag: { sx: number; sy: number; cx: number; cz: number; moved: boolean } | null = null;
  private pointers = new Map<number, { x: number; y: number }>();
  private pinchDist = 0;
  private pinchMoved = false;
  private points: { x: number; z: number; road: string }[] = [];

  constructor(opts: MapPanelOptions) {
    this.opts = opts;
    for (const r of opts.roads) {
      const name = (r.name && r.name.trim()) || "Unnamed road";
      for (const c of r.coords) this.points.push({ x: c[0], z: c[1], road: name });
    }
    this.root = document.createElement("div");
    this.root.setAttribute("role", "dialog");
    this.root.setAttribute("aria-label", "Sitapaila map");
    this.root.style.cssText = "position:fixed;inset:0;z-index:40;display:none;align-items:center;justify-content:center;background:rgba(3,7,11,0.72);backdrop-filter:blur(3px);";

    this.panel = document.createElement("div");
    this.panel.style.cssText = "display:flex;flex-direction:column;gap:8px;padding:12px;border-radius:14px;background:rgba(12,18,24,0.94);border:1px solid rgba(255,255,255,0.18);box-shadow:0 18px 60px rgba(0,0,0,0.6);color:#eef4f8;font:13px/1.4 system-ui,-apple-system,Segoe UI,Roboto,sans-serif;max-width:96vw;max-height:96vh;";
    this.root.appendChild(this.panel);

    const head = document.createElement("div");
    head.style.cssText = "display:flex;align-items:center;justify-content:space-between;gap:12px;";
    const title = document.createElement("strong");
    title.textContent = "Map · Sitapaila (3 km)";
    title.style.cssText = "font-size:15px;letter-spacing:.2px;";
    const closeBtn = document.createElement("button");
    closeBtn.textContent = "✕";
    closeBtn.setAttribute("aria-label", "Close map");
    closeBtn.style.cssText = this.btnStyle(false) + "padding:2px 11px;font-size:15px;line-height:1.4;";
    closeBtn.addEventListener("click", () => this.close());
    head.append(title, closeBtn);
    this.panel.appendChild(head);

    this.canvas = document.createElement("canvas");
    this.canvas.style.cssText = "display:block;border-radius:10px;border:1px solid rgba(255,255,255,0.16);background:#0f151b;cursor:crosshair;touch-action:none;";
    this.panel.appendChild(this.canvas);
    this.ctx = this.canvas.getContext("2d")!;
    this.bg = document.createElement("canvas");

    this.info = document.createElement("div");
    this.info.style.cssText = "min-height:18px;color:#c8d6e2;font-size:12px;";
    this.info.textContent = "Click a road on the map. Then start there or set it as your target.";
    this.panel.appendChild(this.info);

    const actions = document.createElement("div");
    actions.style.cssText = "display:flex;gap:8px;flex-wrap:wrap;align-items:center;";
    this.startBtn = document.createElement("button");
    this.startBtn.textContent = "Start here";
    this.startBtn.disabled = true;
    this.startBtn.style.cssText = this.btnStyle(true) + "opacity:0.45;";
    this.startBtn.addEventListener("click", () => {
      if (!this.picked) return;
      const p = this.picked;
      this.close();
      this.opts.onStart(p.x, p.z, p.yaw);
    });
    this.routeBtn = document.createElement("button");
    this.routeBtn.textContent = "Go here";
    this.routeBtn.disabled = true;
    this.routeBtn.style.cssText = this.btnStyle(false) + "opacity:0.45;";
    this.routeBtn.addEventListener("click", () => {
      if (!this.picked) return;
      const p = this.picked;
      this.close();
      this.opts.onRoute(p.x, p.z);
    });
    const hand = document.createElement("span");
    hand.style.cssText = "color:#93a4b4;font-size:12px;margin-left:auto;";
    hand.textContent = "Scroll or pinch to zoom · drag to move";
    actions.append(this.startBtn, this.routeBtn, hand);
    this.panel.appendChild(actions);

    document.body.appendChild(this.root);

    this.canvas.addEventListener("pointerdown", (e) => {
      this.canvas.setPointerCapture(e.pointerId);
      this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (this.pointers.size === 2) {
        // two fingers: pinch zoom around the midpoint between them
        const [a, b] = [...this.pointers.values()];
        this.pinchDist = Math.hypot(a.x - b.x, a.y - b.y);
        this.pinchMoved = true;
        this.drag = null;
        return;
      }
      this.drag = { sx: e.clientX, sy: e.clientY, cx: this.center.x, cz: this.center.z, moved: false };
    });
    this.canvas.addEventListener("pointermove", (e) => {
      if (this.pointers.has(e.pointerId)) this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (this.pointers.size === 2) {
        const [a, b] = [...this.pointers.values()];
        const d = Math.hypot(a.x - b.x, a.y - b.y);
        if (this.pinchDist > 0 && d > 0) {
          const rect = this.canvas.getBoundingClientRect();
          const mx = (a.x + b.x) / 2 - rect.left;
          const my = (a.y + b.y) / 2 - rect.top;
          const before = this.screenToWorld(mx, my);
          const factor = d / this.pinchDist;
          this.scale = Math.max(this.minScale, Math.min(this.maxScale, this.scale * factor));
          const after = this.screenToWorld(mx, my);
          this.center.x += before.x - after.x;
          this.center.z += before.z - after.z;
          this.pinchDist = d;
          this.renderBackground();
        }
        return;
      }
      if (!this.drag) return;
      const dx = e.clientX - this.drag.sx;
      const dy = e.clientY - this.drag.sy;
      if (Math.abs(dx) > 4 || Math.abs(dy) > 4) this.drag.moved = true;
      if (!this.drag.moved) return;
      this.center.x = this.drag.cx - dx / this.scale;
      this.center.z = this.drag.cz + dy / this.scale;
      this.renderBackground();
    });
    this.canvas.addEventListener("pointerup", (e) => {
      this.pointers.delete(e.pointerId);
      const wasDrag = this.drag ? this.drag.moved : false;
      this.drag = null;
      // a pinch is a zoom, not a road pick
      if (this.pinchMoved) { if (this.pointers.size === 0) this.pinchMoved = false; return; }
      if (!wasDrag) this.pick(e.offsetX, e.offsetY);
    });
    this.canvas.addEventListener("pointercancel", (e) => {
      this.pointers.delete(e.pointerId);
      if (this.pointers.size === 0) this.pinchMoved = false;
      this.drag = null;
    });
    this.canvas.addEventListener("wheel", (e) => {
      e.preventDefault();
      const before = this.screenToWorld(e.offsetX, e.offsetY);
      const factor = e.deltaY < 0 ? 1.2 : 1 / 1.2;
      this.scale = Math.max(this.minScale, Math.min(this.maxScale, this.scale * factor));
      const after = this.screenToWorld(e.offsetX, e.offsetY);
      this.center.x += before.x - after.x;
      this.center.z += before.z - after.z;
      this.renderBackground();
    }, { passive: false });
    window.addEventListener("resize", () => { if (this.open_) this.resize(); });
  }

  private btnStyle(primary: boolean): string {
    return primary
      ? "font:inherit;font-size:13px;padding:7px 18px;border-radius:9px;border:1px solid #63a6ee;background:#2f7dd1;color:#fff;cursor:pointer;font-weight:600;"
      : "font:inherit;font-size:13px;padding:7px 18px;border-radius:9px;border:1px solid rgba(255,255,255,0.3);background:rgba(28,38,48,0.9);color:#fff;cursor:pointer;";
  }

  get isOpen(): boolean { return this.open_; }

  open(): void {
    if (this.open_) return;
    this.open_ = true;
    this.root.style.display = "flex";
    const b = this.opts.bounds;
    this.center = { x: (b.minX + b.maxX) / 2, z: (b.minZ + b.maxZ) / 2 };
    this.resize(true);
    this.opts.onOpenChange?.(true);
    this.loop();
  }

  close(): void {
    if (!this.open_) return;
    this.open_ = false;
    this.root.style.display = "none";
    cancelAnimationFrame(this.raf);
    this.opts.onOpenChange?.(false);
  }

  toggle(): void { if (this.open_) this.close(); else this.open(); }

  private resize(reset = false): void {
    const b = this.opts.bounds;
    const spanX = b.maxX - b.minX, spanZ = b.maxZ - b.minZ;
    this.size = Math.max(240, Math.min(760, window.innerWidth - 80, window.innerHeight - 210));
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.canvas.width = Math.round(this.size * dpr);
    this.canvas.height = Math.round(this.size * dpr);
    this.canvas.style.width = this.size + "px";
    this.canvas.style.height = this.size + "px";
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.bg.width = this.canvas.width;
    this.bg.height = this.canvas.height;
    // start zoomed out so the whole 3 km circle fits
    const fit = (this.size * 0.94) / Math.max(spanX, spanZ);
    this.minScale = fit;
    this.maxScale = fit * 40;
    if (reset) this.scale = fit;
    this.scale = Math.max(this.minScale, Math.min(this.maxScale, this.scale));
    this.renderBackground();
  }

  private screenToWorld(sx: number, sy: number): { x: number; z: number } {
    return { x: this.center.x + (sx - this.size / 2) / this.scale, z: this.center.z - (sy - this.size / 2) / this.scale };
  }
  private toScreen(x: number, z: number): { sx: number; sy: number } {
    return { sx: this.size / 2 + (x - this.center.x) * this.scale, sy: this.size / 2 - (z - this.center.z) * this.scale };
  }

  private renderBackground(): void {
    const g = this.bg.getContext("2d");
    if (!g) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, this.size, this.size);
    g.fillStyle = "#0f151b";
    g.fillRect(0, 0, this.size, this.size);

    // soft ground tone so roads read as streets, not lines in the dark
    g.fillStyle = "rgba(50,62,72,0.35)";
    g.fillRect(0, 0, this.size, this.size);

    // the playable 3 km circle around Sitapaila
    const c = this.toScreen(0, 0);
    const radius = 3000 * this.scale;
    g.beginPath();
    g.arc(c.sx, c.sy, radius, 0, Math.PI * 2);
    g.fillStyle = "rgba(96,132,158,0.16)";
    g.fill();
    g.setLineDash([6, 6]);
    g.lineWidth = 1.4;
    g.strokeStyle = "rgba(160,196,222,0.55)";
    g.stroke();
    g.setLineDash([]);

    const halfWorld = this.size / (2 * this.scale);
    const view = {
      minX: this.center.x - halfWorld, maxX: this.center.x + halfWorld,
      minZ: this.center.z - halfWorld, maxZ: this.center.z + halfWorld,
    };
    g.lineCap = "round";
    g.lineJoin = "round";
    for (const pass of [0, 1]) {
      for (const r of this.opts.roads) {
        const major = MAJOR.has(r.highway ?? "");
        if ((pass === 1) !== major) continue;
        g.strokeStyle = major ? "#f0c35a" : "#7d8b99";
        g.lineWidth = major ? 2.4 : 1.2;
        g.beginPath();
        let started = false;
        for (const c of r.coords) {
          if (c[0] < view.minX - 50 || c[0] > view.maxX + 50 || c[1] < view.minZ - 50 || c[1] > view.maxZ + 50) { started = false; continue; }
          const p = this.toScreen(c[0], c[1]);
          if (!started) { g.moveTo(p.sx, p.sy); started = true; } else g.lineTo(p.sx, p.sy);
        }
        g.stroke();
      }
    }

    // landmark dots and names (labels alternate above and below to avoid a pile-up)
    for (let li = 0; li < this.opts.landmarks.length; li++) {
      const lm = this.opts.landmarks[li];
      const p = this.toScreen(lm.x, lm.z);
      if (p.sx < -40 || p.sy < -20 || p.sx > this.size + 40 || p.sy > this.size + 20) continue;
      g.beginPath();
      g.arc(p.sx, p.sy, 4.5, 0, Math.PI * 2);
      g.fillStyle = "#ffd166";
      g.fill();
      g.strokeStyle = "rgba(0,0,0,0.8)";
      g.lineWidth = 1.2;
      g.stroke();
      g.font = "600 12px system-ui, sans-serif";
      g.textAlign = "left";
      g.textBaseline = "middle";
      const ly = p.sy + (li % 2 === 0 ? -12 : 14);
      g.lineWidth = 3;
      g.strokeStyle = "rgba(0,0,0,0.85)";
      g.strokeText(lm.name, p.sx + 9, ly);
      g.fillStyle = "#ffe9b0";
      g.fillText(lm.name, p.sx + 9, ly);
    }

    // scale bar (100 m)
    const barM = 100;
    const barPx = barM * this.scale;
    if (barPx > 24) {
      g.strokeStyle = "rgba(235,245,255,0.8)";
      g.lineWidth = 2;
      g.beginPath();
      g.moveTo(12, this.size - 16);
      g.lineTo(12 + barPx, this.size - 16);
      g.stroke();
      g.fillStyle = "rgba(235,245,255,0.85)";
      g.font = "11px system-ui, sans-serif";
      g.textAlign = "left";
      g.textBaseline = "bottom";
      g.fillText("100 m", 12, this.size - 20);
    }
  }

  private pick(sx: number, sy: number): void {
    const w = this.screenToWorld(sx, sy);
    let best = -1, bd = Infinity;
    for (let i = 0; i < this.points.length; i++) {
      const p = this.points[i];
      const d = (p.x - w.x) * (p.x - w.x) + (p.z - w.z) * (p.z - w.z);
      if (d < bd) { bd = d; best = i; }
    }
    if (best < 0) return;
    const pt = this.points[best];
    const dist = Math.sqrt(bd);
    if (dist > Math.max(60, 12 / this.scale)) {
      this.picked = null;
      this.enableButtons(false);
      this.info.textContent = "No road near that point. Click closer to a road.";
      return;
    }
    // heading of the nearest road segment
    let yaw = 0;
    for (const r of this.opts.roads) {
      const i = r.coords.findIndex((c) => c[0] === pt.x && c[1] === pt.z);
      if (i < 0) continue;
      const a = r.coords[Math.max(0, i - 1)];
      const b = r.coords[Math.min(r.coords.length - 1, i + 1)];
      const dx = b[0] - a[0], dz = b[1] - a[1];
      const len = Math.hypot(dx, dz);
      if (len > 0.5) yaw = Math.atan2(-dx / len, -dz / len);
      break;
    }
    this.picked = { x: pt.x, z: pt.z, yaw, road: pt.road };
    this.enableButtons(true);
    this.info.textContent = "Picked: " + pt.road + " · x " + Math.round(pt.x) + " m, z " + Math.round(pt.z) + " m";
    this.draw();
  }

  private enableButtons(on: boolean): void {
    this.startBtn.disabled = !on;
    this.routeBtn.disabled = !on;
    this.startBtn.style.opacity = on ? "1" : "0.45";
    this.routeBtn.style.opacity = on ? "1" : "0.45";
  }

  private loop = (): void => {
    if (!this.open_) return;
    this.draw();
    this.raf = requestAnimationFrame(this.loop);
  };

  private draw(): void {
    const g = this.ctx;
    g.clearRect(0, 0, this.size, this.size);
    g.drawImage(this.bg, 0, 0, this.size, this.size);

    if (this.picked) {
      const p = this.toScreen(this.picked.x, this.picked.z);
      g.beginPath();
      g.arc(p.sx, p.sy, 9, 0, Math.PI * 2);
      g.fillStyle = "rgba(57,211,83,0.28)";
      g.fill();
      g.beginPath();
      g.arc(p.sx, p.sy, 5, 0, Math.PI * 2);
      g.fillStyle = "#39d353";
      g.fill();
      g.strokeStyle = "#ffffff";
      g.lineWidth = 1.5;
      g.stroke();
    }

    const pl = this.opts.player();
    const p = this.toScreen(pl.x, pl.z);
    const fx = -Math.sin(pl.yaw), fz = -Math.cos(pl.yaw);
    const rx = -fz, rz = fx;
    g.beginPath();
    g.moveTo(p.sx + fx * 10, p.sy - fz * 10);
    g.lineTo(p.sx - fx * 6 + rx * 6, p.sy + fz * 6 - rz * 6);
    g.lineTo(p.sx - fx * 6 - rx * 6, p.sy + fz * 6 + rz * 6);
    g.closePath();
    g.fillStyle = "#ff4d4d";
    g.fill();
    g.strokeStyle = "#ffffff";
    g.lineWidth = 1.6;
    g.stroke();
  }
}

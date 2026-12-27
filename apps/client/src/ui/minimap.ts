import * as THREE from "three";

export interface MiniLandmark { name: string; x: number; z: number; }

export class Minimap {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  roads: { coords: [number, number][] }[];
  landmarks: MiniLandmark[];
  bounds: { minX: number; maxX: number; minZ: number; maxZ: number };
  size: number;
  zoom: number = 1;
  route: { x: number; z: number }[] = [];
  colorblind: boolean = false;

  constructor(roads: { coords: [number, number][] }[], bounds: { minX: number; maxX: number; minZ: number; maxZ: number }, landmarks: MiniLandmark[] = [], size = 180) {
    this.roads = roads;
    this.bounds = bounds;
    this.landmarks = landmarks;
    this.size = size;
    this.canvas = document.createElement("canvas");
    this.canvas.width = size;
    this.canvas.height = size;
    this.canvas.style.position = "fixed";
    this.canvas.style.bottom = "12px";
    this.canvas.style.right = "12px";
    this.canvas.style.border = "1px solid #888";
    this.canvas.style.background = "rgba(0,0,0,0.6)";
    document.body.appendChild(this.canvas);
    this.ctx = this.canvas.getContext("2d")!;
    this.canvas.addEventListener("wheel", (e) => {
      e.preventDefault();
      this.zoom = Math.max(0.5, Math.min(4, this.zoom + (e.deltaY < 0 ? 0.2 : -0.2)));
    });
  }

  worldToMap(x: number, z: number, cx: number, cz: number): { mx: number; my: number } {
    const u = (x - this.bounds.minX) / (this.bounds.maxX - this.bounds.minX);
    const v = (z - this.bounds.minZ) / (this.bounds.maxZ - this.bounds.minZ);
    const cu = (cx - this.bounds.minX) / (this.bounds.maxX - this.bounds.minX);
    const cv = (cz - this.bounds.minZ) / (this.bounds.maxZ - this.bounds.minZ);
    const mx = (u - cu) * this.zoom * this.size + this.size / 2;
    const my = (1 - (v - cv) * this.zoom) * this.size + (this.size / 2 - this.size / 2);
    // simpler: center on player handled in update; here just zoom around origin not player; adjust below
    return { mx, my };
  }

  setRoute(route: { x: number; z: number }[]) { this.route = route; }

  update(playerX: number, playerZ: number, playerYaw: number) {
    const ctx = this.ctx;
    ctx.clearRect(0, 0, this.size, this.size);
    const toMap = (x: number, z: number) => {
      const u = (x - this.bounds.minX) / (this.bounds.maxX - this.bounds.minX);
      const v = (z - this.bounds.minZ) / (this.bounds.maxZ - this.bounds.minZ);
      const pu = (playerX - this.bounds.minX) / (this.bounds.maxX - this.bounds.minX);
      const pv = (playerZ - this.bounds.minZ) / (this.bounds.maxZ - this.bounds.minZ);
      const mx = (u - pu) * this.zoom * this.size + this.size / 2;
      const my = (1 - (v - pv) * this.zoom) * this.size + this.size / 2 - this.size / 2 * (this.zoom - 1) * 0; // keep
      // Actually:
      const my2 = this.size / 2 - (v - pv) * this.zoom * this.size;
      return { mx, my: my2 };
    };
    // roads
    ctx.strokeStyle = this.colorblind ? "#000" : "#666";
    ctx.lineWidth = 1;
    for (const r of this.roads) {
      if (r.coords.length < 2) continue;
      ctx.beginPath();
      const p0 = toMap(r.coords[0][0], r.coords[0][1]);
      ctx.moveTo(p0.mx, p0.my);
      for (let i = 1; i < r.coords.length; i++) {
        const p = toMap(r.coords[i][0], r.coords[i][1]);
        ctx.lineTo(p.mx, p.my);
      }
      ctx.stroke();
    }
    // landmarks
    ctx.fillStyle = "#ffcc00";
    for (const lm of this.landmarks) {
      const p = toMap(lm.x, lm.z);
      ctx.beginPath();
      ctx.arc(p.mx, p.my, 3, 0, Math.PI * 2);
      ctx.fill();
    }
    // route
    if (this.route.length > 1) {
      ctx.strokeStyle = "#00ff00";
      ctx.lineWidth = 2;
      ctx.beginPath();
      const r0 = toMap(this.route[0].x, this.route[0].z);
      ctx.moveTo(r0.mx, r0.my);
      for (let i = 1; i < this.route.length; i++) {
        const rp = toMap(this.route[i].x, this.route[i].z);
        ctx.lineTo(rp.mx, rp.my);
      }
      ctx.stroke();
    }
    // player
    const pp = toMap(playerX, playerZ);
    ctx.fillStyle = this.colorblind ? "#0000ff" : "#ff4444";
    ctx.beginPath();
    ctx.arc(pp.mx, pp.my, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#ff4444";
    ctx.beginPath();
    ctx.moveTo(pp.mx, pp.my);
    ctx.lineTo(pp.mx - Math.sin(playerYaw) * 8, pp.my - Math.cos(playerYaw) * 8);
    ctx.stroke();
  }
}

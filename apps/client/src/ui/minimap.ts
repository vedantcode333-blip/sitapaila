import * as THREE from "three";

export class Minimap {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  roads: { coords: [number, number][] }[];
  bounds: { minX: number; maxX: number; minZ: number; maxZ: number };
  size: number;

  constructor(roads: { coords: [number, number][] }[], bounds: { minX: number; maxX: number; minZ: number; maxZ: number }, size = 180) {
    this.roads = roads;
    this.bounds = bounds;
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
  }

  worldToMap(x: number, z: number): { mx: number; my: number } {
    const u = (x - this.bounds.minX) / (this.bounds.maxX - this.bounds.minX);
    const v = (z - this.bounds.minZ) / (this.bounds.maxZ - this.bounds.minZ);
    return { mx: u * this.size, my: (1 - v) * this.size };
  }

  update(playerX: number, playerZ: number, playerYaw: number) {
    const ctx = this.ctx;
    ctx.clearRect(0, 0, this.size, this.size);
    // roads
    ctx.strokeStyle = "#666";
    ctx.lineWidth = 1;
    for (const r of this.roads) {
      if (r.coords.length < 2) continue;
      ctx.beginPath();
      const p0 = this.worldToMap(r.coords[0][0], r.coords[0][1]);
      ctx.moveTo(p0.mx, p0.my);
      for (let i = 1; i < r.coords.length; i++) {
        const p = this.worldToMap(r.coords[i][0], r.coords[i][1]);
        ctx.lineTo(p.mx, p.my);
      }
      ctx.stroke();
    }
    // player
    const pp = this.worldToMap(playerX, playerZ);
    ctx.fillStyle = "#ff4444";
    ctx.beginPath();
    ctx.arc(pp.mx, pp.my, 4, 0, Math.PI * 2);
    ctx.fill();
    // direction
    ctx.strokeStyle = "#ff4444";
    ctx.beginPath();
    ctx.moveTo(pp.mx, pp.my);
    ctx.lineTo(pp.mx - Math.sin(playerYaw) * 8, pp.my - Math.cos(playerYaw) * 8);
    ctx.stroke();
  }
}

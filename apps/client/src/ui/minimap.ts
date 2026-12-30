export interface MiniLandmark { name: string; x: number; z: number; }
export interface MiniRoad { coords: [number, number][]; highway?: string; }

interface RoadBox { coords: [number, number][]; minX: number; maxX: number; minZ: number; maxZ: number; major: boolean; }

const MAJOR = new Set(["trunk", "primary", "secondary", "tertiary", "trunk_link", "primary_link", "secondary_link", "tertiary_link"]);

export class Minimap {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  roads: RoadBox[];
  landmarks: MiniLandmark[];
  bounds: { minX: number; maxX: number; minZ: number; maxZ: number };
  size: number;
  zoom: number = 5;
  route: { x: number; z: number }[] = [];
  colorblind: boolean = false;
  private lastDraw = 0;
  private labelFont = 11;

  constructor(roads: MiniRoad[], bounds: { minX: number; maxX: number; minZ: number; maxZ: number }, landmarks: MiniLandmark[] = [], opts: { onOpen?: () => void; size?: number } = {}) {
    this.bounds = bounds;
    this.landmarks = landmarks;
    this.roads = roads
      .filter((r) => r.coords.length > 1)
      .map((r) => {
        let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
        for (const c of r.coords) {
          if (c[0] < minX) minX = c[0];
          if (c[0] > maxX) maxX = c[0];
          if (c[1] < minZ) minZ = c[1];
          if (c[1] > maxZ) maxZ = c[1];
        }
        return { coords: r.coords, minX, maxX, minZ, maxZ, major: MAJOR.has(r.highway ?? "") };
      });
    const view = Math.min(window.innerWidth, window.innerHeight);
    this.size = opts.size ?? Math.min(190, Math.max(128, Math.round(view * 0.3)));
    this.canvas = document.createElement("canvas");
    this.canvas.className = "mm-canvas";
    this.canvas.width = this.size;
    this.canvas.height = this.size;
    this.canvas.style.position = "fixed";
    this.canvas.style.bottom = "12px";
    this.canvas.style.right = "12px";
    this.canvas.style.width = this.size + "px";
    this.canvas.style.height = this.size + "px";
    this.canvas.style.borderRadius = "12px";
    this.canvas.style.border = "1px solid rgba(255,255,255,0.28)";
    this.canvas.style.background = "rgba(12,18,24,0.68)";
    this.canvas.style.boxShadow = "0 4px 16px rgba(0,0,0,0.45)";
    this.canvas.style.cursor = "pointer";
    this.canvas.title = "Click to open the map";
    this.canvas.addEventListener("click", () => opts.onOpen?.());
    document.body.appendChild(this.canvas);
    this.ctx = this.canvas.getContext("2d")!;
    this.canvas.addEventListener("wheel", (e) => {
      e.preventDefault();
      this.zoom = Math.max(1.2, Math.min(40, this.zoom * (e.deltaY < 0 ? 1.25 : 0.8)));
    });
  }

  setRoute(route: { x: number; z: number }[]) { this.route = route; }

  update(playerX: number, playerZ: number, playerYaw: number) {
    const now = performance.now();
    if (now - this.lastDraw < 70) return;
    this.lastDraw = now;
    const ctx = this.ctx;
    const size = this.size;
    const worldSpan = Math.max(this.bounds.maxX - this.bounds.minX, this.bounds.maxZ - this.bounds.minZ);
    const scale = (this.zoom * size) / worldSpan; // pixels per metre
    const halfX = size / (2 * scale);
    // +x is east and +z is north, so screen y must flip for a normal map view
    const toMap = (x: number, z: number) => ({
      mx: size / 2 + (x - playerX) * scale,
      my: size / 2 - (z - playerZ) * scale,
    });
    ctx.clearRect(0, 0, size, size);
    ctx.lineCap = "round";
    ctx.lineJoin = "round";

    // minor roads first, then major roads on top
    for (const pass of [0, 1]) {
      for (const r of this.roads) {
        if ((pass === 1) !== r.major) continue;
        if (r.maxX < playerX - halfX || r.minX > playerX + halfX || r.maxZ < playerZ - halfX || r.minZ > playerZ + halfX) continue;
        ctx.strokeStyle = r.major ? (this.colorblind ? "#ffffff" : "#f0c35a") : "#8795a3";
        ctx.lineWidth = r.major ? 2.2 : 1.1;
        ctx.globalAlpha = r.major ? 0.95 : 0.7;
        ctx.beginPath();
        const p0 = toMap(r.coords[0][0], r.coords[0][1]);
        ctx.moveTo(p0.mx, p0.my);
        for (let i = 1; i < r.coords.length; i++) {
          const p = toMap(r.coords[i][0], r.coords[i][1]);
          ctx.lineTo(p.mx, p.my);
        }
        ctx.stroke();
      }
    }
    ctx.globalAlpha = 1;

    // route
    if (this.route.length > 1) {
      ctx.strokeStyle = "#39d353";
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      const r0 = toMap(this.route[0].x, this.route[0].z);
      ctx.moveTo(r0.mx, r0.my);
      for (let i = 1; i < this.route.length; i++) {
        const rp = toMap(this.route[i].x, this.route[i].z);
        ctx.lineTo(rp.mx, rp.my);
      }
      ctx.stroke();
    }

    // landmarks
    for (const lm of this.landmarks) {
      const p = toMap(lm.x, lm.z);
      if (p.mx < -6 || p.my < -6 || p.mx > size + 6 || p.my > size + 6) continue;
      ctx.fillStyle = this.colorblind ? "#ffe14d" : "#ffd166";
      ctx.beginPath();
      ctx.arc(p.mx, p.my, 3, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "rgba(0,0,0,0.7)";
      ctx.lineWidth = 1;
      ctx.stroke();
    }

    // player arrow (triangle pointing along the heading: north / -z is up)
    const pp = toMap(playerX, playerZ);
    const fx = -Math.sin(playerYaw), fz = -Math.cos(playerYaw);
    const rx = -fz, rz = fx;
    const tip = { x: pp.mx + fx * 9, y: pp.my - fz * 9 };
    const left = { x: pp.mx - fx * 5 + rx * 5, y: pp.my + fz * 5 - rz * 5 };
    const right = { x: pp.mx - fx * 5 - rx * 5, y: pp.my + fz * 5 + rz * 5 };
    ctx.beginPath();
    ctx.moveTo(tip.x, tip.y);
    ctx.lineTo(left.x, left.y);
    ctx.lineTo(right.x, right.y);
    ctx.closePath();
    ctx.fillStyle = this.colorblind ? "#3b82f6" : "#ff4d4d";
    ctx.fill();
    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = 1.4;
    ctx.stroke();

    // hint that the small map opens the full map
    ctx.font = `600 ${this.labelFont}px system-ui, sans-serif`;
    ctx.textAlign = "left";
    ctx.textBaseline = "top";
    ctx.fillStyle = "rgba(8,12,16,0.7)";
    ctx.fillRect(4, 4, 34, 16);
    ctx.fillStyle = "#e6eef6";
    ctx.fillText("MAP", 9, 6);
  }
}

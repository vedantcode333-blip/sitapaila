import * as THREE from "three";

interface Node { id: number; x: number; z: number; }
interface Edge { to: number; w: number; }

export class Navigator {
  nodes: Node[] = [];
  adj: Map<number, Edge[]> = new Map();
  nodeMap: Map<string, number> = new Map();
  private key(x: number, z: number) { return `${Math.round(x * 10)},${Math.round(z * 10)}`; }

  build(roads: { coords: [number, number][] }[]) {
    // create nodes
    for (const r of roads) {
      for (const c of r.coords) {
        const k = this.key(c[0], c[1]);
        if (!this.nodeMap.has(k)) {
          const id = this.nodes.length;
          this.nodes.push({ id, x: c[0], z: c[1] });
          this.nodeMap.set(k, id);
          this.adj.set(id, []);
        }
      }
    }
    // edges along roads
    for (const r of roads) {
      for (let i = 0; i < r.coords.length - 1; i++) {
        const a = this.nodeMap.get(this.key(r.coords[i][0], r.coords[i][1]))!;
        const b = this.nodeMap.get(this.key(r.coords[i + 1][0], r.coords[i + 1][1]))!;
        if (a === b) continue;
        const w = Math.hypot(r.coords[i + 1][0] - r.coords[i][0], r.coords[i + 1][1] - r.coords[i][1]);
        this.adj.get(a)!.push({ to: b, w });
        this.adj.get(b)!.push({ to: a, w });
      }
    }
    // proximity connections
    const cell = 5;
    const grid = new Map<string, number[]>();
    for (const n of this.nodes) {
      const cx = Math.floor(n.x / cell), cz = Math.floor(n.z / cell);
      const k = `${cx},${cz}`;
      if (!grid.has(k)) grid.set(k, []);
      grid.get(k)!.push(n.id);
    }
    for (const n of this.nodes) {
      const cx = Math.floor(n.x / cell), cz = Math.floor(n.z / cell);
      for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) {
        const k = `${cx + dx},${cz + dz}`;
        const ids = grid.get(k);
        if (!ids) continue;
        for (const oid of ids) {
          if (oid <= n.id) continue;
          const o = this.nodes[oid];
          const d = Math.hypot(o.x - n.x, o.z - n.z);
          if (d < 2 && d > 0) {
            this.adj.get(n.id)!.push({ to: oid, w: d });
            this.adj.get(oid)!.push({ to: n.id, w: d });
          }
        }
      }
    }
  }

  nearest(x: number, z: number): number {
    let best = -1, bd = Infinity;
    for (const n of this.nodes) {
      const d = Math.hypot(n.x - x, n.z - z);
      if (d < bd) { bd = d; best = n.id; }
    }
    return best;
  }

  route(fromX: number, fromZ: number, toX: number, toZ: number): { x: number; z: number }[] {
    const start = this.nearest(fromX, fromZ);
    const end = this.nearest(toX, toZ);
    if (start < 0 || end < 0) return [];
    const dist = new Map<number, number>();
    const prev = new Map<number, number>();
    const visited = new Set<number>();
    dist.set(start, 0);
    const pq: number[] = [start];
    while (pq.length) {
      // extract min
      let u = pq[0], ui = 0;
      for (let i = 1; i < pq.length; i++) if ((dist.get(pq[i]) ?? Infinity) < (dist.get(u) ?? Infinity)) { u = pq[i]; ui = i; }
      pq.splice(ui, 1);
      if (visited.has(u)) continue;
      visited.add(u);
      if (u === end) break;
      for (const e of this.adj.get(u) ?? []) {
        if (visited.has(e.to)) continue;
        const nd = (dist.get(u) ?? Infinity) + e.w;
        if (nd < (dist.get(e.to) ?? Infinity)) {
          dist.set(e.to, nd);
          prev.set(e.to, u);
          pq.push(e.to);
        }
      }
    }
    if (!prev.has(end) && start !== end) return [];
    const ids: number[] = [];
    let cur: number | undefined = end;
    while (cur !== undefined) {
      ids.unshift(cur);
      if (cur === start) break;
      cur = prev.get(cur);
    }
    return ids.map((id) => ({ x: this.nodes[id].x, z: this.nodes[id].z }));
  }
}

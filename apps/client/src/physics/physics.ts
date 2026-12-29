import * as THREE from "three";
import RAPIER from "@dimforge/rapier3d-compat";
import { Terrain } from "../terrain/terrain";
import { buildRoadSegGrid, distanceToRoadEdge, type RoadData } from "../roads/roads";

export interface PhysicsWorld {
  rapier: typeof RAPIER;
  world: RAPIER.World;
  carBody: RAPIER.RigidBody;
  motorcycleBody: RAPIER.RigidBody;
  step: (dt: number) => void;
  onCollision: (cb: (h1: number, h2: number) => void) => void;
}

export interface PhysicsSpawn { x: number; z: number; yaw?: number; }

/**
 * Add a fixed box collider to every building that a car can reach.
 * Buildings far from any drivable road are skipped, to keep the world light.
 * The box matches the box that `buildBuildings` draws.
 */
export function addBuildingColliders(
  world: RAPIER.World,
  buildings: { coords: [number, number][]; height?: number }[],
  terrain: Terrain,
  roads: RoadData[],
): number {
  const grid = buildRoadSegGrid(roads);
  let count = 0;
  for (const b of buildings) {
    if (!b.coords || b.coords.length < 3) continue;
    let minx = Infinity, minz = Infinity, maxx = -Infinity, maxz = -Infinity;
    for (const c of b.coords) {
      if (!c) continue;
      if (c[0] < minx) minx = c[0];
      if (c[0] > maxx) maxx = c[0];
      if (c[1] < minz) minz = c[1];
      if (c[1] > maxz) maxz = c[1];
    }
    if (!isFinite(minx) || !isFinite(minz)) continue;
    if (distanceToRoadEdge(grid, minx, minz, maxx, maxz) > 24) continue;
    const h = Math.max(3, b.height || 9);
    const baseY = Math.min(
      terrain.heightAt(minx, minz), terrain.heightAt(maxx, minz),
      terrain.heightAt(minx, maxz), terrain.heightAt(maxx, maxz),
    );
    const body = world.createRigidBody(
      RAPIER.RigidBodyDesc.fixed().setTranslation((minx + maxx) / 2, baseY + h / 2, (minz + maxz) / 2),
    );
    world.createCollider(
      RAPIER.ColliderDesc.cuboid(Math.max(0.5, (maxx - minx) / 2), h / 2, Math.max(0.5, (maxz - minz) / 2))
        .setFriction(0.6),
      body,
    );
    count++;
  }
  return count;
}

export async function createPhysics(terrain: Terrain, spawn?: PhysicsSpawn | null): Promise<PhysicsWorld> {
  await RAPIER.init();
  const world = new RAPIER.World({ x: 0, y: -9.81, z: 0 });

  const meta = terrain.meta;
  try {
    const nrows = meta.gridHeight;
    const ncols = meta.gridWidth;
    const heights = terrain.heights;
    const scaleX = (meta.maxX - meta.minX) / (ncols - 1);
    const scaleZ = (meta.maxZ - meta.minZ) / (nrows - 1);
    const scale = new RAPIER.Vector3(scaleX, 1, scaleZ);
    const shape = new RAPIER.Heightfield(nrows, ncols, heights, scale, RAPIER.HeightFieldFlags.FIX_INTERNAL_EDGES);
    const terrainBody = world.createRigidBody(RAPIER.RigidBodyDesc.fixed());
    const terrainColliderDesc = new RAPIER.ColliderDesc(shape);
    world.createCollider(terrainColliderDesc, terrainBody);
    const cx = (meta.minX + meta.maxX) / 2;
    const cz = (meta.minZ + meta.maxZ) / 2;
    terrainBody.setTranslation({ x: cx, y: 0, z: cz }, true);
    console.log("terrain collider created");
  } catch (e) {
    console.error("heightfield failed", e);
  }

  const sx = spawn ? spawn.x : 0;
  const sz = spawn ? spawn.z : 0;
  const carDesc = RAPIER.RigidBodyDesc.dynamic().setTranslation(sx, terrain.heightAt(sx, sz) + 1, sz).setCcdEnabled(true);
  const carBody = world.createRigidBody(carDesc);
  carBody.lockRotations(true, true);
  const carCollider = RAPIER.ColliderDesc.cuboid(0.94, 0.72, 2.2);
  world.createCollider(carCollider, carBody);

  const motoDesc = RAPIER.RigidBodyDesc.dynamic().setTranslation(sx, terrain.heightAt(sx, sz) + 1, sz).setCcdEnabled(true);
  const motorcycleBody = world.createRigidBody(motoDesc);
  motorcycleBody.lockRotations(true, true);
  const motoCollider = RAPIER.ColliderDesc.cuboid(0.35, 0.6, 0.95);
  world.createCollider(motoCollider, motorcycleBody);

  const eventQueue = new RAPIER.EventQueue(true);
  const collisionCbs: ((h1: number, h2: number) => void)[] = [];
  const step = (dt: number) => {
    // keep the physics clock in step with the frame clock, so speed and distance agree
    world.timestep = Math.max(0.001, Math.min(dt, 0.05));
    world.step(eventQueue);
    eventQueue.drainCollisionEvents((h1, h2, started) => {
      if (started) for (const cb of collisionCbs) cb(h1, h2);
    });
  };

  return { rapier: RAPIER, world, carBody, motorcycleBody, step, onCollision: (cb) => collisionCbs.push(cb) };
}

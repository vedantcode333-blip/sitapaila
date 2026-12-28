import * as THREE from "three";
import RAPIER from "@dimforge/rapier3d-compat";
import { Terrain } from "../terrain/terrain";

export interface PhysicsWorld {
  rapier: typeof RAPIER;
  world: RAPIER.World;
  carBody: RAPIER.RigidBody;
  motorcycleBody: RAPIER.RigidBody;
  step: (dt: number) => void;
  onCollision: (cb: (h1: number, h2: number) => void) => void;
}

export interface PhysicsSpawn { x: number; z: number; yaw?: number; }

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
    world.step(eventQueue);
    eventQueue.drainCollisionEvents((h1, h2, started) => {
      if (started) for (const cb of collisionCbs) cb(h1, h2);
    });
  };

  return { rapier: RAPIER, world, carBody, motorcycleBody, step, onCollision: (cb) => collisionCbs.push(cb) };
}

import * as THREE from "three";
import { Terrain } from "../terrain/terrain";
import { Navigator } from "../navigation/navigation";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";
import { prepareVehicle } from "../vehicles/vehicleUtils";

interface AICar { mesh: THREE.Group; waypoints: { x: number; z: number }[]; wi: number; speed: number; }

/** Player car model faces local -z; traffic groups aim local +z at their target. */
// car.glb is now a detailed Draco model for playable cars; traffic keeps the light models
const TRAFFIC_MODELS = ["/assets/vehicles/car_silver.glb", "/assets/vehicles/car_blue.glb", "/assets/vehicles/car_silver.glb"];
const CAR_SCALE = 2.35;
const CAR_OFFSET = 0.78;

export class TrafficManager {
  cars: AICar[] = [];
  scene: THREE.Scene;
  terrain: Terrain;
  navigator: Navigator | null;
  roads: { coords: [number, number][] }[];

  constructor(scene: THREE.Scene, terrain: Terrain, roads: { coords: [number, number][] }[], navigator: Navigator | null = null) {
    this.scene = scene;
    this.terrain = terrain;
    this.roads = roads;
    this.navigator = navigator;
    const loader = new GLTFLoader();
    loader.setMeshoptDecoder(MeshoptDecoder);
    for (let i = 0; i < 6; i++) {
      const group = new THREE.Group();
      scene.add(group);
      const car: AICar = { mesh: group, waypoints: [], wi: 0, speed: 8 + Math.random() * 6 };
      this.cars.push(car);
      // start on a real road point, not at the map origin
      const r = this.roads[Math.floor(Math.random() * this.roads.length)];
      if (r && r.coords.length) {
        const c = r.coords[Math.floor(Math.random() * r.coords.length)];
        group.position.set(c[0], this.terrain.heightAt(c[0], c[1]) + CAR_OFFSET, c[1]);
      }
      this.assignRoute(car);
      loader.load(TRAFFIC_MODELS[i % TRAFFIC_MODELS.length], (gltf) => {
        const model = gltf.scene;
        model.scale.setScalar(CAR_SCALE);
        model.rotation.y = Math.PI;
        const box = new THREE.Box3().setFromObject(model);
        const center = box.getCenter(new THREE.Vector3());
        model.position.sub(center);
        prepareVehicle(model, "car");
        group.add(model);
      });
    }
  }

  private randomDest(): { x: number; z: number } {
    const r = this.roads[Math.floor(Math.random() * this.roads.length)];
    const c = r.coords[Math.floor(Math.random() * r.coords.length)];
    return { x: c[0], z: c[1] };
  }

  private assignRoute(car: AICar) {
    const dest = this.randomDest();
    const start = { x: car.mesh.position.x || 0, z: car.mesh.position.z || 0 };
    if (this.navigator) {
      const path = this.navigator.route(start.x, start.z, dest.x, dest.z);
      car.waypoints = path.length ? path : [dest];
    } else {
      car.waypoints = [dest];
    }
    car.wi = 0;
  }

  update(dt: number) {
    for (const c of this.cars) {
      if (c.waypoints.length === 0) { this.assignRoute(c); continue; }
      const target = c.waypoints[c.wi];
      if (!target) { this.assignRoute(c); continue; }
      const dx = target.x - c.mesh.position.x;
      const dz = target.z - c.mesh.position.z;
      const dist = Math.hypot(dx, dz);
      if (dist < 3) {
        c.wi++;
        if (c.wi >= c.waypoints.length) this.assignRoute(c);
        continue;
      }
      const step = c.speed * dt;
      c.mesh.position.x += (dx / dist) * step;
      c.mesh.position.z += (dz / dist) * step;
      const y = this.terrain.heightAt(c.mesh.position.x, c.mesh.position.z);
      c.mesh.position.y = y + CAR_OFFSET;
      c.mesh.rotation.y = Math.atan2(dx, dz);
    }
  }
}

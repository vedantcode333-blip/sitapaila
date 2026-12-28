import * as THREE from "three";
import { Terrain } from "../terrain/terrain";
import { Navigator } from "../navigation/navigation";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";
import { prepareVehicle } from "../vehicles/vehicleUtils";

interface AICar { mesh: THREE.Group; waypoints: { x: number; z: number }[]; wi: number; speed: number; }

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
      this.assignRoute(car);
      loader.load("/assets/vehicles/car.glb", (gltf) => {
        const model = gltf.scene;
        model.scale.setScalar(1);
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
      c.mesh.position.y = y + 0.75;
      c.mesh.rotation.y = Math.atan2(dx, dz);
    }
  }
}

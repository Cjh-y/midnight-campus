import * as THREE from "three";
import type { Collider, GroundZone, QualityLevel, TriggerZone } from "../core/types";
import { addSpotLight, makeBox, makePlane } from "./geometry";
import { LAYOUT } from "./layout";
import { Materials, makeSignMaterial } from "./materials";
import { createDoor, createDoorFrame, createExitSign, type DoorParts } from "./props";
import { exitSignTexture, lightConeTexture, radialGlowTexture, signTexture } from "./textures";
import { buildExterior } from "./exterior";
import { buildInterior } from "./interior";
import { batchStaticWorld } from "./Batch";

export interface DoorHandle {
  id: string;
  parts: DoorParts;
  root: THREE.Group;
  pivot: THREE.Group;
  leaf: THREE.Group;
  width: number;
  height: number;
  closedY: number;
  openY: number;
  current: number;
  target: number;
  opened: boolean;
  locked: boolean;
  collider: Collider | null;
  position: THREE.Vector3;
  closedRotation: number;
  openRotation: number;
}

export interface ManagedLightEntry {
  light: THREE.Light;
  basePosition: THREE.Vector3;
}

export interface FlickerLight {
  light: THREE.Light;
  tube?: THREE.Mesh;
  base: number;
  phase: number;
  level: number;
  enabled: boolean;
  group: "corridor1" | "corridor2" | "office" | "stairs" | "lobby" | "guard" | "outdoor";
  flickerAmount: number;
}

export class World {
  readonly scene: THREE.Scene;
  readonly materials = new Materials();
  readonly root = new THREE.Group();
  readonly exterior = new THREE.Group();
  readonly interior = new THREE.Group();
  readonly staticProps = new THREE.Group();
  readonly dynamic = new THREE.Group();
  readonly colliders: Collider[] = [];
  readonly triggers: TriggerZone[] = [];
  readonly hotspots = new Map<string, THREE.Object3D>();
  readonly doors = new Map<string, DoorHandle>();
  readonly flickerLights: FlickerLight[] = [];
  readonly upperZones: GroundZone[] = [];
  readonly windObjects: THREE.Object3D[] = [];
  readonly blockerColliders = new Map<string, Collider[]>();
  readonly glowSprites: THREE.Sprite[] = [];
  readonly lightCones: THREE.Mesh[] = [];
  readonly streetLights: THREE.Light[] = [];
  readonly ambientLights: THREE.Light[] = [];
  readonly exitLights: THREE.Mesh[] = [];
  readonly clockHands: THREE.Object3D[] = [];
  readonly rainyPuddles: THREE.Mesh[] = [];
  readonly doorFrames: THREE.Group[] = [];
  readonly managedLights: ManagedLightEntry[] = [];
  quality: QualityLevel = "high";
  powerMode: "normal" | "anomaly" | "blackout" = "normal";
  private roofSlab?: THREE.Mesh;

  // named references used by story and effects
  readonly refs: Record<string, THREE.Object3D> = {};

  constructor() {
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x050809);
    this.scene.fog = new THREE.FogExp2(0x0a1011, 0.015);
    this.root.add(this.exterior, this.interior, this.staticProps, this.dynamic);
    this.scene.add(this.root);

    this.buildAtmosphere();
    buildExterior(this);
    buildInterior(this);
    this.buildBoundaryColliders();
    const batchInfo = batchStaticWorld(this);
    this.refs.batchInfo = new THREE.Group();
    (this.refs.batchInfo.userData as any).batchInfo = batchInfo;
    this.collectManagedLights();
  }

  private collectManagedLights() {
    this.scene.updateMatrixWorld(true);
    this.scene.traverse((object) => {
      const light = object as THREE.Light;
      if (!light.isLight) return;
      if ((light as THREE.DirectionalLight).isDirectionalLight) return;
      if ((light as THREE.HemisphereLight).isHemisphereLight) return;
      if ((light as THREE.AmbientLight).isAmbientLight) return;
      const pos = new THREE.Vector3();
      light.getWorldPosition(pos);
      this.managedLights.push({ light, basePosition: pos });
    });
  }

  /**
   * Keep only the nearest meaningful lights active. Three.js uploads every
   * visible light into its forward shader, so culling far/other-floor lights is
   * the single largest win after static batching.
   */
  updateManagedLights(observer: THREE.Vector3) {
    const inside =
      observer.x > LAYOUT.building.xMin &&
      observer.x < LAYOUT.building.xMax &&
      observer.z > LAYOUT.building.zMin &&
      observer.z < LAYOUT.building.zMax;
    const floorLevel = observer.y > 3.1 ? 2 : 1;
    // A fixed number of active lights keeps Three.js from re-compiling every
    // material whenever the player crosses a zone or toggles the torch.
    const maxActive = 5;
    const eligibleLights: Array<{ entry: ManagedLightEntry; distance: number }> = [];
    const fallbackLights: Array<{ entry: ManagedLightEntry; distance: number }> = [];
    for (const entry of this.managedLights) {
      const p = entry.basePosition;
      const outdoor = p.z > 8.6 || p.x < -23.4 || p.x > 18.4;
      let eligible = true;
      if (inside && outdoor) eligible = false;
      if (!inside && !outdoor) eligible = false;
      if (inside && !outdoor) {
        if (floorLevel === 2 && p.y < 3.4) eligible = false;
        if (floorLevel === 1 && p.y > 4.4) eligible = false;
      }
      const dx = p.x - observer.x;
      const dy = p.y - observer.y;
      const dz = p.z - observer.z;
      const distance = Math.sqrt(dx * dx + dy * dy + dz * dz);
      if (distance > 26) eligible = false;
      const scored = { entry, distance };
      if (eligible) eligibleLights.push(scored);
      else fallbackLights.push(scored);
    }
    eligibleLights.sort((a, b) => a.distance - b.distance);
    fallbackLights.sort((a, b) => a.distance - b.distance);
    const chosen = eligibleLights.slice(0, maxActive);
    for (const fallback of fallbackLights) {
      if (chosen.length >= maxActive) break;
      if (!chosen.includes(fallback)) chosen.push(fallback);
    }
    const chosenSet = new Set(chosen.map((c) => c.entry));
    for (const entry of this.managedLights) {
      entry.light.visible = chosenSet.has(entry);
    }
  }

  add<T extends THREE.Object3D>(object: T, group?: THREE.Object3D): T {
    (group ?? this.staticProps).add(object);
    return object;
  }

  addCollider(minX: number, maxX: number, minY: number, maxY: number, minZ: number, maxZ: number, tag?: string) {
    const collider: Collider = { minX, maxX, minY, maxY, minZ, maxZ, tag };
    this.colliders.push(collider);
    return collider;
  }

  addColliderForBox(x: number, y: number, z: number, w: number, h: number, d: number, tag?: string) {
    return this.addCollider(x - w / 2, x + w / 2, y - h / 2, y + h / 2, z - d / 2, z + d / 2, tag);
  }

  removeCollider(collider: Collider | null) {
    if (!collider) return;
    const i = this.colliders.indexOf(collider);
    if (i >= 0) this.colliders.splice(i, 1);
  }

  addUpperZone(minX: number, maxX: number, minZ: number, maxZ: number, y: number = LAYOUT.building.floorHeight) {
    this.upperZones.push({ minX, maxX, minZ, maxZ, y });
  }

  addHotspot(id: string, object: THREE.Object3D) {
    this.hotspots.set(id, object);
    return object;
  }

  addTrigger(
    id: string,
    minX: number,
    maxX: number,
    minZ: number,
    maxZ: number,
    onEnter: () => void,
    opts: { once?: boolean; minY?: number; maxY?: number } = {}
  ) {
    const trigger: TriggerZone = {
      id,
      minX,
      maxX,
      minZ,
      maxZ,
      minY: opts.minY ?? -2,
      maxY: opts.maxY ?? 20,
      once: opts.once ?? true,
      fired: false,
      onEnter,
    };
    this.triggers.push(trigger);
    return trigger;
  }

  addFlickerLight(
    light: THREE.Light,
    base: number,
    group: FlickerLight["group"],
    opts: { tube?: THREE.Mesh; phase?: number; level?: number; flicker?: number; enabled?: boolean } = {}
  ) {
    const fl: FlickerLight = {
      light,
      tube: opts.tube,
      base,
      phase: opts.phase ?? Math.random() * 100,
      level: opts.level ?? 1,
      enabled: opts.enabled ?? true,
      group,
      flickerAmount: opts.flicker ?? 0.045,
    };
    this.flickerLights.push(fl);
    return fl;
  }

  addUpperFloor(
    x: number,
    z: number,
    width: number,
    depth: number,
    material: THREE.Material,
    y = LAYOUT.building.floorHeight + 0.1
  ) {
    const slab = makeBox(width, 0.22, depth, material, x, y - 0.11, z, 2.4);
    slab.receiveShadow = true;
    this.add(slab);
    return slab;
  }

  addCeilingSlab(x: number, z: number, width: number, depth: number, height: number, material: THREE.Material) {
    const slab = makeBox(width, 0.16, depth, material, x, height, z, 2.0);
    slab.castShadow = false;
    slab.receiveShadow = true;
    this.add(slab);
    return slab;
  }

  addAirDuct(x1: number, z1: number, x2: number, z2: number, y: number, radius = 0.19) {
    const points = [new THREE.Vector3(x1, y, z1), new THREE.Vector3((x1 + x2) / 2, y, (z1 + z2) / 2), new THREE.Vector3(x2, y, z2)];
    const curve = new THREE.CatmullRomCurve3(points);
    const mesh = new THREE.Mesh(new THREE.TubeGeometry(curve, 32, radius, 10, false), this.materials.metalDark);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    this.add(mesh);
    return mesh;
  }

  addSign(texture: THREE.Texture, width: number, height: number, x: number, y: number, z: number, rotY = 0, emissive = 0x000000, intensity = 0) {
    const mat = makeSignMaterial(texture, emissive, intensity);
    const sign = makePlane(width, height, mat, x, y, z);
    sign.rotation.y = rotY;
    sign.castShadow = false;
    this.add(sign);
    return sign;
  }

  addExitSign(x: number, y: number, z: number, rotY = 0) {
    const tex = exitSignTexture();
    const sign = createExitSign(this.materials, tex);
    sign.position.set(x, y, z);
    sign.rotation.y = rotY;
    this.add(sign);
    this.exitLights.push(sign.children[1] as THREE.Mesh);
    return sign;
  }

  addLightCone(x: number, y: number, z: number, color: number, radius: number, height: number, intensity = 0.5) {
    const geo = new THREE.ConeGeometry(radius, height, 24, 1, true);
    const tex = lightConeTexture();
    const mat = new THREE.MeshBasicMaterial({
      map: tex,
      color,
      transparent: true,
      opacity: intensity,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
    });
    const cone = new THREE.Mesh(geo, mat);
    cone.position.set(x, y - height / 2, z);
    cone.rotation.x = Math.PI;
    cone.renderOrder = 3;
    cone.castShadow = false;
    this.add(cone);
    this.lightCones.push(cone);
    return cone;
  }

  addDoor(opts: {
    id: string;
    x: number;
    z: number;
    rotationY?: number;
    width?: number;
    height?: number;
    glass?: boolean;
    metal?: boolean;
    label?: string;
    labelSub?: string;
    locked?: boolean;
    open?: boolean;
    openAngle?: number;
    frame?: boolean;
    y?: number;
  }) {
    const width = opts.width ?? 1.04;
    const height = opts.height ?? 2.15;
    const y = opts.y ?? 0;
    const rotationY = opts.rotationY ?? 0;
    const parts = createDoor(this.materials, {
      width,
      height,
      glass: opts.glass,
      metal: opts.metal,
      label: opts.label,
      labelSub: opts.labelSub,
    });
    const doorRoot = new THREE.Group();
    doorRoot.position.set(opts.x, y, opts.z);
    doorRoot.rotation.y = rotationY;
    doorRoot.add(parts.root);
    this.add(doorRoot);

    if (opts.frame !== false) {
      const frame = createDoorFrame(this.materials, width, height);
      const dirX = Math.cos(rotationY);
      const dirZ = -Math.sin(rotationY);
      frame.position.set(opts.x + (dirX * width) / 2, y, opts.z + (dirZ * width) / 2);
      frame.rotation.y = rotationY;
      this.add(frame);
      this.doorFrames.push(frame);
    }

    const openAngle = (opts.openAngle ?? Math.PI * 0.52) * (opts.rotationY && Math.sin(rotationY) >= 0 ? -1 : 1);
    const openY = opts.open ? openAngle : 0;

    // A closed door collider (only while shut). Axis-aligned doors are used.
    let collider: Collider | null = null;
    if (!opts.open) {
      const dirX = Math.cos(rotationY);
      const dirZ = -Math.sin(rotationY);
      const cx = opts.x + (dirX * width) / 2;
      const cz = opts.z + (dirZ * width) / 2;
      const hx = Math.abs(dirX) * (width / 2) + Math.abs(dirZ) * 0.1;
      const hz = Math.abs(dirZ) * (width / 2) + Math.abs(dirX) * 0.1;
      collider = this.addCollider(cx - hx, cx + hx, y + 0.02, y + height, cz - hz, cz + hz, `door:${opts.id}`);
    }

    const handle: DoorHandle = {
      id: opts.id,
      parts,
      root: doorRoot,
      pivot: parts.pivot,
      leaf: parts.leaf,
      width,
      height,
      closedY: 0,
      openY,
      current: openY,
      target: openY,
      opened: !!opts.open,
      locked: !!opts.locked,
      collider,
      position: new THREE.Vector3(opts.x, y, opts.z),
      closedRotation: 0,
      openRotation: openAngle,
    };
    parts.pivot.rotation.y = openY;
    this.doors.set(opts.id, handle);
    this.addHotspot(`door:${opts.id}`, parts.leaf);
    return handle;
  }

  openDoor(id: string, animate = true) {
    const door = this.doors.get(id);
    if (!door) return;
    door.locked = false;
    door.opened = true;
    door.target = door.openY;
    if (!animate) door.current = door.target;
    this.removeCollider(door.collider);
    door.collider = null;
  }

  closeDoor(id: string, animate = true) {
    const door = this.doors.get(id);
    if (!door) return;
    door.opened = false;
    door.target = door.closedY;
    if (!animate) {
      door.current = door.closedY;
      door.pivot.rotation.y = door.closedY;
    }
    if (!door.collider) {
      const rootRot = door.root.rotation.y;
      const dirX = Math.cos(rootRot);
      const dirZ = -Math.sin(rootRot);
      const cx = door.position.x + (dirX * door.width) / 2;
      const cz = door.position.z + (dirZ * door.width) / 2;
      const hx = Math.abs(dirX) * (door.width / 2) + Math.abs(dirZ) * 0.1;
      const hz = Math.abs(dirZ) * (door.width / 2) + Math.abs(dirX) * 0.1;
      door.collider = this.addCollider(
        cx - hx,
        cx + hx,
        door.position.y + 0.02,
        door.position.y + door.height,
        cz - hz,
        cz + hz,
        `door:${id}`
      );
    }
  }

  isDoorOpen(id: string) {
    return this.doors.get(id)?.opened ?? false;
  }

  addDoubleEntrance() {
    const z = LAYOUT.building.frontZ;
    const left = this.addDoor({
      id: "main-left",
      x: -1.18,
      z,
      width: 1.12,
      height: 2.42,
      glass: true,
      metal: true,
      locked: true,
      frame: false,
      openAngle: Math.PI * 0.5,
    });
    const right = this.addDoor({
      id: "main-right",
      x: 1.18,
      z,
      rotationY: Math.PI,
      width: 1.12,
      height: 2.42,
      glass: true,
      metal: true,
      locked: true,
      frame: false,
      openAngle: Math.PI * 0.5,
    });
    return { left, right };
  }

  addBlocker(id: string, minX: number, maxX: number, minY: number, maxY: number, minZ: number, maxZ: number) {
    const c = this.addCollider(minX, maxX, minY, maxY, minZ, maxZ, `blocker:${id}`);
    const list = this.blockerColliders.get(id) ?? [];
    list.push(c);
    this.blockerColliders.set(id, list);
  }

  clearBlocker(id: string) {
    const list = this.blockerColliders.get(id) ?? [];
    for (const c of list) this.removeCollider(c);
    this.blockerColliders.delete(id);
  }

  private buildAtmosphere() {
    const hemi = new THREE.HemisphereLight(0x637f8c, 0x151b19, 0.9);
    this.scene.add(hemi);
    this.ambientLights.push(hemi);

    const ambient = new THREE.AmbientLight(0x2a3b3d, 0.24);
    this.scene.add(ambient);
    this.ambientLights.push(ambient);

    const moon = new THREE.DirectionalLight(0x8ea6b3, 1.0);
    moon.position.set(-30, 38, 28);
    moon.castShadow = true;
    moon.shadow.mapSize.set(1024, 1024);
    moon.shadow.camera.left = -40;
    moon.shadow.camera.right = 40;
    moon.shadow.camera.top = 40;
    moon.shadow.camera.bottom = -40;
    moon.shadow.camera.far = 100;
    moon.shadow.bias = -0.0002;
    moon.shadow.normalBias = 0.03;
    this.scene.add(moon);
    this.refs.moon = moon;

    // Night sky dome
    const skyGeo = new THREE.SphereGeometry(90, 32, 16);
    const skyCanvas = document.createElement("canvas");
    skyCanvas.width = 1024;
    skyCanvas.height = 512;
    const ctx = skyCanvas.getContext("2d")!;
    const grad = ctx.createLinearGradient(0, 0, 0, 512);
    grad.addColorStop(0, "#010304");
    grad.addColorStop(0.42, "#071012");
    grad.addColorStop(0.68, "#101b1d");
    grad.addColorStop(0.82, "#1b2423");
    grad.addColorStop(1, "#070c0c");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 1024, 512);
    // clouds
    let s = 4;
    const rand = () => {
      s = Math.sin(s * 12.9898) * 43758.5453;
      return s - Math.floor(s);
    };
    for (let i = 0; i < 70; i++) {
      const x = rand() * 1024;
      const y = 50 + rand() * 210;
      const rr = 30 + rand() * 120;
      const g2 = ctx.createRadialGradient(x, y, 0, x, y, rr);
      g2.addColorStop(0, `rgba(47,61,63,${0.05 + rand() * 0.08})`);
      g2.addColorStop(1, "rgba(20,30,31,0)");
      ctx.fillStyle = g2;
      ctx.fillRect(x - rr, y - rr, rr * 2, rr * 2);
    }
    // faint stars
    for (let i = 0; i < 150; i++) {
      ctx.globalAlpha = 0.1 + rand() * 0.4;
      ctx.fillStyle = "#b9c7c7";
      ctx.fillRect(rand() * 1024, rand() * 190, 0.7, 0.7);
    }
    ctx.globalAlpha = 1;
    const skyTex = new THREE.CanvasTexture(skyCanvas);
    skyTex.colorSpace = THREE.SRGBColorSpace;
    const skyMat = new THREE.MeshBasicMaterial({ map: skyTex, side: THREE.BackSide, fog: false, depthWrite: false });
    const sky = new THREE.Mesh(skyGeo, skyMat);
    this.scene.add(sky);
    this.refs.sky = sky;

    // moon disc behind cloud
    const moonGlowTex = radialGlowTexture("rgba(180,200,203,0.8)", "rgba(140,165,170,0)");
    const moonSpr = new THREE.Sprite(new THREE.SpriteMaterial({ map: moonGlowTex, transparent: true, opacity: 0.13, depthWrite: false, fog: false }));
    moonSpr.position.set(-38, 36, -58);
    moonSpr.scale.set(25, 25, 1);
    this.scene.add(moonSpr);
    this.refs.moonGlow = moonSpr;

    // ground fog sheets, placed later by exterior
  }

  private buildBoundaryColliders() {
    // world limits
    this.addCollider(-30, 30, -2, 8, 51.3, 52.5, "boundary");
    this.addCollider(-30.2, -29.5, -2, 8, 5, 52, "boundary");
    this.addCollider(29.5, 30.2, -2, 8, 5, 52, "boundary");
  }

  groundHeightAt(x: number, z: number, feetY: number): number {
    const candidates: number[] = [0];
    const stair = this.stairHeightAt(x, z);
    if (stair !== null) candidates.push(stair);
    for (const zone of this.upperZones) {
      if (x >= zone.minX && x <= zone.maxX && z >= zone.minZ && z <= zone.maxZ) {
        candidates.push(zone.y);
      }
    }
    let best = 0;
    for (const y of candidates) {
      if (y <= feetY + 0.56 && y > best) best = y;
    }
    return best;
  }

  stairHeightAt(x: number, z: number): number | null {
    const s = LAYOUT.stairwell;
    if (x < s.xMin - 0.1 || x > s.xMax + 0.05) return null;
    if (z < s.zMin || z > s.zMax) return null;

    if (x <= s.landingXMax && x >= s.landingXMin) {
      return s.rise;
    }

    const steps = 12;
    if (z >= s.flightAZMin && z <= s.flightAZMax && x <= s.flightAxStart && x >= s.flightAxEnd) {
      const t = (-x + s.flightAxStart) / (s.flightAxStart - s.flightAxEnd);
      const step = Math.min(steps, Math.max(1, Math.ceil(t * steps)));
      return (s.rise * step) / steps;
    }
    if (z >= s.flightBZMin && z <= s.flightBZMax && x <= s.flightBxEnd && x >= s.flightBxStart) {
      const t = (x - s.flightBxStart) / (s.flightBxEnd - s.flightBxStart);
      const step = Math.min(steps, Math.max(1, Math.ceil(t * steps)));
      return s.rise + (s.rise * step) / steps;
    }
    return 0;
  }

  surfaceAt(x: number, z: number, feetY: number): "wet" | "tile" | "concrete" | "wood" | "carpet" {
    const insideBuilding = x > LAYOUT.building.xMin && x < LAYOUT.building.xMax && z > LAYOUT.building.zMin && z < LAYOUT.building.zMax;
    if (feetY > 3.2 && insideBuilding) return "tile";
    if (insideBuilding) {
      if (x < -16 && z > -2.8 && z < 2.8) return "concrete";
      return "tile";
    }
    if (z > 8.2 && Math.abs(x) < 9.2) return "wet";
    return "wet";
  }

  update(time: number, dt: number, playerPos: THREE.Vector3) {
    // doors
    for (const door of this.doors.values()) {
      if (Math.abs(door.current - door.target) > 0.001) {
        door.current += (door.target - door.current) * Math.min(1, dt * 4.5);
        door.pivot.rotation.y = door.current;
      }
    }

    // flickering light sources
    for (const f of this.flickerLights) {
      if (!f.enabled) {
        f.light.intensity = 0;
        if (f.tube) (f.tube.material as THREE.MeshStandardMaterial).emissiveIntensity = 0.02;
        continue;
      }
      const t = time * 6.7 + f.phase;
      let factor = 1 + Math.sin(t) * f.flickerAmount + Math.sin(t * 3.1 + f.phase) * f.flickerAmount * 0.4;
      // occasional unstable ballast
      const drop = Math.sin(time * 0.7 + f.phase * 2.7);
      if (drop > 0.993) factor *= 0.12 + Math.abs(Math.sin(time * 43)) * 0.3;
      if (this.powerMode === "anomaly") factor *= 0.26 + 0.15 * Math.abs(Math.sin(time * 2.7 + f.phase));
      const target = f.base * f.level * factor;
      f.light.intensity += (target - f.light.intensity) * Math.min(1, dt * 16);
      if (f.tube) {
        const mat = f.tube.material as THREE.MeshStandardMaterial;
        if (mat.emissive) {
          mat.emissiveIntensity = Math.max(0.015, 1.45 * f.level * factor * 0.58);
        }
      }
    }

    // signs pulse very faintly
    const pulse = 0.82 + Math.sin(time * 1.3) * 0.05;
    for (const m of this.exitLights) {
      const mat = m.material as THREE.MeshStandardMaterial;
      if (mat.emissiveIntensity !== undefined) mat.emissiveIntensity = pulse;
    }

    // vegetation movement
    for (let i = 0; i < this.windObjects.length; i++) {
      const o = this.windObjects[i];
      const speed = 0.55 + (i % 3) * 0.11;
      o.rotation.z = Math.sin(time * speed + i * 1.7) * 0.009;
      o.rotation.x = Math.sin(time * speed * 0.7 + i) * 0.005;
    }

    // rain ripples on puddles subtly animate via material opacity
    const ripple = 0.66 + Math.sin(time * 1.1) * 0.04;
    this.materials.puddle.opacity = ripple;
    this.updateManagedLights(playerPos);
  }


  /**
   * The scene is intentionally lit by many practical lights, which is costly
   * with full physical materials at 60 fps in a browser. This preserves all
   * maps, bump detail and emissive signage but moves large matte surfaces to a
   * cheaper lighting model, while keeping specular response where it reads.
   */
  optimizeMaterials() {
    const keepPhysical = new Set<THREE.Material>([
      this.materials.floorTile,
      this.materials.floorGloss,
      this.materials.metal,
      this.materials.metalDark,
      this.materials.chrome,
      this.materials.glass,
      this.materials.glassOpaque,
      this.materials.puddle,
      this.materials.woodDesk,
    ]);
    const cache = new Map<string, THREE.Material>();
    const convert = (mat: THREE.Material): THREE.Material => {
      if ((mat as any).isMeshBasicMaterial) return mat;
      if ((mat as any).isMeshLambertMaterial || (mat as any).isMeshPhongMaterial) return mat;
      const cached = cache.get(mat.uuid);
      if (cached) return cached;
      const std = mat as THREE.MeshStandardMaterial;
      const usePhong =
        keepPhysical.has(mat) ||
        (std.transparent === true) ||
        ((std.metalness ?? 0) > 0.35) ||
        (std as THREE.MeshPhysicalMaterial).clearcoat !== undefined;
      const common = {
        color: std.color ? std.color.clone() : new THREE.Color(0xffffff),
        map: std.map ?? null,
        transparent: std.transparent,
        opacity: std.opacity,
        depthWrite: std.depthWrite,
        depthTest: std.depthTest,
        side: std.side,
        alphaTest: std.alphaTest,
        alphaMap: std.alphaMap ?? null,
        vertexColors: std.vertexColors,
        fog: std.fog,
        emissive: std.emissive ? std.emissive.clone() : new THREE.Color(0x000000),
        emissiveMap: std.emissiveMap ?? null,
        emissiveIntensity: std.emissiveIntensity ?? 1,
        bumpMap: std.bumpMap ?? null,
        bumpScale: std.bumpScale ?? 1,
        normalMap: std.normalMap ?? null,
        normalScale: std.normalScale ? std.normalScale.clone() : undefined,
        blending: std.blending,
        polygonOffset: std.polygonOffset,
        polygonOffsetFactor: std.polygonOffsetFactor,
        polygonOffsetUnits: std.polygonOffsetUnits,
      };
      let replacement: THREE.Material;
      if (usePhong) {
        const shininess = Math.max(8, Math.min(110, (1 - (std.roughness ?? 0.6)) * 130));
        const specular = new THREE.Color().setScalar(
          Math.min(0.95, 0.08 + (std.metalness ?? 0.05) * 0.82 + (1 - (std.roughness ?? 0.6)) * 0.16)
        );
        replacement = new THREE.MeshPhongMaterial({
          ...common,
          shininess,
          specular,
          envMap: std.envMap ?? this.scene.environment ?? null,
          reflectivity: Math.min(1, 0.15 + (std.metalness ?? 0.1) * 0.7),
        } as THREE.MeshPhongMaterialParameters);
      } else {
        replacement = new THREE.MeshLambertMaterial(common as THREE.MeshLambertMaterialParameters);
      }
      replacement.name = mat.name;
      cache.set(mat.uuid, replacement);
      return replacement;
    };

    this.scene.traverse((object) => {
      const mesh = object as THREE.Mesh;
      if (!mesh.isMesh || !mesh.material) return;
      if (Array.isArray(mesh.material)) {
        mesh.material = mesh.material.map((m) => convert(m));
      } else {
        mesh.material = convert(mesh.material as THREE.Material);
      }
    });

    // Update shared references so newly created story props also use the
    // lighter materials, and so per-frame effects keep animating the visible
    // material.
    for (const key of Object.keys(this.materials)) {
      const value = (this.materials as any)[key];
      if (value && value.isMaterial) {
        const replacement = cache.get(value.uuid);
        if (replacement) (this.materials as any)[key] = replacement;
      }
    }
  }

  setPowerMode(mode: "normal" | "anomaly" | "blackout") {
    this.powerMode = mode;
    for (const f of this.flickerLights) {
      if (mode === "anomaly") {
        f.light.color.setHex(f.group === "corridor1" || f.group === "corridor2" ? 0xb54832 : 0xcf8354);
      } else if (mode === "blackout") {
        f.enabled = false;
      } else {
        f.enabled = true;
        f.light.color.setHex(f.group === "office" ? 0xf0e3c8 : 0xd5e3dc);
      }
    }
    if (mode === "anomaly") {
      (this.scene.fog as THREE.FogExp2).color.setHex(0x110e0d);
      (this.scene.fog as THREE.FogExp2).density = 0.033;
    } else {
      (this.scene.fog as THREE.FogExp2).color.setHex(0x080d0e);
      (this.scene.fog as THREE.FogExp2).density = 0.018;
    }
    for (const s of this.exitLights) {
      const mat = s.material as THREE.MeshStandardMaterial;
      if (mat.emissive) mat.emissive.setHex(mode === "anomaly" ? 0x8a1f13 : 0x2c8a4f);
    }
  }

  setQuality(quality: QualityLevel) {
    this.quality = quality;
    const low = quality === "low";
    const medium = quality === "medium";
    for (const f of this.flickerLights) {
      f.light.castShadow = false;
    }
    // Ambient fill is raised slightly on low so dark areas remain readable.
    const hemi = this.ambientLights[0] as THREE.HemisphereLight;
    hemi.intensity = low ? 1.05 : 0.9;
    for (const c of this.lightCones) {
      c.visible = !low;
    }
    const moon = this.refs.moon as THREE.DirectionalLight | undefined;
    if (moon) {
      moon.castShadow = false;
      moon.shadow.mapSize.set(512, 512);
    }
  }

  buildMainDoorInteractionHotspot() {
    return this.hotspots.get("door:main-left");
  }

  reset() {
    // used by a full game restart which rebuilds the world
  }
}

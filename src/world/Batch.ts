import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import type { World } from "./World";

interface BatchEntry {
  material: THREE.Material;
  castShadow: boolean;
  receiveShadow: boolean;
  renderOrder: number;
  meshes: THREE.Mesh[];
}

/**
 * Merges static decorative geometry by material. Interactive objects, animated
 * doors, flickering light tubes and story-controlled props are explicitly
 * excluded and remain editable references.
 */

function mergeGroupLocal(root: THREE.Object3D, includeTransparent = true) {
  root.updateWorldMatrix(true, true);
  const inv = new THREE.Matrix4().copy(root.matrixWorld).invert();
  const groups = new Map<string, { material: THREE.Material; cast: boolean; receive: boolean; order: number; meshes: THREE.Mesh[] }>();
  root.traverse((object) => {
    const mesh = object as THREE.Mesh;
    if (!mesh.isMesh || (mesh as any).isInstancedMesh) return;
    if (Array.isArray(mesh.material)) return;
    if (!mesh.geometry || !mesh.geometry.attributes.position) return;
    if (!mesh.visible) return;
    const material = mesh.material as THREE.Material;
    if (!includeTransparent && material.transparent) return;
    // Do not touch meshes that belong to a nested animated object.
    if (mesh.userData.noLocalBatch) return;
    const key = `${material.uuid}|${mesh.castShadow ? 1 : 0}|${mesh.receiveShadow ? 1 : 0}|${mesh.renderOrder}`;
    let entry = groups.get(key);
    if (!entry) {
      entry = { material, cast: mesh.castShadow, receive: mesh.receiveShadow, order: mesh.renderOrder, meshes: [] };
      groups.set(key, entry);
    }
    entry.meshes.push(mesh);
  });
  let mergedCount = 0;
  for (const entry of groups.values()) {
    if (entry.meshes.length < 2) continue;
    const geos: THREE.BufferGeometry[] = [];
    for (const mesh of entry.meshes) {
      let geo = mesh.geometry.clone();
      const keep = new Set(["position", "normal", "uv"]);
      for (const name of Object.keys(geo.attributes)) {
        if (!keep.has(name)) geo.deleteAttribute(name);
      }
      if (!geo.attributes.normal) geo.computeVertexNormals();
      if (!geo.attributes.uv) {
        const count = geo.attributes.position.count;
        geo.setAttribute("uv", new THREE.BufferAttribute(new Float32Array(count * 2), 2));
      }
      geo = geo.index ? geo.toNonIndexed() : geo;
      const local = new THREE.Matrix4().multiplyMatrices(inv, mesh.matrixWorld);
      geo.applyMatrix4(local);
      geos.push(geo);
    }
    let merged: THREE.BufferGeometry | null = null;
    try {
      merged = mergeGeometries(geos, false);
    } catch {
      merged = null;
    }
    for (const g of geos) g.dispose();
    if (!merged) continue;
    merged.computeBoundingSphere();
    const batch = new THREE.Mesh(merged, entry.material);
    batch.castShadow = entry.cast;
    batch.receiveShadow = entry.receive;
    batch.renderOrder = entry.order;
    batch.name = "local-batch";
    batch.userData.isMerged = true;
    root.add(batch);
    for (const mesh of entry.meshes) {
      mesh.parent?.remove(mesh);
    }
    mergedCount += entry.meshes.length;
  }
  return mergedCount;
}

export function batchStaticWorld(world: World) {
  const { scene } = world;
  scene.updateMatrixWorld(true);

  const noBatch = new Set<THREE.Object3D>();

  // Merge each interactive prop and door leaf in its own local space so the
  // group can still be animated, hidden or ray-cast as a unit.
  const localMerged = new Set<THREE.Object3D>();
  let localMergedMeshes = 0;
  for (const door of world.doors.values()) {
    if (localMerged.has(door.leaf)) continue;
    localMerged.add(door.leaf);
    localMergedMeshes += mergeGroupLocal(door.leaf, true);
  }
  for (const hotspot of world.hotspots.values()) {
    if (localMerged.has(hotspot)) continue;
    localMerged.add(hotspot);
    localMergedMeshes += mergeGroupLocal(hotspot, true);
  }
  scene.updateMatrixWorld(true);

  const markTree = (root: THREE.Object3D) => {
    root.traverse((o) => noBatch.add(o));
  };

  // interactive clues and their whole local hierarchy
  for (const hotspot of world.hotspots.values()) markTree(hotspot);
  // animated doors
  for (const door of world.doors.values()) markTree(door.root);
  // light tubes whose emissive intensity changes every frame
  for (const f of world.flickerLights) {
    if (f.tube) markTree(f.tube);
  }
  // story-controlled objects
  for (const key of [
    "chalkboard103",
    "classroomClock",
    "officeClock",
    "clock1",
    "clock2",
    "anomalyCorridor",
    "anomalyShutter",
    "mainDoorLeft",
    "mainDoorRight",
    "anomalyLight",
    "anomalyLight2",
  ]) {
    const obj = world.refs[key];
    if (obj) markTree(obj);
  }
  // decorative lights have no meshes, but their fixtures must not be merged
  // if they are inside story-animated groups.
  if (world.refs.anomalyCorridor) markTree(world.refs.anomalyCorridor);

  const groups = new Map<string, BatchEntry>();

  world.root.traverse((object) => {
    const mesh = object as THREE.Mesh;
    if (!mesh.isMesh || (mesh as any).isInstancedMesh) return;
    if (mesh.userData.noBatch) return;
    if (noBatch.has(mesh)) return;
    if (Array.isArray(mesh.material)) return;
    if (!mesh.geometry || !mesh.geometry.attributes.position) return;
    if ((mesh as any).isSkinnedMesh) return;
    if (!mesh.visible) return;
    const material = mesh.material as THREE.Material;
    // Additive glows render last; leave them alone for correct sorting.
    if (mesh.renderOrder > 0) return;
    if (mesh.geometry.attributes.position.count > 40000) return;

    // Skip objects that still have an animated ancestor.
    let ancestor: THREE.Object3D | null = mesh.parent;
    while (ancestor) {
      if (noBatch.has(ancestor)) return;
      if (ancestor === world.dynamic) return;
      ancestor = ancestor.parent;
    }

    const key = `${material.uuid}|${mesh.castShadow ? 1 : 0}|${mesh.receiveShadow ? 1 : 0}|${mesh.renderOrder}`;
    let entry = groups.get(key);
    if (!entry) {
      entry = {
        material,
        castShadow: mesh.castShadow,
        receiveShadow: mesh.receiveShadow,
        renderOrder: mesh.renderOrder,
        meshes: [],
      };
      groups.set(key, entry);
    }
    entry.meshes.push(mesh);
  });

  let mergedBatches = 0;
  let mergedMeshes = 0;
  const batchRoot = new THREE.Group();
  batchRoot.name = "static-batches";

  for (const entry of groups.values()) {
    if (entry.meshes.length < 2) continue;
    const geometries: THREE.BufferGeometry[] = [];
    for (const mesh of entry.meshes) {
      mesh.updateWorldMatrix(true, false);
      let geo = mesh.geometry.clone();
      // Keep a minimal, merge-compatible attribute set.
      const keep = new Set(["position", "normal", "uv"]);
      for (const name of Object.keys(geo.attributes)) {
        if (!keep.has(name)) geo.deleteAttribute(name);
      }
      if (!geo.attributes.normal) geo.computeVertexNormals();
      if (!geo.attributes.uv) {
        const count = geo.attributes.position.count;
        geo.setAttribute("uv", new THREE.BufferAttribute(new Float32Array(count * 2), 2));
      }
      geo = geo.index ? geo.toNonIndexed() : geo;
      geo.applyMatrix4(mesh.matrixWorld);
      geometries.push(geo);
    }
    if (!geometries.length) continue;
    let merged: THREE.BufferGeometry | null = null;
    try {
      merged = mergeGeometries(geometries, false);
    } catch (error) {
      console.warn("Batch merge failed", error);
      merged = null;
    }
    for (const g of geometries) g.dispose();
    if (!merged) continue;
    merged.computeBoundingSphere();
    const batchMesh = new THREE.Mesh(merged, entry.material);
    batchMesh.castShadow = entry.castShadow;
    batchMesh.receiveShadow = entry.receiveShadow;
    batchMesh.renderOrder = entry.renderOrder;
    batchMesh.matrixAutoUpdate = false;
    batchMesh.name = "batch";
    batchRoot.add(batchMesh);
    mergedBatches++;
    mergedMeshes += entry.meshes.length;
    for (const mesh of entry.meshes) {
      mesh.parent?.remove(mesh);
    }
  }
  world.root.add(batchRoot);

  return { mergedBatches, mergedMeshes, localMergedMeshes };
}

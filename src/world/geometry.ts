import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";

export function scaleBoxUV(geometry: THREE.BoxGeometry, w: number, h: number, d: number, meters = 1) {
  const uv = geometry.attributes.uv as THREE.BufferAttribute;
  const sizes: Array<[number, number]> = [
    [d, h],
    [d, h],
    [w, d],
    [w, d],
    [w, h],
    [w, h],
  ];
  for (let face = 0; face < 6; face++) {
    const [fw, fh] = sizes[face];
    for (let v = 0; v < 4; v++) {
      const i = face * 4 + v;
      uv.setXY(i, uv.getX(i) * (fw / meters), uv.getY(i) * (fh / meters));
    }
  }
  uv.needsUpdate = true;
  return geometry;
}

export function makeBox(
  w: number,
  h: number,
  d: number,
  material: THREE.Material | THREE.Material[],
  x = 0,
  y = 0,
  z = 0,
  uvMeters = 2.2
) {
  const geo = new THREE.BoxGeometry(w, h, d);
  scaleBoxUV(geo, w, h, d, uvMeters);
  const mesh = new THREE.Mesh(geo, material);
  mesh.position.set(x, y, z);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

export function makePlane(
  w: number,
  h: number,
  material: THREE.Material | THREE.Material[],
  x = 0,
  y = 0,
  z = 0
) {
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), material);
  mesh.position.set(x, y, z);
  mesh.receiveShadow = true;
  return mesh;
}

export function makeRoundedBox(
  w: number,
  h: number,
  d: number,
  radius: number,
  material: THREE.Material | THREE.Material[],
  x = 0,
  y = 0,
  z = 0,
  segments = 2
) {
  const geo = new RoundedBoxGeometry(w, h, d, segments, Math.min(radius, w / 2 - 0.001, h / 2 - 0.001, d / 2 - 0.001));
  const mesh = new THREE.Mesh(geo, material);
  mesh.position.set(x, y, z);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

export function makeCylinder(
  rTop: number,
  rBottom: number,
  h: number,
  material: THREE.Material | THREE.Material[],
  x = 0,
  y = 0,
  z = 0,
  segments = 16
) {
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(rTop, rBottom, h, segments, 1), material);
  mesh.position.set(x, y, z);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

export function makeTube(
  points: THREE.Vector3[],
  radius: number,
  material: THREE.Material,
  tubularSegments = 24,
  radialSegments = 6
) {
  const curve = new THREE.CatmullRomCurve3(points);
  const mesh = new THREE.Mesh(
    new THREE.TubeGeometry(curve, tubularSegments, radius, radialSegments, false),
    material
  );
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

export function markShadows(root: THREE.Object3D, cast = true, receive = true) {
  root.traverse((obj) => {
    if ((obj as THREE.Mesh).isMesh) {
      obj.castShadow = cast;
      obj.receiveShadow = receive;
    }
  });
}

export function addPointLight(
  parent: THREE.Object3D,
  color: number,
  intensity: number,
  distance: number,
  decay: number,
  x: number,
  y: number,
  z: number
) {
  const light = new THREE.PointLight(color, intensity, distance, decay);
  light.position.set(x, y, z);
  parent.add(light);
  return light;
}

export function addSpotLight(
  parent: THREE.Object3D,
  color: number,
  intensity: number,
  distance: number,
  angle: number,
  penumbra: number,
  x: number,
  y: number,
  z: number,
  targetX: number,
  targetY: number,
  targetZ: number
) {
  const light = new THREE.SpotLight(color, intensity, distance, angle, penumbra, 1.6);
  light.position.set(x, y, z);
  light.target.position.set(targetX, targetY, targetZ);
  parent.add(light);
  parent.add(light.target);
  return light;
}

/**
 * An irregular cylinder used for organic shapes. Displaces rim vertices using
 * deterministic noise so silhouettes do not look like a primitive.
 */
export function makeOrganicCylinder(
  rTop: number,
  rBottom: number,
  h: number,
  material: THREE.Material,
  seed = 1,
  segments = 18
) {
  const geo = new THREE.CylinderGeometry(rTop, rBottom, h, segments, 5, false);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const v = new THREE.Vector3();
  let s = seed;
  const rand = () => {
    s = Math.sin(s * 12.9898 + 78.233) * 43758.5453;
    return s - Math.floor(s);
  };
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    const y = v.y;
    const noise = (rand() - 0.5) * 0.07 + Math.sin(y * 9 + seed) * 0.012;
    v.x += noise;
    v.z += noise * 0.7;
    pos.setXYZ(i, v.x, v.y, v.z);
  }
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, material);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

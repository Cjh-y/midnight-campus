import * as THREE from "three";
import {
  addPointLight,
  addSpotLight,
  makeBox,
  makeCylinder,
  makePlane,
  makeRoundedBox,
  makeTube,
} from "./geometry";
import { LAYOUT } from "./layout";
import type { World, DoorHandle } from "./World";
import {
  createBlackboard,
  createCabinet,
  createChair,
  createComputer,
  createCup,
  createDesk,
  createDeskLamp,
  createDocumentFolder,
  createFileStack,
  createFireExtinguisher,
  createFireHoseCabinet,
  createFluorescentFixture,
  createNoticeBoard,
  createOfficeChair,
  createOldPhone,
  createPodium,
  createPosterOnWall,
  createSafetyStrip,
  createTapeRecorder,
  createTrashBin,
  createWallClock,
  createWaterDispenser,
  createWindow,
  createBook,
  createKey,
  createPhotoFrame,
  createPaperTextured,
  createPhoto,
  mulberry32ish,
} from "./props";
import { makePosterMaterial, makeSignMaterial } from "./materials";
import {
  paperTexture,
  photoTexture,
  posterTexture,
  radialGlowTexture,
  signTexture,
} from "./textures";

const C = LAYOUT.corridor;
const FLOOR = LAYOUT.building.floorHeight;

function box(w: World, width: number, height: number, depth: number, material: THREE.Material, x: number, y: number, z: number, uv = 2.2) {
  const mesh = makeBox(width, height, depth, material, x, y, z, uv);
  w.add(mesh);
  return mesh;
}

function solid(
  w: World,
  width: number,
  height: number,
  depth: number,
  material: THREE.Material,
  x: number,
  y: number,
  z: number,
  uv = 2.2
) {
  const mesh = box(w, width, height, depth, material, x, y, z, uv);
  w.addColliderForBox(x, y, z, width, height, depth, "solid");
  return mesh;
}

function wallTileBand(
  w: World,
  x1: number,
  x2: number,
  z: number,
  face: number,
  y0: number,
  height = 1.08
) {
  const width = x2 - x1;
  if (width <= 0.02) return;
  const band = box(
    w,
    width,
    0.016,
    0.035,
    w.materials.lowerWallTile,
    (x1 + x2) / 2,
    y0 + height / 2,
    z + face * 0.03,
    1.15
  );
  band.castShadow = false;
  // dark base strip
  const base = box(w, width, 0.1, 0.05, w.materials.metalDark, (x1 + x2) / 2, y0 + 0.05, z + face * 0.045, 1);
  base.castShadow = false;
}

/**
 * A wall running along X, with door openings. `face` is +1 if the corridor is
 * on the +z side, -1 if on the -z side. Door headers and a tiled dado are added.
 */
function wallX(
  w: World,
  z: number,
  xStart: number,
  xEnd: number,
  y0: number,
  y1: number,
  openings: Array<{ x: number; width: number }> = [],
  opts: { face?: number; thickness?: number; tile?: boolean; tag?: string } = {}
) {
  const face = opts.face ?? 1;
  const thickness = opts.thickness ?? 0.28;
  const sorted = [...openings].sort((a, b) => a.x - b.x);
  let cursor = xStart;
  const buildSegment = (a: number, b: number) => {
    if (b - a < 0.02) return;
    const wall = box(w, b - a, y1 - y0, thickness, w.materials.wallPaint, (a + b) / 2, y0 + (y1 - y0) / 2, z, 2.6);
    w.addCollider(a, b, y0, y1, z - thickness / 2, z + thickness / 2, opts.tag ?? "wall");
    if (opts.tile !== false && y0 < 0.1) {
      wallTileBand(w, a, b, z, face, y0);
    }
  };
  for (const op of sorted) {
    const a = op.x - op.width / 2;
    buildSegment(cursor, a);
    // header
    const h = y1 - (y0 + 2.2);
    if (h > 0.02) {
      box(w, op.width, h, thickness, w.materials.wallPaint, op.x, y0 + 2.2 + h / 2, z, 2.2);
      w.addCollider(op.x - op.width / 2, op.x + op.width / 2, y0 + 2.2, y1, z - thickness / 2, z + thickness / 2, "header");
    }
    cursor = op.x + op.width / 2;
  }
  buildSegment(cursor, xEnd);
}

function wallZ(
  w: World,
  x: number,
  zStart: number,
  zEnd: number,
  y0: number,
  y1: number,
  openings: Array<{ z: number; width: number }> = [],
  opts: { face?: number; thickness?: number; tile?: boolean; tag?: string } = {}
) {
  const face = opts.face ?? 1;
  const thickness = opts.thickness ?? 0.28;
  const sorted = [...openings].sort((a, b) => a.z - b.z);
  let cursor = zStart;
  const buildSegment = (a: number, b: number) => {
    if (b - a < 0.02) return;
    box(w, thickness, y1 - y0, b - a, w.materials.wallPaint, x, y0 + (y1 - y0) / 2, (a + b) / 2, 2.8);
    w.addCollider(x - thickness / 2, x + thickness / 2, y0, y1, a, b, opts.tag ?? "wall");
    if (opts.tile !== false && y0 < 0.1) {
      const width = b - a;
      const band = box(w, 0.035, 1.08, width, w.materials.lowerWallTile, x + face * 0.03, y0 + 0.54, (a + b) / 2, 1.15);
      band.castShadow = false;
      const base = box(w, 0.05, 0.1, width, w.materials.metalDark, x + face * 0.045, y0 + 0.05, (a + b) / 2, 1);
      base.castShadow = false;
    }
  };
  for (const op of sorted) {
    const a = op.z - op.width / 2;
    buildSegment(cursor, a);
    const h = y1 - (y0 + 2.2);
    if (h > 0.02) {
      box(w, thickness, h, op.width, w.materials.wallPaint, x, y0 + 2.2 + h / 2, op.z, 2.2);
      w.addCollider(x - thickness / 2, x + thickness / 2, y0 + 2.2, y1, op.z - op.width / 2, op.z + op.width / 2, "header");
    }
    cursor = op.z + op.width / 2;
  }
  buildSegment(cursor, zEnd);
}

function addCeilingTileArea(w: World, x1: number, x2: number, z1: number, z2: number, y: number) {
  const ceiling = box(w, x2 - x1, 0.06, z2 - z1, w.materials.ceiling, (x1 + x2) / 2, y, (z1 + z2) / 2, 1.4);
  ceiling.castShadow = false;
  ceiling.receiveShadow = true;
  return ceiling;
}

function addFloorArea(w: World, x1: number, x2: number, z1: number, z2: number, y = 0, gloss = false) {
  const floor = box(
    w,
    x2 - x1,
    0.12,
    z2 - z1,
    gloss ? w.materials.floorGloss : w.materials.floorTile,
    (x1 + x2) / 2,
    y - 0.06,
    (z1 + z2) / 2,
    2.4
  );
  floor.castShadow = false;
  floor.receiveShadow = true;
  return floor;
}

function addFluorescent(
  w: World,
  x: number,
  y: number,
  z: number,
  group: "corridor1" | "corridor2" | "office" | "stairs" | "lobby",
  opts: { length?: number; broken?: boolean; dim?: number; emergency?: boolean; rotate?: number; intensity?: number; castShadow?: boolean } = {}
) {
  const fixture = createFluorescentFixture(w.materials, opts.length ?? 1.3, {
    emergency: opts.emergency,
    broken: opts.broken,
  });
  fixture.position.set(x, y, z);
  fixture.rotation.y = opts.rotate ?? 0;
  // clone emissive tube materials so each fixture can flicker independently
  fixture.traverse((o) => {
    if ((o as THREE.Mesh).isMesh) {
      const mesh = o as THREE.Mesh;
      if (mesh.material === w.materials.lightTube || mesh.material === w.materials.emergencyWhite) {
        mesh.material = (mesh.material as THREE.MeshStandardMaterial).clone();
      }
    }
  });
  w.add(fixture);

  const tube = fixture.children.find((c) => (c as THREE.Mesh).isMesh && (c as THREE.Mesh).material !== w.materials.metalDark) as THREE.Mesh | undefined;
  const intensity = (opts.intensity ?? 18) * 2.1;
  if (opts.broken) {
    return null;
  }
  const light = new THREE.PointLight(opts.emergency ? 0xf0dfba : 0xd9e8e2, intensity * (opts.dim ?? 1), 8.4, 1.8);
  light.position.set(x, y - 0.22, z);
  light.castShadow = !!opts.castShadow;
  if (opts.castShadow) {
    light.shadow.mapSize.set(512, 512);
    light.shadow.bias = -0.002;
    light.shadow.normalBias = 0.04;
  }
  w.scene.add(light);
  w.addFlickerLight(light, intensity * (opts.dim ?? 1), group, {
    tube,
    flicker: opts.emergency ? 0.02 : 0.05,
  });
  return light;
}

function addWallPoster(
  w: World,
  texture: THREE.Texture,
  width: number,
  height: number,
  x: number,
  y: number,
  z: number,
  rotY = 0,
  angle = 0
) {
  const p = createPosterOnWall(texture, width, height, { angle, curls: true });
  p.position.set(x, y, z);
  p.rotation.y = rotY;
  w.add(p);
  return p;
}

function addDoorPlate(w: World, text: string, sub: string, x: number, y: number, z: number, rotY = 0) {
  const tex = signTexture(text, {
    width: 384,
    height: 144,
    bg: "#c9c5b7",
    fg: "#262c29",
    sub,
    font: '600 46px "Songti SC", serif',
    aged: true,
  });
  const p = makePlane(0.46, 0.17, makeSignMaterial(tex), x, y, z);
  p.rotation.y = rotY;
  w.add(p);
  return p;
}

function addEmergencyLamp(w: World, x: number, y: number, z: number, rotY = 0) {
  const g = new THREE.Group();
  const body = makeBox(0.3, 0.12, 0.12, w.materials.plasticWhite, 0, 0, 0, 0.8);
  g.add(body);
  const lensL = makeCylinder(0.04, 0.05, 0.07, w.materials.emergencyWhite, -0.1, -0.06, 0, 10);
  const lensR = lensL.clone();
  lensR.position.x = 0.1;
  g.add(lensL, lensR);
  g.position.set(x, y, z);
  g.rotation.y = rotY;
  w.add(g);
  return g;
}

function addCeilingVent(w: World, x: number, z: number, y: number, rotY = 0) {
  const g = new THREE.Group();
  const frame = makeBox(0.55, 0.035, 0.55, w.materials.metalDark, 0, 0, 0, 0.7);
  g.add(frame);
  for (let i = 0; i < 7; i++) {
    const slat = makeBox(0.43, 0.012, 0.025, w.materials.metal, 0, -0.022, -0.2 + i * 0.066, 0.4);
    g.add(slat);
  }
  g.position.set(x, y, z);
  g.rotation.y = rotY;
  w.add(g);
  return g;
}

function addPipeRun(w: World, x: number, z: number, y: number, length: number, axis: "x" | "z", radius = 0.045) {
  const pipe = makeCylinder(radius, radius, length, w.materials.metalRust, x, y, z, 10);
  if (axis === "x") pipe.rotation.z = Math.PI / 2;
  else pipe.rotation.x = Math.PI / 2;
  w.add(pipe);
  for (let i = -length / 2 + 0.6; i < length / 2; i += 2.2) {
    const bracket = makeBox(
      0.09,
      0.09,
      axis === "x" ? 0.22 : 0.09,
      w.materials.metalDark,
      axis === "x" ? x + i : x,
      y + 0.05,
      axis === "x" ? z : z + i,
      0.5
    );
    w.add(bracket);
  }
  return pipe;
}

function addStairFlight(
  w: World,
  startX: number,
  endX: number,
  zMin: number,
  zMax: number,
  yBase: number,
  rise: number,
  steps = 12
) {
  const run = (startX - endX) / steps;
  for (let i = 0; i < steps; i++) {
    const x = startX - run * (i + 0.5);
    const top = yBase + (rise / steps) * (i + 1);
    const step = makeBox(Math.abs(run) + 0.005, top, zMax - zMin, w.materials.concrete, x, top / 2, (zMin + zMax) / 2, 1.2);
    step.receiveShadow = true;
    step.castShadow = true;
    w.add(step);
    // nosing strip
    const nosing = makeBox(Math.abs(run) + 0.01, 0.012, zMax - zMin + 0.03, w.materials.metalRust, x, top - 0.004, (zMin + zMax) / 2, 0.7);
    nosing.castShadow = false;
    w.add(nosing);
  }
}

function addRailing(w: World, x: number, z: number, y: number, length: number, axis: "x" | "z", tilted = false) {
  const posts = Math.max(2, Math.floor(length / 1.1));
  for (let i = 0; i <= posts; i++) {
    const t = i / posts;
    const px = axis === "x" ? x + t * length : x;
    const pz = axis === "z" ? z + t * length : z;
    const py = y + (tilted ? t * 1.8 : 0);
    const post = makeCylinder(0.022, 0.026, 1.0, w.materials.metalDark, px, py + 0.5, pz, 8);
    w.add(post);
  }
  const rail = makeCylinder(0.028, 0.028, length, w.materials.chrome, axis === "x" ? x + length / 2 : x, y + 1.02 + (tilted ? 0.9 : 0), axis === "z" ? z + length / 2 : z, 10);
  if (axis === "x") rail.rotation.z = Math.PI / 2;
  else rail.rotation.x = Math.PI / 2;
  if (tilted) {
    if (axis === "x") rail.rotation.z = Math.PI / 2 - Math.atan2(1.8, length);
    else rail.rotation.x = Math.PI / 2 - Math.atan2(1.8, length);
  }
  w.add(rail);
  const rail2 = rail.clone();
  rail2.position.y -= 0.45;
  w.add(rail2);
}

function addDeskClutter(w: World, x: number, y: number, z: number, seed: number) {
  const rng = mulberry32ish(seed);
  const paper = makePlane(0.22, 0.3, w.materials.paper, x + (rng() - 0.5) * 0.5, y + 0.004, z + (rng() - 0.5) * 0.3);
  paper.rotation.x = -Math.PI / 2;
  paper.rotation.z = rng() * 2;
  w.add(paper);
  const book = createBook(w.materials, [0x5a3028, 0x303f4a, 0x4d4730][Math.floor(rng() * 3)]);
  book.position.set(x + (rng() - 0.5) * 0.6, y, z + (rng() - 0.5) * 0.35);
  book.rotation.y = rng() * 2;
  w.add(book);
  if (rng() > 0.55) {
    const cup = createCup(w.materials, rng() > 0.5);
    cup.position.set(x + 0.45, y, z - 0.15);
    w.add(cup);
  }
  if (rng() > 0.7) {
    const crumple = new THREE.Mesh(new THREE.IcosahedronGeometry(0.055, 0), w.materials.paperCrumpled);
    crumple.position.set(x - 0.3, y + 0.05, z + 0.2);
    w.add(crumple);
  }
}

/* ------------------------------------------------------------------ */
/* Main interior shell                                                 */
/* ------------------------------------------------------------------ */

function buildFloorsAndCeilings(w: World) {
  const b = LAYOUT.building;
  // 1F floor slab
  addFloorArea(w, -23.2, 18.2, -9.4, 8.2, 0, false);
  // lobby gets a slightly glossy, recently mopped surface
  addFloorArea(w, -4.15, 4.15, 1.5, 8.15, 0.012, true);

  // 2F slab except the stair opening. Two parts avoid the stairwell.
  const upper = w.addUpperFloor(1.1, -0.6, 34.2, 17.6, w.materials.floorTile, FLOOR);
  upper.castShadow = true;
  w.addUpperZone(-16, 18.2, -9.4, 8.2, FLOOR);
  w.addUpperZone(-23.0, -19.6, -2.45, 2.45, 1.8);
  w.addUpperZone(-16.0, -15.9, 0.05, 1.45, FLOOR);

  // 1F ceiling tiles
  addCeilingTileArea(w, -16, 16, -1.4, 1.4, 3.32);
  addCeilingTileArea(w, -4.15, 4.15, 1.45, 8.1, 3.32);
  addCeilingTileArea(w, 5.2, 13.9, -9.2, -1.45, 3.32);
  addCeilingTileArea(w, -14.2, -6.6, -9.2, -1.45, 3.32);
  addCeilingTileArea(w, -4.4, 3.6, -9.2, -1.45, 3.32);

  // 2F ceiling
  addCeilingTileArea(w, -16, 16, -1.4, 1.4, 6.99);
  addCeilingTileArea(w, 5.2, 13.9, -9.2, -1.45, 6.99);
  // stairwell ceiling and opaque roof
  addCeilingTileArea(w, -23, -16, -2.75, 2.75, 6.99);
  const roof = makeBox(41.8, 0.35, 17.9, w.materials.concreteDark, -2.5, 7.2, -0.6, 4);
  roof.castShadow = false;
  w.add(roof);

  // exposed beam edges
  for (const y of [3.28, 6.95]) {
    const beam = makeBox(32, 0.16, 0.18, w.materials.concrete, 0, y, 0, 2);
    beam.castShadow = false;
    w.add(beam);
  }
}

function buildFirstFloorWalls(w: World) {
  const b = LAYOUT.building;
  const y0 = 0;
  const y1 = 3.32;
  // corridor north wall with three classroom doors
  wallX(w, -1.6, -16, 16, y0, y1, [
    { x: -10.4, width: 1.2 },
    { x: 0.4, width: 1.2 },
    { x: 9.4, width: 1.2 },
  ], { face: 1, tag: "corridor-north" });
  // corridor south wall: broadcast room, lobby opening, storage door east
  wallX(w, 1.6, -16, 16, y0, y1, [
    { x: -11.0, width: 1.2 },
    { x: 0.0, width: 8.4 },
    { x: 12.4, width: 1.05 },
  ], { face: -1, tag: "corridor-south" });

}

function buildClassroomShell(w: World, room: { xMin: number; xMax: number; zMin: number; zMax: number }) {
  // side walls
  wallZ(w, room.xMin, room.zMin, room.zMax, 0, 3.32, [], { face: 1, tile: true, tag: "room-side" });
  wallZ(w, room.xMax, room.zMin, room.zMax, 0, 3.32, [], { face: -1, tile: true, tag: "room-side" });
  // back wall
  wallX(w, room.zMin - 0.1, room.xMin, room.xMax, 0, 3.32, [], { face: 1, tile: true, tag: "room-back" });
}

function buildLobby(w: World) {
  const l = LAYOUT.lobby;
  // side walls
  wallZ(w, l.xMin, 1.45, l.zMax, 0, 3.32, [], { face: 1, tile: true, tag: "lobby-side" });
  wallZ(w, l.xMax, 1.45, l.zMax, 0, 3.32, [], { face: -1, tile: true, tag: "lobby-side" });
  // ceiling
  addCeilingTileArea(w, l.xMin, l.xMax, l.zMin, l.zMax, 3.32);

  // lobby lighting
  addFluorescent(w, 0, 3.16, 5.0, "lobby", { length: 1.6, intensity: 24, dim: 0.85 });
  const warm = addPointLight(w.scene, 0xffd69f, 28, 8.5, 1.7, 0, 2.6, 7.0);
  w.addFlickerLight(warm, 28, "lobby", { flicker: 0.012 });

  // school motto
  const mottoTex = signTexture("静  ·  敬  ·  净  ·  竞", {
    width: 1280,
    height: 256,
    bg: "#2a312d",
    fg: "#d8d1bc",
    sub: "MINGCHUAN HIGH SCHOOL",
    font: '500 89px "Kaiti SC", "Songti SC", serif',
    border: false,
  });
  const motto = makePlane(5.4, 1.08, makeSignMaterial(mottoTex, 0x27332d, 0.1), -4.15 + 0.02, 2.45, 4.8);
  motto.rotation.y = Math.PI / 2;
  w.add(motto);
  const mottoFrame = makeBox(0.04, 1.22, 5.65, w.materials.woodDark, -4.15 + 0.05, 2.45, 4.8, 1);
  w.add(mottoFrame);

  // notice board
  const board = createNoticeBoard(w.materials, 2.5, 1.2, [
    { texture: posterTexture("missing", 2), x: -0.62, y: 0.05, w: 0.73, h: 1.0, rot: -0.02 },
    { texture: posterTexture("exam", 4), x: 0.23, y: 0.03, w: 0.52, h: 0.76, rot: 0.01 },
    { texture: posterTexture("notice", 1), x: 0.84, y: 0.03, w: 0.56, h: 0.78, rot: -0.01 },
  ]);
  board.position.set(4.15 - 0.03, 1.55, 5.45);
  board.rotation.y = -Math.PI / 2;
  w.add(board);
  w.addHotspot("lobby-notice", board);

  // trophy cabinet
  const cabinet = new THREE.Group();
  cabinet.add(makeRoundedBox(1.6, 2.1, 0.4, 0.02, w.materials.woodDark, 0, 1.05, 0, 2));
  const glassFront = makePlane(1.45, 1.85, w.materials.glass, 0, 1.09, 0.21);
  cabinet.add(glassFront);
  for (let i = 0; i < 3; i++) {
    const trophy = new THREE.Group();
    trophy.add(makeCylinder(0.08, 0.11, 0.04, w.materials.woodDark, 0, 0.02, 0, 10));
    trophy.add(makeCylinder(0.025, 0.025, 0.2, w.materials.chrome, 0, 0.14, 0, 8));
    const cup = new THREE.Mesh(new THREE.LatheGeometry([
      new THREE.Vector2(0.01, 0),
      new THREE.Vector2(0.09, 0.02),
      new THREE.Vector2(0.13, 0.12),
      new THREE.Vector2(0.08, 0.16),
      new THREE.Vector2(0.02, 0.17),
    ], 18), w.materials.chrome);
    cup.position.y = 0.25;
    trophy.add(cup);
    trophy.position.set(-0.48 + i * 0.48, 0.85 + (i % 2) * 0.35, 0.02);
    cabinet.add(trophy);
  }
  cabinet.position.set(-4.13, 0, 3.0);
  cabinet.rotation.y = Math.PI / 2;
  w.add(cabinet);
  w.addCollider(-4.45, -3.85, 0, 2.2, 2.2, 3.8, "cabinet");

  // wet floor mat
  const mat = makeBox(2.3, 0.012, 1.0, new THREE.MeshStandardMaterial({ color: 0x26302b, roughness: 0.98 }), 0, 0.008, 7.1, 1);
  w.add(mat);
  // a few muddy prints
  const footprintMat = new THREE.MeshBasicMaterial({
    map: paperTexture(13),
    transparent: true,
    opacity: 0.18,
    depthWrite: false,
  });
  for (let i = 0; i < 4; i++) {
    const p = makePlane(0.13, 0.26, footprintMat, -0.8 + i * 0.55, 0.016, 6.3 - i * 0.22);
    p.rotation.x = -Math.PI / 2;
    p.rotation.z = 0.2;
    w.add(p);
  }

  // bench
  const bench = new THREE.Group();
  bench.add(makeRoundedBox(1.8, 0.08, 0.42, 0.02, w.materials.woodDesk, 0, 0.45, 0, 2));
  for (const x of [-0.7, 0.7]) bench.add(makeBox(0.06, 0.45, 0.38, w.materials.metalDark, x, 0.225, 0, 0.5));
  bench.position.set(1.9, 0, 3.1);
  w.add(bench);
  w.addCollider(1.0, 2.8, 0, 0.6, 2.8, 3.4, "bench");

  // potted plant
  const pot = makeCylinder(0.22, 0.26, 0.42, w.materials.concreteDark, -2.8, 0.21, 2.35, 12);
  w.add(pot);
  for (let i = 0; i < 7; i++) {
    const leaf = makeBox(0.04, 0.7 + (i % 3) * 0.2, 0.14, w.materials.grass, 0, 0.55, 0, 0.4);
    leaf.position.set(-2.8 + Math.sin(i * 2) * 0.14, 0.6 + (i % 3) * 0.1, 2.35 + Math.cos(i * 2) * 0.14);
    leaf.rotation.z = Math.sin(i) * 0.4;
    leaf.rotation.y = i * 0.8;
    w.add(leaf);
  }

  // exit sign and door hotspot
  w.addExitSign(0, 2.82, 7.9, Math.PI);
  const frameTop = makeBox(2.9, 0.12, 0.18, w.materials.metalDark, 0, 2.62, 8.05, 1);
  w.add(frameTop);
  // interior door push bars
  for (const x of [-0.57, 0.57]) {
    const bar = makeCylinder(0.02, 0.02, 0.9, w.materials.chrome, x, 1.0, 8.07, 8);
    bar.rotation.z = Math.PI / 2;
    w.add(bar);
  }
  // dust / rain-wet floor near entrance
  const wet = new THREE.Mesh(
    new THREE.CircleGeometry(1.4, 24),
    new THREE.MeshBasicMaterial({ color: 0x0c1515, transparent: true, opacity: 0.18, depthWrite: false })
  );
  wet.rotation.x = -Math.PI / 2;
  wet.position.set(0, 0.019, 7.2);
  wet.scale.set(1, 0.45, 1);
  w.add(wet);

  // security desk at one side
  const secDesk = new THREE.Group();
  secDesk.add(makeRoundedBox(1.5, 0.06, 0.62, 0.02, w.materials.woodDesk, 0, 0.82, 0, 2));
  for (const x of [-0.65, 0.65]) secDesk.add(makeBox(0.05, 0.8, 0.05, w.materials.metalDark, x, 0.4, 0, 0.5));
  secDesk.add(makeBox(1.45, 0.72, 0.05, w.materials.woodDark, 0, 0.42, 0.28, 1));
  secDesk.position.set(2.85, 0, 5.8);
  secDesk.rotation.y = -0.08;
  w.add(secDesk);
  addDeskClutter(w, 2.8, 0.855, 5.75, 62);
  w.addCollider(2.0, 3.7, 0, 0.9, 5.4, 6.2, "lobby-desk");

  // pooled lobby light + wet reflections on the polished entrance floor
  for (const [x, z, size, op] of [[0, 5.0, 6.2, 0.22], [0, 7.2, 4.4, 0.12]]) {
    const pool = new THREE.Mesh(
      new THREE.PlaneGeometry(size, size * 0.7),
      new THREE.MeshBasicMaterial({
        map: radialGlowTexture(`rgba(255,214,159,${op})`, "rgba(255,214,159,0)"),
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    pool.rotation.x = -Math.PI / 2;
    pool.position.set(x, 0.022, z);
    pool.renderOrder = 2;
    w.add(pool);
  }
  const glossLobby = makeBox(8.3, 0.012, 6.7, w.materials.floorGloss, 0, 0.014, 4.8, 2.4);
  glossLobby.castShadow = false;
  glossLobby.receiveShadow = true;
  w.add(glossLobby);

  // "请勿逗留" sign
  const warn = makePlane(0.55, 0.35, makePosterMaterial(posterTexture("notice", 6)), 4.12, 1.5, 6.6);
  warn.rotation.y = -Math.PI / 2;
  w.add(warn);
}

function buildClassroom103(w: World) {
  const room = LAYOUT.rooms.classroom103;
  buildClassroomShell(w, room);
  addCeilingTileArea(w, room.xMin, room.xMax, room.zMin, room.zMax, 3.32);

  // windows along the west wall, away from the chalkboard
  for (let i = 0; i < 2; i++) {
    const win = createWindow(w.materials, 1.7, 1.42, { curtain: true, nightGlass: true, bars: true });
    win.position.set(room.xMin + 0.12, 1.95, -4.0 - i * 2.35);
    win.rotation.y = Math.PI / 2;
    w.add(win);
    const light = new THREE.PointLight(0x6d8e96, 7, 6.4, 2);
    light.position.set(room.xMin + 0.5, 2.3, -4.0 - i * 2.35);
    w.add(light);
  }

  // back wall notice boards and schedule
  const schedTex = signTexture("高二（3）班 课程表", {
    width: 640,
    height: 512,
    bg: "#d1cbb8",
    fg: "#30342f",
    sub: "WEEKLY SCHEDULE · 2016 AUTUMN",
    font: '500 39px "Songti SC", serif',
    aged: true,
  });
  const sched = makePlane(1.3, 1.04, makePosterMaterial(schedTex), room.xMax - 0.16, 2.1, -3.0);
  sched.rotation.y = -Math.PI / 2;
  w.add(sched);
  addWallPoster(w, posterTexture("club", 4), 0.62, 0.9, room.xMin + 0.17, 1.8, -1.95, Math.PI / 2, 0.01);
  addWallPoster(w, posterTexture("safety", 3), 0.7, 0.95, room.xMax - 0.17, 1.8, -6.9, -Math.PI / 2, -0.02);

  // chalkboard on the north wall
  const boardGroup = createBlackboard(w.materials, 5.6, 2.18, [
    "高二（3）班",
    "十一月三日 · 晚自习",
    "请把月考订正交到讲台",
  ]);
  boardGroup.position.set(9.5, 1.72, room.zMin + 0.19);
  w.add(boardGroup);
  w.refs.chalkboard103 = boardGroup;
  // frame/wall clock
  const clock = createWallClock(w.materials);
  clock.position.set(12.6, 2.55, room.zMin + 0.3);
  w.add(clock);
  w.refs.classroomClock = clock;
  // PA speaker
  const speaker = new THREE.Group();
  speaker.add(makeCylinder(0.16, 0.08, 0.26, w.materials.plasticDark, 0, 0, 0, 16).rotateZ(Math.PI / 2));
  speaker.position.set(room.xMin + 0.25, 2.9, -2.0);
  w.add(speaker);

  // lighting
  addFluorescent(w, 8.0, 3.15, -3.0, "corridor1", { length: 1.4, intensity: 15, dim: 0.55 });
  addFluorescent(w, 8.0, 3.15, -6.0, "corridor1", { length: 1.4, intensity: 14, dim: 0.55, broken: true });
  const backLight = new THREE.PointLight(0xdde8dc, 16, 7, 1.9);
  backLight.position.set(11.5, 2.95, -7.0);
  w.add(backLight);

  // student desks, 4 x 4
  const cols = [6.75, 8.0, 10.95, 12.2];
  const rows = [-3.05, -4.5, -5.95, -7.4];
  let index = 0;
  for (let r = 0; r < rows.length; r++) {
    for (let c = 0; c < cols.length; c++) {
      const desk = createDesk(w.materials, (index * 3 + r) % 6);
      desk.position.set(cols[c], 0, rows[r]);
      w.add(desk);
      const chair = createChair(w.materials, index);
      chair.position.set(cols[c] + (index % 2 ? 0.07 : -0.05), 0, rows[r] + 0.56);
      chair.rotation.y = Math.PI + (index % 3 - 1) * 0.06;
      w.add(chair);
      w.addCollider(cols[c] - 0.58, cols[c] + 0.58, 0, 0.8, rows[r] - 0.3, rows[r] + 0.75, "desk");
      index++;
    }
  }

  // Lin Xia's desk, front-left, with a name card and an unfinished notebook
  const nameTex = signTexture("林 夏", {
    width: 320,
    height: 160,
    bg: "#c7c0ab",
    fg: "#3a3a31",
    sub: "高二（3）班",
    border: false,
    font: '500 54px "Songti SC", serif',
    aged: false,
  });
  const nameCard = makePlane(0.18, 0.09, makePosterMaterial(nameTex), 6.92, 0.797, -7.22);
  nameCard.rotation.x = -Math.PI / 2;
  nameCard.rotation.z = -0.05;
  w.add(nameCard);
  const notebook = createBook(w.materials, 0x5c312b);
  notebook.position.set(6.67, 0.8, -7.43);
  notebook.rotation.y = 0.3;
  w.add(notebook);
  const loosePage = makePlane(0.22, 0.3, w.materials.paper, 6.88, 0.803, -7.58);
  loosePage.rotation.x = -Math.PI / 2;
  loosePage.rotation.z = -0.35;
  w.add(loosePage);
  w.addHotspot("class-homework", notebook);

  // podium + attendance ledger
  const podium = createPodium(w.materials);
  podium.position.set(9.5, 0, -8.38);
  podium.rotation.y = Math.PI;
  w.add(podium);
  const ledger = makePlane(0.3, 0.22, makePosterMaterial(signTexture("点 名 册", {
    width: 320,
    height: 220,
    bg: "#b9b19d",
    fg: "#2c302c",
    sub: "2016.11.02",
    border: false,
    font: '500 40px "Songti SC", serif',
    aged: true,
  })), 9.43, 1.118, -8.3);
  ledger.rotation.x = -Math.PI / 2;
  ledger.rotation.z = 0.1;
  w.add(ledger);
  w.addHotspot("class-attendance", ledger);

  // teacher's desk and office key in a drawer
  const teacherDesk = new THREE.Group();
  teacherDesk.add(makeRoundedBox(1.55, 0.07, 0.72, 0.01, w.materials.woodDesk, 0, 0.78, 0, 2));
  teacherDesk.add(makeBox(1.5, 0.7, 0.62, w.materials.woodDark, 0, 0.4, 0, 1.2));
  for (let i = 0; i < 3; i++) {
    teacherDesk.add(makeBox(0.42, 0.19, 0.02, w.materials.woodDesk, -0.5 + i * 0.5, 0.25, 0.32, 0.8));
    const handle = makeBox(0.12, 0.02, 0.03, w.materials.chrome, -0.5 + i * 0.5, 0.25, 0.35, 0.4);
    teacherDesk.add(handle);
  }
  teacherDesk.position.set(12.35, 0, -8.2);
  teacherDesk.rotation.y = -0.06;
  w.add(teacherDesk);
  w.addCollider(11.4, 13.25, 0, 0.9, -8.65, -7.75, "teacher-desk");
  addDeskClutter(w, 12.25, 0.82, -8.15, 82);
  const key = createKey(w.materials);
  key.scale.setScalar(1.4);
  key.position.set(12.55, 0.92, -7.84);
  key.rotation.y = -0.4;
  w.add(key);
  w.addHotspot("class-key", key);

  // broken ceiling strip / exposed conduit on the east wall
  addPipeRun(w, 13.72, -4.2, 2.95, 8.2, "z", 0.035);
  const conduit = makeTube([
    new THREE.Vector3(13.65, 2.3, -1.8),
    new THREE.Vector3(13.65, 2.9, -2.0),
    new THREE.Vector3(13.65, 3.15, -4.0),
  ], 0.025, w.materials.metalRust, 10, 5);
  w.add(conduit);

  // cabinet at the back corner
  const cabinet = createCabinet(w.materials, 0.8, 1.8, 0.4, true);
  cabinet.position.set(13.45, 0, -2.3);
  cabinet.rotation.y = -Math.PI / 2;
  w.add(cabinet);
  w.addCollider(13.1, 13.7, 0, 1.9, -2.75, -1.85, "cabinet");

  // litter and floor papers
  const rng = mulberry32ish(191);
  for (let i = 0; i < 16; i++) {
    const p = makePlane(0.12 + rng() * 0.12, 0.16 + rng() * 0.16, w.materials.paperCrumpled, 5.8 + rng() * 7.6, 0.015, -8.7 + rng() * 6.7);
    p.rotation.x = -Math.PI / 2;
    p.rotation.z = rng() * Math.PI;
    w.add(p);
  }
  for (const [x, z] of [[8.3, -2.3], [11.9, -4.4], [6.1, -5.8]]) {
    const crumple = new THREE.Mesh(new THREE.IcosahedronGeometry(0.055 + Math.random() * 0.04, 0), w.materials.paperCrumpled);
    crumple.position.set(x, 0.05, z);
    w.add(crumple);
  }
  // bag hanging on a chair
  const bag = makeRoundedBox(0.24, 0.32, 0.12, 0.04, w.materials.fabricBlue, 7.05, 0.72, -6.9, 2);
  bag.rotation.z = 0.05;
  w.add(bag);

  // door into classroom (open)
  w.addDoor({
    id: "class103-door",
    x: 8.8,
    z: -1.45,
    width: 1.2,
    height: 2.15,
    glass: true,
    label: "103",
    labelSub: "高二（3）班",
    open: true,
    openAngle: Math.PI * 0.57,
  });
  addDoorPlate(w, "103", "高二（3）班", 9.4, 2.42, -1.43);
  addEmergencyLamp(w, 9.4, 2.8, -1.42, 0);
  w.addExitSign(9.4, 2.85, -1.4, 0);

  // lockers / cabinet by the door
  const shelf = new THREE.Group();
  shelf.add(makeBox(1.0, 1.9, 0.32, w.materials.woodDark, 0, 0.95, 0, 1.2));
  for (let i = 0; i < 4; i++) {
    const book = createBook(w.materials, [0x4d342c, 0x36434e, 0x454d37, 0x5a4d31][i]);
    book.position.set(-0.29 + (i % 2) * 0.4, 0.55 + Math.floor(i / 2) * 0.37, 0.18);
    book.rotation.y = (i - 1.5) * 0.12;
    shelf.add(book);
  }
  shelf.position.set(5.8, 0, -8.1);
  w.add(shelf);
  w.addCollider(5.25, 6.35, 0, 2, -8.3, -7.85, "shelf");
}

function buildOffice(w: World) {
  const room = LAYOUT.rooms.office;
  const y0 = FLOOR;
  // walls
  wallZ(w, room.xMin, room.zMin, room.zMax, y0, 7.0, [], { face: 1, tile: false, tag: "office-side" });
  wallZ(w, room.xMax, room.zMin, room.zMax, y0, 7.0, [], { face: -1, tile: false, tag: "office-side" });
  wallX(w, room.zMin - 0.12, room.xMin, room.xMax, y0, 7.0, [], { face: 1, tile: false, tag: "office-back" });
  addCeilingTileArea(w, room.xMin, room.xMax, room.zMin, room.zMax, 6.92);

  // The corridor wall built in buildSecondFloor already forms the office front.
  // office door (locked)
  const door = w.addDoor({
    id: "office-door",
    x: 7.6,
    z: -1.45,
    width: 1.18,
    height: 2.15,
    glass: true,
    label: "教师办公室",
    labelSub: "FACULTY OFFICE",
    locked: true,
    openAngle: Math.PI * 0.55,
    y: y0,
  });
  addDoorPlate(w, "教师办公室", "FACULTY OFFICE", 8.2, 2.3 + y0, -1.42);
  addEmergencyLamp(w, 8.2, 2.8 + y0, -1.42, 0);

  // windows with blinds (north wall)
  for (let i = 0; i < 3; i++) {
    const win = createWindow(w.materials, 1.8, 1.5, { nightGlass: true });
    win.position.set(6.3 + i * 2.75, y0 + 1.95, room.zMin + 0.12);
    w.add(win);
    // venetian blinds
    const blindMat = new THREE.MeshStandardMaterial({ color: 0x8c8b7c, roughness: 0.72 });
    for (let s = 0; s < 14; s++) {
      const slat = makeBox(1.72, 0.018, 0.055, blindMat, 6.3 + i * 2.75, y0 + 1.38 + s * 0.083, room.zMin + 0.26, 0.5);
      slat.rotation.x = 0.18;
      w.add(slat);
    }
    const topRail = makeBox(1.8, 0.05, 0.09, w.materials.metalDark, 6.3 + i * 2.75, y0 + 2.6, room.zMin + 0.26, 0.6);
    w.add(topRail);
  }

  // main desk
  const mainDesk = new THREE.Group();
  mainDesk.add(makeRoundedBox(2.0, 0.07, 0.92, 0.01, w.materials.woodDesk, 0, 0.79, 0, 2.2));
  mainDesk.add(makeBox(1.94, 0.66, 0.8, w.materials.woodDark, 0, 0.41, 0, 1.4));
  for (let i = 0; i < 3; i++) {
    mainDesk.add(makeBox(0.55, 0.21, 0.02, w.materials.woodDesk, -0.65 + i * 0.65, 0.4, 0.41, 0.8));
    mainDesk.add(makeBox(0.14, 0.018, 0.028, w.materials.chrome, -0.65 + i * 0.65, 0.4, 0.44, 0.4));
  }
  mainDesk.position.set(10.1, y0, -6.5);
  mainDesk.rotation.y = 0.07;
  w.add(mainDesk);
  w.addCollider(9.0, 11.2, y0, y0 + 0.9, -7.0, -6.0, "office-desk");

  const chair = createOfficeChair(w.materials);
  chair.position.set(10.2, y0, -7.25);
  chair.rotation.y = Math.PI + 0.08;
  w.add(chair);

  // desk lamp
  const lamp = createDeskLamp(w.materials, true);
  lamp.position.set(11.0, y0 + 0.83, -6.65);
  lamp.rotation.y = -0.4;
  w.add(lamp);
  const lampLight = lamp.children.find((c) => c instanceof THREE.PointLight) as THREE.PointLight | undefined;
  if (lampLight) {
    lampLight.position.set(11.0 + 0.22, y0 + 0.83 + 0.52, -6.65);
    w.addFlickerLight(lampLight, 1.8, "office", { flicker: 0.02 });
  }

  // monitor / keyboard
  const pc = createComputer(w.materials, true);
  pc.position.set(9.15, y0 + 0.83, -6.55);
  pc.rotation.y = 0.25;
  w.add(pc);
  const screenGlow = new THREE.PointLight(0x42655c, 1.8, 3.0, 2);
  screenGlow.position.set(9.2, y0 + 1.25, -6.35);
  w.add(screenGlow);

  // the case file folder
  const folder = createDocumentFolder(w.materials, 0xb09a75);
  folder.scale.setScalar(1.25);
  folder.position.set(10.9, y0 + 0.84, -6.3);
  folder.rotation.y = -0.3;
  w.add(folder);
  w.addHotspot("office-file", folder);

  // old phone
  const phone = createOldPhone(w.materials);
  phone.position.set(9.6, y0 + 0.84, -6.12);
  phone.rotation.y = 0.3;
  w.add(phone);
  w.addHotspot("office-phone", phone);

  // tape recorder (evidence)
  const recorder = createTapeRecorder(w.materials);
  recorder.scale.setScalar(1.18);
  recorder.position.set(11.2, y0 + 0.84, -6.85);
  recorder.rotation.y = -0.18;
  w.add(recorder);
  w.addHotspot("office-recorder", recorder);

  // photo frame
  const photo = createPhotoFrame(w.materials, photoTexture());
  photo.scale.setScalar(0.85);
  photo.position.set(9.15, y0 + 0.89, -6.9);
  photo.rotation.y = 0.2;
  w.add(photo);
  w.addHotspot("office-photo", photo);

  // cup, papers
  const cup = createCup(w.materials, true);
  cup.position.set(11.45, y0 + 0.84, -6.2);
  w.add(cup);
  addDeskClutter(w, 9.75, y0 + 0.83, -6.7, 231);

  // second desk
  const desk2 = new THREE.Group();
  desk2.add(makeRoundedBox(1.5, 0.06, 0.8, 0.01, w.materials.woodDesk, 0, 0.78, 0, 2));
  desk2.add(makeBox(1.44, 0.68, 0.7, w.materials.woodDark, 0, 0.4, 0, 1.2));
  desk2.position.set(6.7, y0, -4.6);
  desk2.rotation.y = -0.12;
  w.add(desk2);
  addDeskClutter(w, 6.6, y0 + 0.81, -4.55, 341);
  const pc2 = createComputer(w.materials, false);
  pc2.position.set(6.6, y0 + 0.81, -4.7);
  pc2.rotation.y = -0.2;
  w.add(pc2);
  const chair2 = createOfficeChair(w.materials);
  chair2.position.set(6.5, y0, -5.35);
  chair2.rotation.y = 0.05;
  w.add(chair2);

  // third desk at west
  const desk3 = new THREE.Group();
  desk3.add(makeRoundedBox(1.5, 0.06, 0.8, 0.01, w.materials.woodDesk, 0, 0.78, 0, 2));
  desk3.add(makeBox(1.44, 0.68, 0.7, w.materials.woodDark, 0, 0.4, 0, 1.2));
  desk3.position.set(6.7, y0, -3.0);
  desk3.rotation.y = 0.08;
  w.add(desk3);
  addDeskClutter(w, 6.6, y0 + 0.81, -2.95, 421);
  const chair3 = createOfficeChair(w.materials);
  chair3.position.set(6.6, y0, -3.75);
  chair3.rotation.y = -0.12;
  w.add(chair3);

  // cabinets and shelves
  const cabinet = createCabinet(w.materials, 1.0, 2.0, 0.46, true);
  cabinet.position.set(13.35, y0, -4.0);
  cabinet.rotation.y = -Math.PI / 2;
  w.add(cabinet);
  w.addCollider(13.0, 13.7, y0, y0 + 2.1, -4.6, -3.4, "office-cabinet");
  const cabinet2 = createCabinet(w.materials, 1.0, 1.8, 0.46, true);
  cabinet2.position.set(13.35, y0, -5.3);
  cabinet2.rotation.y = -Math.PI / 2;
  w.add(cabinet2);

  // file stacks on cabinets
  for (let i = 0; i < 3; i++) {
    const files = createFileStack(w.materials, 3 + i);
    files.position.set(13.3, y0 + 2.05, -4.3 + i * 0.55);
    files.rotation.y = 0.5;
    w.add(files);
  }

  // bookshelf
  const shelf = new THREE.Group();
  shelf.add(makeBox(0.36, 2.2, 1.8, w.materials.woodDark, 0, 1.1, 0, 1.2));
  for (let lvl = 0; lvl < 5; lvl++) {
    shelf.add(makeBox(0.33, 0.035, 1.72, w.materials.woodDesk, 0, 0.25 + lvl * 0.4, 0, 0.8));
    for (let b = 0; b < 5; b++) {
      const book = createBook(w.materials, [0x4a3028, 0x2f3a42, 0x4d4a33, 0x59422e, 0x303a31][b % 5]);
      book.scale.set(0.75, 0.8, 0.72);
      book.rotation.y = Math.PI / 2;
      book.position.set(0.02, 0.29 + lvl * 0.4, -0.66 + b * 0.29);
      shelf.add(book);
    }
  }
  shelf.position.set(5.45, y0, -7.4);
  w.add(shelf);
  w.addCollider(5.2, 5.75, y0, y0 + 2.25, -8.4, -6.4, "office-shelf");

  // wall clock, whiteboard, posters
  const clock = createWallClock(w.materials);
  clock.position.set(10.2, y0 + 2.5, -9.05);
  clock.rotation.y = 0;
  w.add(clock);
  w.refs.officeClock = clock;
  const whiteboard = makeBox(2.8, 1.35, 0.04, new THREE.MeshStandardMaterial({ color: 0xc4c3b8, roughness: 0.32 }), 5.35, y0 + 1.65, -4.85, 1.2);
  whiteboard.rotation.y = Math.PI / 2;
  w.add(whiteboard);
  // scribbles on whiteboard
  const marker = new THREE.MeshBasicMaterial({ color: 0x243a35, transparent: true, opacity: 0.4 });
  for (let i = 0; i < 4; i++) {
    const line = makePlane(0.6 + Math.random() * 0.7, 0.02 + Math.random() * 0.01, marker, 0, 0, 0);
    line.position.set(5.37, y0 + 2.0 - i * 0.18, -5.4 + i * 0.38);
    line.rotation.y = -Math.PI / 2;
    w.add(line);
  }
  addWallPoster(w, posterTexture("notice", 9), 0.55, 0.78, 5.45, y0 + 1.85, -2.3, Math.PI / 2, -0.02);
  addWallPoster(w, posterTexture("safety", 4), 0.52, 0.75, 5.45, y0 + 1.8, -3.4, Math.PI / 2, 0.01);

  // office lighting: warm and sparse
  addFluorescent(w, 9.4, y0 + 3.15, -4.0, "office", { length: 1.3, intensity: 7, dim: 0.42, emergency: true });
  addFluorescent(w, 9.4, y0 + 3.15, -7.3, "office", { length: 1.3, intensity: 4, dim: 0.2, broken: true });
  const warmLight = new THREE.PointLight(0xffdfb4, 8, 5.2, 1.9);
  warmLight.position.set(9.0, y0 + 2.4, -7.7);
  w.add(warmLight);

  // photocopier
  const copier = new THREE.Group();
  copier.add(makeRoundedBox(0.75, 0.95, 0.62, 0.03, w.materials.plasticWhite, 0, 0.475, 0, 2));
  copier.add(makeBox(0.7, 0.12, 0.55, w.materials.plasticDark, 0, 1.01, 0, 0.8));
  copier.add(makeBox(0.4, 0.05, 0.3, w.materials.black, 0, 1.08, 0.05, 0.5));
  copier.position.set(6.1, y0, -8.4);
  w.add(copier);
  w.addCollider(5.7, 6.5, y0, y0 + 1.1, -8.75, -8.05, "copier");

  // floor litter
  const rng = mulberry32ish(911);
  for (let i = 0; i < 10; i++) {
    const p = makePlane(0.1 + rng() * 0.1, 0.15 + rng() * 0.1, w.materials.paper, 5.7 + rng() * 7.4, y0 + 0.013, -8.8 + rng() * 6.8);
    p.rotation.x = -Math.PI / 2;
    p.rotation.z = rng() * 3;
    w.add(p);
  }

  // office plant, coat stand
  const coatStand = makeCylinder(0.025, 0.03, 1.8, w.materials.metalDark, 13.0, y0 + 0.9, -8.2, 8);
  w.add(coatStand);
  for (let i = 0; i < 3; i++) {
    const hook = makeCylinder(0.01, 0.01, 0.22, w.materials.metalRust, 13.0 + Math.cos(i * 2.1) * 0.1, y0 + 1.65, -8.2 + Math.sin(i * 2.1) * 0.1, 6);
    hook.rotation.z = 0.8;
    hook.rotation.y = i * 2.1;
    w.add(hook);
  }
  const coat = makeRoundedBox(0.42, 0.9, 0.18, 0.06, w.materials.fabric, 13.08, y0 + 1.2, -8.24, 2);
  coat.rotation.y = 0.2;
  w.add(coat);

  // evidence drawer label / clue marker
  const labelTex = signTexture("2016 · 11 · 03", {
    width: 512,
    height: 128,
    bg: "#b9b19e",
    fg: "#413b31",
    border: false,
    font: '500 47px "Songti SC", serif',
    aged: true,
  });
  const label = makePlane(0.56, 0.14, makePosterMaterial(labelTex), 10.8, y0 + 0.9, -6.76);
  label.rotation.x = -Math.PI / 2;
  w.add(label);
}

function buildSecondFloor(w: World) {
  const y0 = FLOOR;
  const y1 = 7.0;
  // corridor walls
  wallX(w, -1.6, -16, 16, y0, y1, [
    { x: 8.2, width: 1.18 },
    { x: -9.6, width: 1.08 },
    { x: 0.4, width: 1.08 },
  ], { face: 1, tile: false, tag: "corridor2-north" });
  wallX(w, 1.6, -16, 16, y0, y1, [
    { x: -6.0, width: 1.05 },
    { x: 3.0, width: 1.05 },
    { x: 12.0, width: 1.05 },
  ], { face: -1, tile: false, tag: "corridor2-south" });

  // fake doors, all locked
  for (const [x, label] of [
    [-9.6, "205"],
    [0.4, "206"],
  ] as const) {
    w.addDoor({
      id: `fake2f-${label}`,
      x: x - 0.54,
      z: -1.45,
      width: 1.08,
      height: 2.15,
      glass: true,
      label,
      locked: true,
      y: y0,
    });
    addDoorPlate(w, label, "教师准备室", x, y0 + 2.32, -1.43);
  }
  for (const [x, label] of [
    [-6.0, "201"],
    [3.0, "202"],
    [12.0, "203"],
  ] as const) {
    w.addDoor({
      id: `fake2f-${label}`,
      x: x + 0.525,
      z: 1.45,
      rotationY: Math.PI,
      width: 1.05,
      height: 2.15,
      glass: true,
      label,
      locked: true,
      y: y0,
    });
    addDoorPlate(w, label, "高二年级教室", x, y0 + 2.32, 1.43, Math.PI);
  }

  // corridor lighting: dim, half broken
  addFluorescent(w, -11.0, y0 + 3.1, 0, "corridor2", { length: 1.4, intensity: 14, dim: 0.4 });
  addFluorescent(w, -2.0, y0 + 3.1, 0, "corridor2", { length: 1.4, intensity: 11, dim: 0.35, broken: true });
  addFluorescent(w, 6.2, y0 + 3.1, 0, "corridor2", { length: 1.4, intensity: 12, dim: 0.4 });
  addFluorescent(w, 13.6, y0 + 3.1, 0, "corridor2", { length: 1.4, intensity: 10, dim: 0.3, broken: true });
  const endLight = new THREE.PointLight(0x77939a, 10, 8, 2);
  endLight.position.set(15.2, y0 + 2.2, 0);
  w.add(endLight);

  // wall furniture
  const clock = createWallClock(w.materials);
  clock.position.set(4.5, y0 + 2.3, -1.43);
  clock.rotation.y = 0;
  w.add(clock);
  w.refs.clock2 = clock;
  addDoorPlate(w, "二层", "SECOND FLOOR", -14.8, y0 + 2.7, 1.42, Math.PI);
  w.addExitSign(-15.85, y0 + 2.78, 1.25, Math.PI / 2);
  w.addExitSign(15.2, y0 + 2.78, 0, -Math.PI / 2);
  addEmergencyLamp(w, -14.8, y0 + 2.55, 1.43, Math.PI);
  w.addHotspot("office-door", w.doors.get("office-door")?.leaf ?? new THREE.Group());

  // notice board with altered posters (normal)
  const board = createNoticeBoard(w.materials, 2.2, 1.15, [
    { texture: posterTexture("missing", 2), x: -0.5, y: 0.03, w: 0.67, h: 0.89, rot: -0.01 },
    { texture: posterTexture("exam", 7), x: 0.3, y: 0.02, w: 0.52, h: 0.69, rot: 0.02 },
    { texture: posterTexture("notice", 5), x: 0.83, y: 0.05, w: 0.42, h: 0.63, rot: -0.02 },
  ]);
  board.position.set(12.0, y0 + 1.58, -1.42);
  w.add(board);
  addWallPoster(w, posterTexture("safety", 6), 0.55, 0.8, -4.6, y0 + 1.65, -1.42, 0, -0.015);
  addWallPoster(w, posterTexture("club", 8), 0.55, 0.79, 11.6, y0 + 1.7, 1.42, Math.PI, 0.01);

  // water dispenser + fire hose
  const dispenser = createWaterDispenser(w.materials);
  dispenser.position.set(14.6, y0, -1.12);
  w.add(dispenser);
  w.addCollider(14.35, 14.85, y0, y0 + 1.7, -1.37, -0.87, "dispenser");
  const hose = createFireHoseCabinet(w.materials);
  hose.position.set(-13.0, y0, 1.42);
  hose.rotation.y = Math.PI;
  w.add(hose);
  const extinguisher = createFireExtinguisher(w.materials);
  extinguisher.position.set(13.4, y0, -1.32);
  w.add(extinguisher);

  // floor safety strip toward stairwell
  const strip = createSafetyStrip(w.materials, 1.8);
  strip.position.set(-16.4, y0 + 0.013, 0.72);
  strip.rotation.y = Math.PI / 2;
  w.add(strip);

  // doors to stairwell top
  w.addDoor({
    id: "stairtop-door",
    x: -16.02,
    z: 0.86,
    rotationY: Math.PI / 2,
    width: 0.8,
    height: 2.1,
    metal: true,
    glass: true,
    label: "楼梯间",
    open: true,
    frame: false,
    y: y0,
  });

  // extra corridor clutter / paper
  const rng = mulberry32ish(881);
  for (let i = 0; i < 8; i++) {
    const p = makePlane(0.12 + rng() * 0.12, 0.16 + rng() * 0.1, w.materials.paper, -12 + rng() * 26, y0 + 0.015, -1.1 + rng() * 2.2);
    p.rotation.x = -Math.PI / 2;
    p.rotation.z = rng() * 3;
    w.add(p);
  }

  // anomaly labels / props hidden initially
  const anomaly = new THREE.Group();
  anomaly.visible = false;
  const label303 = addDoorPlateVisual(w, "303", "高二（3）班", -9.6, y0 + 2.32, -1.4);
  label303.material = label303.material;
  anomaly.add(label303);
  const label303b = addDoorPlateVisual(w, "303", "高二（3）班", 0.4, y0 + 2.32, -1.4);
  anomaly.add(label303b);
  const label303c = addDoorPlateVisual(w, "303", "高二（3）班", 12.0, y0 + 2.32, 1.4);
  label303c.rotation.y = Math.PI;
  anomaly.add(label303c);
  // long wet handprints
  const handTex = makeHandprintTexture();
  for (const [x, y, z, rot] of [
    [-3.1, y0 + 1.25, -1.42, 0],
    [5.7, y0 + 1.1, 1.42, Math.PI],
    [10.2, y0 + 1.55, -1.42, 0],
  ] as const) {
    const hand = makePlane(0.22, 0.42, new THREE.MeshBasicMaterial({
      map: handTex,
      transparent: true,
      opacity: 0.25,
      depthWrite: false,
    }), x, y, z);
    hand.rotation.y = rot;
    anomaly.add(hand);
  }
  w.add(anomaly);
  w.refs.anomalyCorridor = anomaly;

  // anomalous red wall light, off until the return
  const red = new THREE.PointLight(0x8f2c1e, 0, 10, 1.5);
  red.visible = false;
  red.position.set(0, y0 + 2.6, 0);
  w.scene.add(red);
  w.refs.anomalyLight = red;
  const red2 = new THREE.PointLight(0x6d1c15, 0, 8, 1.5);
  red2.visible = false;
  red2.position.set(11, y0 + 2.2, 0);
  w.scene.add(red2);
  w.refs.anomalyLight2 = red2;
}

function addDoorPlateVisual(w: World, text: string, sub: string, x: number, y: number, z: number) {
  const tex = signTexture(text, {
    width: 384,
    height: 144,
    bg: "#b5af9f",
    fg: "#39342b",
    sub,
    font: '600 52px "Songti SC", serif',
    aged: true,
  });
  const plane = makePlane(0.46, 0.17, makeSignMaterial(tex), x, y, z);
  w.add(plane);
  return plane;
}

function makeHandprintTexture() {
  const c = document.createElement("canvas");
  c.width = 128;
  c.height = 256;
  const ctx = c.getContext("2d")!;
  ctx.clearRect(0, 0, 128, 256);
  ctx.fillStyle = "rgba(35,18,15,0.75)";
  ctx.beginPath();
  ctx.ellipse(64, 168, 35, 55, 0.04, 0, Math.PI * 2);
  ctx.fill();
  for (let i = 0; i < 4; i++) {
    ctx.save();
    ctx.translate(38 + i * 18, 106);
    ctx.rotate((i - 1.5) * 0.11);
    ctx.beginPath();
    ctx.ellipse(0, 0, 8, 46 - Math.abs(i - 1.5) * 7, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  ctx.save();
  ctx.translate(25, 154);
  ctx.rotate(-0.7);
  ctx.beginPath();
  ctx.ellipse(0, 0, 9, 32, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  // drips
  for (let i = 0; i < 4; i++) {
    ctx.fillRect(42 + i * 13, 208, 3, 20 + i * 10);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}


function addStairRail(w: World, x0: number, x1: number, z: number, y0: number, y1: number) {
  const length = Math.hypot(x1 - x0, y1 - y0);
  const posts = 9;
  for (let i = 0; i <= posts; i++) {
    const t = i / posts;
    const x = x0 + (x1 - x0) * t;
    const base = y0 + (y1 - y0) * t;
    const post = makeCylinder(0.018, 0.022, 1.0, w.materials.metalDark, x, base + 0.5, z, 8);
    w.add(post);
  }
  for (const offset of [1.03, 0.58]) {
    const a = new THREE.Vector3(x0, y0 + offset, z);
    const b = new THREE.Vector3(x1, y1 + offset, z);
    const mid = a.clone().add(b).multiplyScalar(0.5);
    const rail = makeCylinder(offset > 1 ? 0.028 : 0.017, offset > 1 ? 0.028 : 0.017, length, offset > 1 ? w.materials.chrome : w.materials.metalDark, mid.x, mid.y, mid.z, 8);
    rail.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize());
    w.add(rail);
  }
}

function addFlatRail(w: World, x0: number, x1: number, y: number, z: number) {
  const length = Math.abs(x1 - x0);
  for (let i = 0; i <= 4; i++) {
    const x = x0 + (x1 - x0) * (i / 4);
    w.add(makeCylinder(0.018, 0.022, 1.0, w.materials.metalDark, x, y + 0.5, z, 8));
  }
  const rail = makeCylinder(0.028, 0.028, length, w.materials.chrome, (x0 + x1) / 2, y + 1.03, z, 8);
  rail.rotation.z = Math.PI / 2;
  w.add(rail);
  const rail2 = makeCylinder(0.017, 0.017, length, w.materials.metalDark, (x0 + x1) / 2, y + 0.58, z, 8);
  rail2.rotation.z = Math.PI / 2;
  w.add(rail2);
}

function buildStairwell(w: World) {
  const s = LAYOUT.stairwell;
  const y0 = 0;
  const y1 = 7.0;
  // enclosing walls
  wallZ(w, -23.15, s.zMin, s.zMax, 0, y1, [], { face: 1, tile: false, tag: "stair-west" });
  wallX(w, s.zMin - 0.12, s.xMin, -16, 0, y1, [], { face: 1, tile: false, tag: "stair-north" });
  wallX(w, s.zMax + 0.12, s.xMin, -16, 0, y1, [], { face: -1, tile: false, tag: "stair-south" });

  // Wall at x=-16 is split at the two levels and leaves two separate openings:
  // ground floor entry at z ~ -0.7; upper floor exit at z ~ +0.7.
  // 1F
  wallZ(w, -16, s.zMin, -1.35, 0, FLOOR, [], { face: 1, tile: false, tag: "stair-divider" });
  wallZ(w, -16, -0.02, s.zMax, 0, FLOOR, [], { face: 1, tile: false, tag: "stair-divider" });
  // header above ground entry
  box(w, 0.28, FLOOR - 2.2, 1.33, w.materials.wallPaint, -16, 2.2 + (FLOOR - 2.2) / 2, -0.685, 2);
  w.addCollider(-16.14, -15.86, 2.2, FLOOR, -1.35, -0.02, "header");
  // 2F
  wallZ(w, -16, s.zMin, 0.0, FLOOR, y1, [], { face: 1, tile: false, tag: "stair-divider" });
  wallZ(w, -16, 1.38, s.zMax, FLOOR, y1, [], { face: 1, tile: false, tag: "stair-divider" });
  box(w, 0.28, y1 - FLOOR - 2.2, 1.38, w.materials.wallPaint, -16, FLOOR + 2.2 + (y1 - FLOOR - 2.2) / 2, 0.69, 2);
  w.addCollider(-16.14, -15.86, FLOOR + 2.2, y1, 0.0, 1.38, "header");

  // stair hall floor under the flights
  addFloorArea(w, s.xMin, -16, s.zMin, s.zMax, 0.0, false);
  // landing
  const landing = makeBox(s.landingXMax - s.landingXMin, 0.22, s.flightAZMax - s.flightAZMin + 4.65, w.materials.concrete, (s.landingXMin + s.landingXMax) / 2, s.rise - 0.11, 0, 1.2);
  w.add(landing);
  addFloorArea(w, s.landingXMin, s.landingXMax, -2.45, 2.45, s.rise, false);
  // stair masses
  addStairFlight(w, s.flightAxStart, s.flightAxEnd, s.flightAZMin, s.flightAZMax, 0, s.rise, 12);
  addStairFlight(w, s.flightBxStart, s.flightBxEnd, s.flightBZMin, s.flightBZMax, s.rise, s.rise, 12);
  // support wall under landing
  const support = makeBox(3.4, 1.7, 4.9, w.materials.concreteDark, -21.3, 0.85, 0, 1.5);
  w.add(support);
  w.addCollider(-23, -19.6, 0, 1.7, -2.45, 2.45, "stair-support");

  // railings, built around the actual stair slopes
  addStairRail(w, s.flightAxStart, s.flightAxEnd, s.flightAZMin, 0, s.rise);
  addStairRail(w, s.flightAxStart, s.flightAxEnd, s.flightAZMax, 0, s.rise);
  addStairRail(w, s.flightBxStart, s.flightBxEnd, s.flightBZMin, s.rise, s.rise * 2);
  addStairRail(w, s.flightBxStart, s.flightBxEnd, s.flightBZMax, s.rise, s.rise * 2);
  addFlatRail(w, s.landingXMin, s.landingXMax, s.rise, s.flightAZMin + 0.08);
  addFlatRail(w, s.landingXMin, s.landingXMax, s.rise, s.flightBZMax - 0.08);
  // invisible rail/edge collision: prevents stepping off the open side of the
  // staircase and falling between flights.
  for (const z of [s.flightAZMin, s.flightAZMax, s.flightBZMin, s.flightBZMax]) {
    w.addCollider(Math.min(s.flightAxStart, s.flightAxEnd), Math.max(s.flightAxStart, s.flightAxEnd), 0, 7.0, z - 0.045, z + 0.045, "stair-rail");
  }

  // add wall-mounted handrail
  for (const z of [s.flightAZMin + 0.04, s.flightBZMax - 0.04]) {
    const rail = makeCylinder(0.03, 0.03, 3.45, w.materials.chrome, -17.8, 1.3, z, 10);
    rail.rotation.z = Math.PI / 2 - 0.46;
    w.add(rail);
  }

  // emergency light at landing
  addEmergencyLamp(w, -22.8, 3.0, 0.0, Math.PI / 2);
  const emergency = new THREE.PointLight(0xe9d9b8, 14, 8.2, 1.7);
  emergency.position.set(-22.5, 2.9, 0);
  w.add(emergency);
  w.addFlickerLight(emergency, 14, "stairs", { flicker: 0.045 });

  // stairwell cold window in the west wall
  const stairWindow = createWindow(w.materials, 1.3, 1.7, { bars: true, nightGlass: true });
  stairWindow.position.set(s.xMin + 0.18, 3.4, 0);
  stairWindow.rotation.y = Math.PI / 2;
  w.add(stairWindow);
  const moonShaft = addSpotLight(w.scene, 0x7d9eaa, 80, 11, 0.4, 0.6, s.xMin + 0.6, 3.8, 0, -17.0, 1.2, 0);
  moonShaft.castShadow = false;
  w.addFlickerLight(moonShaft, 80, "stairs", { flicker: 0.01 });

  // stairwell signs / graffiti
  addDoorPlate(w, "楼梯间", "STAIRWELL", -15.9, 2.6, -0.68, Math.PI / 2);
  w.addExitSign(-15.85, 2.9, -0.68, Math.PI / 2);
  const graffitiMat = new THREE.MeshBasicMaterial({
    map: signTexture("02:17", {
      width: 320,
      height: 160,
      bg: "#8f8c7e",
      fg: "#6d231b",
      border: false,
      font: '300 78px "Arial Narrow", sans-serif',
      aged: false,
    }),
    transparent: true,
    opacity: 0.42,
    depthWrite: false,
  });
  const graffiti = makePlane(0.9, 0.45, graffitiMat, -22.9, 1.7, 1.2);
  graffiti.rotation.y = Math.PI / 2;
  w.add(graffiti);

  // chain across the upper flight to the third floor
  const chain = makeTube([
    new THREE.Vector3(-23.0, 4.0, -2.2),
    new THREE.Vector3(-21.2, 3.8, -2.2),
    new THREE.Vector3(-19.8, 4.0, -2.2),
    new THREE.Vector3(-18.2, 3.8, -2.2),
  ], 0.035, w.materials.metalRust, 30, 5);
  w.add(chain);
  const chainLock = makeBox(0.1, 0.14, 0.06, w.materials.metalRust, -21.1, 3.85, -2.2, 0.5);
  w.add(chainLock);

  // floor puddle + debris
  const puddle = new THREE.Mesh(new THREE.CircleGeometry(0.8, 24), w.materials.puddle);
  puddle.rotation.x = -Math.PI / 2;
  puddle.position.set(-17.1, 0.014, 0.0);
  puddle.scale.set(1, 0.5, 1);
  w.add(puddle);
  for (let i = 0; i < 8; i++) {
    const paper = makePlane(0.12, 0.15, w.materials.paper, -22.5 + Math.random() * 5.6, 0.016, -2 + Math.random() * 4);
    paper.rotation.x = -Math.PI / 2;
    paper.rotation.z = Math.random() * 3;
    w.add(paper);
  }

  // landing ceiling dim fixture
  const fixture = createFluorescentFixture(w.materials, 1.0, { emergency: true, broken: true });
  fixture.position.set(-21.0, 2.85, 0);
  fixture.rotation.y = Math.PI / 2;
  w.add(fixture);

  // chain-link gate at 3F (visual only, above the reachable stairs)
  const gateMat = w.materials.metalRust;
  for (let i = 0; i < 9; i++) {
    const bar = makeBox(0.028, 1.8, 0.028, gateMat, -22.9 + i * 0.27, 5.3, 1.8, 0.5);
    bar.rotation.z = 0.18;
    bar.rotation.y = 0.7;
    w.add(bar);
  }
}

function buildCorridorDetails(w: World) {
  // floor line marking
  const stripe = new THREE.MeshBasicMaterial({ color: 0x7f7d6d, transparent: true, opacity: 0.1 });
  const line = makePlane(30, 0.06, stripe, 0, 0.013, 0.0);
  line.rotation.x = -Math.PI / 2;
  w.add(line);

  // corridor ceiling details
  const positions = [-13.5, -8.0, -2.5, 3.0, 8.5, 14.0];
  for (let i = 0; i < positions.length; i++) {
    addCeilingVent(w, positions[i] + 2.2, 0.5, 3.285, Math.PI / 2);
  }
  addPipeRun(w, -16.6, 1.15, 3.12, 32, "x", 0.025);
  // light fixtures
  addFluorescent(w, -13.6, 3.14, 0, "corridor1", { length: 1.4, intensity: 14, dim: 0.55 });
  addFluorescent(w, -7.0, 3.14, 0, "corridor1", { length: 1.4, intensity: 8, dim: 0.4, broken: true });
  addFluorescent(w, -0.3, 3.14, 0, "corridor1", { length: 1.4, intensity: 17, dim: 0.7 });
  addFluorescent(w, 6.4, 3.14, 0, "corridor1", { length: 1.4, intensity: 6, dim: 0.28, emergency: true });
  addFluorescent(w, 13.0, 3.14, 0, "corridor1", { length: 1.4, intensity: 14, dim: 0.52 });

  // emergency lights + exit signs
  addEmergencyLamp(w, -15.6, 2.72, -1.38, 0);
  addEmergencyLamp(w, 15.6, 2.72, 1.38, Math.PI);
  w.addExitSign(-15.8, 2.92, 1.18, Math.PI / 2);
  w.addExitSign(15.85, 2.92, -0.8, -Math.PI / 2);
  addDoorPlate(w, "一层", "FIRST FLOOR", 15.5, 2.7, 1.42, Math.PI);

  // wall clock
  const clock = createWallClock(w.materials);
  clock.position.set(4.6, 2.38, -1.42);
  w.add(clock);
  w.refs.clock1 = clock;

  // classroom door plates and doors 101/102
  w.addDoor({
    id: "class101-door",
    x: -10.94,
    z: -1.45,
    width: 1.08,
    height: 2.15,
    glass: true,
    label: "101",
    locked: true,
  });
  addDoorPlate(w, "101", "高二（1）班", -10.4, 2.42, -1.43);
  w.addDoor({
    id: "class102-door",
    x: -0.14,
    z: -1.45,
    width: 1.08,
    height: 2.15,
    glass: true,
    label: "102",
    locked: true,
  });
  addDoorPlate(w, "102", "高二（2）班", 0.4, 2.42, -1.43);
  w.addDoor({
    id: "broadcast-door",
    x: -11.54,
    z: 1.45,
    rotationY: Math.PI,
    width: 1.08,
    height: 2.15,
    glass: true,
    label: "广播室",
    locked: true,
  });
  addDoorPlate(w, "广播室", "BROADCAST", -11.0, 2.42, 1.43, Math.PI);
  w.addDoor({
    id: "storage-door",
    x: 11.86,
    z: 1.45,
    rotationY: Math.PI,
    width: 1.02,
    height: 2.12,
    metal: true,
    label: "器材室",
    locked: true,
  });
  addDoorPlate(w, "器材室", "EQUIPMENT", 12.4, 2.4, 1.43, Math.PI);

  // notice board and posters
  const board = createNoticeBoard(w.materials, 2.3, 1.15, [
    { texture: posterTexture("exam", 4), x: -0.6, y: 0.02, w: 0.65, h: 0.88, rot: -0.01 },
    { texture: posterTexture("notice", 1), x: 0.2, y: 0.05, w: 0.56, h: 0.78, rot: 0.02 },
    { texture: posterTexture("missing", 2), x: 0.78, y: 0.01, w: 0.43, h: 0.65, rot: -0.01 },
  ]);
  board.position.set(-4.2, 1.58, -1.42);
  w.add(board);
  w.addHotspot("corridor-notice", board);
  addWallPoster(w, posterTexture("safety", 3), 0.62, 0.9, 3.9, 1.7, -1.42, 0, 0.01);
  addWallPoster(w, posterTexture("club", 6), 0.55, 0.8, 12.0, 1.7, -1.42, 0, -0.01);
  addWallPoster(w, posterTexture("notice", 8), 0.55, 0.78, 7.7, 1.75, 1.42, Math.PI, 0.015);

  // water dispenser and fire equipment
  const dispenser = createWaterDispenser(w.materials);
  dispenser.position.set(15.3, 0, -1.14);
  w.add(dispenser);
  w.addCollider(15.05, 15.55, 0, 1.7, -1.39, -0.89, "dispenser");
  const hose = createFireHoseCabinet(w.materials);
  hose.position.set(-2.9, 0, 1.42);
  hose.rotation.y = Math.PI;
  w.add(hose);
  const ext = createFireExtinguisher(w.materials);
  ext.position.set(14.5, 0, 1.32);
  w.add(ext);
  const bin = createTrashBin(w.materials, "metal");
  bin.position.set(7.0, 0, -1.05);
  w.add(bin);
  const bin2 = createTrashBin(w.materials, "plastic");
  bin2.position.set(-8.7, 0, 1.05);
  bin2.rotation.y = 0.3;
  w.add(bin2);

  // PA speaker near lobby
  const pa = new THREE.Group();
  const horn = makeCylinder(0.18, 0.08, 0.26, w.materials.plasticDark, 0, 0, 0, 16);
  horn.rotation.z = Math.PI / 2;
  pa.add(horn);
  pa.position.set(4.95, 2.9, 1.25);
  pa.rotation.y = -Math.PI / 2;
  w.add(pa);

  // wet trail from entrance into corridor
  const trailMat = new THREE.MeshBasicMaterial({ color: 0x0c1414, transparent: true, opacity: 0.16, depthWrite: false });
  for (let i = 0; i < 5; i++) {
    const patch = new THREE.Mesh(new THREE.CircleGeometry(0.3 + i * 0.05, 12), trailMat);
    patch.rotation.x = -Math.PI / 2;
    patch.position.set(0.2 + Math.sin(i) * 0.3, 0.016, 6.2 - i * 1.25);
    patch.scale.set(1, 0.5, 1);
    w.add(patch);
  }

  // loose papers / dust
  const rng = mulberry32ish(333);
  for (let i = 0; i < 18; i++) {
    const p = makePlane(0.1 + rng() * 0.15, 0.14 + rng() * 0.15, w.materials.paper, -14 + rng() * 28, 0.015, -1.2 + rng() * 2.4);
    p.rotation.x = -Math.PI / 2;
    p.rotation.z = rng() * Math.PI;
    w.add(p);
  }

  // handrail along one wall
  const handrail = makeCylinder(0.023, 0.023, 19, w.materials.chrome, -4.5, 0.96, 1.36, 10);
  handrail.rotation.z = Math.PI / 2;
  w.add(handrail);
  for (let i = 0; i < 8; i++) {
    const bracket = makeBox(0.03, 0.03, 0.1, w.materials.metalDark, -13.3 + i * 2.5, 0.96, 1.39, 0.4);
    w.add(bracket);
  }

  // safety strips at stair entrance
  const strip = createSafetyStrip(w.materials, 1.4);
  strip.position.set(-15.1, 0.014, -0.68);
  strip.rotation.y = Math.PI / 2;
  w.add(strip);

  // anomaly block (main exit shutter) hidden initially
  const shutter = new THREE.Group();
  const shutterMat = new THREE.MeshStandardMaterial({ color: 0x252b27, roughness: 0.82, metalness: 0.2 });
  const shutterPanel = makeBox(2.9, 2.6, 0.1, shutterMat, 0, 1.3, 0, 1.5);
  shutter.add(shutterPanel);
  for (let i = 0; i < 14; i++) {
    shutter.add(makeBox(2.85, 0.04, 0.025, w.materials.metalDark, 0, 0.07 + i * 0.185, -0.06, 0.5));
  }
  // hazard strip
  const yellow = new THREE.MeshStandardMaterial({ color: 0x9b7a2a, roughness: 0.8 });
  const blackHazard = new THREE.MeshStandardMaterial({ color: 0x151715, roughness: 0.9 });
  for (let i = 0; i < 8; i++) {
    const strip = makeBox(0.28, 0.22, 0.03, i % 2 ? yellow : blackHazard, -1.25 + i * 0.36, 0.18, -0.08, 0.4);
    strip.rotation.z = 0.35;
    shutter.add(strip);
  }
  const sealTex = signTexture("封 锁", {
    width: 512,
    height: 240,
    bg: "#a09a89",
    fg: "#711f18",
    sub: "DO NOT ENTER",
    font: '600 80px "Songti SC", serif',
    aged: false,
  });
  const seal = makePlane(0.72, 0.34, new THREE.MeshBasicMaterial({ map: sealTex, transparent: true }), 0, 1.55, -0.08);
  seal.rotation.y = Math.PI;
  shutter.add(seal);
  shutter.position.set(0, 0, 8.08);
  shutter.visible = false;

  // ---- material / light detailing -------------------------------------
  // A thin polished layer on the corridor floor catches the fluorescent
  // highlights and makes the long perspective feel damp, not matte.
  const gloss = makeBox(31.8, 0.012, 2.72, w.materials.floorGloss, 0, 0.013, 0, 2.4);
  gloss.castShadow = false;
  gloss.receiveShadow = true;
  w.add(gloss);
  const gloss2 = makeBox(31.8, 0.012, 2.72, w.materials.floorGloss, 0, FLOOR + 0.013, 0, 2.4);
  gloss2.castShadow = false;
  gloss2.receiveShadow = true;
  w.add(gloss2);

  // chair-rail / ceramic dado trim segments (kept off the door leaves)
  const trimSegments = [
    [-16, -11.0, -1.43, 0],
    [-9.74, -0.26, -1.43, 0],
    [1.06, 8.74, -1.43, 0],
    [10.06, 16, -1.43, 0],
    [-16, -11.58, 1.43, Math.PI],
    [-10.42, -4.2, 1.43, Math.PI],
    [4.2, 11.33, 1.43, Math.PI],
    [12.87, 16, 1.43, Math.PI],
  ];
  for (const [a, b, z] of trimSegments) {
    const trim = makeBox(b - a, 0.035, 0.035, w.materials.metalRust, (a + b) / 2, 1.09, z, 1.2);
    trim.castShadow = false;
    w.add(trim);
  }
  // vertical seams break up the long plaster expanses
  for (const x of [-14.4, -5.1, 4.9, 11.8]) {
    for (const z of [-1.425, 1.425]) {
      const seam = makeBox(0.012, 3.1, 0.018, w.materials.concreteDark, x, 1.65, z, 0.6);
      seam.castShadow = false;
      w.add(seam);
    }
  }
  // Pooled light is added as cheap additive decals rather than extra lights.
  for (const [x, z, intensity] of [
    [-13.6, 0, 0.15],
    [-0.3, 0, 0.12],
    [6.4, 0, 0.06],
    [13.0, 0, 0.12],
  ]) {
    const pool = new THREE.Mesh(
      new THREE.PlaneGeometry(4.6, 3.3),
      new THREE.MeshBasicMaterial({
        map: radialGlowTexture(`rgba(178,198,190,${intensity})`, "rgba(178,198,190,0)"),
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        opacity: 0.75,
      })
    );
    pool.rotation.x = -Math.PI / 2;
    pool.position.set(x, 0.025, z);
    pool.renderOrder = 2;
    w.add(pool);
  }
  // wall-mounted services
  const alarm = makeRoundedBox(0.16, 0.22, 0.06, 0.01, w.materials.redPaint, 1.7, 1.55, -1.42, 1);
  w.add(alarm);
  const alarmLight = new THREE.Mesh(new THREE.SphereGeometry(0.025, 8, 6), new THREE.MeshBasicMaterial({ color: 0x8f2f25 }));
  alarmLight.position.set(1.7, 1.55, -1.38);
  w.add(alarmLight);
  for (const [x, y, z] of [[1.1, 1.32, -1.425], [7.55, 1.32, -1.425], [-2.3, 1.32, 1.425]]) {
    w.add(makeBox(0.11, 0.16, 0.02, w.materials.plasticWhite, x, y, z, 0.5));
    w.add(makeBox(0.035, 0.055, 0.015, w.materials.plasticDark, x, y + 0.01, z + (z < 0 ? 0.012 : -0.012), 0.2));
  }
  // low skirting scuffs
  for (let i = 0; i < 12; i++) {
    const scuff = makePlane(0.35 + Math.random() * 0.7, 0.05 + Math.random() * 0.08, new THREE.MeshBasicMaterial({
      color: 0x101410,
      transparent: true,
      opacity: 0.12,
      depthWrite: false,
    }), -14 + Math.random() * 28, 0.15 + Math.random() * 0.4, Math.random() > 0.5 ? -1.41 : 1.41);
    if (scuff.position.z > 0) scuff.rotation.y = Math.PI;
    w.add(scuff);
  }
  w.add(shutter);
  w.refs.anomalyShutter = shutter;
}

function addClassroom101Hint(w: World) {
  const room = LAYOUT.rooms.classroom101;
  buildClassroomShell(w, room);
  addCeilingTileArea(w, room.xMin, room.xMax, room.zMin, room.zMax, 3.32);
  // just enough desks to read through the glass, all dark
  for (let r = 0; r < 3; r++) {
    for (let c = 0; c < 3; c++) {
      const desk = createDesk(w.materials, 0);
      desk.position.set(room.xMin + 1.4 + c * 1.95, 0, -3.2 - r * 1.7);
      w.add(desk);
      const chair = createChair(w.materials, c + r);
      chair.position.set(room.xMin + 1.4 + c * 1.95, 0, -2.64 - r * 1.7);
      w.add(chair);
    }
  }
  const window = createWindow(w.materials, 1.8, 1.4, { curtain: true, nightGlass: true });
  window.position.set((room.xMin + room.xMax) / 2, 1.9, room.zMin + 0.12);
  w.add(window);
  // faint emergency glow
  const light = new THREE.PointLight(0x5d726c, 2.2, 6, 2);
  light.position.set((room.xMin + room.xMax) / 2, 2.5, room.zMax - 1);
  w.add(light);
}

export function buildInterior(w: World) {
  buildFloorsAndCeilings(w);
  buildFirstFloorWalls(w);
  buildClassroomShell(w, LAYOUT.rooms.classroom102);
  addCeilingTileArea(w, LAYOUT.rooms.classroom102.xMin, LAYOUT.rooms.classroom102.xMax, LAYOUT.rooms.classroom102.zMin, LAYOUT.rooms.classroom102.zMax, 3.32);
  addClassroom101Hint(w);
  buildClassroom103(w);
  buildLobby(w);
  buildCorridorDetails(w);
  buildStairwell(w);
  buildSecondFloor(w);
  buildOffice(w);

  // triggers
  w.addTrigger("enter-lobby", -4.1, 4.1, 5.8, 7.9, () => {}, { once: true, minY: -1, maxY: 2 });
  w.addTrigger("to-2f", -16.2, -15.5, 0.1, 1.4, () => {}, { once: true, minY: 3.4, maxY: 4.5 });
  w.addTrigger("in-office", 5.3, 13.8, -9.1, -1.5, () => {}, { once: true, minY: 3.4, maxY: 4.6 });
}

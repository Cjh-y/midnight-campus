import * as THREE from "three";
import { makeBox, makeCylinder, makePlane, makeRoundedBox, makeTube } from "./geometry";
import type { Materials } from "./materials";
import { makePosterMaterial, makeSignMaterial } from "./materials";
import {
  paperTexture,
  photoTexture,
  posterTexture,
  radialGlowTexture,
  signTexture,
} from "./textures";

let paperMat: THREE.MeshStandardMaterial | null = null;
function sharedPaper(m: Materials) {
  if (!paperMat) paperMat = m.paper;
  return paperMat;
}

const bookMaterials = new Map<number, THREE.MeshStandardMaterial>();
function bookMaterial(color: number) {
  let mat = bookMaterials.get(color);
  if (!mat) {
    mat = new THREE.MeshStandardMaterial({ color, roughness: 0.8 });
    bookMaterials.set(color, mat);
  }
  return mat;
}

let graffitiMaterial: THREE.MeshBasicMaterial | null = null;
function deskGraffitiMaterial() {
  if (!graffitiMaterial) {
    graffitiMaterial = new THREE.MeshBasicMaterial({
      map: paperTexture(17),
      transparent: true,
      opacity: 0.14,
      depthWrite: false,
    });
  }
  return graffitiMaterial;
}

const foliageMaterials = new Map<string, THREE.MeshStandardMaterial>();
function foliageMaterial(key: string, color: number, roughness = 0.93) {
  let mat = foliageMaterials.get(key);
  if (!mat) {
    mat = new THREE.MeshStandardMaterial({ color, roughness });
    foliageMaterials.set(key, mat);
  }
  return mat;
}

const frameMaterials = new Map<number, THREE.MeshStandardMaterial>();
function bicycleFrameMaterial(color: number) {
  let mat = frameMaterials.get(color);
  if (!mat) {
    mat = new THREE.MeshStandardMaterial({ color, roughness: 0.52, metalness: 0.5 });
    frameMaterials.set(color, mat);
  }
  return mat;
}

/* ------------------------------------------------------------------ */
/* Doors                                                               */
/* ------------------------------------------------------------------ */

export interface DoorOptions {
  width?: number;
  height?: number;
  glass?: boolean;
  metal?: boolean;
  label?: string;
  labelSub?: string;
}

export interface DoorParts {
  root: THREE.Group;
  pivot: THREE.Group;
  leaf: THREE.Group;
  width: number;
  height: number;
}

export function createDoor(m: Materials, opts: DoorOptions = {}): DoorParts {
  const width = opts.width ?? 1.04;
  const height = opts.height ?? 2.15;
  const root = new THREE.Group();
  const pivot = new THREE.Group();
  const leaf = new THREE.Group();
  pivot.add(leaf);
  root.add(pivot);

  const doorMat = opts.metal ? m.metalDark : m.woodDoor;
  const slab = makeBox(width, height, 0.055, doorMat, width / 2, height / 2, 0, 1.2);
  slab.userData.isDoorLeaf = true;
  leaf.add(slab);

  // stiles and rails, with a little recess on both faces
  const trimMat = opts.metal ? m.metal : m.woodDark;
  for (const z of [-0.045, 0.045]) {
    const trimT = makeBox(width - 0.13, 0.055, 0.02, trimMat, width / 2, height - 0.18, z, 1);
    trimT.castShadow = false;
    leaf.add(trimT);
    const trimB = makeBox(width - 0.13, 0.055, 0.02, trimMat, width / 2, 0.23, z, 1);
    trimB.castShadow = false;
    leaf.add(trimB);
    const trimL = makeBox(0.055, height - 0.47, 0.02, trimMat, 0.12, height / 2, z, 1);
    trimL.castShadow = false;
    leaf.add(trimL);
    const trimR = makeBox(0.055, height - 0.47, 0.02, trimMat, width - 0.12, height / 2, z, 1);
    trimR.castShadow = false;
    leaf.add(trimR);
  }

  // upper glass window
  if (opts.glass) {
    for (const z of [-0.031, 0.031]) {
      const pane = makePlane(width - 0.28, 0.75, m.glass, width / 2, height - 0.61, z);
      pane.castShadow = false;
      leaf.add(pane);
    }
    const cross = makeBox(width - 0.28, 0.025, 0.035, trimMat, width / 2, height - 0.61, 0, 1);
    leaf.add(cross);
  }

  // handle + lock
  for (const z of [-0.075, 0.075]) {
    const base = makeCylinder(0.026, 0.026, 0.022, m.chrome, width - 0.13, 1.04, z, 10);
    base.rotation.x = Math.PI / 2;
    leaf.add(base);
    const lever = makeBox(0.15, 0.022, 0.025, m.chrome, width - 0.2, 1.04, z * 1.55, 1);
    lever.geometry.translate(0, 0, 0);
    leaf.add(lever);
  }
  const keyhole = makeCylinder(0.013, 0.013, 0.012, m.metalDark, width - 0.13, 0.88, 0.035, 8);
  keyhole.rotation.x = Math.PI / 2;
  leaf.add(keyhole);

  // hinges
  for (const y of [0.3, height / 2, height - 0.28]) {
    const hinge = makeCylinder(0.022, 0.022, 0.11, m.metalDark, 0.014, y, 0, 8);
    leaf.add(hinge);
  }

  // kick plate
  const kick = makeBox(width - 0.08, 0.18, 0.012, m.metal, width / 2, 0.14, 0.037, 1);
  leaf.add(kick);

  // door closer
  const closer = makeCylinder(0.028, 0.028, 0.3, m.metalDark, width - 0.26, height - 0.12, 0.055, 8);
  closer.rotation.z = Math.PI / 2;
  leaf.add(closer);
  const closerArm = makeBox(0.27, 0.018, 0.012, m.metal, width - 0.38, height - 0.13, 0.06, 1);
  leaf.add(closerArm);

  // label on the leaf
  if (opts.label) {
    const tex = signTexture(opts.label, {
      width: 320,
      height: 128,
      bg: "#d0cec2",
      fg: "#222725",
      sub: opts.labelSub,
      aged: true,
      border: false,
    });
    const mat = makeSignMaterial(tex);
    const label = makePlane(0.3, 0.12, mat, width / 2, height - 0.26, 0.034);
    label.castShadow = false;
    leaf.add(label);
  }

  leaf.traverse((o) => {
    if ((o as THREE.Mesh).isMesh) {
      o.castShadow = true;
      o.receiveShadow = true;
    }
  });

  return { root, pivot, leaf, width, height };
}

export function createDoorFrame(m: Materials, width: number, height: number) {
  const group = new THREE.Group();
  const mat = m.woodDark;
  const jamb = 0.08;
  const left = makeBox(jamb, height + 0.1, 0.19, mat, -width / 2 - jamb / 2, (height + 0.1) / 2, 0, 1);
  const right = makeBox(jamb, height + 0.1, 0.19, mat, width / 2 + jamb / 2, (height + 0.1) / 2, 0, 1);
  const top = makeBox(width + jamb * 2, 0.1, 0.19, mat, 0, height + 0.05, 0, 1);
  group.add(left, right, top);
  return group;
}

/* ------------------------------------------------------------------ */
/* Windows                                                             */
/* ------------------------------------------------------------------ */

export function createWindow(
  m: Materials,
  width = 1.8,
  height = 1.5,
  opts: { bars?: boolean; curtain?: boolean; nightGlass?: boolean; grime?: boolean } = {}
) {
  const group = new THREE.Group();
  const frameMat = m.plasticWhite;
  const frameW = 0.07;
  const depth = 0.14;
  const top = makeBox(width, frameW, depth, frameMat, 0, height / 2, 0, 1);
  const bottom = makeBox(width, frameW, depth, frameMat, 0, -height / 2, 0, 1);
  const left = makeBox(frameW, height, depth, frameMat, -width / 2, 0, 0, 1);
  const right = makeBox(frameW, height, depth, frameMat, width / 2, 0, 0, 1);
  group.add(top, bottom, left, right);

  const glassMat = opts.nightGlass === false ? m.glass : m.nightGlass;
  const glass = makePlane(width - frameW, height - frameW, glassMat, 0, 0, 0);
  glass.castShadow = false;
  group.add(glass);

  // transom + mullions
  const midH = makeBox(width - frameW * 2, 0.045, 0.07, frameMat, 0, 0.12, 0.02, 1);
  const midV = makeBox(0.045, height - frameW * 2, 0.07, frameMat, 0.2, 0, 0.02, 1);
  group.add(midH, midV);

  // sill
  const sill = makeBox(width + 0.24, 0.06, 0.31, m.concrete, 0, -height / 2 - 0.05, 0.08, 1);
  group.add(sill);

  // security bars on some windows
  if (opts.bars) {
    for (let i = -2; i <= 2; i++) {
      const bar = makeCylinder(0.012, 0.012, height + 0.1, m.metalDark, i * (width / 5), 0, 0.18, 8);
      group.add(bar);
    }
  }

  if (opts.curtain) {
    const curtainMat = new THREE.MeshStandardMaterial({
      color: 0x5e5f53,
      roughness: 0.98,
      side: THREE.DoubleSide,
    });
    const curtainL = makeBox(width * 0.28, height * 1.05, 0.035, curtainMat, -width * 0.27, -0.05, 0.26, 2);
    curtainL.rotation.z = -0.015;
    const curtainR = makeBox(width * 0.28, height * 1.05, 0.035, curtainMat, width * 0.27, -0.05, 0.26, 2);
    curtainR.rotation.z = 0.01;
    group.add(curtainL, curtainR);
    const rail = makeCylinder(0.018, 0.018, width + 0.2, m.metal, 0, height / 2 + 0.08, 0.26, 8);
    rail.rotation.z = Math.PI / 2;
    group.add(rail);
  }

  return group;
}

/* ------------------------------------------------------------------ */
/* Classroom furniture                                                 */
/* ------------------------------------------------------------------ */

export function createDesk(m: Materials, clutter = 0) {
  const g = new THREE.Group();
  const w = 1.15;
  const d = 0.58;
  const topH = 0.75;

  const top = makeRoundedBox(w, 0.045, d, 0.008, m.woodDesk, 0, topH, 0, 2);
  g.add(top);
  // edge band
  const edge = makeBox(w + 0.015, 0.022, 0.02, m.woodDark, 0, topH - 0.02, d / 2 - 0.01, 1);
  g.add(edge);

  const legMat = m.metalDark;
  for (const x of [-w / 2 + 0.07, w / 2 - 0.07]) {
    for (const z of [-d / 2 + 0.06, d / 2 - 0.06]) {
      const leg = makeBox(0.035, topH - 0.04, 0.035, legMat, x, (topH - 0.04) / 2, z, 1);
      g.add(leg);
      const foot = makeBox(0.055, 0.018, 0.055, m.rubber, x, 0.012, z, 1);
      g.add(foot);
    }
  }
  // crossbars
  g.add(makeBox(w - 0.15, 0.025, 0.025, legMat, 0, 0.2, -d / 2 + 0.06, 1));
  g.add(makeBox(w - 0.15, 0.025, 0.025, legMat, 0, 0.2, d / 2 - 0.06, 1));
  // book shelf
  const shelf = makeBox(w - 0.1, 0.02, d - 0.14, m.metal, 0, 0.46, 0, 1);
  g.add(shelf);
  // front modesty panel
  const panel = makeBox(w - 0.1, 0.28, 0.018, m.woodDesk, 0, 0.58, d / 2 - 0.06, 1);
  g.add(panel);

  // personal items / clutter
  if (clutter > 0) {
    const r = mulberry32ish(clutter * 57);
    if (clutter % 3 !== 0) {
      const book = makeBox(0.22, 0.035, 0.3, bookMaterial([0x6f3129, 0x2f4655, 0x4a4d36][clutter % 3]), -0.28 + r() * 0.15, topH + 0.04, 0.02, 0.6);
      book.rotation.y = (r() - 0.5) * 0.28;
      g.add(book);
      const pages = makeBox(0.205, 0.025, 0.285, m.paper, 0, 0, 0, 0.5);
      pages.position.copy(book.position);
      pages.position.y += 0.003;
      pages.rotation.copy(book.rotation);
      pages.translateX(0.006);
      g.add(pages);
    }
    if (r() > 0.4) {
      const sheet = makePlane(0.22, 0.29, m.paper, 0.28, topH + 0.025, -0.05);
      sheet.rotation.x = -Math.PI / 2;
      sheet.rotation.z = (r() - 0.5) * 0.8;
      g.add(sheet);
    }
    if (clutter === 2) {
      // pencil
      const pencil = makeCylinder(0.004, 0.004, 0.17, new THREE.MeshStandardMaterial({ color: 0xb8963f, roughness: 0.6 }), 0.2, topH + 0.03, 0.12, 6);
      pencil.rotation.z = Math.PI / 2;
      pencil.rotation.y = 0.5;
      g.add(pencil);
    }
    if (clutter === 4) {
      // scattered crumpled paper
      const paperBall = new THREE.Mesh(new THREE.IcosahedronGeometry(0.055, 0), m.paperCrumpled);
      paperBall.position.set(0.22, topH + 0.055, 0.08);
      paperBall.castShadow = true;
      g.add(paperBall);
    }
  }

  // graffiti / wear strips
  const mark = makePlane(0.21, 0.16, deskGraffitiMaterial(), 0.18, topH + 0.026, 0.16);
  mark.rotation.x = -Math.PI / 2;
  mark.rotation.z = 0.2;
  g.add(mark);

  return g;
}

export function createChair(m: Materials, index = 0) {
  const g = new THREE.Group();
  const seatH = 0.44;
  const seatW = 0.41;
  const seatD = 0.4;
  const frameMat = m.metalDark;
  const seatMat = index % 3 === 0 ? m.woodDark : m.plasticWhite;

  const seat = makeRoundedBox(seatW, 0.035, seatD, 0.012, seatMat, 0, seatH, 0, 2);
  g.add(seat);
  const back = makeRoundedBox(seatW, 0.2, 0.035, 0.012, seatMat, 0, seatH + 0.28, -seatD / 2 + 0.02, 2);
  back.rotation.x = -0.06;
  g.add(back);
  // back supports
  for (const x of [-0.16, 0.16]) {
    g.add(makeBox(0.025, 0.34, 0.025, frameMat, x, seatH + 0.14, -seatD / 2 + 0.02, 1));
  }
  for (const x of [-seatW / 2 + 0.035, seatW / 2 - 0.035]) {
    for (const z of [-seatD / 2 + 0.035, seatD / 2 - 0.035]) {
      const leg = makeBox(0.022, seatH, 0.022, frameMat, x, seatH / 2 - 0.01, z, 1);
      leg.rotation.x = z * 0.06;
      g.add(leg);
      g.add(makeBox(0.045, 0.016, 0.045, m.rubber, x, 0.008, z, 1));
    }
  }
  // stretcher
  g.add(makeBox(seatW - 0.06, 0.018, 0.018, frameMat, 0, 0.16, 0, 0.5));
  return g;
}

export function createDeskPair(m: Materials, variant = 0) {
  const g = new THREE.Group();
  const desk = createDesk(m, variant);
  g.add(desk);
  const chair = createChair(m, variant);
  chair.position.set((variant % 2 ? 1 : -1) * 0.12, 0, 0.56);
  g.add(chair);
  return g;
}

export function createBlackboard(m: Materials, width = 4.8, height = 2.2, lines: string[] = []) {
  const g = new THREE.Group();
  const boardMat = lines.length ? m.boardMaterial(lines) : m.chalkboard;
  // The chalk surface is a single UV-mapped plane. A boxed surface would tile
  // the chalk writing once per metre, which is exactly what a real blackboard
  // does not do.
  const backing = makeBox(width, height, 0.06, m.woodDark, 0, 0, -0.03, 100);
  g.add(backing);
  const board = makePlane(width, height, boardMat, 0, 0, 0.003);
  board.userData.isChalkboard = true;
  board.name = "chalk-surface";
  g.add(board);

  const frameMat = m.woodDark;
  g.add(makeBox(width + 0.16, 0.07, 0.1, frameMat, 0, height / 2 + 0.055, 0.015, 1));
  g.add(makeBox(width + 0.16, 0.07, 0.1, frameMat, 0, -height / 2 - 0.055, 0.015, 1));
  g.add(makeBox(0.07, height + 0.14, 0.1, frameMat, -width / 2 - 0.045, 0, 0.015, 1));
  g.add(makeBox(0.07, height + 0.14, 0.1, frameMat, width / 2 + 0.045, 0, 0.015, 1));

  // chalk tray
  const tray = makeBox(width + 0.2, 0.035, 0.14, m.metalDark, 0, -height / 2 - 0.12, 0.08, 1);
  g.add(tray);
  g.add(makeBox(width + 0.2, 0.08, 0.025, m.metalDark, 0, -height / 2 - 0.085, 0.15, 1));
  for (let i = 0; i < 4; i++) {
    const chalk = makeCylinder(0.007, 0.007, 0.075, m.plasticWhite, -width / 3 + i * 0.11, -height / 2 - 0.065, 0.09, 6);
    chalk.rotation.z = Math.PI / 2;
    g.add(chalk);
  }
  // eraser
  const eraser = makeBox(0.13, 0.035, 0.055, m.fabricBlue, 0.35, -height / 2 - 0.04, 0.1, 1);
  g.add(eraser);

  // chalk dust beneath
  const dust = new THREE.Mesh(
    new THREE.PlaneGeometry(1.1, 0.35),
    new THREE.MeshBasicMaterial({
      color: 0xd8d8cd,
      transparent: true,
      opacity: 0.07,
      depthWrite: false,
    })
  );
  dust.rotation.x = -Math.PI / 2;
  dust.position.set(0, -height / 2 - 0.16, 0.2);
  g.add(dust);

  return g;
}

export function createPodium(m: Materials) {
  const g = new THREE.Group();
  const body = makeBox(0.72, 1.05, 0.5, m.woodDark, 0, 0.525, 0, 1);
  g.add(body);
  const top = makeRoundedBox(0.84, 0.045, 0.58, 0.01, m.woodDesk, 0, 1.07, 0, 2);
  g.add(top);
  g.add(makeBox(0.58, 0.22, 0.02, m.woodDesk, 0, 0.63, 0.26, 1));
  const book = makeBox(0.28, 0.045, 0.36, m.fabricBlue, 0.16, 1.11, 0.04, 0.8);
  book.rotation.y = -0.15;
  g.add(book);
  // attendance book
  const attendance = makeBox(0.3, 0.035, 0.23, m.paper, -0.14, 1.11, 0.04, 0.8);
  attendance.rotation.y = 0.1;
  attendance.userData.interactRole = "attendance";
  g.add(attendance);
  // mug
  const mug = makeCylinder(0.04, 0.036, 0.09, m.plasticWhite, -0.25, 1.13, -0.12, 12);
  g.add(mug);
  return g;
}

/* ------------------------------------------------------------------ */
/* Fixtures and utility props                                          */
/* ------------------------------------------------------------------ */

export function createFluorescentFixture(
  m: Materials,
  length = 1.25,
  opts: { emergency?: boolean; broken?: boolean } = {}
) {
  const g = new THREE.Group();
  const housing = makeBox(length, 0.075, 0.24, m.metalDark, 0, 0, 0, 1);
  g.add(housing);
  const tubeMat = opts.emergency ? m.emergencyWhite : m.lightTube;
  for (const z of [-0.055, 0.055]) {
    const tube = makeCylinder(0.02, 0.02, length - 0.12, tubeMat, 0, -0.055, z, 8);
    tube.rotation.z = Math.PI / 2;
    tube.castShadow = false;
    g.add(tube);
  }
  const caps = makeBox(length + 0.02, 0.1, 0.26, m.plasticWhite, 0, 0, 0, 1);
  caps.scale.set(1.01, 1, 1.02);
  caps.visible = false;
  g.add(caps);
  if (opts.broken) {
    const tube = g.children[1] as THREE.Mesh;
    tube.visible = false;
  }
  return g;
}

export function createWallClock(m: Materials, time = "02:17") {
  const g = new THREE.Group();
  const rim = makeCylinder(0.23, 0.23, 0.055, m.metalDark, 0, 0, 0, 32);
  rim.rotation.x = Math.PI / 2;
  g.add(rim);
  const faceMat = new THREE.MeshStandardMaterial({ color: 0xcfccbd, roughness: 0.6 });
  const face = makeCylinder(0.205, 0.205, 0.058, faceMat, 0, 0, 0.005, 32);
  face.rotation.x = Math.PI / 2;
  g.add(face);

  // tick marks
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    const tick = makeBox(0.01, 0.025, 0.006, m.metalDark, Math.sin(a) * 0.165, Math.cos(a) * 0.165, 0.037, 1);
    tick.rotation.z = -a;
    tick.castShadow = false;
    g.add(tick);
  }
  // hands at 02:17
  const hourAngle = ((2 + 17 / 60) / 12) * Math.PI * 2;
  const minAngle = (17 / 60) * Math.PI * 2;
  const hour = makeBox(0.018, 0.09, 0.007, m.black, -Math.sin(hourAngle) * 0.04, Math.cos(hourAngle) * 0.04, 0.042, 1);
  hour.rotation.z = -hourAngle;
  hour.geometry.translate(0, 0.045, 0);
  g.add(hour);
  const minute = makeBox(0.011, 0.15, 0.007, m.black, -Math.sin(minAngle) * 0.06, Math.cos(minAngle) * 0.06, 0.045, 1);
  minute.rotation.z = -minAngle;
  minute.geometry.translate(0, 0.075, 0);
  g.add(minute);
  const pin = makeCylinder(0.012, 0.012, 0.01, m.redPaint, 0, 0, 0.05, 8);
  pin.rotation.x = Math.PI / 2;
  g.add(pin);

  const text = new THREE.Mesh(
    new THREE.PlaneGeometry(0.2, 0.04),
    new THREE.MeshBasicMaterial({
      map: signTexture(time, {
        width: 256,
        height: 48,
        bg: "#d8d3c3",
        fg: "#2e2f2a",
        border: false,
        aged: false,
        font: '500 27px "Arial Narrow", sans-serif',
      }),
      transparent: true,
    })
  );
  text.position.set(0, -0.08, 0.06);
  g.add(text);
  return g;
}

export function createWaterDispenser(m: Materials) {
  const g = new THREE.Group();
  const body = makeRoundedBox(0.4, 1.05, 0.42, 0.035, m.plasticWhite, 0, 0.525, 0, 3);
  g.add(body);
  const top = makeBox(0.38, 0.12, 0.4, m.plasticDark, 0, 1.1, 0, 1);
  g.add(top);
  const bottle = makeCylinder(0.16, 0.145, 0.5, m.glass, 0, 1.4, 0, 20);
  g.add(bottle);
  const bottle2 = makeCylinder(0.1, 0.1, 0.15, m.glass, 0, 1.15, 0, 16);
  g.add(bottle2);
  // taps
  for (const x of [-0.08, 0.08]) {
    const tap = makeCylinder(0.018, 0.018, 0.07, m.chrome, x, 0.8, 0.22, 8);
    tap.rotation.x = Math.PI / 2;
    g.add(tap);
    const lever = makeBox(0.025, 0.08, 0.025, m.chrome, x, 0.85, 0.25, 1);
    g.add(lever);
  }
  const tray = makeBox(0.3, 0.03, 0.12, m.metal, 0, 0.7, 0.23, 1);
  g.add(tray);
  const drip = makePlane(0.14, 0.06, new THREE.MeshBasicMaterial({ color: 0x2d3c3b, transparent: true, opacity: 0.15 }), 0, 0.12, 0.211);
  g.add(drip);
  return g;
}

export function createFireExtinguisher(m: Materials) {
  const g = new THREE.Group();
  const body = makeCylinder(0.075, 0.085, 0.48, m.redPaint, 0, 0.28, 0, 18);
  g.add(body);
  const neck = makeCylinder(0.036, 0.05, 0.08, m.metalDark, 0, 0.56, 0, 10);
  g.add(neck);
  const handle = makeBox(0.11, 0.025, 0.03, m.metalDark, 0, 0.62, 0, 1);
  g.add(handle);
  const nozzle = makeTube(
    [
      new THREE.Vector3(0.04, 0.6, 0),
      new THREE.Vector3(0.09, 0.52, 0.03),
      new THREE.Vector3(0.08, 0.4, 0.04),
    ],
    0.012,
    m.rubber,
    12,
    5
  );
  g.add(nozzle);
  const label = makePlane(0.1, 0.2, new THREE.MeshBasicMaterial({
    map: signTexture("灭火器", { width: 160, height: 320, bg: "#b42e27", fg: "#ede5d2", border: false, aged: false, font: '600 63px "PingFang SC", sans-serif' }),
  }), 0, 0.29, 0.085);
  label.castShadow = false;
  g.add(label);
  return g;
}

export function createFireHoseCabinet(m: Materials) {
  const g = new THREE.Group();
  const body = makeBox(0.7, 0.85, 0.22, m.redPaint, 0, 0.75, 0, 1);
  g.add(body);
  const glass = makePlane(0.57, 0.68, m.glass, 0, 0.78, 0.115);
  g.add(glass);
  const sign = makePlane(0.18, 0.08, new THREE.MeshBasicMaterial({
    map: signTexture("消火栓", { width: 300, height: 100, bg: "#ad2b23", fg: "#e7dfcc", border: false, aged: false, font: '600 47px "PingFang SC", sans-serif' }),
  }), 0, 1.24, 0.11);
  g.add(sign);
  // hose coil visible behind glass
  const coil = new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.035, 8, 24), m.plasticWhite);
  coil.position.set(0, 0.77, 0.03);
  g.add(coil);
  return g;
}

export function createTrashBin(m: Materials, kind: "metal" | "plastic" = "metal") {
  const g = new THREE.Group();
  if (kind === "metal") {
    const body = makeCylinder(0.18, 0.15, 0.48, m.metalDark, 0, 0.25, 0, 16);
    g.add(body);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.014, 6, 20), m.metal);
    rim.rotation.x = Math.PI / 2;
    rim.position.y = 0.49;
    g.add(rim);
    const bag = new THREE.Mesh(new THREE.CylinderGeometry(0.165, 0.12, 0.47, 12, 1, true), m.black);
    bag.position.y = 0.25;
    g.add(bag);
  } else {
    const body = makeRoundedBox(0.32, 0.44, 0.28, 0.03, m.plasticDark, 0, 0.22, 0, 2);
    g.add(body);
    const lid = makeBox(0.34, 0.035, 0.3, m.plasticDark, 0, 0.45, 0, 1);
    g.add(lid);
  }
  return g;
}

export function createNoticeBoard(
  m: Materials,
  width = 2.4,
  height = 1.3,
  posters: Array<{ texture: THREE.Texture; x: number; y: number; w: number; h: number; rot: number }>
) {
  const g = new THREE.Group();
  const back = makeBox(width, height, 0.06, m.woodDark, 0, 0, 0, 1.3);
  g.add(back);
  const cork = new THREE.MeshStandardMaterial({
    color: 0x79654c,
    roughness: 0.93,
    bumpMap: m.wood.bumpMap,
    bumpScale: 0.008,
  });
  const corkBack = makeBox(width - 0.09, height - 0.09, 0.015, cork, 0, 0, 0.037, 0.7);
  g.add(corkBack);
  const frame = m.metalDark;
  g.add(makeBox(width, 0.04, 0.08, frame, 0, height / 2, 0.025, 1));
  g.add(makeBox(width, 0.04, 0.08, frame, 0, -height / 2, 0.025, 1));
  g.add(makeBox(0.04, height, 0.08, frame, -width / 2, 0, 0.025, 1));
  g.add(makeBox(0.04, height, 0.08, frame, width / 2, 0, 0.025, 1));

  for (const p of posters) {
    const mat = makePosterMaterial(p.texture);
    const poster = makePlane(p.w, p.h, mat, p.x, p.y, 0.055);
    poster.rotation.z = p.rot;
    poster.castShadow = false;
    g.add(poster);
    // tape
    const tape = makePlane(0.08, 0.025, new THREE.MeshBasicMaterial({ color: 0xd2cbb4, transparent: true, opacity: 0.45 }), p.x - p.w / 2 + 0.1, p.y + p.h / 2 - 0.04, 0.058);
    tape.rotation.z = p.rot + 0.2;
    g.add(tape);
  }
  const glass = makePlane(width - 0.04, height - 0.04, m.glass, 0, 0, 0.07);
  glass.castShadow = false;
  g.add(glass);
  return g;
}

export function createBulletinBoard(m: Materials) {
  const g = new THREE.Group();
  const legs = m.metalDark;
  for (const x of [-0.8, 0.8]) {
    const leg = makeBox(0.06, 1.9, 0.06, legs, x, 0.95, 0, 1);
    g.add(leg);
  }
  const board = makeBox(1.9, 1.15, 0.08, m.metalDark, 0, 1.42, 0, 1.2);
  g.add(board);
  const surface = new THREE.MeshStandardMaterial({ color: 0x6d6659, roughness: 0.92 });
  g.add(makeBox(1.78, 1.03, 0.015, surface, 0, 1.42, 0.05, 1));
  const posters = [
    posterTexture("missing", 2),
    posterTexture("exam", 5),
    posterTexture("notice", 8),
    posterTexture("club", 4),
  ];
  const placements = [
    [-0.53, 1.48, 0.42, 0.59, -0.04],
    [0.02, 1.55, 0.34, 0.47, 0.035],
    [0.5, 1.4, 0.32, 0.44, -0.012],
    [-0.35, 1.21, 0.28, 0.39, 0.02],
  ];
  placements.forEach((p, i) => {
    const poster = makePlane(p[2], p[3], makePosterMaterial(posters[i]), p[0], p[1], 0.062);
    poster.rotation.z = p[4];
    g.add(poster);
  });
  const glass = makePlane(1.8, 1.05, m.glass, 0, 1.42, 0.068);
  g.add(glass);
  const headerMat = makeSignMaterial(
    signTexture("校园公告", {
      width: 512,
      height: 96,
      bg: "#24372f",
      fg: "#d6d1bf",
      border: false,
      font: '500 48px "Songti SC", serif',
      sub: "CAMPUS NOTICE",
    })
  );
  const header = makePlane(1.1, 0.21, headerMat, 0, 2.04, 0.04);
  g.add(header);
  return g;
}

export function createExitSign(m: Materials, tex: THREE.Texture, textureMat?: THREE.Material) {
  const g = new THREE.Group();
  const box = makeBox(0.62, 0.22, 0.08, m.metalDark, 0, 0, 0, 1);
  g.add(box);
  const mat = textureMat ?? new THREE.MeshStandardMaterial({
    map: tex,
    emissive: 0x2e8d55,
    emissiveMap: tex,
    emissiveIntensity: 1.3,
    roughness: 0.4,
  });
  for (const z of [-0.045, 0.045]) {
    const face = makePlane(0.57, 0.18, mat, 0, 0, z);
    if (z < 0) face.rotation.y = Math.PI;
    face.castShadow = false;
    g.add(face);
  }
  return g;
}

export function createPASpeaker(m: Materials) {
  const g = new THREE.Group();
  const horn = makeCylinder(0.18, 0.09, 0.28, m.plasticDark, 0, 0, 0, 16);
  horn.rotation.z = Math.PI / 2;
  g.add(horn);
  const cone = makeCylinder(0.2, 0.15, 0.04, m.plasticDark, -0.16, 0, 0, 20);
  cone.rotation.z = Math.PI / 2;
  g.add(cone);
  const grill = makePlane(0.28, 0.28, new THREE.MeshStandardMaterial({ color: 0x161918, roughness: 0.98 }), -0.185, 0, 0);
  grill.rotation.y = -Math.PI / 2;
  g.add(grill);
  const bracket = makeBox(0.16, 0.06, 0.06, m.metalDark, 0.17, 0, 0, 1);
  g.add(bracket);
  return g;
}

export function createSpeakerGrill(m: Materials, w = 0.25, h = 0.18) {
  const g = new THREE.Group();
  const plate = makeBox(w, h, 0.02, m.plasticWhite, 0, 0, 0, 1);
  g.add(plate);
  const holes = new THREE.Mesh(
    new THREE.PlaneGeometry(w * 0.75, h * 0.65),
    new THREE.MeshBasicMaterial({
      map: radialGlowTexture("#111311", "rgba(17,19,17,0)"),
      transparent: true,
    })
  );
  g.add(holes);
  return g;
}

export function createCabinet(m: Materials, w = 0.9, h = 1.85, d = 0.42, tall = true) {
  const g = new THREE.Group();
  const body = makeBox(w, h, d, m.metalDark, 0, h / 2, 0, 1.2);
  g.add(body);
  const doorMat = m.metal;
  const doors = tall ? 2 : 3;
  for (let i = 0; i < doors; i++) {
    const dh = (h - 0.08) / doors;
    const door = makeBox(w - 0.06, dh - 0.025, 0.025, doorMat, 0, 0.04 + dh / 2 + i * dh, d / 2 + 0.01, 1);
    g.add(door);
    const handle = makeBox(0.04, 0.16, 0.035, m.chrome, w / 2 - 0.15, 0.04 + dh / 2 + i * dh, d / 2 + 0.045, 1);
    g.add(handle);
  }
  // label holder
  const label = makePlane(0.2, 0.07, new THREE.MeshBasicMaterial({
    map: signTexture("档 案", { width: 256, height: 96, bg: "#bdb9aa", fg: "#2e332f", border: false, font: '500 38px "Songti SC", serif' }),
  }), 0, h - 0.24, d / 2 + 0.03);
  g.add(label);
  return g;
}

export function createOfficeChair(m: Materials) {
  const g = new THREE.Group();
  const star = m.metalDark;
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    const arm = makeBox(0.34, 0.035, 0.05, star, Math.cos(a) * 0.17, 0.07, Math.sin(a) * 0.17, 1);
    arm.rotation.y = -a;
    g.add(arm);
    const wheel = makeCylinder(0.033, 0.033, 0.035, m.rubber, Math.cos(a) * 0.33, 0.035, Math.sin(a) * 0.33, 10);
    wheel.rotation.z = Math.PI / 2;
    g.add(wheel);
  }
  g.add(makeCylinder(0.04, 0.05, 0.3, m.chrome, 0, 0.23, 0, 12));
  const seat = makeRoundedBox(0.49, 0.075, 0.47, 0.035, m.fabricBlue, 0, 0.43, 0, 2);
  g.add(seat);
  const back = makeRoundedBox(0.47, 0.6, 0.075, 0.032, m.fabricBlue, 0, 0.79, 0.21, 2);
  back.rotation.x = -0.09;
  g.add(back);
  for (const x of [-0.25, 0.25]) {
    g.add(makeBox(0.04, 0.17, 0.04, m.plasticDark, x, 0.54, 0, 1));
    g.add(makeBox(0.06, 0.035, 0.3, m.plasticDark, x, 0.62, -0.05, 1));
  }
  return g;
}

export function createFileStack(m: Materials, count = 4) {
  const g = new THREE.Group();
  const colors = [0xb2a98f, 0x8f8a73, 0xa49a81, 0x7c806d, 0xc0b59b];
  for (let i = 0; i < count; i++) {
    const mat = bookMaterial(colors[i % colors.length]);
    const file = makeBox(0.27, 0.035, 0.36, mat, (i % 2) * 0.02, 0.02 + i * 0.038, (i % 2) * 0.015, 0.6);
    file.rotation.y = (i % 3 - 1) * 0.05;
    g.add(file);
  }
  return g;
}

export function createComputer(m: Materials, on = false) {
  const g = new THREE.Group();
  const stand = makeBox(0.24, 0.025, 0.17, m.plasticDark, 0, 0.015, 0, 0.6);
  g.add(stand);
  const neck = makeBox(0.06, 0.18, 0.05, m.plasticDark, 0, 0.12, -0.01, 0.5);
  g.add(neck);
  const back = makeRoundedBox(0.57, 0.35, 0.035, 0.012, m.plasticDark, 0, 0.34, 0, 2);
  back.rotation.x = -0.06;
  g.add(back);
  const screenMat = on
    ? new THREE.MeshStandardMaterial({
        color: 0x0e1614,
        emissive: 0x2e4f44,
        emissiveIntensity: 0.9,
        roughness: 0.2,
      })
    : new THREE.MeshStandardMaterial({ color: 0x0d1110, roughness: 0.1, metalness: 0.3 });
  const screen = makePlane(0.52, 0.3, screenMat, 0, 0.34, 0.02);
  g.add(screen);
  // keyboard
  const kb = makeRoundedBox(0.43, 0.02, 0.14, 0.006, m.plasticDark, 0, 0.025, 0.3, 2);
  g.add(kb);
  for (let r = 0; r < 4; r++) {
    for (let c = 0; c < 11; c++) {
      const key = makeBox(0.025, 0.008, 0.02, m.plasticWhite, -0.17 + c * 0.034, 0.04, 0.265 + r * 0.028, 0.2);
      key.castShadow = false;
      g.add(key);
    }
  }
  const mouse = makeRoundedBox(0.07, 0.025, 0.1, 0.02, m.plasticDark, 0.29, 0.028, 0.31, 2);
  g.add(mouse);
  return g;
}

export function createOldPhone(m: Materials) {
  const g = new THREE.Group();
  const base = makeRoundedBox(0.22, 0.08, 0.23, 0.03, m.plasticDark, 0, 0.04, 0, 2);
  g.add(base);
  const dial = makeCylinder(0.065, 0.065, 0.02, m.plasticWhite, 0, 0.09, 0.045, 20);
  dial.rotation.x = Math.PI / 2;
  g.add(dial);
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2;
    const hole = makeCylinder(0.008, 0.008, 0.005, m.plasticDark, Math.cos(a) * 0.043, 0.09 + Math.sin(a) * 0.043, 0.058, 8);
    hole.rotation.x = Math.PI / 2;
    g.add(hole);
  }
  const handset = makeBox(0.24, 0.045, 0.06, m.plasticDark, 0, 0.12, -0.01, 1);
  g.add(handset);
  const hornL = makeCylinder(0.055, 0.045, 0.045, m.plasticDark, -0.1, 0.13, 0, 12);
  const hornR = makeCylinder(0.055, 0.045, 0.045, m.plasticDark, 0.1, 0.13, 0, 12);
  g.add(hornL, hornR);
  const cord = makeTube(
    [
      new THREE.Vector3(0.09, 0.05, -0.1),
      new THREE.Vector3(0.16, 0.015, -0.18),
      new THREE.Vector3(0.28, 0.005, -0.1),
      new THREE.Vector3(0.33, 0.005, 0.05),
    ],
    0.006,
    m.rubber,
    18,
    5
  );
  cord.position.x = 0;
  g.add(cord);
  return g;
}

export function createDeskLamp(m: Materials, on = true) {
  const g = new THREE.Group();
  const base = makeCylinder(0.1, 0.12, 0.026, m.metalDark, 0, 0.013, 0, 20);
  g.add(base);
  const arm1 = makeCylinder(0.012, 0.012, 0.35, m.metalDark, 0.02, 0.19, -0.02, 8);
  arm1.rotation.z = -0.22;
  g.add(arm1);
  const elbow = makeCylinder(0.017, 0.017, 0.04, m.chrome, 0.06, 0.36, -0.02, 8);
  elbow.rotation.z = Math.PI / 2;
  g.add(elbow);
  const arm2 = makeCylinder(0.012, 0.012, 0.32, m.metalDark, 0.1, 0.5, -0.02, 8);
  arm2.rotation.z = -0.85;
  g.add(arm2);
  const shade = makeCylinder(0.09, 0.15, 0.14, on ? m.lampWarm : m.metalDark, 0.24, 0.63, -0.02, 20);
  shade.rotation.z = -0.7;
  g.add(shade);
  if (on) {
    const glow = new THREE.PointLight(0xffd59a, 3.2, 4.8, 2);
    glow.position.set(0.22, 0.52, 0);
    g.add(glow);
  }
  return g;
}

export function createCup(m: Materials, tea = false) {
  const g = new THREE.Group();
  const body = makeCylinder(0.042, 0.036, 0.1, m.plasticWhite, 0, 0.05, 0, 14);
  g.add(body);
  const teaMat = new THREE.MeshStandardMaterial({ color: 0x3c2b17, roughness: 0.3 });
  if (tea) {
    const surface = makeCylinder(0.038, 0.038, 0.002, teaMat, 0, 0.098, 0, 14);
    g.add(surface);
  }
  const handle = new THREE.Mesh(new THREE.TorusGeometry(0.033, 0.007, 5, 12, Math.PI), m.plasticWhite);
  handle.position.set(0.043, 0.055, 0);
  handle.rotation.z = -Math.PI / 2;
  g.add(handle);
  return g;
}

export function createPaperSheet(m: Materials, w = 0.21, h = 0.29, x = 0, y = 0.012, z = 0, rot = 0) {
  const sheet = makePlane(w, h, m.paper, x, y, z);
  sheet.rotation.x = -Math.PI / 2;
  sheet.rotation.z = rot;
  sheet.castShadow = false;
  return sheet;
}

export function createPosterOnWall(
  texture: THREE.Texture,
  w: number,
  h: number,
  opts: { curls?: boolean; angle?: number } = {}
) {
  const g = new THREE.Group();
  const mat = makePosterMaterial(texture);
  const poster = makePlane(w, h, mat, 0, 0, 0);
  poster.rotation.z = opts.angle ?? 0;
  g.add(poster);
  if (opts.curls !== false) {
    const corner = makePlane(w * 0.19, h * 0.12, mat, w * 0.39, -h * 0.43, 0.008);
    corner.rotation.z = opts.angle ? (opts.angle ?? 0) - 0.22 : -0.22;
    corner.rotation.x = 0.1;
    g.add(corner);
  }
  const tapeMat = new THREE.MeshBasicMaterial({ color: 0xd0c7ad, transparent: true, opacity: 0.4 });
  const tape = makePlane(0.075, 0.025, tapeMat, 0, h / 2 - 0.02, 0.006);
  g.add(tape);
  return g;
}

export function createPuddle(madeMat: THREE.Material, w: number, d: number) {
  const g = new THREE.Group();
  const shape = new THREE.Shape();
  const segments = 22;
  for (let i = 0; i <= segments; i++) {
    const a = (i / segments) * Math.PI * 2;
    const rad = 0.45 + Math.sin(a * 3.3 + w) * 0.14 + Math.sin(a * 7.1) * 0.06;
    const x = Math.cos(a) * w * rad;
    const y = Math.sin(a) * d * rad;
    if (i === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  }
  const geo = new THREE.ShapeGeometry(shape);
  const mesh = new THREE.Mesh(geo, madeMat);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = 0.012;
  mesh.receiveShadow = true;
  g.add(mesh);
  return g;
}

export function createStreetLamp(m: Materials, lit = true) {
  const g = new THREE.Group();
  const base = makeCylinder(0.16, 0.22, 0.28, m.concrete, 0, 0.14, 0, 12);
  g.add(base);
  const pole = makeCylinder(0.055, 0.075, 4.8, m.metalDark, 0, 2.5, 0, 12);
  g.add(pole);
  const arm = makeTube(
    [
      new THREE.Vector3(0, 4.82, 0),
      new THREE.Vector3(0.1, 4.95, 0),
      new THREE.Vector3(0.52, 5.02, 0),
      new THREE.Vector3(0.78, 4.97, 0),
    ],
    0.035,
    m.metalDark,
    16,
    6
  );
  g.add(arm);
  const shade = makeCylinder(0.1, 0.22, 0.18, m.metalDark, 0.82, 4.87, 0, 16);
  g.add(shade);
  const bulb = makeCylinder(0.07, 0.1, 0.035, lit ? m.lampWarm : m.glassOpaque, 0.82, 4.77, 0, 16);
  g.add(bulb);
  // flaking paint
  for (let i = 0; i < 5; i++) {
    const patch = makeBox(0.03, 0.08 + i * 0.025, 0.005, m.metalRust, 0.061, 1.1 + i * 0.35, 0, 0.4);
    patch.rotation.y = 0.6 + i;
    g.add(patch);
  }
  return g;
}

export function createBicycle(m: Materials, color = 0x3b4f55) {
  const g = new THREE.Group();
  const frameMat = bicycleFrameMaterial(color);
  const tireMat = m.rubber;
  const wheelGeo = new THREE.TorusGeometry(0.33, 0.025, 8, 32);
  for (const x of [-0.52, 0.52]) {
    const wheel = new THREE.Mesh(wheelGeo, tireMat);
    wheel.position.set(x, 0.34, 0);
    wheel.rotation.y = Math.PI / 2;
    g.add(wheel);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.006, 5, 30), m.chrome);
    rim.position.copy(wheel.position);
    rim.rotation.copy(wheel.rotation);
    g.add(rim);
    for (let i = 0; i < 8; i++) {
      const spoke = makeCylinder(0.0025, 0.0025, 0.59, m.chrome, x, 0.34, 0, 4);
      spoke.rotation.x = Math.PI / 2;
      spoke.rotation.z = (i / 8) * Math.PI;
      g.add(spoke);
    }
  }
  const tube = (a: THREE.Vector3, b: THREE.Vector3, r = 0.018) => {
    const mid = a.clone().add(b).multiplyScalar(0.5);
    const len = a.distanceTo(b);
    const mesh = makeCylinder(r, r, len, frameMat, mid.x, mid.y, mid.z, 6);
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize());
    g.add(mesh);
  };
  tube(new THREE.Vector3(-0.52, 0.34, 0), new THREE.Vector3(-0.1, 0.82, 0));
  tube(new THREE.Vector3(-0.1, 0.82, 0), new THREE.Vector3(0.36, 0.83, 0));
  tube(new THREE.Vector3(0.36, 0.83, 0), new THREE.Vector3(0.52, 0.34, 0));
  tube(new THREE.Vector3(0.52, 0.34, 0), new THREE.Vector3(-0.1, 0.34, 0));
  tube(new THREE.Vector3(-0.1, 0.34, 0), new THREE.Vector3(-0.1, 0.82, 0));
  tube(new THREE.Vector3(-0.1, 0.34, 0), new THREE.Vector3(0.36, 0.83, 0));
  tube(new THREE.Vector3(-0.52, 0.34, 0), new THREE.Vector3(-0.1, 0.34, 0));
  // seat and handlebars
  const seat = makeRoundedBox(0.2, 0.04, 0.11, 0.02, m.black, -0.09, 0.87, 0, 2);
  g.add(seat);
  tube(new THREE.Vector3(-0.1, 0.82, 0), new THREE.Vector3(-0.1, 0.87, 0), 0.012);
  const bars = makeCylinder(0.014, 0.014, 0.46, m.chrome, 0.37, 0.91, 0, 8);
  bars.rotation.x = Math.PI / 2;
  g.add(bars);
  tube(new THREE.Vector3(0.36, 0.83, 0), new THREE.Vector3(0.37, 0.91, 0), 0.012);
  // basket
  const basket = makeBox(0.27, 0.22, 0.3, m.metalDark, 0.47, 0.72, 0, 0.5);
  basket.scale.set(1, 1, 1);
  g.add(basket);
  // kickstand
  tube(new THREE.Vector3(-0.1, 0.34, 0), new THREE.Vector3(-0.3, 0.02, 0.18), 0.008);
  // lock cable
  const lock = makeTube(
    [
      new THREE.Vector3(0.2, 0.63, 0.08),
      new THREE.Vector3(0.45, 0.5, 0.3),
      new THREE.Vector3(0.15, 0.3, 0.25),
      new THREE.Vector3(-0.1, 0.45, 0.1),
    ],
    0.009,
    m.plasticDark,
    20,
    5
  );
  g.add(lock);
  return g;
}

export function createTree(m: Materials) {
  const g = new THREE.Group();
  const bark = foliageMaterial("bark", 0x39352d, 0.96);
  const foliage = foliageMaterial("tree-foliage", 0x253329, 0.92);
  const trunk = makeCylinder(0.14, 0.27, 4.4, bark, 0, 2.2, 0, 9);
  g.add(trunk);
  const rng = mulberry32ish(14);
  const branch = (start: THREE.Vector3, len: number, angle: number, tilt: number) => {
    const end = start.clone().add(new THREE.Vector3(Math.cos(angle) * len * tilt, len * 0.8, Math.sin(angle) * len * tilt));
    const mesh = makeTube([start, start.clone().lerp(end, 0.5).add(new THREE.Vector3(0, 0.1, 0)), end], 0.045, bark, 8, 5);
    g.add(mesh);
    return end;
  };
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2 + 0.4;
    const end = branch(new THREE.Vector3(0, 3.1 + rng() * 0.8, 0), 1.5 + rng(), a, 0.65);
    // foliage clusters as icosahedra
    for (let k = 0; k < 3; k++) {
      const leaf = new THREE.Mesh(new THREE.IcosahedronGeometry(0.65 + rng() * 0.5, 1), foliage);
      leaf.position.copy(end).add(new THREE.Vector3((rng() - 0.5) * 1.3, (rng() - 0.2) * 1.1, (rng() - 0.5) * 1.3));
      leaf.scale.set(1.2, 0.7 + rng() * 0.4, 1.1);
      leaf.castShadow = true;
      leaf.receiveShadow = true;
      g.add(leaf);
    }
  }
  // ground roots
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2;
    const root = makeTube(
      [
        new THREE.Vector3(0, 0.16, 0),
        new THREE.Vector3(Math.cos(a) * 0.4, 0.03, Math.sin(a) * 0.4),
        new THREE.Vector3(Math.cos(a) * 0.7, 0, Math.sin(a) * 0.7),
      ],
      0.05,
      bark,
      8,
      5
    );
    g.add(root);
  }
  return g;
}

export function createShrub(m: Materials, seed = 1) {
  const rng = mulberry32ish(seed * 7);
  const g = new THREE.Group();
  const foliage = foliageMaterial("shrub-foliage", 0x233226, 0.96);
  for (let i = 0; i < 8; i++) {
    const leaf = new THREE.Mesh(new THREE.IcosahedronGeometry(0.28 + rng() * 0.25, 1), foliage);
    leaf.position.set((rng() - 0.5) * 0.9, 0.2 + rng() * 0.45, (rng() - 0.5) * 0.7);
    leaf.scale.y = 0.7 + rng() * 0.4;
    leaf.castShadow = true;
    g.add(leaf);
  }
  return g;
}

export function createBollard(m: Materials) {
  const g = new THREE.Group();
  const post = makeCylinder(0.09, 0.11, 1.0, m.concrete, 0, 0.5, 0, 12);
  g.add(post);
  const band = makeCylinder(0.096, 0.096, 0.08, m.redPaint, 0, 0.83, 0, 12);
  g.add(band);
  return g;
}

export function createGarbageBag(m: Materials) {
  const geo = new THREE.IcosahedronGeometry(0.26, 1);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const rng = mulberry32ish(9);
  for (let i = 0; i < pos.count; i++) {
    const s = 0.85 + rng() * 0.3;
    pos.setXYZ(i, pos.getX(i) * s, pos.getY(i) * s * 0.75 + 0.2, pos.getZ(i) * s);
  }
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, m.black);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

export function createBook(m: Materials, color = 0x5e3029) {
  const mat = bookMaterial(color);
  const g = new THREE.Group();
  const cover = makeBox(0.21, 0.035, 0.29, mat, 0, 0.018, 0, 0.8);
  g.add(cover);
  const pages = makeBox(0.195, 0.024, 0.273, m.paper, 0.005, 0.019, 0, 0.8);
  g.add(pages);
  const spine = makeBox(0.02, 0.037, 0.29, mat, -0.095, 0.02, 0, 0.5);
  g.add(spine);
  return g;
}

export function createDocumentFolder(m: Materials, color = 0xb09570) {
  const g = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({ color, roughness: 0.85 });
  const cover = makeBox(0.26, 0.015, 0.36, mat, 0, 0.008, 0, 0.6);
  g.add(cover);
  const tab = makeBox(0.09, 0.018, 0.04, mat, 0.06, 0.016, -0.18, 0.4);
  g.add(tab);
  const paper = makeBox(0.23, 0.012, 0.32, m.paper, 0, 0.018, 0.005, 0.6);
  g.add(paper);
  return g;
}

export function createPhoneCordDeco() {
  return new THREE.Group();
}

export function createPhotoFrame(m: Materials, tex: THREE.Texture) {
  const g = new THREE.Group();
  const frame = makeBox(0.23, 0.29, 0.018, m.woodDark, 0, 0, 0, 0.5);
  g.add(frame);
  const photo = makePlane(0.19, 0.24, new THREE.MeshStandardMaterial({ map: tex, roughness: 0.7 }), 0, 0, 0.011);
  g.add(photo);
  // broken glass
  const glass = makePlane(0.2, 0.25, m.glass, 0, 0, 0.015);
  g.add(glass);
  return g;
}

export function createTapeRecorder(m: Materials) {
  const g = new THREE.Group();
  const body = makeRoundedBox(0.24, 0.08, 0.15, 0.018, m.plasticDark, 0, 0.04, 0, 2);
  g.add(body);
  for (const x of [-0.06, 0.06]) {
    const reel = makeCylinder(0.027, 0.027, 0.008, m.chrome, x, 0.085, 0, 14);
    g.add(reel);
    const hole = makeCylinder(0.009, 0.009, 0.01, m.black, x, 0.09, 0, 8);
    g.add(hole);
  }
  const windowMat = new THREE.MeshStandardMaterial({
    color: 0x101815,
    emissive: 0xb24b25,
    emissiveIntensity: 0.2,
    roughness: 0.3,
  });
  const window = makeBox(0.18, 0.02, 0.09, windowMat, 0, 0.078, 0.02, 0.4);
  g.add(window);
  for (let i = 0; i < 3; i++) {
    const btn = makeBox(0.03, 0.012, 0.025, m.metal, -0.06 + i * 0.06, 0.087, 0.09, 0.2);
    g.add(btn);
  }
  return g;
}

export function createKey(m: Materials) {
  const g = new THREE.Group();
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.028, 0.005, 5, 14), m.chrome);
  ring.rotation.x = Math.PI / 2;
  g.add(ring);
  const shaft = makeBox(0.012, 0.008, 0.085, m.chrome, 0, 0, 0.06, 0.3);
  g.add(shaft);
  const tooth1 = makeBox(0.026, 0.008, 0.018, m.chrome, 0.016, 0, 0.095, 0.2);
  const tooth2 = makeBox(0.02, 0.008, 0.014, m.chrome, 0.014, 0, 0.06, 0.2);
  g.add(tooth1, tooth2);
  // red tag
  const tagMat = new THREE.MeshStandardMaterial({ color: 0x763129, roughness: 0.8 });
  const tag = makeBox(0.085, 0.005, 0.045, tagMat, 0, 0, -0.06, 0.3);
  g.add(tag);
  return g;
}

export function createGlowDot(texture: THREE.Texture) {
  const spriteMat = new THREE.SpriteMaterial({
    map: texture,
    color: 0xe9e2c8,
    transparent: true,
    opacity: 0.8,
    depthWrite: false,
    depthTest: true,
    blending: THREE.AdditiveBlending,
  });
  const sprite = new THREE.Sprite(spriteMat);
  sprite.scale.set(0.12, 0.12, 0.12);
  return sprite;
}

export function mulberry32ish(seed: number) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function createPhoto(tex: THREE.Texture) {
  const mat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.65 });
  return makePlane(0.17, 0.21, mat, 0, 0, 0);
}

export function createPaperTextured(tex: THREE.Texture, w = 0.3, h = 0.4) {
  return makePlane(w, h, new THREE.MeshStandardMaterial({ map: tex, roughness: 0.9, side: THREE.DoubleSide }), 0, 0, 0);
}

export function createSafetyStrip(m: Materials, width: number) {
  const g = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({
    color: 0x2c302b,
    roughness: 0.7,
    metalness: 0.2,
  });
  const strip = makeBox(width, 0.008, 0.12, mat, 0, 0, 0, 1);
  g.add(strip);
  for (let i = 0; i < Math.floor(width / 0.22); i++) {
    const tick = makeBox(0.1, 0.002, 0.12, m.lampWarm, -width / 2 + 0.11 + i * 0.22, 0.006, 0, 1);
    tick.rotation.y = 0.45;
    tick.castShadow = false;
    g.add(tick);
  }
  return g;
}

export function createKeypad(m: Materials, active = false) {
  const g = new THREE.Group();
  const body = makeRoundedBox(0.14, 0.24, 0.04, 0.01, m.plasticDark, 0, 0, 0, 2);
  g.add(body);
  const screen = makePlane(0.1, 0.05, new THREE.MeshStandardMaterial({
    color: 0x111815,
    emissive: active ? 0x2f5a43 : 0x1a2a22,
    emissiveIntensity: 0.6,
    roughness: 0.25,
  }), 0, 0.075, 0.023);
  g.add(screen);
  for (let r = 0; r < 3; r++) {
    for (let c = 0; c < 3; c++) {
      const key = makeBox(0.022, 0.018, 0.012, m.plasticWhite, -0.03 + c * 0.03, 0.015 - r * 0.035, 0.026, 0.2);
      g.add(key);
    }
  }
  return g;
}

export { photoTexture };

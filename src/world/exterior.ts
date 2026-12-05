import * as THREE from "three";
import {
  addPointLight,
  addSpotLight,
  makeBox,
  makeCylinder,
  makePlane,
  makeRoundedBox,
  makeTube,
  markShadows,
} from "./geometry";
import { LAYOUT } from "./layout";
import type { World } from "./World";
import { mulberry32ish, createBicycle, createPuddle, createStreetLamp, createTree, createShrub, createBollard, createTrashBin, createGarbageBag, createBulletinBoard } from "./props";
import {
  makePosterMaterial,
  makeSignMaterial,
} from "./materials";
import {
  paperTexture,
  posterTexture,
  radialGlowTexture,
  signTexture,
} from "./textures";

function wallWithCollider(
  w: World,
  width: number,
  height: number,
  depth: number,
  material: THREE.Material,
  x: number,
  y: number,
  z: number,
  uv = 3.2,
  collider = true
) {
  const mesh = makeBox(width, height, depth, material, x, y, z, uv);
  w.add(mesh);
  if (collider) {
    w.addColliderForBox(x, y, z, width, height, depth, "wall");
  }
  return mesh;
}

function flatGround(
  w: World,
  width: number,
  depth: number,
  material: THREE.Material,
  x: number,
  z: number,
  y = 0,
  thickness = 0.1
) {
  const mesh = makeBox(width, thickness, depth, material, x, y - thickness / 2, z, 2.8);
  mesh.castShadow = false;
  mesh.receiveShadow = true;
  w.add(mesh);
  return mesh;
}

function makeWetReflectionTexture() {
  const c = document.createElement("canvas");
  c.width = 128;
  c.height = 512;
  const ctx = c.getContext("2d")!;
  const g = ctx.createLinearGradient(0, 0, 0, 512);
  g.addColorStop(0, "rgba(255,219,159,0.22)");
  g.addColorStop(0.25, "rgba(255,219,159,0.07)");
  g.addColorStop(1, "rgba(255,219,159,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 512);
  // broken reflection bands
  for (let i = 0; i < 20; i++) {
    ctx.globalCompositeOperation = "destination-out";
    ctx.fillStyle = `rgba(0,0,0,${0.2 + Math.random() * 0.5})`;
    ctx.fillRect(0, Math.random() * 512, 128, 1 + Math.random() * 4);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function addWetReflection(w: World, x: number, z: number, width: number, length: number, color = 0xffd397, opacity = 0.45) {
  const tex = makeWetReflectionTexture();
  const mat = new THREE.MeshBasicMaterial({
    map: tex,
    color,
    transparent: true,
    opacity,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const mesh = makePlane(width, length, mat, x, 0.017, z);
  mesh.rotation.x = -Math.PI / 2;
  mesh.renderOrder = 2;
  w.add(mesh);
  return mesh;
}

function addPuddleAt(w: World, x: number, z: number, width: number, depth: number, rotation = 0) {
  const p = createPuddle(w.materials.puddle, width, depth);
  p.position.set(x, 0.013, z);
  p.rotation.y = rotation;
  w.add(p);
  for (const child of p.children) {
    if ((child as THREE.Mesh).isMesh) w.rainyPuddles.push(child as THREE.Mesh);
  }
  return p;
}

function makeFootprintTexture() {
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 512;
  const ctx = c.getContext("2d")!;
  ctx.clearRect(0, 0, 256, 512);
  ctx.fillStyle = "rgba(4,8,7,0.55)";
  const drawFoot = (x: number, y: number, rot: number, flip: number) => {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rot);
    ctx.scale(flip, 1);
    ctx.beginPath();
    ctx.ellipse(0, -40, 26, 62, 0.08, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(4, -112, 16, 21, 0.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  };
  let y = 450;
  for (let i = 0; i < 7; i++) {
    drawFoot(128 + (i % 2 ? 28 : -20), y, (i % 2 ? 0.06 : -0.04), i % 2 ? -1 : 1);
    y -= 60;
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function addFootprints(w: World) {
  const tex = makeFootprintTexture();
  const mat = new THREE.MeshBasicMaterial({
    map: tex,
    transparent: true,
    opacity: 0.35,
    depthWrite: false,
  });
  const fp = makePlane(1.25, 2.5, mat, 0.2, 0.016, 12.1);
  fp.rotation.x = -Math.PI / 2;
  fp.rotation.z = -0.06;
  w.add(fp);
}

function addWindow(
  w: World,
  x: number,
  y: number,
  z: number,
  width: number,
  height: number,
  lit = false,
  bars = false
) {
  const frameMat = w.materials.metalDark;
  const g = new THREE.Group();
  const fw = 0.07;
  g.position.set(x, y, z);
  const frameTop = makeBox(width + 0.14, fw, 0.1, frameMat, 0, height / 2, 0, 1);
  const frameBottom = makeBox(width + 0.14, fw + 0.04, 0.16, frameMat, 0, -height / 2, 0, 1);
  const frameL = makeBox(fw, height, 0.1, frameMat, -width / 2, 0, 0, 1);
  const frameR = makeBox(fw, height, 0.1, frameMat, width / 2, 0, 0, 1);
  g.add(frameTop, frameBottom, frameL, frameR);
  const mid = makeBox(width, 0.035, 0.08, frameMat, 0, 0, 0, 1);
  g.add(mid);
  const mid2 = makeBox(0.035, height, 0.08, frameMat, width * 0.12, 0, 0, 1);
  g.add(mid2);

  let glassMat: THREE.Material;
  if (lit) {
    glassMat = new THREE.MeshStandardMaterial({
      color: 0x776842,
      emissive: 0xc0a26a,
      emissiveIntensity: 0.16,
      roughness: 0.32,
      metalness: 0.1,
    });
  } else {
    glassMat = w.materials.glassOpaque;
  }
  const glass = makePlane(width - 0.05, height - 0.05, glassMat, 0, 0, 0.02);
  g.add(glass);

  if (bars) {
    for (let i = -2; i <= 2; i++) {
      g.add(makeCylinder(0.012, 0.012, height, w.materials.metalDark, i * (width / 6), 0, 0.08, 6));
    }
  }
  // concrete sill / weathering
  g.add(makeBox(width + 0.22, 0.075, 0.32, w.materials.concrete, 0, -height / 2 - 0.055, 0.11, 1));
  // air conditioner under a few windows
  if (lit) {
    const ac = makeRoundedBox(0.6, 0.38, 0.32, 0.02, w.materials.plasticWhite, 0.1, -height / 2 - 0.31, 0.25, 2);
    g.add(ac);
    for (let i = 0; i < 8; i++) {
      const slot = makeBox(0.44, 0.015, 0.005, w.materials.metalDark, 0.1, -height / 2 - 0.44 + i * 0.031, 0.415, 0.2);
      g.add(slot);
    }
  }
  w.add(g);
  return g;
}

function addFence(w: World, fromX: number, toX: number, z: number, height = 2.2) {
  const group = new THREE.Group();
  const span = toX - fromX;
  const count = Math.floor(span / 0.42);
  for (let i = 0; i <= count; i++) {
    const x = fromX + (i / count) * span;
    const bar = makeBox(0.035, height, 0.035, w.materials.metalDark, x, height / 2, 0, 1);
    group.add(bar);
    const tip = makeCylinder(0.001, 0.04, 0.12, w.materials.metalRust, x, height + 0.06, 0, 4);
    group.add(tip);
  }
  group.add(makeBox(span, 0.05, 0.05, w.materials.metalDark, fromX + span / 2, 0.24, 0, 1));
  group.add(makeBox(span, 0.05, 0.05, w.materials.metalDark, fromX + span / 2, height - 0.08, 0, 1));
  group.position.z = z;
  w.add(group);
  w.addCollider(fromX, toX, 0, height, z - 0.08, z + 0.08, "fence");
  return group;
}

function addGate(w: World) {
  const { gate } = LAYOUT;
  // masonry pillars
  for (const x of [-gate.halfWidth, gate.halfWidth]) {
    const pillar = makeBox(1.15, 3.1, 1.15, w.materials.concrete, x, 1.55, gate.z, 1.6);
    w.add(pillar);
    w.addColliderForBox(x, 1.55, gate.z, 1.15, 3.1, 1.15, "gate-pillar");
    const cap = makeBox(1.38, 0.16, 1.38, w.materials.concreteDark, x, 3.14, gate.z, 1.2);
    w.add(cap);
    const lamp = makeBox(0.28, 0.2, 0.28, w.materials.lampWarm, x, 3.36, gate.z, 0.7);
    w.add(lamp);
    const light = new THREE.PointLight(0xffd39d, 45, 10, 1.8);
    light.position.set(x, 3.5, gate.z);
    w.add(light);
    // little sign plate
    const plateMat = makeSignMaterial(
      signTexture(x > 0 ? "明川中学" : "MINGCHUAN", {
        width: 384,
        height: 192,
        bg: "#2c3d35",
        fg: "#d8d2bc",
        sub: x > 0 ? "MINGCHUAN HIGH SCHOOL" : "NO. 17 CAMPUS",
        font: '500 58px "Songti SC", serif',
      }),
      0x30463c,
      0.12
    );
    const plate = makePlane(0.92, 0.46, plateMat, x, 2.48, gate.z + 0.59);
    w.add(plate);
  }

  addFence(w, -29.4, -gate.halfWidth - 0.6, gate.z);
  addFence(w, gate.halfWidth + 0.6, 29.4, gate.z);

  // overhead gate beam with a backlit school name — the first landmark.
  const beam = makeBox(13.2, 0.32, 0.34, w.materials.metalDark, 0, 3.42, gate.z, 2);
  w.add(beam);
  const beamCap = makeBox(13.5, 0.1, 0.46, w.materials.concreteDark, 0, 3.62, gate.z, 1.5);
  w.add(beamCap);
  const gateSignTex = signTexture("明 川 中 学", {
    width: 1024,
    height: 224,
    bg: "#18251f",
    fg: "#d8d2bd",
    sub: "MINGCHUAN HIGH SCHOOL",
    font: '500 90px "Songti SC", serif',
    border: false,
  });
  const gateSign = makePlane(5.6, 1.22, makeSignMaterial(gateSignTex, 0x23352d, 0.25), 0, 4.22, gate.z + 0.18);
  w.add(gateSign);
  const gateSignBack = makePlane(5.6, 1.22, makeSignMaterial(gateSignTex, 0x23352d, 0.25), 0, 4.22, gate.z - 0.18);
  gateSignBack.rotation.y = Math.PI;
  w.add(gateSignBack);
  for (const x of [-3.4, 0, 3.4]) {
    const lamp = makeBox(0.2, 0.07, 0.18, w.materials.lampWarm, x, 3.27, gate.z + 0.2, 0.5);
    w.add(lamp);
  }

  // open gate leaves, decorative only
  for (const side of [-1, 1]) {
    const leaf = new THREE.Group();
    leaf.position.set(side * (gate.halfWidth - 0.5), 0, gate.z);
    leaf.rotation.y = side > 0 ? -1.25 : 1.25;
    const rail = makeBox(1.0, 0.08, 0.07, w.materials.metalDark, side * 0.5, 1.8, 0, 1);
    rail.castShadow = true;
    leaf.add(rail);
    for (let i = 0; i < 5; i++) {
      leaf.add(makeBox(0.03, 1.6, 0.03, w.materials.metalDark, side * (0.13 + i * 0.19), 0.95, 0, 0.5));
      const tip = makeCylinder(0.001, 0.035, 0.12, w.materials.metalRust, side * (0.13 + i * 0.19), 1.81, 0, 4);
      leaf.add(tip);
    }
    leaf.add(makeBox(1.0, 0.04, 0.04, w.materials.metalDark, side * 0.5, 0.2, 0, 0.8));
    w.add(leaf);
  }

  // vehicle barrier, raised vertically beside the gate path
  const armBase = new THREE.Group();
  armBase.position.set(4.2, 0, 37.6);
  armBase.add(makeBox(0.34, 0.9, 0.34, w.materials.plasticWhite, 0, 0.45, 0, 0.8));
  armBase.add(makeBox(0.36, 0.12, 0.36, w.materials.redPaint, 0, 0.88, 0, 0.6));
  const arm = makeBox(0.09, 4.0, 0.12, w.materials.plasticWhite, 0, 2.8, 0, 1);
  arm.rotation.z = -0.035;
  armBase.add(arm);
  for (let i = 0; i < 5; i++) {
    const band = makeBox(0.1, 0.52, 0.125, w.materials.redPaint, 0.004, 1.2 + i * 0.75, 0, 0.4);
    band.rotation.z = -0.035;
    armBase.add(band);
  }
  w.add(armBase);
  w.addColliderForBox(4.2, 0.45, 37.6, 0.35, 0.9, 0.35, "barrier");
}

function addGuardBooth(w: World) {
  const { guard } = LAYOUT;
  const g = new THREE.Group();
  const wallH = guard.h;
  const x0 = guard.x - guard.w / 2;
  const x1 = guard.x + guard.w / 2;
  const z0 = guard.z - guard.d / 2;
  const z1 = guard.z + guard.d / 2;

  flatGround(w, guard.w + 0.5, guard.d + 0.5, w.materials.concrete, guard.x, guard.z, 0.06, 0.18);

  // walls: south face (facing the player) has a window, west has the door
  const wallMat = w.materials.wallPaint;
  // north
  wallWithCollider(w, guard.w, wallH, 0.16, wallMat, guard.x, wallH / 2, z0, 2);
  // east
  wallWithCollider(w, 0.16, wallH, guard.d, wallMat, x1, wallH / 2, guard.z, 2);
  // south with window opening (window sits in solid aperture)
  const winW = 1.35;
  const winX = guard.x + 0.55;
  const sideW = (guard.w - winW) / 2;
  wallWithCollider(w, sideW, wallH, 0.16, wallMat, guard.x - guard.w / 2 + sideW / 2, wallH / 2, z1, 2);
  wallWithCollider(w, sideW, wallH, 0.16, wallMat, guard.x + guard.w / 2 - sideW / 2, wallH / 2, z1, 2);
  // header and sill for window
  const winH = 1.1;
  const headerH = wallH - 1.0 - winH / 2;
  const header = wallWithCollider(w, winW, headerH, 0.16, wallMat, winX, wallH - headerH / 2, z1, 2);
  const sillWall = wallWithCollider(w, winW, 1.0, 0.16, wallMat, winX, 0.5, z1, 2);
  // window frame + glass
  const frame = makeBox(winW + 0.12, 0.06, 0.2, w.materials.metalDark, winX, 1.0, z1 + 0.01, 1);
  g.add(frame);
  const glass = makePlane(winW - 0.05, winH, w.materials.glass, winX, 1.55, z1 + 0.011);
  g.add(glass);
  for (let i = 0; i < 3; i++) {
    g.add(makeBox(0.035, winH, 0.04, w.materials.metalDark, winX - winW / 2 + 0.2 + i * 0.45, 1.55, z1 + 0.04, 0.6));
  }
  // counter under the window, a nice interior detail
  const counter = makeBox(winW + 0.4, 0.06, 0.45, w.materials.woodDesk, winX, 0.96, z1 - 0.29, 1);
  g.add(counter);
  // west wall with door opening
  const doorW = 0.86;
  const doorCenterZ = guard.z;
  wallWithCollider(w, 0.16, wallH, doorCenterZ - doorW / 2 - z0, wallMat, x0, wallH / 2, z0 + (doorCenterZ - doorW / 2 - z0) / 2, 2);
  wallWithCollider(w, 0.16, wallH, z1 - (doorCenterZ + doorW / 2), wallMat, x0, wallH / 2, doorCenterZ + doorW / 2 + (z1 - doorCenterZ - doorW / 2) / 2, 2);
  const lintel = wallWithCollider(w, 0.16, wallH - 2.12, doorW, wallMat, x0, 2.12 + (wallH - 2.12) / 2, doorCenterZ, 2);
  // roof
  const roof = makeBox(guard.w + 0.55, 0.16, guard.d + 0.55, w.materials.concreteDark, guard.x, wallH + 0.08, guard.z, 1.5);
  g.add(roof);
  g.add(makeBox(guard.w + 0.75, 0.08, guard.d + 0.75, w.materials.metalDark, guard.x, wallH + 0.19, guard.z, 1.2));
  // interior ceiling
  g.add(makeBox(guard.w - 0.1, 0.04, guard.d - 0.1, w.materials.ceiling, guard.x, wallH - 0.05, guard.z, 1.2));
  // interior floor
  g.add(makeBox(guard.w - 0.1, 0.02, guard.d - 0.1, w.materials.floorTile, guard.x, 0.08, guard.z, 1.2));
  // door leaf open outward
  const door = w.addDoor({
    id: "guard-door",
    x: x0 - 0.02,
    z: doorCenterZ - doorW / 2,
    rotationY: Math.PI / 2,
    width: doorW,
    height: 2.1,
    glass: true,
    label: "值班室",
    open: true,
    frame: true,
  });

  // light inside
  const bulb = makeBox(0.22, 0.05, 0.22, w.materials.lampWarm, guard.x - 0.1, wallH - 0.14, guard.z, 0.5);
  g.add(bulb);
  const light = addPointLight(g, 0xffdbaa, 48, 8, 1.7, guard.x - 0.1, wallH - 0.3, guard.z);
  w.addFlickerLight(light, 28, "guard", { flicker: 0.015 });

  // security sign above door
  const signTex = signTexture("保 卫 处", {
    width: 512,
    height: 160,
    bg: "#29463a",
    fg: "#ded8c5",
    sub: "SECURITY OFFICE",
    font: '500 60px "Songti SC", serif',
  });
  const sign = makePlane(0.95, 0.3, makeSignMaterial(signTex, 0x2b4437, 0.2), x0 - 0.09, 2.4, doorCenterZ);
  sign.rotation.y = -Math.PI / 2;
  g.add(sign);

  // desk + console
  const desk = new THREE.Group();
  const deskTop = makeBox(1.45, 0.055, 0.72, w.materials.woodDesk, 0, 0.8, 0, 1.2);
  desk.add(deskTop);
  for (const dx of [-0.62, 0.62]) {
    for (const dz of [-0.28, 0.28]) {
      desk.add(makeBox(0.05, 0.77, 0.05, w.materials.metalDark, dx, 0.39, dz, 1));
    }
  }
  desk.add(makeBox(1.35, 0.16, 0.04, w.materials.woodDark, 0, 0.3, -0.33, 1));
  desk.position.set(guard.x - 0.25, 0.08, guard.z + 0.78);
  g.add(desk);

  // CRT monitor
  const crt = new THREE.Group();
  const crtBody = makeRoundedBox(0.5, 0.42, 0.44, 0.04, w.materials.plasticWhite, 0, 0.21, 0, 2);
  crt.add(crtBody);
  const crtScreenMat = new THREE.MeshStandardMaterial({
    color: 0x0c1411,
    emissive: 0x2b4a3e,
    emissiveIntensity: 0.55,
    roughness: 0.22,
  });
  const screen = makePlane(0.4, 0.3, crtScreenMat, 0, 0.23, 0.222);
  crt.add(screen);
  crt.position.set(guard.x + 0.15, 0.86, guard.z + 0.68);
  crt.rotation.y = Math.PI;
  g.add(crt);
  const crtGlow = new THREE.PointLight(0x436a58, 1.6, 2.6, 2);
  crtGlow.position.set(guard.x + 0.15, 1.35, guard.z + 0.5);
  g.add(crtGlow);

  // desk chair
  const guardChair = new THREE.Group();
  guardChair.add(makeRoundedBox(0.46, 0.06, 0.42, 0.03, w.materials.fabric, 0, 0.46, 0, 2));
  guardChair.add(makeRoundedBox(0.42, 0.5, 0.06, 0.02, w.materials.fabric, 0, 0.72, 0.2, 2));
  guardChair.add(makeCylinder(0.035, 0.04, 0.4, w.materials.metalDark, 0, 0.23, 0, 8));
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2;
    guardChair.add(makeBox(0.28, 0.03, 0.04, w.materials.metalDark, Math.cos(a) * 0.14, 0.05, Math.sin(a) * 0.14, 0.5));
  }
  guardChair.position.set(guard.x - 0.2, 0.08, guard.z + 1.55);
  g.add(guardChair);

  // key and logbook on the desk
  const key = new THREE.Group();
  const keyRing = new THREE.Mesh(new THREE.TorusGeometry(0.035, 0.006, 5, 16), w.materials.chrome);
  keyRing.rotation.x = Math.PI / 2;
  key.add(keyRing);
  const keyShaft = makeBox(0.012, 0.008, 0.11, w.materials.chrome, 0, 0.005, 0.075, 0.2);
  key.add(keyShaft);
  key.add(makeBox(0.03, 0.009, 0.022, w.materials.chrome, 0.019, 0.005, 0.112, 0.2));
  const keyTag = makeBox(0.09, 0.006, 0.05, w.materials.redPaint, 0, 0.002, -0.07, 0.2);
  key.add(keyTag);
  key.position.set(guard.x + 0.55, 0.87, guard.z + 0.7);
  key.rotation.y = 0.35;
  g.add(key);
  key.userData.interactionId = "guard-key";
  w.addHotspot("guard-key", key);

  // logbook
  const log = makeBox(0.32, 0.035, 0.24, w.materials.paper, guard.x - 0.55, 0.87, guard.z + 0.72, 0.9);
  log.rotation.y = -0.16;
  g.add(log);
  const logCover = makeBox(0.33, 0.012, 0.25, w.materials.fabricBlue, 0, 0, 0.02, 0.8);
  logCover.position.set(0, 0, 0);
  log.add(logCover);
  w.addHotspot("guard-log", log);

  // clipboard/photo on wall
  const photo = makePlane(0.32, 0.4, new THREE.MeshStandardMaterial({
    map: posterTexture("missing", 2),
    roughness: 0.8,
  }), guard.x + 1.1, 1.72, guard.z + 0.03);
  photo.rotation.y = Math.PI;
  g.add(photo);

  // kettle and cup
  const kettle = makeCylinder(0.08, 0.1, 0.22, w.materials.plasticWhite, guard.x + 0.95, 0.98, guard.z + 1.25, 12);
  g.add(kettle);
  const cup = makeCylinder(0.04, 0.035, 0.09, w.materials.plasticWhite, guard.x + 0.75, 0.9, guard.z + 1.27, 10);
  g.add(cup);

  // coat hook with raincoat
  const coat = makeRoundedBox(0.34, 0.65, 0.14, 0.06, w.materials.plasticDark, guard.x + 1.2, 1.55, guard.z - 0.8, 2);
  coat.rotation.y = -0.3;
  g.add(coat);
  g.add(makeBox(0.72, 0.045, 0.04, w.materials.metal, guard.x + 1.1, 2.0, guard.z - 0.8, 0.6));

  // emergency board
  const board = makeBox(0.65, 0.45, 0.03, w.materials.woodDark, guard.x - 1.35, 1.65, guard.z - 0.04, 0.8);
  g.add(board);
  const boardPaper = makePlane(0.55, 0.35, new THREE.MeshStandardMaterial({ map: paperTexture(4), roughness: 0.86 }), guard.x - 1.35, 1.65, guard.z - 0.016);
  boardPaper.rotation.y = Math.PI;
  g.add(boardPaper);

  // rain streak on the window
  const streakTex = radialGlowTexture("rgba(178,192,187,0.12)", "rgba(178,192,187,0)");
  const streak = makePlane(1.5, 1.2, new THREE.MeshBasicMaterial({ map: streakTex, transparent: true, opacity: 0.35, depthWrite: false }), winX, 1.55, z1 + 0.03);
  g.add(streak);

  w.add(g, w.exterior);
  return { group: g, door };
}

function addCampusRoad(w: World) {
  const { building } = LAYOUT;
  // base grass
  flatGround(w, 68, 45, w.materials.grass, 0, 29.5, -0.16, 0.3);
  // asphalt road
  flatGround(w, 15.8, 44, w.materials.asphaltWet, 0, 29, 0.005, 0.12);
  // damp concrete sidewalks
  flatGround(w, 2.8, 44, w.materials.asphalt, -9.1, 29, 0.025, 0.1);
  flatGround(w, 2.8, 44, w.materials.asphalt, 9.1, 29, 0.025, 0.1);
  // central plaza in front of the building
  flatGround(w, 30, 5.4, w.materials.asphalt, 0, 10.4, 0.018, 0.12);
  flatGround(w, 18, 4.5, w.materials.concrete, 0, 8.3, 0.03, 0.12);

  // faded parking lines
  const lineMat = new THREE.MeshBasicMaterial({ color: 0xb0a573, transparent: true, opacity: 0.12 });
  for (let i = 0; i < 4; i++) {
    const line = makePlane(2.4, 0.07, lineMat, -5.0, 0.045, 15.5 + i * 6.4);
    line.rotation.x = -Math.PI / 2;
    w.add(line);
  }
  // drain grates
  for (const [x, z, rot] of [
    [-7.4, 13.4, 0],
    [7.4, 26.2, 0],
    [-2.0, 37.1, 0],
    [10.1, 9.4, Math.PI / 2],
  ]) {
    const grate = new THREE.Group();
    const outer = makeBox(0.75, 0.035, 0.46, w.materials.metalDark, x, 0.04, z, 0.5);
    outer.rotation.y = rot;
    w.add(outer);
    for (let i = 0; i < 6; i++) {
      const slot = makeBox(0.62, 0.01, 0.025, w.materials.black, 0, 0, 0, 0.3);
      slot.position.set(0, 0.06, -0.18 + i * 0.07);
      slot.rotation.y = rot;
      slot.position.applyAxisAngle(new THREE.Vector3(0, 1, 0), rot);
      slot.position.x += x;
      slot.position.z += z;
      w.add(slot);
    }
  }
  // manhole
  const manhole = makeCylinder(0.52, 0.52, 0.03, w.materials.metalDark, 3.0, 0.045, 20.5, 24);
  w.add(manhole);
  for (let i = 0; i < 3; i++) {
    w.add(makeBox(0.7 - i * 0.15, 0.01, 0.035, w.materials.black, 3.0, 0.062, 20.5 - i * 0.1, 0.4));
  }

  // scattered leaves
  const leafGeo = new THREE.PlaneGeometry(0.07, 0.12);
  const leafMat = new THREE.MeshStandardMaterial({
    color: 0x6b522d,
    roughness: 0.9,
    side: THREE.DoubleSide,
  });
  const leaves = new THREE.InstancedMesh(leafGeo, leafMat, 320);
  const dummy = new THREE.Object3D();
  const rng = mulberry32ish(77);
  for (let i = 0; i < 320; i++) {
    let x = (rng() - 0.5) * 28;
    let z = 9 + rng() * 30;
    if (Math.abs(x) < 4.4 && rng() > 0.25) x = (rng() - 0.5) * 22;
    dummy.position.set(x, 0.035 + rng() * 0.006, z);
    dummy.rotation.set(-Math.PI / 2 + (rng() - 0.5) * 0.13, 0, rng() * Math.PI * 2);
    const s = 0.65 + rng() * 1.4;
    dummy.scale.set(s, s * (0.7 + rng() * 0.8), s);
    dummy.updateMatrix();
    leaves.setMatrixAt(i, dummy.matrix);
  }
  w.add(leaves);

  // puddles
  addPuddleAt(w, -4.2, 18.8, 2.5, 1.2, 0.3);
  addPuddleAt(w, 5.6, 31.2, 2.1, 1.0, -0.2);
  addPuddleAt(w, -1.4, 11.0, 1.8, 0.8, 0.1);
  addPuddleAt(w, 3.3, 42.2, 1.5, 0.7, 0.5);
  addPuddleAt(w, -8.8, 24.1, 1.2, 0.65, 0.8);
  addPuddleAt(w, 8.6, 12.5, 1.7, 0.8, 0.2);

  // wet lamp reflections
  addWetReflection(w, -7.6, 5.2, 1.2, 9.0, 0xffcf92, 0.30);
  addWetReflection(w, 7.6, 8.0, 1.1, 8.5, 0xffcf92, 0.27);
  addWetReflection(w, -7.6, 5.6, 0.9, 7.0, 0xffcf92, 0.18);
  addWetReflection(w, 0, 9.2, 1.5, 6.5, 0xffd8a0, 0.18);
}

function addStreetLights(w: World) {
  for (let i = 0; i < LAYOUT.lamps.length; i++) {
    const { x, z } = LAYOUT.lamps[i];
    const lamp = createStreetLamp(w.materials, true);
    lamp.position.set(x, 0.02, z);
    lamp.rotation.y = i % 2 === 0 ? Math.PI / 2 : -Math.PI / 2;
    w.add(lamp);
    w.windObjects.push(lamp.children[lamp.children.length - 1] ?? lamp);

    const light = addSpotLight(
      w.scene,
      0xffd49c,
      i === 0 ? 1500 : 1150,
      19,
      0.72,
      0.52,
      x,
      4.9,
      z,
      x,
      0,
      z
    );
    light.castShadow = false;
    light.shadow.mapSize.set(1024, 1024);
    light.shadow.bias = -0.001;
    light.shadow.normalBias = 0.03;
    w.streetLights.push(light);
    w.addFlickerLight(light, light.intensity, "outdoor", { flicker: 0.01 });

    const warmGlow = radialGlowTexture("#ffe0ae", "rgba(255,224,174,0)");
    const sprite = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: warmGlow,
        color: 0xffcf92,
        transparent: true,
        opacity: 0.55,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    sprite.position.set(x, 4.76, z);
    sprite.scale.set(0.85, 0.85, 1);
    w.add(sprite);
    w.glowSprites.push(sprite);

    w.addLightCone(x, 4.76, z, 0xffd6a0, 3.3, 4.75, 0.055);

    // faint pool of light on ground
    const poolTex = radialGlowTexture("rgba(255,215,158,0.17)", "rgba(255,215,158,0)");
    const pool = makePlane(7.0, 7.0, new THREE.MeshBasicMaterial({
      map: poolTex,
      transparent: true,
      opacity: 0.34,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }), x, 0.024, z);
    pool.rotation.x = -Math.PI / 2;
    w.add(pool);
  }

  // entrance canopy downlights
  for (const x of [-2.7, 2.7]) {
    const light = addSpotLight(w.scene, 0xffdbb0, 260, 11, 0.7, 0.6, x, 3.15, 9.4, x, 0, 9.5);
    w.addFlickerLight(light, 260, "outdoor", { flicker: 0.01 });
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({
      map: radialGlowTexture("#ffe5be", "rgba(255,229,190,0)"),
      transparent: true,
      opacity: 0.32,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }));
    sprite.position.set(x, 3.1, 9.42);
    sprite.scale.set(0.3, 0.3, 1);
    w.add(sprite);
  }
}

function addBuildingFacade(w: World) {
  const { building } = LAYOUT;
  const frontZ = building.frontZ;
  const height = building.wallHeight;
  const wallMat = w.materials.concrete;

  // main facade split around the entrance
  const doorHalf = 1.35;
  const leftWidth = building.xMin + 23.2 > 0 ? 0 : 21.85; // not used
  const leftStart = building.xMin;
  const leftEnd = -doorHalf;
  const rightStart = doorHalf;
  const rightEnd = building.xMax;
  wallWithCollider(w, leftEnd - leftStart, height, 0.44, wallMat, (leftStart + leftEnd) / 2, height / 2, frontZ, 3.8);
  wallWithCollider(w, rightEnd - rightStart, height, 0.44, wallMat, (rightStart + rightEnd) / 2, height / 2, frontZ, 3.8);
  // header above door
  const header = wallWithCollider(w, doorHalf * 2, height - 2.65, 0.44, wallMat, 0, 2.65 + (height - 2.65) / 2, frontZ, 3.8);

  // side returns
  wallWithCollider(w, 0.44, height, building.zMax - building.zMin, wallMat, building.xMin, height / 2, (building.zMax + building.zMin) / 2, 4);
  wallWithCollider(w, 0.44, height, building.zMax - building.zMin, wallMat, building.xMax, height / 2, (building.zMax + building.zMin) / 2, 4);

  // horizontal floor bands
  for (const y of [3.55, 7.15, 10.75]) {
    const band = makeBox(building.xMax - building.xMin, 0.17, 0.58, w.materials.concreteDark, (building.xMin + building.xMax) / 2, y, frontZ + 0.03, 2.4);
    w.add(band);
  }
  // parapet
  w.add(makeBox(building.xMax - building.xMin + 0.4, 0.5, 0.65, w.materials.concreteDark, (building.xMin + building.xMax) / 2, height + 0.22, frontZ, 2));

  // vertical pilasters
  for (let x = building.xMin + 1.8; x < building.xMax; x += 4.2) {
    if (Math.abs(x) < 2.1) continue;
    const pilaster = makeBox(0.42, height, 0.68, w.materials.concreteDark, x, height / 2, frontZ + 0.12, 3);
    w.add(pilaster);
    const capital = makeBox(0.56, 0.2, 0.82, w.materials.concrete, x, height - 0.12, frontZ + 0.12, 1.5);
    w.add(capital);
  }

  // windows: three floors, two wings
  const rows = [
    { y: 2.05, litChance: 0.16 },
    { y: 5.55, litChance: 0.11 },
    { y: 9.1, litChance: 0.055 },
  ];
  let ri = 0;
  for (const row of rows) {
    for (const wing of [-1, 1]) {
      for (let i = 0; i < 5; i++) {
        const x = wing * (4.6 + i * 4.15);
        if (Math.abs(x) > 22.5) continue;
        const forcedLit =
          (Math.abs(row.y - 5.55) < 0.01 && (Math.abs(x - 8.75) < 0.1 || Math.abs(x - 12.9) < 0.1)) ||
          (Math.abs(row.y - 2.05) < 0.01 && (Math.abs(x + 4.6) < 0.1 || Math.abs(x - 17.05) < 0.1));
        const lit = forcedLit || ((ri * 7 + i * 3 + (wing > 0 ? 1 : 0)) % 13) / 13 < row.litChance;
        addWindow(w, x, row.y, frontZ + 0.24, 1.8, 1.45, lit, row.y < 3);
        ri++;
      }
    }
  }
  // drainpipes
  for (const x of [building.xMin + 0.3, building.xMax - 0.3, 2.9, -6.1]) {
    const pipe = makeCylinder(0.075, 0.075, height - 0.4, w.materials.metalRust, x, height / 2, frontZ + 0.33, 10);
    w.add(pipe);
    for (let y = 1.2; y < height - 1; y += 2.6) {
      w.add(makeBox(0.25, 0.04, 0.14, w.materials.metalDark, x, y, frontZ + 0.24, 0.8));
    }
  }

  // canopy over entrance
  const canopy = makeBox(6.3, 0.18, 2.3, w.materials.concreteDark, 0, 3.35, frontZ + 1.1, 1.8);
  w.add(canopy);
  w.add(makeBox(6.5, 0.07, 2.5, w.materials.metalDark, 0, 3.45, frontZ + 1.1, 1.4));
  // canopy supports
  for (const x of [-3.0, 3.0]) {
    w.add(makeCylinder(0.055, 0.055, 3.2, w.materials.metalDark, x, 1.6, frontZ + 2.1, 8));
    w.addCollider(x - 0.09, x + 0.09, 0, 3.2, frontZ + 2.0, frontZ + 2.2, "canopy");
  }

  // steps
  for (let i = 0; i < 3; i++) {
    const step = makeBox(4.8 - i * 0.45, 0.06, 0.36, w.materials.concrete, 0, 0.03 + i * 0.06, frontZ + 2.35 - i * 0.36, 1.2);
    w.add(step);
  }

  // school name sign
  const signTex = signTexture("明 川 中 学", {
    width: 1024,
    height: 256,
    bg: "#252f2b",
    fg: "#d9d3c0",
    sub: "MINGCHUAN HIGH SCHOOL · EST. 1978",
    font: '500 104px "Songti SC", serif',
    border: false,
  });
  const signMat = makeSignMaterial(signTex, 0x2c3a34, 0.2);
  const signMesh = makePlane(6.4, 1.6, signMat, 0, 4.75, frontZ + 0.25);
  w.add(signMesh);
  // small plaque under canopy
  const plaqueTex = signTexture("教 学 楼  A", {
    width: 512,
    height: 128,
    bg: "#2f3734",
    fg: "#c7c2b1",
    sub: "TEACHING BUILDING A",
    font: '500 44px "Songti SC", serif',
  });
  const plaque = makePlane(2.3, 0.56, makeSignMaterial(plaqueTex, 0x26342f, 0.18), 0, 2.75, frontZ + 0.26);
  w.add(plaque);

  // wall lanterns flanking the entrance, warm light spilling onto the steps
  for (const x of [-4.5, 4.5]) {
    const lampArm = makeBox(0.5, 0.05, 0.06, w.materials.metalDark, x, 3.0, frontZ + 0.32, 0.8);
    w.add(lampArm);
    const lanternBody = makeCylinder(0.09, 0.13, 0.34, w.materials.metalDark, x, 2.86, frontZ + 0.58, 6);
    w.add(lanternBody);
    const lanternGlow = makeCylinder(0.06, 0.09, 0.22, w.materials.lampWarm, x, 2.83, frontZ + 0.58, 12);
    w.add(lanternGlow);
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({
      map: radialGlowTexture("#ffe2b4", "rgba(255,226,180,0)"),
      transparent: true,
      opacity: 0.4,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }));
    sprite.position.set(x, 2.83, frontZ + 0.6);
    sprite.scale.set(0.8, 0.8, 1);
    w.add(sprite);
  }

  // door surround
  const surroundMat = w.materials.metalDark;
  w.add(makeBox(2.9, 0.14, 0.3, surroundMat, 0, 2.6, frontZ + 0.02, 1));
  w.add(makeBox(0.16, 2.7, 0.3, surroundMat, -1.4, 1.35, frontZ + 0.02, 1));
  w.add(makeBox(0.16, 2.7, 0.3, surroundMat, 1.4, 1.35, frontZ + 0.02, 1));
  // sidelights
  for (const x of [-2.05, 2.05]) {
    w.add(makePlane(0.9, 2.2, w.materials.glass, x, 1.25, frontZ + 0.23));
    w.add(makeBox(0.06, 2.3, 0.08, surroundMat, x - 0.47, 1.25, frontZ + 0.24, 1));
    w.add(makeBox(0.06, 2.3, 0.08, surroundMat, x + 0.47, 1.25, frontZ + 0.24, 1));
  }

  // façade wash lights: restrained warm/cool grazing light that reveals the architecture
  for (const x of [-9.4, 9.2]) {
    const wash = addSpotLight(w.scene, 0x9aa8a4, 420, 17, 0.52, 0.7, x, 7.5, 12.4, x, 4.2, 8.3);
    wash.castShadow = false;
    w.streetLights.push(wash);
    w.addFlickerLight(wash, 420, "outdoor", { flicker: 0.01 });
  }
  // entrance doors
  const entrance = w.addDoubleEntrance();
  w.refs.mainDoorLeft = entrance.left.pivot;
  w.refs.mainDoorRight = entrance.right.pivot;

  // lit lobby glimpsed through glass
  const lobbyGlow = new THREE.PointLight(0xffd5a2, 30, 8.2, 1.8);
  lobbyGlow.position.set(0, 2.5, 6.3);
  w.add(lobbyGlow);
  w.addFlickerLight(lobbyGlow, 30, "lobby", { flicker: 0.03 });

  // "pushing" sign
  const pushTex = signTexture("推  PUSH", {
    width: 320,
    height: 96,
    bg: "#28312c",
    fg: "#d6cfbb",
    border: false,
    font: '500 38px "PingFang SC", sans-serif',
    aged: false,
  });
  const push = makePlane(0.36, 0.11, makeSignMaterial(pushTex), -1.65, 1.1, frontZ + 0.25);
  w.add(push);

  // security camera above door
  const camBody = makeRoundedBox(0.22, 0.13, 0.34, 0.02, w.materials.plasticWhite, 1.65, 3.05, frontZ + 0.28, 2);
  camBody.rotation.x = 0.2;
  w.add(camBody);
  const lens = makeCylinder(0.055, 0.055, 0.04, w.materials.black, 1.75, 2.97, frontZ + 0.46, 12);
  lens.rotation.x = Math.PI / 2;
  w.add(lens);
  const camLedMat = new THREE.MeshBasicMaterial({ color: 0xc93b2c });
  const led = makePlane(0.025, 0.015, camLedMat, 1.6, 3.02, frontZ + 0.455);
  w.add(led);

  // rooftop tank
  const tank = makeCylinder(1.4, 1.4, 2.4, w.materials.metalDark, 9.2, height + 1.2, -2.2, 18);
  w.add(tank);
  for (const x of [-9.0, -9.9]) {
    w.add(makeCylinder(0.06, 0.06, 1.8, w.materials.metalRust, x, height + 0.8, -2.2, 8));
  }
}

function addGuardBoothPath(w: World) {
  // concrete path to guard booth door
  const path = makeBox(1.2, 0.03, 3.2, w.materials.concrete, 3.7, 0.025, 23.4, 1.8);
  w.add(path);
  // small step
  w.add(makeBox(1.4, 0.1, 0.5, w.materials.concreteDark, 3.8, 0.05, 21.7, 1));
  // "夜间来访请登记" sign
  const tex = signTexture("夜间来访请登记", {
    width: 512,
    height: 384,
    bg: "#c7c1ae",
    fg: "#34382f",
    sub: "ALL VISITORS MUST REGISTER",
    font: '500 45px "Songti SC", serif',
    aged: true,
  });
  const sign = makePlane(0.48, 0.36, makePosterMaterial(tex), 4.62, 1.65, 25.1);
  sign.rotation.y = -Math.PI / 2;
  w.add(sign);
  // bench
  const bench = new THREE.Group();
  for (const x of [-0.7, 0.7]) {
    bench.add(makeBox(0.08, 0.42, 0.42, w.materials.metalDark, x, 0.21, 0, 0.8));
  }
  for (let i = 0; i < 4; i++) {
    bench.add(makeBox(1.8, 0.04, 0.08, w.materials.woodDark, 0, 0.43, -0.16 + i * 0.11, 0.8));
  }
  bench.position.set(2.0, 0.02, 25.8);
  w.add(bench);
}

function addCampusProps(w: World) {
  // bikes
  for (let i = 0; i < 4; i++) {
    const bike = createBicycle(w.materials, [0x334a51, 0x503a33, 0x2f4139, 0x3b3b41][i]);
    bike.position.set(LAYOUT.bikeRack.x - 1.5 + i * 0.75, 0.012, LAYOUT.bikeRack.z + (i % 2) * 0.2);
    bike.rotation.y = Math.PI / 2 + (i === 3 ? 0.18 : 0.03 * i);
    if (i === 2) {
      bike.rotation.z = 1.25;
      bike.position.y = 0.3;
      bike.position.x += 0.25;
    }
    w.add(bike);
    w.addCollider(bike.position.x - 0.28, bike.position.x + 0.28, 0, 1.0, bike.position.z - 0.75, bike.position.z + 0.75, "bike");
  }
  // rack loops
  for (let i = 0; i < 5; i++) {
    const loop = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.022, 6, 16, Math.PI), w.materials.metalDark);
    loop.position.set(LAYOUT.bikeRack.x - 1.8 + i * 0.75, 0.03, LAYOUT.bikeRack.z - 0.35);
    loop.rotation.x = Math.PI / 2;
    w.add(loop);
  }
  // bulletin board
  const board = createBulletinBoard(w.materials);
  board.position.set(LAYOUT.boards[0].x, 0.02, LAYOUT.boards[0].z);
  board.rotation.y = Math.PI / 2 + LAYOUT.boards[0].rot;
  w.add(board);
  w.addCollider(LAYOUT.boards[0].x - 0.3, LAYOUT.boards[0].x + 0.3, 0, 2.1, LAYOUT.boards[0].z - 1.1, LAYOUT.boards[0].z + 1.1, "board");

  // second notice board by entrance
  const entryBoard = new THREE.Group();
  const back = makeBox(2.2, 1.3, 0.08, w.materials.woodDark, 0, 1.5, 0, 1.2);
  entryBoard.add(back);
  const cork = new THREE.MeshStandardMaterial({ color: 0x6b5a44, roughness: 0.92 });
  entryBoard.add(makeBox(2.1, 1.2, 0.02, cork, 0, 1.5, 0.05, 1.2));
  const missing = makePlane(0.7, 0.98, makePosterMaterial(posterTexture("missing", 2)), -0.66, 1.52, 0.07);
  missing.rotation.z = -0.02;
  entryBoard.add(missing);
  const safety = makePlane(0.55, 0.78, makePosterMaterial(posterTexture("safety", 9)), 0.05, 1.45, 0.07);
  safety.rotation.z = 0.025;
  entryBoard.add(safety);
  const notice = makePlane(0.6, 0.84, makePosterMaterial(posterTexture("notice", 1)), 0.72, 1.55, 0.07);
  notice.rotation.z = -0.01;
  entryBoard.add(notice);
  const glass = makePlane(2.18, 1.28, w.materials.glass, 0, 1.5, 0.09);
  entryBoard.add(glass);
  for (const x of [-1.02, 1.02]) {
    entryBoard.add(makeBox(0.06, 1.9, 0.06, w.materials.metalDark, x, 0.95, 0, 1));
  }
  entryBoard.position.set(-11.4, 0.02, 10.5);
  entryBoard.rotation.y = 0.12;
  w.add(entryBoard);
  w.addCollider(-12.4, -10.2, 0, 2.2, 10.3, 10.9, "board");
  entryBoard.userData.interactionId = "campus-board";
  w.addHotspot("campus-board", entryBoard);

  // tree line
  const treePositions = [
    [-12.0, 18.5, 1.3],
    [-13.6, 29.0, 0.9],
    [12.2, 15.4, 1.15],
    [13.2, 27.8, 1.0],
    [11.3, 36.2, 0.8],
    [-12.8, 38.0, 1.2],
    [16.8, 8.9, 0.9],
    [-17.3, 11.7, 1.1],
  ] as const;
  for (const [x, z, s] of treePositions) {
    const tree = createTree(w.materials);
    tree.position.set(x, 0, z);
    tree.scale.setScalar(s);
    tree.rotation.y = x * 0.3 + z * 0.17;
    w.add(tree);
    w.windObjects.push(tree.children[0]);
    w.addCollider(x - 0.28, x + 0.28, 0, 4.2 * s, z - 0.28, z + 0.28, "tree");
    // tree grate
    const grate = new THREE.Mesh(new THREE.RingGeometry(0.4, 0.8, 16), w.materials.metalDark);
    grate.rotation.x = -Math.PI / 2;
    grate.position.set(x, 0.03, z);
    w.add(grate);
  }
  // shrubs
  for (const [x, z, s] of [
    [-9.7, 21.2, 1.2],
    [9.3, 19.7, 1.0],
    [-10.4, 33.0, 0.8],
    [10.8, 31.0, 1.25],
    [-9.9, 40.9, 0.7],
  ] as const) {
    const shrub = createShrub(w.materials, Math.floor(x * z));
    shrub.position.set(x, 0, z);
    shrub.scale.setScalar(s);
    w.add(shrub);
  }
  // bollards
  for (let i = 0; i < 5; i++) {
    const bollard = createBollard(w.materials);
    bollard.position.set(-9.8 + i * 4.9, 0.02, 41.2);
    w.add(bollard);
    w.addCollider(bollard.position.x - 0.13, bollard.position.x + 0.13, 0, 1, 41.07, 41.33, "bollard");
  }
  // trash bins + bags
  const bin = createTrashBin(w.materials, "metal");
  bin.position.set(8.8, 0.02, 16.2);
  bin.rotation.y = 0.3;
  w.add(bin);
  w.addCollider(8.5, 9.1, 0, 0.65, 15.9, 16.5, "bin");
  const bag = createGarbageBag(w.materials);
  bag.position.set(8.1, 0.02, 16.7);
  w.add(bag);
  const bag2 = createGarbageBag(w.materials);
  bag2.scale.setScalar(0.75);
  bag2.position.set(-5.4, 0.02, 9.6);
  w.add(bag2);
  // abandoned umbrella
  const umbrella = makeCylinder(0.02, 0.02, 0.9, w.materials.metalDark, 6.6, 0.05, 39.2, 8);
  umbrella.rotation.z = Math.PI / 2;
  umbrella.rotation.y = 0.7;
  w.add(umbrella);

  // wet footprints entering the building
  addFootprints(w);

  // benches and a fallen sign near the entrance
  const signBoard = new THREE.Group();
  const frame = makeBox(0.8, 0.55, 0.03, w.materials.metalDark, 0, 0, 0, 0.8);
  signBoard.add(frame);
  const sign = makePlane(0.7, 0.45, makeSignMaterial(signTexture("非 本 校 人 员\n禁 止 入 内", {
    width: 350,
    height: 260,
    bg: "#b7b1a0",
    fg: "#5d211b",
    border: true,
    font: '500 42px "Songti SC", serif',
    aged: true,
  }), 0), 0, 0, 0.02);
  signBoard.add(sign);
  signBoard.position.set(-4.2, 0.42, 9.1);
  signBoard.rotation.z = 0.14;
  signBoard.rotation.y = 0.4;
  w.add(signBoard);

  // distant fence/fog silhouettes
}

export function buildExterior(w: World) {
  addCampusRoad(w);
  addBuildingFacade(w);
  addGate(w);
  addGuardBooth(w);
  addGuardBoothPath(w);
  addStreetLights(w);
  addCampusProps(w);

  // main entry trigger
  w.addTrigger("enter-campus", -7, 7, 37.0, 40.0, () => {}, { once: true });

  // collapsed entrance sign, extra wet detail
  const puddle = createPuddle(w.materials.puddle, 1.3, 0.7);
  puddle.position.set(-4.1, 0.014, 9.7);
  w.add(puddle);
}

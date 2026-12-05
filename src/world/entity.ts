import * as THREE from "three";
import { makeBox, makeCylinder, makeOrganicCylinder, makeRoundedBox, makeTube } from "./geometry";

export interface Apparition {
  root: THREE.Group;
  update: (time: number, playerPos: THREE.Vector3) => void;
  setOpacity: (o: number) => void;
  opacity: number;
  visible: boolean;
}

/**
 * A fully modelled human silhouette: head, facial planes, hair, uniform,
 * two-bone arms and legs, hands and shoes. It is intentionally not a billboard
 * or a capsule.
 */
export function createApparition(scale = 1): Apparition {
  const root = new THREE.Group();
  root.scale.setScalar(scale);

  // Lightweight materials are created here on purpose: the world's material
  // optimiser leaves Lambert/Phong/Basic alone, which keeps the opacity
  // references below valid for the apparition's fade-out.
  const cloth = new THREE.MeshLambertMaterial({ color: 0x0b0f0e });
  const clothLight = new THREE.MeshLambertMaterial({ color: 0x161e1b });
  const shirt = new THREE.MeshLambertMaterial({ color: 0x8b8d80 });
  const skin = new THREE.MeshLambertMaterial({ color: 0x83857c });
  const skinDark = new THREE.MeshLambertMaterial({ color: 0x5f625c });
  const hair = new THREE.MeshLambertMaterial({ color: 0x050606 });
  const shoes = new THREE.MeshLambertMaterial({ color: 0x090b0a });
  const card = new THREE.MeshLambertMaterial({ color: 0x8b8773, transparent: true });
  const eye = new THREE.MeshBasicMaterial({ color: 0x020202 });
  const mats: THREE.Material[] = [cloth, clothLight, shirt, skin, skinDark, hair, shoes, card, eye];
  for (const m of mats) {
    m.transparent = true;
    m.opacity = 1;
  }

  const body = new THREE.Group();
  body.position.y = 0;
  root.add(body);

  // hips and skirt
  const hips = makeRoundedBox(0.34, 0.22, 0.23, 0.08, cloth, 0, 0.92, 0, 3);
  body.add(hips);

  // pleated skirt: alternating tapered panels
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    const panel = makeBox(0.1, 0.4, 0.02, i % 2 ? cloth : clothLight, Math.sin(a) * 0.19, 0.75, Math.cos(a) * 0.16, 0.5);
    panel.rotation.y = a;
    panel.rotation.x = 0.1;
    body.add(panel);
  }

  // torso: shirt / uniform jacket
  const torso = makeOrganicCylinder(0.17, 0.21, 0.57, cloth, 3.1, 16);
  torso.position.y = 1.28;
  torso.scale.z = 0.72;
  body.add(torso);
  const chest = makeRoundedBox(0.4, 0.32, 0.24, 0.08, cloth, 0, 1.38, 0, 3);
  body.add(chest);
  const collar = makeCylinder(0.1, 0.13, 0.07, clothLight, 0, 1.6, 0, 12);
  body.add(collar);
  // white shirt collar tips
  for (const x of [-0.075, 0.075]) {
    const tip = makeBox(0.08, 0.12, 0.018, shirt, x, 1.53, 0.12, 0.4);
    tip.rotation.z = x > 0 ? -0.5 : 0.5;
    body.add(tip);
  }
  // tie
  const tie = makeBox(0.05, 0.32, 0.018, clothLight, 0, 1.35, 0.135, 0.4);
  tie.rotation.z = 0.04;
  body.add(tie);
  // buttons
  for (let i = 0; i < 3; i++) {
    const button = makeCylinder(0.012, 0.012, 0.01, shoes, 0.055, 1.22 + i * 0.1, 0.14, 8);
    button.rotation.x = Math.PI / 2;
    body.add(button);
  }
  // skirt waistband
  const waistband = makeCylinder(0.195, 0.195, 0.05, clothLight, 0, 0.98, 0, 16);
  waistband.scale.z = 0.72;
  body.add(waistband);

  // neck
  const neck = makeCylinder(0.052, 0.06, 0.13, skin, 0, 1.65, 0, 10);
  body.add(neck);

  // head — layered geometry instead of a naked primitive
  const headPivot = new THREE.Group();
  headPivot.position.set(0.008, 1.78, 0);
  headPivot.rotation.z = -0.1;
  headPivot.rotation.x = 0.04;
  body.add(headPivot);

  const skull = new THREE.Mesh(new THREE.SphereGeometry(0.115, 20, 16), skin);
  skull.scale.set(0.92, 1.18, 0.92);
  skull.castShadow = true;
  skull.receiveShadow = true;
  headPivot.add(skull);
  const jaw = makeRoundedBox(0.135, 0.15, 0.13, 0.045, skinDark, 0, -0.075, 0.02, 3);
  headPivot.add(jaw);
  const nose = makeBox(0.03, 0.06, 0.045, skinDark, 0, -0.01, 0.107, 0.2);
  nose.rotation.x = 0.18;
  headPivot.add(nose);
  // eye hollows, recessed
  for (const x of [-0.043, 0.043]) {
    const socket = new THREE.Mesh(new THREE.SphereGeometry(0.024, 10, 8), eye);
    socket.position.set(x, 0.017, 0.099);
    socket.scale.set(1.1, 0.42, 0.55);
    headPivot.add(socket);
  }
  // mouth
  const mouth = makeBox(0.05, 0.007, 0.012, eye, 0, -0.062, 0.108, 0.2);
  headPivot.add(mouth);

  // long black hair, parted, with individual strands and a veil over the face
  const hairCap = new THREE.Mesh(new THREE.SphereGeometry(0.124, 20, 16, 0, Math.PI * 2, 0, Math.PI * 0.58), hair);
  hairCap.scale.set(0.98, 1.18, 0.98);
  hairCap.position.set(0, 0.018, -0.006);
  hairCap.castShadow = true;
  headPivot.add(hairCap);
  const backHair = makeRoundedBox(0.24, 0.53, 0.11, 0.055, hair, 0, -0.19, -0.09, 3);
  headPivot.add(backHair);
  for (let i = 0; i < 9; i++) {
    const h = 0.36 + Math.sin(i * 2.7) * 0.12;
    const strand = makeBox(0.038 + (i % 3) * 0.008, h, 0.015, hair, -0.1 + i * 0.026, -0.24 - h * 0.18, -0.095 + (i % 2) * 0.012, 0.4);
    strand.rotation.z = (i - 4) * 0.03;
    strand.rotation.x = -0.04;
    headPivot.add(strand);
  }
  // face-framing strands
  for (const x of [-0.105, 0.105]) {
    const strand = makeBox(0.035, 0.34, 0.027, hair, x, -0.17, 0.055, 0.4);
    strand.rotation.z = x > 0 ? -0.05 : 0.05;
    headPivot.add(strand);
  }
  // thin wet fringe
  for (let i = 0; i < 5; i++) {
    const strand = makeBox(0.025, 0.12 + i * 0.015, 0.015, hair, -0.07 + i * 0.035, 0.06 - i * 0.006, 0.105, 0.3);
    strand.rotation.z = (i - 2) * 0.24;
    headPivot.add(strand);
  }

  // arms — two bone segments and hands with fingers
  interface Arm {
    shoulder: THREE.Group;
    elbow: THREE.Group;
    baseZ: number;
    side: number;
  }
  const arms: Arm[] = [];
  for (const side of [-1, 1]) {
    const shoulder = new THREE.Group();
    shoulder.position.set(side * 0.205, 1.48, 0);
    body.add(shoulder);
    const upper = makeOrganicCylinder(0.05, 0.042, 0.3, cloth, side * 2 + 3, 10);
    upper.position.y = -0.14;
    shoulder.add(upper);
    const elbow = new THREE.Group();
    elbow.position.y = -0.3;
    shoulder.add(elbow);
    const fore = makeOrganicCylinder(0.038, 0.03, 0.28, skin, side * 5 + 1, 10);
    fore.position.y = -0.14;
    elbow.add(fore);
    // sleeve cuff
    const cuff = makeCylinder(0.043, 0.043, 0.055, clothLight, 0, -0.285, 0, 10);
    elbow.add(cuff);
    const palm = makeRoundedBox(0.072, 0.11, 0.035, 0.015, skinDark, 0, -0.335, 0.005, 2);
    palm.rotation.x = 0.12;
    elbow.add(palm);
    for (let f = 0; f < 4; f++) {
      const finger = makeBox(0.013, 0.07 - Math.abs(f - 1.5) * 0.008, 0.018, skinDark, -0.026 + f * 0.0175, -0.405, 0.016, 0.15);
      finger.rotation.x = 0.14;
      elbow.add(finger);
    }
    const thumb = makeBox(0.018, 0.05, 0.019, skinDark, side * 0.044, -0.36, 0.018, 0.15);
    thumb.rotation.z = side * 0.7;
    elbow.add(thumb);
    shoulder.rotation.z = side * 0.08;
    elbow.rotation.x = 0.07;
    arms.push({ shoulder, elbow, baseZ: side * 0.08, side });
  }

  // legs
  for (const side of [-1, 1]) {
    const hip = new THREE.Group();
    hip.position.set(side * 0.105, 0.87, 0);
    body.add(hip);
    const thigh = makeOrganicCylinder(0.072, 0.056, 0.43, skinDark, side * 7 + 2, 10);
    thigh.position.y = -0.21;
    hip.add(thigh);
    const knee = new THREE.Group();
    knee.position.y = -0.43;
    hip.add(knee);
    const shin = makeOrganicCylinder(0.048, 0.032, 0.4, skin, side * 4 + 6, 10);
    shin.position.y = -0.2;
    knee.add(shin);
    // socks
    const sock = makeCylinder(0.036, 0.034, 0.2, clothLight, 0, -0.31, 0.006, 10);
    knee.add(sock);
    const shoe = makeRoundedBox(0.095, 0.06, 0.23, 0.024, shoes, 0, -0.44, 0.055, 3);
    knee.add(shoe);
    const sole = makeBox(0.1, 0.018, 0.235, shoes, 0, -0.476, 0.055, 0.3);
    knee.add(sole);
    hip.rotation.x = side * 0.01;
    hip.rotation.z = side * -0.01;
  }

  // hanging ID card
  const lanyard = makeTube(
    [
      new THREE.Vector3(-0.075, 1.62, 0.1),
      new THREE.Vector3(-0.1, 1.52, 0.15),
      new THREE.Vector3(-0.07, 1.42, 0.16),
    ],
    0.005,
    clothLight,
    10,
    4
  );
  body.add(lanyard);
  const idCard = makeBox(0.085, 0.12, 0.006, card, -0.07, 1.35, 0.165, 0.3);
  idCard.rotation.z = 0.06;
  body.add(idCard);

  // wet sheen on shoulders / skirt hem
  const wetMat = new THREE.MeshPhongMaterial({
    color: 0x0b1210,
    shininess: 110,
    specular: 0x3f4b45,
    transparent: true,
    opacity: 0.45,
  });
  mats.push(wetMat);
  const hem = makeCylinder(0.215, 0.235, 0.03, wetMat, 0, 0.56, 0, 16);
  hem.scale.z = 0.76;
  body.add(hem);

  body.position.y = -0.02;
  root.rotation.y = 0;

  const baseBodyY = body.position.y;
  const update = (time: number, playerPos: THREE.Vector3) => {
    const dx = playerPos.x - root.position.x;
    const dz = playerPos.z - root.position.z;
    const dist = Math.hypot(dx, dz);
    // almost imperceptible breathing and a head tilt that grows if approached
    body.position.y = baseBodyY + Math.sin(time * 0.72) * 0.006;
    headPivot.rotation.z = -0.1 + Math.sin(time * 0.31) * 0.025 + Math.max(0, 0.24 - dist * 0.018);
    headPivot.rotation.x = 0.04 + Math.sin(time * 0.23) * 0.012;
    arms[0].shoulder.rotation.z = arms[0].baseZ + Math.sin(time * 0.5) * 0.008;
    arms[1].shoulder.rotation.z = arms[1].baseZ + Math.sin(time * 0.5 + 1.7) * 0.008;
    arms[0].elbow.rotation.x = 0.07 + Math.sin(time * 0.34) * 0.018;
    arms[1].elbow.rotation.x = 0.07 + Math.sin(time * 0.41 + 1) * 0.018;
  };

  const setOpacity = (o: number) => {
    for (const m of mats) {
      m.opacity = o;
      m.transparent = o < 0.999;
      m.depthWrite = o > 0.65;
    }
    root.visible = o > 0.01;
  };

  return {
    root,
    update,
    setOpacity,
    opacity: 1,
    get visible() {
      return root.visible;
    },
  };
}

export function createReflectionShadow(scale = 1) {
  // A soft contact shadow that grounds the apparition on wet floors.
  const canvas = document.createElement("canvas");
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext("2d")!;
  const grad = ctx.createRadialGradient(64, 64, 4, 64, 64, 64);
  grad.addColorStop(0, "rgba(0,0,0,0.7)");
  grad.addColorStop(0.55, "rgba(0,0,0,0.28)");
  grad.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(canvas);
  const mat = new THREE.MeshBasicMaterial({
    map: tex,
    transparent: true,
    depthWrite: false,
    opacity: 0.75,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1.8 * scale, 0.95 * scale), mat);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = 0.013;
  mesh.renderOrder = 2;
  return mesh;
}

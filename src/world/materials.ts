import * as THREE from "three";
import {
  asphaltTextures,
  ceilingTextures,
  chalkboardTexture,
  concreteTextures,
  floorTileTextures,
  grassTextures,
  metalTexture,
  paperTexture,
  wallTextures,
  wallTileTextures,
  woodTextures,
} from "./textures";

export class Materials {
  readonly floor = floorTileTextures();
  readonly wall = wallTextures();
  readonly wallTile = wallTileTextures();
  readonly concreteTex = concreteTextures();
  readonly wood = woodTextures();
  readonly asphaltTex = asphaltTextures();
  readonly ceilingMap = ceilingTextures();
  readonly metalMap = metalTexture();
  readonly paperMap = paperTexture();
  readonly grassMap = grassTextures();

  readonly floorTile: THREE.MeshStandardMaterial;
  readonly floorGloss: THREE.MeshPhysicalMaterial;
  readonly wallPaint: THREE.MeshStandardMaterial;
  readonly wallPaintDark: THREE.MeshStandardMaterial;
  readonly lowerWallTile: THREE.MeshStandardMaterial;
  readonly concrete: THREE.MeshStandardMaterial;
  readonly concreteDark: THREE.MeshStandardMaterial;
  readonly ceiling: THREE.MeshStandardMaterial;
  readonly ceilingDark: THREE.MeshStandardMaterial;
  readonly asphalt: THREE.MeshStandardMaterial;
  readonly asphaltWet: THREE.MeshPhysicalMaterial;
  readonly grass: THREE.MeshStandardMaterial;
  readonly woodDesk: THREE.MeshStandardMaterial;
  readonly woodDark: THREE.MeshStandardMaterial;
  readonly woodDoor: THREE.MeshStandardMaterial;
  readonly paper: THREE.MeshStandardMaterial;
  readonly paperCrumpled: THREE.MeshStandardMaterial;
  readonly chalkboard: THREE.MeshStandardMaterial;
  readonly metal: THREE.MeshStandardMaterial;
  readonly metalDark: THREE.MeshStandardMaterial;
  readonly metalRust: THREE.MeshStandardMaterial;
  readonly chrome: THREE.MeshStandardMaterial;
  readonly plasticWhite: THREE.MeshStandardMaterial;
  readonly plasticDark: THREE.MeshStandardMaterial;
  readonly rubber: THREE.MeshStandardMaterial;
  readonly fabric: THREE.MeshStandardMaterial;
  readonly fabricBlue: THREE.MeshStandardMaterial;
  readonly glass: THREE.MeshPhysicalMaterial;
  readonly glassOpaque: THREE.MeshStandardMaterial;
  readonly nightGlass: THREE.MeshBasicMaterial;
  readonly redPaint: THREE.MeshStandardMaterial;
  readonly greenPaint: THREE.MeshStandardMaterial;
  readonly puddle: THREE.MeshPhysicalMaterial;
  readonly lightTube: THREE.MeshStandardMaterial;
  readonly lampWarm: THREE.MeshStandardMaterial;
  readonly exitGreen: THREE.MeshStandardMaterial;
  readonly emergencyWhite: THREE.MeshStandardMaterial;
  readonly black: THREE.MeshStandardMaterial;
  readonly entityCloth: THREE.MeshStandardMaterial;
  readonly entitySkin: THREE.MeshStandardMaterial;
  readonly entityHair: THREE.MeshStandardMaterial;
  readonly fakeShadow: THREE.MeshBasicMaterial;

  constructor() {
    this.floorTile = new THREE.MeshStandardMaterial({
      map: this.floor.map,
      bumpMap: this.floor.bumpMap,
      bumpScale: 0.03,
      roughness: 0.64,
      metalness: 0.02,
      envMapIntensity: 0.42,
    });

    this.floorGloss = new THREE.MeshPhysicalMaterial({
      map: this.floor.map,
      bumpMap: this.floor.bumpMap,
      bumpScale: 0.025,
      roughness: 0.32,
      metalness: 0.02,
      clearcoat: 0.72,
      clearcoatRoughness: 0.18,
      envMapIntensity: 0.75,
    });

    this.wallPaint = new THREE.MeshStandardMaterial({
      map: this.wall.map,
      roughnessMap: this.wall.roughnessMap,
      bumpMap: this.wall.bumpMap,
      bumpScale: 0.02,
      roughness: 0.86,
      metalness: 0,
      color: 0xd2d0c2,
      envMapIntensity: 0.28,
    });

    this.wallPaintDark = this.wallPaint.clone();
    this.wallPaintDark.color.setHex(0x92978f);

    this.lowerWallTile = new THREE.MeshStandardMaterial({
      map: this.wallTile.map,
      bumpMap: this.wallTile.bumpMap,
      bumpScale: 0.025,
      roughness: 0.35,
      metalness: 0.02,
      envMapIntensity: 0.65,
    });

    this.concrete = new THREE.MeshStandardMaterial({
      map: this.concreteTex.map,
      bumpMap: this.concreteTex.bumpMap,
      bumpScale: 0.04,
      roughness: 0.9,
      metalness: 0,
      envMapIntensity: 0.2,
    });

    this.concreteDark = this.concrete.clone();
    this.concreteDark.color.setHex(0x777d76);

    this.ceiling = new THREE.MeshStandardMaterial({
      map: this.ceilingMap,
      roughness: 0.87,
      metalness: 0,
      color: 0xc2c0b5,
      envMapIntensity: 0.2,
    });

    this.ceilingDark = this.ceiling.clone();
    this.ceilingDark.color.setHex(0x777b74);

    this.asphalt = new THREE.MeshStandardMaterial({
      map: this.asphaltTex.map,
      bumpMap: this.asphaltTex.bumpMap,
      bumpScale: 0.055,
      roughness: 0.78,
      metalness: 0.02,
      color: 0x5d625e,
      envMapIntensity: 0.42,
    });

    this.asphaltWet = new THREE.MeshPhysicalMaterial({
      map: this.asphaltTex.map,
      bumpMap: this.asphaltTex.bumpMap,
      bumpScale: 0.03,
      roughness: 0.22,
      metalness: 0.04,
      clearcoat: 1,
      clearcoatRoughness: 0.08,
      color: 0x626863,
      envMapIntensity: 0.95,
    });

    this.grass = new THREE.MeshStandardMaterial({
      map: this.grassMap,
      roughness: 0.94,
      metalness: 0,
      color: 0x6e7a68,
      envMapIntensity: 0.18,
    });

    this.woodDesk = new THREE.MeshStandardMaterial({
      map: this.wood.map,
      bumpMap: this.wood.bumpMap,
      bumpScale: 0.02,
      roughness: 0.49,
      metalness: 0.02,
      envMapIntensity: 0.4,
    });

    this.woodDark = this.woodDesk.clone();
    this.woodDark.color.setHex(0x5f5147);
    this.woodDark.roughness = 0.58;

    this.woodDoor = this.woodDesk.clone();
    this.woodDoor.color.setHex(0x9a7a59);
    this.woodDoor.roughness = 0.55;

    this.paper = new THREE.MeshStandardMaterial({
      map: this.paperMap,
      roughness: 0.86,
      metalness: 0,
      color: 0xd7d0bd,
      side: THREE.DoubleSide,
    });

    this.paperCrumpled = this.paper.clone();
    this.paperCrumpled.color.setHex(0xa9a18e);

    this.chalkboard = new THREE.MeshStandardMaterial({
      map: chalkboardTexture(["高二（3）班", "十一月三日 · 晚自习"]),
      roughness: 0.92,
      metalness: 0,
      color: 0xaeb5ad,
    });

    this.metal = new THREE.MeshStandardMaterial({
      map: this.metalMap,
      roughness: 0.5,
      metalness: 0.7,
      color: 0xb8bdb7,
      envMapIntensity: 0.85,
    });

    this.metalDark = this.metal.clone();
    this.metalDark.color.setHex(0x555b57);
    this.metalDark.roughness = 0.63;

    this.metalRust = this.metal.clone();
    this.metalRust.color.setHex(0x866b54);
    this.metalRust.roughness = 0.8;
    this.metalRust.metalness = 0.45;

    this.chrome = this.metal.clone();
    this.chrome.roughness = 0.23;
    this.chrome.metalness = 0.95;
    this.chrome.color.setHex(0xc6cac3);

    this.plasticWhite = new THREE.MeshStandardMaterial({
      color: 0xc6c5b7,
      roughness: 0.48,
      metalness: 0.02,
    });

    this.plasticDark = new THREE.MeshStandardMaterial({
      color: 0x2d3230,
      roughness: 0.58,
      metalness: 0.04,
    });

    this.rubber = new THREE.MeshStandardMaterial({
      color: 0x171a19,
      roughness: 0.91,
      metalness: 0,
    });

    this.fabric = new THREE.MeshStandardMaterial({
      color: 0x47504b,
      roughness: 0.95,
      metalness: 0,
    });

    this.fabricBlue = new THREE.MeshStandardMaterial({
      color: 0x283842,
      roughness: 0.93,
      metalness: 0,
    });

    this.glass = new THREE.MeshPhysicalMaterial({
      color: 0x819397,
      roughness: 0.07,
      metalness: 0.1,
      transparent: true,
      opacity: 0.33,
      transmission: 0.18,
      thickness: 0.02,
      side: THREE.DoubleSide,
      envMapIntensity: 1.4,
    });

    this.glassOpaque = new THREE.MeshStandardMaterial({
      color: 0x273536,
      roughness: 0.12,
      metalness: 0.5,
      envMapIntensity: 1,
    });

    this.nightGlass = new THREE.MeshBasicMaterial({
      color: 0x081113,
      transparent: true,
      opacity: 0.92,
    });

    this.redPaint = new THREE.MeshStandardMaterial({
      color: 0x7c2b22,
      roughness: 0.56,
      metalness: 0.18,
    });

    this.greenPaint = new THREE.MeshStandardMaterial({
      color: 0x255039,
      roughness: 0.55,
      metalness: 0.1,
    });

    this.puddle = new THREE.MeshPhysicalMaterial({
      color: 0x0e1718,
      roughness: 0.05,
      metalness: 0.35,
      transparent: true,
      opacity: 0.72,
      clearcoat: 1,
      clearcoatRoughness: 0.02,
      envMapIntensity: 1.8,
      depthWrite: false,
    });

    this.lightTube = new THREE.MeshStandardMaterial({
      color: 0xdde7df,
      emissive: 0xd6e5df,
      emissiveIntensity: 1.45,
      roughness: 0.3,
      metalness: 0,
    });

    this.lampWarm = new THREE.MeshStandardMaterial({
      color: 0xffe3b0,
      emissive: 0xffd79a,
      emissiveIntensity: 2.0,
      roughness: 0.34,
    });

    this.exitGreen = new THREE.MeshStandardMaterial({
      color: 0x4cae72,
      emissive: 0x2c8a4f,
      emissiveIntensity: 1.55,
      roughness: 0.4,
    });

    this.emergencyWhite = new THREE.MeshStandardMaterial({
      color: 0xd8d5c0,
      emissive: 0xe7ddbe,
      emissiveIntensity: 1.05,
      roughness: 0.5,
    });

    this.black = new THREE.MeshStandardMaterial({
      color: 0x080a09,
      roughness: 0.9,
      metalness: 0,
    });

    this.entityCloth = new THREE.MeshStandardMaterial({
      color: 0x111715,
      roughness: 0.72,
      metalness: 0.02,
      envMapIntensity: 0.5,
    });
    this.entitySkin = new THREE.MeshStandardMaterial({
      color: 0xa8a79c,
      roughness: 0.68,
      metalness: 0,
    });
    this.entityHair = new THREE.MeshStandardMaterial({
      color: 0x080a09,
      roughness: 0.56,
      metalness: 0.02,
    });
    this.fakeShadow = new THREE.MeshBasicMaterial({
      color: 0x000000,
      transparent: true,
      opacity: 0.45,
      depthWrite: false,
    });

    this.setEnvironment(null);
  }

  setEnvironment(envMap: THREE.Texture | null, intensity?: number) {
    const mats = [
      this.floorTile,
      this.floorGloss,
      this.wallPaint,
      this.wallPaintDark,
      this.lowerWallTile,
      this.concrete,
      this.concreteDark,
      this.ceiling,
      this.asphalt,
      this.asphaltWet,
      this.woodDesk,
      this.woodDark,
      this.woodDoor,
      this.metal,
      this.metalDark,
      this.chrome,
      this.glass,
      this.glassOpaque,
      this.plasticWhite,
      this.plasticDark,
      this.redPaint,
      this.greenPaint,
      this.puddle,
      this.entityCloth,
    ];
    for (const mat of mats) {
      mat.envMap = envMap;
      if (intensity !== undefined) mat.envMapIntensity = intensity;
      mat.needsUpdate = true;
    }
  }

  boardMaterial(lines: string[]) {
    return new THREE.MeshStandardMaterial({
      map: chalkboardTexture(lines),
      roughness: 0.94,
      metalness: 0,
      color: 0xacb3aa,
    });
  }
}

export function makePosterMaterial(texture: THREE.Texture, slightEmissive = false) {
  return new THREE.MeshStandardMaterial({
    map: texture,
    roughness: 0.72,
    metalness: 0,
    emissive: slightEmissive ? 0x0a0a08 : 0x000000,
    emissiveIntensity: slightEmissive ? 0.25 : 0,
    side: THREE.DoubleSide,
  });
}

export function makeSignMaterial(
  texture: THREE.Texture,
  emissive = 0x000000,
  intensity = 0,
  roughness = 0.55
) {
  return new THREE.MeshStandardMaterial({
    map: texture,
    roughness,
    metalness: 0.02,
    emissive,
    emissiveMap: intensity > 0 ? texture : null,
    emissiveIntensity: intensity,
  });
}

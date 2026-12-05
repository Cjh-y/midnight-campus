import * as THREE from "three";
import type { QualityLevel } from "../core/types";
import { radialGlowTexture } from "../world/textures";

function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export class Weather {
  readonly group = new THREE.Group();
  readonly rain: THREE.LineSegments;
  readonly dust: THREE.Points;
  readonly mist: THREE.Points;
  private rainMaterial: THREE.ShaderMaterial;
  private dustMaterial: THREE.ShaderMaterial;
  private mistMaterial: THREE.ShaderMaterial;
  private rainCount: number;
  private dustCount: number;
  private quality: QualityLevel = "high";
  private lightningTimer = 25 + Math.random() * 30;
  private flash = 0;
  onThunder?: () => void;
  private ambientLight: THREE.AmbientLight;

  constructor(scene: THREE.Scene) {
    this.rainCount = 2800;
    this.dustCount = 1200;
    this.rain = this.buildRain(this.rainCount);
    this.dust = this.buildDust(this.dustCount);
    this.mist = this.buildMist(110);
    this.group.add(this.rain, this.dust, this.mist);
    scene.add(this.group);
    this.rainMaterial = this.rain.material as THREE.ShaderMaterial;
    this.dustMaterial = this.dust.material as THREE.ShaderMaterial;
    this.mistMaterial = this.mist.material as THREE.ShaderMaterial;

    this.ambientLight = new THREE.AmbientLight(0x9cb7c0, 0);
    scene.add(this.ambientLight);
  }

  private buildRain(count: number) {
    const positions = new Float32Array(count * 2 * 3);
    const speed = new Float32Array(count * 2);
    const tip = new Float32Array(count * 2);
    const alpha = new Float32Array(count * 2);
    const rng = mulberry32(2311);
    for (let i = 0; i < count; i++) {
      const x = (rng() - 0.5) * 26;
      const z = (rng() - 0.5) * 26;
      const y = rng() * 21;
      const s = 9 + rng() * 8;
      const a = 0.4 + rng() * 0.6;
      for (let v = 0; v < 2; v++) {
        const idx = (i * 2 + v) * 3;
        positions[idx] = x + v * 0.06;
        positions[idx + 1] = y;
        positions[idx + 2] = z + v * 0.01;
        speed[i * 2 + v] = s;
        tip[i * 2 + v] = v;
        alpha[i * 2 + v] = a;
      }
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    geometry.setAttribute("aSpeed", new THREE.BufferAttribute(speed, 1));
    geometry.setAttribute("aTip", new THREE.BufferAttribute(tip, 1));
    geometry.setAttribute("aAlpha", new THREE.BufferAttribute(alpha, 1));

    const material = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uColor: { value: new THREE.Color(0xaabec0) },
        uOpacity: { value: 0.36 },
      },
      vertexShader: /* glsl */ `
        uniform float uTime;
        attribute float aSpeed;
        attribute float aTip;
        attribute float aAlpha;
        varying float vAlpha;
        void main() {
          vec3 p = position;
          p.y = mod(p.y - uTime * aSpeed, 21.0);
          p.y += aTip * (0.28 + aSpeed * 0.028);
          p.x += aTip * 0.055;
          vAlpha = aAlpha * (0.45 + 0.55 * aTip);
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          vAlpha *= smoothstep(45.0, 3.0, -mv.z);
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 uColor;
        uniform float uOpacity;
        varying float vAlpha;
        void main() {
          gl_FragColor = vec4(uColor, vAlpha * uOpacity);
        }
      `,
      transparent: true,
      depthWrite: false,
      blending: THREE.NormalBlending,
    });
    const lines = new THREE.LineSegments(geometry, material);
    lines.frustumCulled = false;
    lines.renderOrder = 2;
    return lines;
  }

  private buildDust(count: number) {
    const positions = new Float32Array(count * 3);
    const seeds = new Float32Array(count);
    const sizes = new Float32Array(count);
    const rng = mulberry32(991);
    for (let i = 0; i < count; i++) {
      positions[i * 3] = (rng() - 0.5) * 34;
      positions[i * 3 + 1] = rng() * 7.2;
      positions[i * 3 + 2] = -9 + rng() * 17;
      seeds[i] = rng() * Math.PI * 2;
      sizes[i] = 0.6 + rng() * 1.8;
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    geometry.setAttribute("aSeed", new THREE.BufferAttribute(seeds, 1));
    geometry.setAttribute("aSize", new THREE.BufferAttribute(sizes, 1));
    const material = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uMap: { value: radialGlowTexture("rgba(238,233,212,0.9)", "rgba(238,233,212,0)") },
        uOpacity: { value: 0.34 },
        uSize: { value: 0.013 },
      },
      vertexShader: /* glsl */ `
        uniform float uTime;
        uniform float uSize;
        attribute float aSeed;
        attribute float aSize;
        varying float vFade;
        void main() {
          vec3 p = position;
          p.x += sin(uTime * 0.11 + aSeed) * 0.36;
          p.y += sin(uTime * 0.16 + aSeed * 2.3) * 0.22;
          p.z += cos(uTime * 0.09 + aSeed * 1.7) * 0.28;
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          gl_Position = projectionMatrix * mv;
          gl_PointSize = uSize * aSize * (420.0 / max(1.0, -mv.z));
          vFade = smoothstep(28.0, 3.0, -mv.z);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform sampler2D uMap;
        uniform float uOpacity;
        varying float vFade;
        void main() {
          vec4 tex = texture2D(uMap, gl_PointCoord);
          gl_FragColor = vec4(tex.rgb, tex.a * uOpacity * vFade);
        }
      `,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const points = new THREE.Points(geometry, material);
    points.frustumCulled = false;
    return points;
  }

  private buildMist(count: number) {
    const positions = new Float32Array(count * 3);
    const seeds = new Float32Array(count);
    const sizes = new Float32Array(count);
    const rng = mulberry32(188);
    for (let i = 0; i < count; i++) {
      positions[i * 3] = (rng() - 0.5) * 45;
      positions[i * 3 + 1] = 0.2 + rng() * 1.7;
      positions[i * 3 + 2] = 8 + rng() * 40;
      seeds[i] = rng() * Math.PI * 2;
      sizes[i] = 2.3 + rng() * 5.2;
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    geometry.setAttribute("aSeed", new THREE.BufferAttribute(seeds, 1));
    geometry.setAttribute("aSize", new THREE.BufferAttribute(sizes, 1));
    const material = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uMap: { value: radialGlowTexture("rgba(127,143,142,0.5)", "rgba(127,143,142,0)") },
        uOpacity: { value: 0.14 },
      },
      vertexShader: /* glsl */ `
        uniform float uTime;
        attribute float aSeed;
        attribute float aSize;
        varying float vFade;
        void main() {
          vec3 p = position;
          p.x += sin(uTime * 0.03 + aSeed) * 2.3;
          p.z += cos(uTime * 0.023 + aSeed * 1.7) * 2.0;
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          gl_Position = projectionMatrix * mv;
          gl_PointSize = aSize * (250.0 / max(1.0, -mv.z));
          float depth = -mv.z;
          vFade = smoothstep(1.2, 9.0, depth) * smoothstep(55.0, 14.0, depth);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform sampler2D uMap;
        uniform float uOpacity;
        varying float vFade;
        void main() {
          vec4 tex = texture2D(uMap, gl_PointCoord);
          gl_FragColor = vec4(tex.rgb, tex.a * uOpacity * vFade);
        }
      `,
      transparent: true,
      depthWrite: false,
      blending: THREE.NormalBlending,
    });
    const points = new THREE.Points(geometry, material);
    points.frustumCulled = false;
    points.renderOrder = 1;
    return points;
  }

  setQuality(quality: QualityLevel) {
    this.quality = quality;
    const rainFraction = quality === "high" ? 1 : quality === "medium" ? 0.58 : 0.24;
    const dustFraction = quality === "high" ? 1 : quality === "medium" ? 0.55 : 0.22;
    this.rain.geometry.setDrawRange(0, Math.floor(this.rainCount * 2 * rainFraction));
    this.dust.geometry.setDrawRange(0, Math.floor(this.dustCount * dustFraction));
    this.mist.visible = quality !== "low";
    this.rainMaterial.uniforms.uOpacity.value = quality === "low" ? 0.28 : 0.36;
  }

  update(time: number, dt: number, camera: THREE.Camera, indoors: boolean) {
    this.rainMaterial.uniforms.uTime.value = time;
    this.dustMaterial.uniforms.uTime.value = time;
    this.mistMaterial.uniforms.uTime.value = time;
    this.rain.visible = !indoors;
    this.mist.visible = !indoors && this.quality !== "low";
    this.dust.visible = indoors;
    const p = camera.position;
    this.rain.position.x = p.x;
    this.rain.position.z = p.z;
    this.rain.position.y = Math.max(0, p.y - 1.68);
    this.mist.position.x = p.x * 0.2;
    this.mist.position.z = 0;
    // lightning, restrained: a dim pulse every 35-70s
    this.lightningTimer -= dt;
    if (this.lightningTimer <= 0) {
      this.lightningTimer = 38 + Math.random() * 45;
      this.flash = 0.25;
      this.onThunder?.();
    }
    if (this.flash > 0.001) {
      this.flash *= Math.pow(0.004, dt);
      this.ambientLight.intensity = this.flash * 0.55;
      this.rainMaterial.uniforms.uColor.value.setRGB(0.72, 0.8, 0.82);
    } else {
      this.ambientLight.intensity = 0;
      this.rainMaterial.uniforms.uColor.value.setRGB(0.66, 0.74, 0.75);
    }
  }
}

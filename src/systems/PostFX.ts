import * as THREE from "three";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { ShaderPass } from "three/addons/postprocessing/ShaderPass.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";
import type { QualityLevel } from "../core/types";

const GradeShader = {
  uniforms: {
    tDiffuse: { value: null as THREE.Texture | null },
    time: { value: 0 },
    resolution: { value: new THREE.Vector2(1920, 1080) },
    grain: { value: 0.022 },
    vignette: { value: 0.36 },
    aberration: { value: 0.00045 },
    tint: { value: new THREE.Color(0xa4aaa6) },
    saturation: { value: 0.86 },
    damage: { value: 0 },
    fade: { value: 0 },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float time;
    uniform vec2 resolution;
    uniform float grain;
    uniform float vignette;
    uniform float aberration;
    uniform vec3 tint;
    uniform float saturation;
    uniform float damage;
    uniform float fade;
    varying vec2 vUv;

    float hash(vec2 p) {
      p = fract(p * vec2(123.34, 456.21));
      p += dot(p, p + 45.32);
      return fract(p.x * p.y);
    }

    void main() {
      vec2 uv = vUv;
      vec2 centered = uv - 0.5;
      float dist = length(centered);
      vec2 dir = dist > 0.0001 ? centered / dist : vec2(0.0);
      vec2 offset = dir * aberration * (0.35 + dist * 1.6);
      float r = texture2D(tDiffuse, uv + offset).r;
      float g = texture2D(tDiffuse, uv).g;
      float b = texture2D(tDiffuse, uv - offset).b;
      vec3 color = vec3(r, g, b);

      // subtle cool grade, lifted blacks, restrained saturation
      float luma = dot(color, vec3(0.299, 0.587, 0.114));
      color = mix(vec3(luma), color, saturation);
      color = mix(color, color * tint, 0.09);
      color = pow(max(color, vec3(0.0)), vec3(0.96, 0.985, 1.02));
      color += vec3(0.0055, 0.0072, 0.0078);

      // vignette
      float vig = smoothstep(0.82, 0.18, dist);
      color *= mix(1.0 - vignette, 1.0, vig);

      // low-frequency banding / scanline, almost invisible
      float scan = sin(uv.y * resolution.y * 1.6) * 0.0035;
      color += scan;

      // animated film grain, heavier in shadows
      float n = hash(uv * resolution * 0.72 + fract(time) * 167.0) - 0.5;
      float n2 = hash(uv * resolution * 1.9 + fract(time * 0.73) * 91.0) - 0.5;
      float grainAmount = grain * (1.0 - smoothstep(0.05, 0.7, luma) * 0.55);
      color += (n * 0.75 + n2 * 0.25) * grainAmount;

      // a faint reddish pressure at the edges during high tension
      color = mix(color, color + vec3(0.17, 0.018, 0.008) * (1.0 - vig), damage * 0.45);

      color = mix(color, vec3(0.0), fade);
      gl_FragColor = vec4(color, 1.0);
    }
  `,
};

export class PostFX {
  composer: EffectComposer;
  bloom: UnrealBloomPass;
  grade: ShaderPass;
  quality: QualityLevel = "high";
  enabled = true;

  constructor(
    private renderer: THREE.WebGLRenderer,
    private scene: THREE.Scene,
    private camera: THREE.PerspectiveCamera
  ) {
    this.composer = new EffectComposer(renderer);
    this.composer.addPass(new RenderPass(scene, camera));
    this.bloom = new UnrealBloomPass(new THREE.Vector2(window.innerWidth, window.innerHeight), 0.27, 0.55, 0.9);
    this.composer.addPass(this.bloom);
    this.grade = new ShaderPass(GradeShader);
    this.composer.addPass(this.grade);
    // Convert the linear HDR buffer to display-referred sRGB. Without this
    // pass the whole image is interpreted as linear and looks crushed.
    this.composer.addPass(new OutputPass());
    this.resize();
  }

  resize() {
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.camera.aspect = window.innerWidth / window.innerHeight;
    this.camera.updateProjectionMatrix();
    this.composer.setPixelRatio(this.renderer.getPixelRatio());
    this.composer.setSize(window.innerWidth, window.innerHeight);
    this.grade.uniforms.resolution.value.set(
      window.innerWidth * this.renderer.getPixelRatio(),
      window.innerHeight * this.renderer.getPixelRatio()
    );
  }

  setPixelRatio(ratio: number) {
    this.composer.setPixelRatio(ratio);
    this.resize();
  }

  setQuality(quality: QualityLevel) {
    this.quality = quality;
    if (quality === "low") {
      this.enabled = false;
      this.bloom.enabled = false;
      this.grade.uniforms.grain.value = 0.012;
      this.grade.uniforms.aberration.value = 0.0002;
    } else if (quality === "medium") {
      this.enabled = true;
      this.bloom.enabled = true;
      this.bloom.strength = 0.18;
      this.grade.uniforms.grain.value = 0.018;
      this.grade.uniforms.aberration.value = 0.00045;
    } else {
      this.enabled = true;
      this.bloom.enabled = true;
      this.bloom.strength = 0.27;
      this.grade.uniforms.grain.value = 0.022;
      this.grade.uniforms.aberration.value = 0.00045;
    }
  }

  setGrainEnabled(enabled: boolean) {
    this.grade.uniforms.grain.value = enabled ? (this.quality === "high" ? 0.022 : 0.016) : 0;
  }

  setFade(value: number) {
    this.grade.uniforms.fade.value = value;
  }

  setDamage(value: number) {
    this.grade.uniforms.damage.value = value;
  }

  render(time: number) {
    this.grade.uniforms.time.value = time;
    if (this.enabled) {
      this.composer.render();
    } else {
      this.renderer.render(this.scene, this.camera);
    }
  }
}

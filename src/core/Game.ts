import * as THREE from "three";
import type { DocContent, QualityLevel, Settings } from "./types";
import { World } from "../world/World";
import { LAYOUT } from "../world/layout";
import { Player } from "../player/Player";
import { InteractionSystem } from "../systems/Interaction";
import { AudioEngine } from "../systems/Audio";
import { PostFX } from "../systems/PostFX";
import { Weather } from "../systems/Weather";
import { Story } from "../systems/Story";
import { UI } from "../ui/UI";

export type GameState = "loading" | "menu" | "playing" | "paused" | "document" | "ending";

export class Game {
  readonly renderer: THREE.WebGLRenderer;
  readonly world: World;
  readonly scene: THREE.Scene;
  readonly camera: THREE.PerspectiveCamera;
  readonly player: Player;
  readonly interaction: InteractionSystem;
  readonly ui: UI;
  readonly audio: AudioEngine;
  readonly postFX: PostFX;
  readonly weather: Weather;
  readonly story: Story;

  state: GameState = "loading";
  elapsed = 0;
  private clock = new THREE.Clock();
  private canvas: HTMLCanvasElement;
  private returningFromDoc: (() => void) | null = null;
  private endingFade = 0;
  private endingShown = false;
  private menuT = 0;
  private lastIndoor = false;
  private renderScale = 1;
  private scaleMin = 0.6;
  private scaleMax = 1;
  private fpsWindow: number[] = [];
  private lastScaleChange = 0;
  private measuredFps = 60;

  constructor() {
    this.canvas = document.getElementById("game-canvas") as HTMLCanvasElement;
    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      antialias: true,
      powerPreference: "high-performance",
      alpha: false,
      stencil: false,
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.38;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.7));

    this.world = new World();
    this.scene = this.world.scene;
    this.camera = new THREE.PerspectiveCamera(68, window.innerWidth / window.innerHeight, 0.045, 90);
    this.camera.rotation.order = "YXZ";

    this.ui = new UI({
      onStart: () => this.startGame(),
      onQualityChange: (q) => this.applyQuality(q),
      onVolumeChange: (v) => this.audio.setVolume(v),
      onSensitivityChange: (v) => this.player.setSensitivity(v),
      onGrainChange: (enabled) => {
        this.postFX.setGrainEnabled(enabled);
        document.getElementById("film-grain")?.classList.toggle("disabled", !enabled);
      },
      onResume: () => this.resumeGame(),
      onPauseSettings: () => {},
      onQuitToMenu: () => this.quitToMenu(),
      onRestart: () => window.location.reload(),
      onEndingMenu: () => window.location.reload(),
      onCaptureClick: () => {
        if (this.state === "playing") this.player.requestPointerLock();
      },
    });

    this.player = new Player(this.camera, this.canvas, this.world);
    this.scene.add(this.camera);
    this.player.setSensitivity(this.ui.settings.sensitivity);
    this.interaction = new InteractionSystem(this.camera, this.scene);
    this.audio = new AudioEngine();
    this.audio.setVolume(this.ui.settings.volume);
    this.postFX = new PostFX(this.renderer, this.scene, this.camera);
    this.weather = new Weather(this.scene);
    this.story = new Story({
      world: this.world,
      player: this.player,
      interaction: this.interaction,
      ui: this.ui,
      audio: this.audio,
      postFX: this.postFX,
      weather: this.weather,
      openDocument: (doc, onClose) => this.openDocument(doc, onClose),
      endGame: () => this.endGame(),
    });

    this.setupEnvironment();
    this.world.optimizeMaterials();
    this.bindEvents();
    this.applyQuality(this.ui.settings.quality);

    this.player.flashlightModel.visible = false;
    this.placeMenuCamera(0);
    // Compile all story materials, including still-hidden apparitions and
    // anomaly props, while the loading screen is up. Fix the active light count
    // first so the pre-warmed programs match the runtime light loop.
    this.ui.setBootProgress(18);
    this.world.updateManagedLights(this.camera.position);
    try {
      this.renderer.compile(this.scene, this.camera);
    } catch (error) {
      console.warn("Material prewarm failed", error);
    }
    this.ui.setBootProgress(32);
    this.showMenuWhenReady();

    this.weather.onThunder = () => {
      this.audio.playStinger(0.16);
    };

    window.addEventListener("resize", this.onResize);
    requestAnimationFrame(this.loop);
  }

  private setupEnvironment() {
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    pmrem.compileEquirectangularShader();
    const envScene = new THREE.Scene();
    envScene.background = new THREE.Color(0x060b0c);
    const skyCanvas = document.createElement("canvas");
    skyCanvas.width = 512;
    skyCanvas.height = 256;
    const ctx = skyCanvas.getContext("2d")!;
    const g = ctx.createLinearGradient(0, 0, 0, 256);
    g.addColorStop(0, "#05090b");
    g.addColorStop(0.55, "#10191a");
    g.addColorStop(0.7, "#1b2524");
    g.addColorStop(1, "#040707");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 512, 256);
    const skyTex = new THREE.CanvasTexture(skyCanvas);
    skyTex.colorSpace = THREE.SRGBColorSpace;
    const envSky = new THREE.Mesh(
      new THREE.SphereGeometry(15, 24, 12),
      new THREE.MeshBasicMaterial({ map: skyTex, side: THREE.BackSide })
    );
    envScene.add(envSky);
    const warm = new THREE.Mesh(
      new THREE.PlaneGeometry(3.6, 1.6),
      new THREE.MeshBasicMaterial({ color: 0xffd39b })
    );
    warm.position.set(4.2, 4.8, -7.8);
    warm.lookAt(0, 3, 0);
    envScene.add(warm);
    const cool = new THREE.Mesh(
      new THREE.PlaneGeometry(4.0, 2.0),
      new THREE.MeshBasicMaterial({ color: 0x8ba6ab })
    );
    cool.position.set(-6.0, 3.0, 4.0);
    cool.lookAt(0, 2, 0);
    envScene.add(cool);
    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(30, 30),
      new THREE.MeshBasicMaterial({ color: 0x0d1413 })
    );
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = -1.5;
    envScene.add(ground);
    const target = pmrem.fromScene(envScene, 0.06);
    this.scene.environment = target.texture;
    this.world.materials.setEnvironment(target.texture);
    envSky.geometry.dispose();
    envSky.material.dispose();
    pmrem.dispose();
  }

  private bindEvents() {
    this.player.onFootstep = (surface, running) => {
      this.audio.playFootstep(surface as any, running);
    };
    this.player.onFlashlight = (on) => {
      this.audio.playFlashlight(on);
    };
    this.player.onPauseRequest = () => {
      if (this.state === "playing") this.pauseGame();
      else if (this.state === "paused") this.resumeGame();
    };
    this.player.onKeyInteract = () => {
      if (this.state === "playing" && !this.ui.isDocOpen) {
        this.interaction.interact();
      }
    };
    this.player.onLockChange = (locked) => {
      if (this.state === "playing" && !locked) {
        this.pauseGame();
      }
      if (this.state === "playing" && locked) {
        this.ui.hideClickToPlay();
      }
    };
    this.interaction.onPromptChange = (label) => {
      if (label) this.ui.showPrompt(label);
      else this.ui.hidePrompt();
    };
    this.canvas.addEventListener("pointerlockerror", () => {
      if (this.state === "playing") this.ui.showClickToPlay();
    });
  }

  private showMenuWhenReady() {
    window.setTimeout(() => {
      this.ui.setBootProgress(48);
      window.setTimeout(() => {
        this.ui.setBootProgress(76);
        window.setTimeout(() => {
          this.ui.setBootProgress(100);
          window.setTimeout(() => {
            this.ui.hideBoot();
            this.ui.showMenu();
            this.state = "menu";
            this.ui.setClock("02:17");
            this.player.flashlightModel.visible = false;
          }, 300);
        }, 380);
      }, 380);
    }, 300);
  }

  private async startGame() {
    if (this.state !== "menu") return;
    this.ui.hideMenu();
    this.ui.closeAllModals();
    this.ui.showHUD();
    this.ui.setClock("02:17");
    this.state = "playing";
    this.endingFade = 0;
    this.endingShown = false;
    this.postFX.setFade(0);
    this.player.teleport(LAYOUT.spawn.x, LAYOUT.spawn.z, 0, 0);
    this.player.flashlightModel.visible = false;
    this.player.setEnabled(true);
    this.interaction.setEnabled(true);
    this.story.start();
    this.menuT = 0;
    this.player.requestPointerLock();
    if (this.ui.settings.grain) this.postFX.setGrainEnabled(true);
    try {
      await this.audio.start();
      this.audio.setVolume(this.ui.settings.volume);
      this.audio.setIndoor(false);
    } catch {
      // visual game remains fully playable without WebAudio.
    }
    this.audio.playUiClick();
  }

  private pauseGame() {
    if (this.state !== "playing") return;
    this.state = "paused";
    this.player.setEnabled(false);
    this.interaction.setEnabled(false);
    this.ui.hidePrompt();
    this.ui.showPause();
  }

  private resumeGame() {
    if (this.state !== "paused") return;
    this.ui.hidePause();
    this.ui.closeAllModals();
    this.state = "playing";
    this.player.setEnabled(true);
    this.interaction.setEnabled(true);
    this.player.requestPointerLock();
  }

  private openDocument(doc: DocContent, onClose?: () => void) {
    if (this.state !== "playing") return;
    this.state = "document";
    this.player.setEnabled(false);
    this.interaction.setEnabled(false);
    this.ui.hidePrompt();
    this.returningFromDoc = onClose ?? null;
    this.ui.showDoc(doc, () => {
      if (this.state !== "document") return;
      this.state = "playing";
      this.player.setEnabled(true);
      this.interaction.setEnabled(true);
      const cb = this.returningFromDoc;
      this.returningFromDoc = null;
      cb?.();
      this.player.requestPointerLock();
    });
  }

  private endGame() {
    if (this.state === "ending") return;
    this.state = "ending";
    this.player.setEnabled(false);
    this.interaction.setEnabled(false);
    this.audio.startHeartbeat(false);
    this.audio.setTension(0.2);
    this.player.exitPointerLock();
    this.ui.setClock("02:18");
    this.ui.showEnding(
      "雨停了。",
      "02:18。这是这栋楼第一次，走过那个被停住的时间。\n你带着那盘磁带走出校门。身后的广播没有再响。\n教学楼二层的窗，终于熄了灯。",
      "一个月后，方文斌被停职调查。\n林夏的名字，从“离家出走”改回了“失踪”。\n每年十一月三日的凌晨，仍会有人在楼梯间听见一句很轻的——\n“谢谢你。”"
    );
    this.endingFade = 0;
    this.endingShown = true;
  }

  private quitToMenu() {
    this.player.exitPointerLock();
    window.location.reload();
  }

  private onResize = () => {
    this.postFX.resize();
  };

  private applyQuality(quality: QualityLevel) {
    this.scaleMin = quality === "high" ? 0.55 : quality === "medium" ? 0.46 : 0.34;
    this.scaleMax = quality === "high" ? Math.min(window.devicePixelRatio || 1, 1.5) : quality === "medium" ? Math.min(window.devicePixelRatio || 1, 1.1) : Math.min(window.devicePixelRatio || 1, 0.8);
    this.renderScale = Math.min(1, this.scaleMax);
    const dpr = Math.min(window.devicePixelRatio || 1, this.renderScale);
    this.renderer.setPixelRatio(dpr);
    this.renderer.shadowMap.enabled = quality !== "low";
    this.world.setQuality(quality);
    this.player.setQuality(quality);
    this.postFX.setQuality(quality);
    this.postFX.setPixelRatio(dpr);
    this.weather.setQuality(quality);
    if (quality === "low") {
      this.renderer.toneMappingExposure = 1.55;
    } else if (quality === "medium") {
      this.renderer.toneMappingExposure = 1.45;
    } else {
      this.renderer.toneMappingExposure = 1.38;
    }
    this.ui.setQuality(quality);
  }

  private placeMenuCamera(t: number) {
    this.menuT = t;
    const driftX = Math.sin(t * 0.045) * 1.0;
    const driftZ = Math.sin(t * 0.031) * 0.5;
    this.camera.position.set(-9.8 + driftX, 2.95 + Math.sin(t * 0.08) * 0.1, 27.2 + driftZ);
    this.camera.lookAt(2.0, 4.0, 8.2);
    this.camera.fov = 55;
    this.camera.updateProjectionMatrix();
  }

  private isIndoors(): boolean {
    const p = this.player.position;
    return p.x > -23.2 && p.x < 18.2 && p.z > -9.4 && p.z < 8.2;
  }

  private loop = () => {
    requestAnimationFrame(this.loop);
    const dt = Math.min(this.clock.getDelta(), 0.05);
    this.elapsed += dt;

    if (this.state === "loading" || this.state === "menu") {
      this.placeMenuCamera(this.elapsed);
      this.player.flashlightModel.visible = false;
    } else if (this.state === "playing") {
      this.player.update(dt, this.elapsed);
      this.story.update(this.elapsed, dt);
      if (this.state === "playing") {
        this.interaction.update(this.elapsed, dt);
      }
      this.ui.setStamina(this.player.stamina, this.player.running || this.player.stamina < 99);
    } else {
      this.player.update(dt, this.elapsed);
    }

    this.world.update(this.elapsed, dt, this.state === 'menu' || this.state === 'loading' ? this.camera.position : this.player.position);
    const indoor = this.isIndoors();
    if (indoor !== this.lastIndoor && this.state === "playing") {
      this.audio.setIndoor(indoor);
      }
    this.weather.update(this.elapsed, dt, this.camera, this.state === "menu" || this.state === "loading" ? false : indoor);
    this.audio.updateListener(this.camera, dt);

    if (this.state === "ending") {
      this.endingFade = Math.min(1, this.endingFade + dt * 1.8);
      this.postFX.setFade(this.endingFade * 0.85);
    }
    if (this.story?.flags.finalDoorsOpen) {
      this.ui.setClock("02:18");
    }

    // Only refresh shadow maps while the torch is actually on. The fixed
    // visibility of the torch light keeps programs compiled across toggles.
    this.renderer.shadowMap.autoUpdate = false;
    this.renderer.shadowMap.needsUpdate = !!(this.player.flashlightOn && this.player.flashlight.castShadow);
    this.postFX.render(this.elapsed);
    this.adaptResolution(dt);
  };

  private adaptResolution(dt: number) {
    if (this.state !== "playing") return;
    this.fpsWindow.push(dt);
    if (this.fpsWindow.length < 50) return;
    const avg = this.fpsWindow.reduce((a, b) => a + b, 0) / this.fpsWindow.length;
    this.fpsWindow.length = 0;
    this.measuredFps = 1 / Math.max(0.0001, avg);
    const now = this.elapsed;
    if (now - this.lastScaleChange < 1.4) return;
    let next = this.renderScale;
    if (this.measuredFps < 27 && this.renderScale > this.scaleMin) {
      next = Math.max(this.scaleMin, this.renderScale - 0.06);
    } else if (this.measuredFps > 48 && this.renderScale < this.scaleMax) {
      next = Math.min(this.scaleMax, this.renderScale + 0.03);
    }
    if (Math.abs(next - this.renderScale) > 0.001) {
      this.renderScale = next;
      this.lastScaleChange = now;
      const dpr = Math.min(window.devicePixelRatio || 1, this.renderScale);
      this.renderer.setPixelRatio(dpr);
      this.postFX.setPixelRatio(dpr);
    }
  }

  debugSnapshot() {
    return {
      state: this.state,
      position: { x: this.player.position.x, y: this.player.feetY, z: this.player.position.z },
      yaw: this.player.yaw,
      flags: { ...this.story.flags },
      objective: document.getElementById("objective-text")?.textContent,
      interactables: Array.from(this.interaction.interactables.keys()),
      active: this.interaction.active?.id ?? null,
      quality: this.ui.settings.quality,
      pointerLocked: this.player.pointerLocked,
      fps: Number(this.measuredFps.toFixed(1)),
      renderScale: Number(this.renderScale.toFixed(2)),
      renderInfo: {
        calls: this.renderer.info.render.calls,
        triangles: this.renderer.info.render.triangles,
      },
    };
  }

  debugTeleport(x: number, z: number, feetY = 0, yaw = 0) {
    this.player.teleport(x, z, feetY, yaw);
    return this.debugSnapshot();
  }

  debugLookAt(x: number, y: number, z: number) {
    const eye = this.player.camera.position;
    const dx = x - eye.x;
    const dy = y - eye.y;
    const dz = z - eye.z;
    this.player.yaw = Math.atan2(-dx, -dz);
    this.player.pitch = Math.atan2(dy, Math.hypot(dx, dz));
    this.player.teleport(this.player.position.x, this.player.position.z, this.player.feetY, this.player.yaw);
    return this.debugSnapshot();
  }

  debugTrigger(id: string) {
    const result = this.interaction.trigger(id);
    return { result, snapshot: this.debugSnapshot() };
  }

  debugCloseDoc() {
    this.ui.closeDoc();
    return this.debugSnapshot();
  }

  debugFlashlight(on: boolean) {
    this.player.toggleFlashlight(on);
    return this.debugSnapshot();
  }

  async debugFrameRate(ms = 1500) {
    return await new Promise<number>((resolve) => {
      let frames = 0;
      const start = performance.now();
      const tick = () => {
        frames++;
        if (performance.now() - start < ms) requestAnimationFrame(tick);
        else resolve((frames * 1000) / (performance.now() - start));
      };
      requestAnimationFrame(tick);
    });
  }

  debugSetQuality(quality: QualityLevel) {
    this.ui.setQuality(quality);
    this.applyQuality(quality);
    return this.debugSnapshot();
  }

  debugSetScale(scale: number) {
    this.renderScale = scale;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, scale));
    this.postFX.setPixelRatio(Math.min(window.devicePixelRatio || 1, scale));
    return this.debugSnapshot();
  }

  debugAdvance(seconds: number) {
    const step = 0.1;
    for (let t = 0; t < seconds; t += step) {
      this.story.update(this.elapsed + t, step);
      this.world.update(this.elapsed + t, step, this.player.position);
    }
    return this.debugSnapshot();
  }
}

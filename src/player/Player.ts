import * as THREE from "three";
import type { Collider, QualityLevel } from "../core/types";
import type { World } from "../world/World";
import { LAYOUT } from "../world/layout";

type MoveKey = "forward" | "back" | "left" | "right";

const EYE_HEIGHT = 1.68;
const HEIGHT = 1.78;
const RADIUS = 0.29;

export class Player {
  readonly camera: THREE.PerspectiveCamera;
  readonly flashlight: THREE.SpotLight;
  readonly flashlightFill: THREE.PointLight;
  readonly flashlightModel: THREE.Group;
  position = new THREE.Vector3(LAYOUT.spawn.x, 0, LAYOUT.spawn.z);
  velocity = new THREE.Vector3();
  yaw = 0;
  pitch = -0.02;
  feetY = 0;
  verticalVelocity = 0;
  grounded = true;

  enabled = false;
  pointerLocked = false;
  sensitivity = 1;
  stamina = 100;
  exhausted = false;
  flashlightOn = false;
  flashlightPower = 0;
  flashlightLocked = false;
  moving = false;
  running = false;
  distanceWalked = 0;
  bobPhase = 0;
  stepDistance = 0;
  currentSurface: string = "wet";

  private keys = new Set<string>();
  private world: World;
  private canvas: HTMLCanvasElement;
  private lastTime = 0;
  private footstepAccumulator = 0;
  private exhaustionTimer = 0;
  private bobAmount = 0;

  onFootstep?: (surface: string, running: boolean) => void;
  onFlashlight?: (on: boolean) => void;
  onPauseRequest?: () => void;
  onLockChange?: (locked: boolean) => void;
  onKeyInteract?: () => void;

  private tmpForward = new THREE.Vector3();
  private tmpRight = new THREE.Vector3();
  private tmpDesired = new THREE.Vector3();
  private targetCameraPos = new THREE.Vector3();
  private baseFov = 68;

  constructor(camera: THREE.PerspectiveCamera, canvas: HTMLCanvasElement, world: World) {
    this.camera = camera;
    this.canvas = canvas;
    this.world = world;
    this.camera.rotation.order = "YXZ";
    this.camera.near = 0.045;
    this.camera.far = 90;

    this.flashlight = new THREE.SpotLight(0xf1ead5, 0, 26, 0.34, 0.72, 1.3);
    this.flashlight.castShadow = true;
    this.flashlight.shadow.mapSize.set(1024, 1024);
    this.flashlight.shadow.camera.near = 0.2;
    this.flashlight.shadow.camera.far = 28;
    this.flashlight.shadow.bias = -0.0008;
    this.flashlight.shadow.normalBias = 0.025;
    this.flashlight.position.set(0, 0, 0);
    this.flashlight.target.position.set(0, 0, -8);
    // Lights must live in the scene graph (not on an unparented camera) for
    // their world matrices and shadow cameras to update reliably.
    world.scene.add(this.flashlight);
    world.scene.add(this.flashlight.target);
    this.flashlight.visible = true;

    this.flashlightFill = new THREE.PointLight(0xcdd6c8, 0, 3.8, 2);
    this.flashlightFill.position.set(0, -0.15, 0.1);
    this.flashlightFill.visible = false;
    // The fill light stays disabled to keep the forward lighting budget low.


    this.flashlightModel = this.buildFlashlightModel();
    this.flashlightModel.visible = false;
    this.camera.add(this.flashlightModel);

    this.updateCamera();
    this.bindEvents();
  }

  private buildFlashlightModel() {
    const group = new THREE.Group();
    // a recognizable aluminium torch held at the lower right
    const bodyMat = new THREE.MeshStandardMaterial({
      color: 0x3c423f,
      roughness: 0.33,
      metalness: 0.82,
    });
    const gripMat = new THREE.MeshStandardMaterial({
      color: 0x171b1a,
      roughness: 0.85,
      metalness: 0.1,
    });
    const glassMat = new THREE.MeshPhysicalMaterial({
      color: 0xf0e6c8,
      emissive: 0xf1e5c7,
      emissiveIntensity: 0,
      roughness: 0.12,
      metalness: 0.1,
      transparent: true,
      opacity: 0.9,
    });

    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.038, 0.2, 18), bodyMat);
    body.rotation.x = -Math.PI * 0.34;
    body.position.set(0.0, 0.0, 0.0);
    group.add(body);

    const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.04, 0.075, 16), gripMat);
    grip.rotation.x = -Math.PI * 0.34;
    grip.position.set(0, -0.012, 0.085);
    group.add(grip);

    const head = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.035, 0.075, 20), bodyMat);
    head.rotation.x = -Math.PI * 0.34;
    head.position.set(0, 0.03, -0.085);
    group.add(head);

    const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.049, 0.049, 0.012, 20), glassMat);
    lens.rotation.x = -Math.PI * 0.34;
    lens.position.set(0, 0.057, -0.121);
    group.add(lens);
    (group.userData as any).lens = lens;

    // switch
    const button = new THREE.Mesh(
      new THREE.BoxGeometry(0.018, 0.01, 0.03),
      new THREE.MeshStandardMaterial({ color: 0x8f3d2e, roughness: 0.5, metalness: 0.2 })
    );
    button.position.set(0, 0.04, -0.02);
    group.add(button);

    // hand and forearm, gloved-looking from shadow
    const skin = new THREE.MeshStandardMaterial({
      color: 0x7f7464,
      roughness: 0.69,
      metalness: 0,
    });
    const sleeve = new THREE.MeshStandardMaterial({
      color: 0x1b2424,
      roughness: 0.88,
    });
    const hand = new THREE.Group();
    const palm = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.055, 0.11), skin);
    palm.position.set(0.0, -0.035, 0.045);
    palm.rotation.x = -0.4;
    hand.add(palm);
    for (let i = 0; i < 4; i++) {
      const finger = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.02, 0.065), skin);
      finger.position.set(-0.027 + i * 0.018, -0.062, 0.014);
      finger.rotation.x = -0.65;
      hand.add(finger);
    }
    const thumb = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.024, 0.06), skin);
    thumb.position.set(-0.045, -0.018, 0.06);
    thumb.rotation.z = 0.7;
    hand.add(thumb);
    const forearm = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.055, 0.32, 12), sleeve);
    forearm.rotation.x = -Math.PI * 0.3;
    forearm.position.set(0.005, -0.11, 0.24);
    hand.add(forearm);
    group.add(hand);

    group.scale.setScalar(0.52);
    group.position.set(0.28, -0.255, -0.48);
    group.rotation.set(0.03, -0.08, -0.02);
    group.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) {
        o.castShadow = false;
        o.receiveShadow = false;
        o.renderOrder = 5;
      }
    });
    return group;
  }

  private bindEvents() {
    window.addEventListener("keydown", this.onKeyDown);
    window.addEventListener("keyup", this.onKeyUp);
    document.addEventListener("mousemove", this.onMouseMove);
    document.addEventListener("pointerlockchange", this.onPointerLockChange);
    window.addEventListener("blur", this.onBlur);
  }

  private onKeyDown = (event: KeyboardEvent) => {
    if (event.code === "Escape") {
      if (this.pointerLocked) {
        document.exitPointerLock();
      }
      this.onPauseRequest?.();
      return;
    }
    if (!this.enabled) return;
    if (["KeyW", "KeyA", "KeyS", "KeyD", "ShiftLeft", "ShiftRight", "KeyF", "KeyE"].includes(event.code)) {
      event.preventDefault();
    }
    this.keys.add(event.code);
    if (event.code === "KeyF" && !event.repeat) {
      this.toggleFlashlight();
    }
    if (event.code === "KeyE" && !event.repeat) {
      this.onKeyInteract?.();
    }
  };

  private onKeyUp = (event: KeyboardEvent) => {
    this.keys.delete(event.code);
  };

  private onMouseMove = (event: MouseEvent) => {
    if (!this.enabled || !this.pointerLocked) return;
    const scale = 0.00205 * this.sensitivity;
    this.yaw -= event.movementX * scale;
    this.pitch -= event.movementY * scale;
    this.pitch = Math.max(-1.42, Math.min(1.42, this.pitch));
  };

  private onPointerLockChange = () => {
    this.pointerLocked = document.pointerLockElement === this.canvas;
    this.onLockChange?.(this.pointerLocked);
  };

  private onBlur = () => {
    if (this.enabled) {
      this.keys.clear();
      this.running = false;
    }
  };

  requestPointerLock() {
    if (this.enabled && !this.pointerLocked) {
      this.canvas.requestPointerLock?.();
    }
  }

  exitPointerLock() {
    if (document.pointerLockElement) document.exitPointerLock();
  }

  setEnabled(enabled: boolean) {
    this.enabled = enabled;
    if (!enabled) {
      this.keys.clear();
      this.velocity.set(0, 0, 0);
      this.running = false;
    }
  }

  toggleFlashlight(force?: boolean) {
    const on = force ?? !this.flashlightOn;
    if (this.flashlightLocked && on) return;
    if (on === this.flashlightOn) return;
    this.flashlightOn = on;
    this.onFlashlight?.(on);
  }

  setFlashlightLocked(locked: boolean) {
    this.flashlightLocked = locked;
    if (locked) this.toggleFlashlight(false);
  }

  teleport(x: number, z: number, feetY = 0, yaw?: number) {
    this.position.set(x, feetY, z);
    this.feetY = feetY;
    this.verticalVelocity = 0;
    this.velocity.set(0, 0, 0);
    if (yaw !== undefined) this.yaw = yaw;
    this.updateCamera();
  }

  setSensitivity(v: number) {
    this.sensitivity = Math.max(0.25, Math.min(2.5, v));
  }

  setQuality(quality: QualityLevel) {
    this.flashlight.castShadow = quality === "high";
    if (!this.flashlight.castShadow) this.flashlight.shadow.map = null as any;
    const size = quality === "high" ? 1024 : quality === "medium" ? 768 : 512;
    this.flashlight.shadow.mapSize.set(size, size);
    this.flashlight.shadow.map?.dispose();
    this.flashlight.shadow.map = null as any;
    this.camera.fov = quality === "low" ? 70 : 68;
    this.camera.updateProjectionMatrix();
  }

  update(dt: number, time: number) {
    if (!this.enabled) {
      this.updateCameraIdle(time);
      return;
    }
    dt = Math.min(dt, 0.05);
    const forwardPressed = this.keys.has("KeyW") || this.keys.has("ArrowUp");
    const backPressed = this.keys.has("KeyS") || this.keys.has("ArrowDown");
    const leftPressed = this.keys.has("KeyA") || this.keys.has("ArrowLeft");
    const rightPressed = this.keys.has("KeyD") || this.keys.has("ArrowRight");
    const shift = this.keys.has("ShiftLeft") || this.keys.has("ShiftRight");
    const wantsMove = forwardPressed || backPressed || leftPressed || rightPressed;

    if (this.exhausted) {
      this.exhaustionTimer -= dt;
      if (this.exhaustionTimer <= 0 && this.stamina > 24) this.exhausted = false;
    }
    const canRun = shift && wantsMove && !this.exhausted && this.stamina > 2;
    this.running = canRun;

    if (this.running) {
      this.stamina = Math.max(0, this.stamina - dt * 25);
      if (this.stamina <= 0.5) {
        this.exhausted = true;
        this.exhaustionTimer = 1.7;
        this.running = false;
      }
    } else {
      this.stamina = Math.min(100, this.stamina + dt * 11);
    }

    this.tmpForward.set(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
    this.tmpRight.set(Math.cos(this.yaw), 0, -Math.sin(this.yaw));
    this.tmpDesired.set(0, 0, 0);
    if (forwardPressed) this.tmpDesired.add(this.tmpForward);
    if (backPressed) this.tmpDesired.sub(this.tmpForward);
    if (rightPressed) this.tmpDesired.add(this.tmpRight);
    if (leftPressed) this.tmpDesired.sub(this.tmpRight);
    this.moving = this.tmpDesired.lengthSq() > 0.001;
    if (this.moving) this.tmpDesired.normalize();

    const walkSpeed = 2.55;
    const runSpeed = 4.7;
    const targetSpeed = this.running ? runSpeed : walkSpeed;
    const acceleration = this.grounded ? 13 : 3.5;
    const targetVelX = this.tmpDesired.x * targetSpeed;
    const targetVelZ = this.tmpDesired.z * targetSpeed;
    const blend = Math.min(1, acceleration * dt);
    this.velocity.x += (targetVelX - this.velocity.x) * blend;
    this.velocity.z += (targetVelZ - this.velocity.z) * blend;
    if (!this.moving) {
      const damping = Math.min(1, dt * 11);
      this.velocity.x -= this.velocity.x * damping;
      this.velocity.z -= this.velocity.z * damping;
    }

    // horizontal collision, axis-separated for reliable sliding
    const nx = this.position.x + this.velocity.x * dt;
    if (!this.collides(nx, this.position.z, this.feetY)) {
      this.position.x = nx;
    } else {
      this.velocity.x = 0;
    }
    const nz = this.position.z + this.velocity.z * dt;
    if (!this.collides(this.position.x, nz, this.feetY)) {
      this.position.z = nz;
    } else {
      this.velocity.z = 0;
    }

    // ground following
    const ground = this.world.groundHeightAt(this.position.x, this.position.z, this.feetY);
    if (this.feetY <= ground + 0.56) {
      const snap = this.grounded ? 1 - Math.exp(-dt * 22) : 1 - Math.exp(-dt * 16);
      this.feetY += (ground - this.feetY) * snap;
      if (Math.abs(this.feetY - ground) < 0.006) this.feetY = ground;
      this.verticalVelocity = 0;
      this.grounded = true;
    } else {
      this.verticalVelocity -= 14 * dt;
      this.feetY += this.verticalVelocity * dt;
      this.grounded = false;
      if (this.feetY < ground) {
        this.feetY = ground;
        this.verticalVelocity = 0;
        this.grounded = true;
      }
    }

    // footstep cadence
    const planarSpeed = Math.hypot(this.velocity.x, this.velocity.z);
    this.distanceWalked += planarSpeed * dt;
    if (this.grounded && planarSpeed > 0.35) {
      const stride = this.running ? 1.35 : 1.85;
      this.stepDistance += planarSpeed * dt;
      if (this.stepDistance >= stride) {
        this.stepDistance = 0;
        const surface = this.world.surfaceAt(this.position.x, this.position.z, this.feetY);
        this.onFootstep?.(surface, this.running);
      }
      this.bobPhase += dt * (this.running ? 12.5 : 8.0);
      const targetBob = this.running ? 0.035 : 0.018;
      this.bobAmount += (targetBob - this.bobAmount) * Math.min(1, dt * 8);
    } else {
      this.bobAmount += (0 - this.bobAmount) * Math.min(1, dt * 8);
      this.stepDistance = 0;
    }

    // flashlight smoothing and model
    const targetPower = this.flashlightOn ? 1 : 0;
    this.flashlightPower += (targetPower - this.flashlightPower) * Math.min(1, dt * 12);
    const flicker = 1 + Math.sin(time * 21.7) * 0.012 + Math.sin(time * 7.3) * 0.018;
    // Keep the light in the render-state at all times. Toggling light count
    // forces a full shader recompile of the scene and causes long stalls.
    this.flashlight.visible = true;
    this.flashlight.intensity = this.flashlightPower * 48 * flicker;
    this.flashlightFill.intensity = 0;
    const eye = this.camera.position;
    const dir = this.camera.getWorldDirection(new THREE.Vector3());
    this.flashlight.position.set(
      eye.x + dir.z * 0.12,
      eye.y - 0.08,
      eye.z - dir.x * 0.12
    );
    this.flashlight.target.position.set(
      eye.x + dir.x * 10,
      eye.y + dir.y * 10 - 0.12,
      eye.z + dir.z * 10
    );
    this.flashlight.target.updateMatrixWorld();
    const lens = this.flashlightModel.userData.lens as THREE.Mesh | undefined;
    if (lens) {
      const mat = lens.material as THREE.MeshPhysicalMaterial;
      mat.emissiveIntensity = this.flashlightPower * 0.18;
    }
    this.flashlightModel.position.y = -0.255 + this.bobAmount * 0.1;
    this.flashlightModel.position.x = 0.28 + Math.sin(this.bobPhase * 0.5) * this.bobAmount * 0.12;
    this.flashlightModel.rotation.z = -0.02 + Math.sin(this.bobPhase * 0.5) * this.bobAmount * 0.5;

    this.updateCamera();
  }

  private collides(x: number, z: number, feetY: number) {
    const minY = feetY + 0.3;
    const maxY = feetY + HEIGHT;
    for (const c of this.world.colliders) {
      if (c.maxY <= minY || c.minY >= maxY) continue;
      const closestX = Math.max(c.minX, Math.min(x, c.maxX));
      const closestZ = Math.max(c.minZ, Math.min(z, c.maxZ));
      const dx = x - closestX;
      const dz = z - closestZ;
      if (dx * dx + dz * dz < RADIUS * RADIUS) return true;
    }
    return false;
  }

  private updateCamera() {
    this.camera.position.set(
      this.position.x,
      this.feetY + EYE_HEIGHT + Math.sin(this.bobPhase) * this.bobAmount,
      this.position.z
    );
    this.camera.rotation.set(this.pitch, this.yaw, 0);
  }

  private updateCameraIdle(time: number) {
    this.camera.position.set(this.position.x, this.feetY + EYE_HEIGHT + Math.sin(time * 0.55) * 0.002, this.position.z);
    this.camera.rotation.set(this.pitch + Math.sin(time * 0.37) * 0.0008, this.yaw, 0);
  }

  getEyePosition(target = new THREE.Vector3()) {
    return target.copy(this.camera.position);
  }

  getForward(target = new THREE.Vector3()) {
    return this.camera.getWorldDirection(target);
  }

  get staminaPercent() {
    return this.stamina;
  }
}

import * as THREE from "three";
import type { Interactable } from "../core/types";
import { radialGlowTexture } from "../world/textures";

export class InteractionSystem {
  readonly interactables = new Map<string, Interactable>();
  active: Interactable | null = null;
  enabled = true;

  private camera: THREE.PerspectiveCamera;
  private scene: THREE.Scene;
  private raycaster = new THREE.Raycaster();
  private center = new THREE.Vector2(0, 0);
  private markers = new Map<string, THREE.Sprite>();
  private markerTexture: THREE.Texture;
  private targetPos = new THREE.Vector3();
  private objectPos = new THREE.Vector3();
  private lastPrompt = "";
  private pulseTime = 0;

  onPromptChange?: (label: string | null) => void;

  constructor(camera: THREE.PerspectiveCamera, scene: THREE.Scene) {
    this.camera = camera;
    this.scene = scene;
    this.raycaster.far = 3.4;
    this.markerTexture = radialGlowTexture("rgba(240,233,207,0.95)", "rgba(240,233,207,0)");
  }

  add(item: Interactable) {
    this.interactables.set(item.id, item);
    item.object.traverse((child) => {
      child.userData.interactableId = item.id;
    });
    const sprite = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: this.markerTexture,
        color: 0xe6dfc6,
        transparent: true,
        opacity: 0.58,
        depthWrite: false,
        depthTest: true,
        blending: THREE.AdditiveBlending,
      })
    );
    sprite.scale.set(0.1, 0.1, 1);
    sprite.visible = false;
    sprite.renderOrder = 4;
    this.scene.add(sprite);
    this.markers.set(item.id, sprite);
    return item;
  }

  remove(id: string) {
    const item = this.interactables.get(id);
    if (item) {
      this.interactables.delete(id);
      const sprite = this.markers.get(id);
      if (sprite) {
        this.scene.remove(sprite);
        (sprite.material as THREE.SpriteMaterial).dispose();
        this.markers.delete(id);
      }
    }
    if (this.active?.id === id) {
      this.active = null;
      this.emitPrompt(null);
    }
  }

  setEnabled(enabled: boolean) {
    this.enabled = enabled;
    if (!enabled) {
      this.active = null;
      this.emitPrompt(null);
      for (const marker of this.markers.values()) marker.visible = false;
    }
  }

  update(time: number, dt: number) {
    this.pulseTime = time;
    if (!this.enabled) return;

    let found: Interactable | null = null;
    let bestDistance = Infinity;

    const interactiveObjects: THREE.Object3D[] = [];
    for (const item of this.interactables.values()) {
      if (item.enabled) interactiveObjects.push(item.object);
    }

    if (interactiveObjects.length) {
      this.raycaster.setFromCamera(this.center, this.camera);
      const hits = this.raycaster.intersectObjects(interactiveObjects, true);
      for (const hit of hits) {
        const id = hit.object.userData.interactableId as string | undefined;
        if (!id) continue;
        const item = this.interactables.get(id);
        if (!item || !item.enabled) continue;
        if (hit.distance > item.range) continue;
        found = item;
        bestDistance = hit.distance;
        break;
      }
    }

    // proximity fallback for very small clues
    if (!found) {
      const forward = this.camera.getWorldDirection(new THREE.Vector3());
      for (const item of this.interactables.values()) {
        if (!item.enabled) continue;
        item.object.getWorldPosition(this.objectPos);
        if (item.focusOffset) this.objectPos.add(item.focusOffset);
        else this.objectPos.y += 1.1;
        const to = this.objectPos.clone().sub(this.camera.position);
        const dist = to.length();
        if (dist > Math.min(item.range + 0.65, 2.8)) continue;
        const dot = to.normalize().dot(forward);
        if (dot > 0.78 && dist < bestDistance) {
          found = item;
          bestDistance = dist;
        }
      }
    }

    if (found?.id !== this.active?.id) {
      this.active = found;
      this.emitPrompt(found?.label ?? null);
    }

    // marker visibility / pulse
    for (const [id, sprite] of this.markers) {
      const item = this.interactables.get(id);
      if (!item || !item.enabled) {
        sprite.visible = false;
        continue;
      }
      item.object.getWorldPosition(this.targetPos);
      const dist = this.targetPos.distanceTo(this.camera.position);
      const focusOffset = item.focusOffset;
      if (focusOffset) this.targetPos.add(focusOffset);
      else this.targetPos.y += 1.15;
      sprite.position.copy(this.targetPos);
      const near = dist < item.range + 1.2;
      const isActive = this.active?.id === id;
      sprite.visible = near && (isActive || dist < 2.2);
      if (sprite.visible) {
        const pulse = 0.72 + Math.sin(time * 3.1 + id.length) * 0.22;
        sprite.scale.setScalar(isActive ? 0.28 : 0.16);
        (sprite.material as THREE.SpriteMaterial).opacity = isActive ? 0.95 : 0.28;
        sprite.position.y += Math.sin(time * 2.2 + id.length) * 0.014 * pulse;
      }
    }
  }

  interact() {
    if (!this.enabled) return false;
    if (!this.active || !this.active.enabled) return false;
    const item = this.active;
    return this.trigger(item.id);
  }

  trigger(id: string) {
    const item = this.interactables.get(id);
    if (!item || !item.enabled) return false;
    item.onInteract();
    if (item.oneShot) {
      item.enabled = false;
      if (this.active?.id === id) {
        this.active = null;
        this.emitPrompt(null);
      }
    }
    return true;
  }

  setLabel(id: string, label: string) {
    const item = this.interactables.get(id);
    if (item) item.label = label;
  }

  enable(id: string, enabled: boolean) {
    const item = this.interactables.get(id);
    if (item) item.enabled = enabled;
  }

  private emitPrompt(label: string | null) {
    if (label === this.lastPrompt) return;
    this.lastPrompt = label ?? "";
    this.onPromptChange?.(label);
  }
}

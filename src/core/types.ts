import type * as THREE from "three";

export type QualityLevel = "high" | "medium" | "low";

export interface Settings {
  quality: QualityLevel;
  volume: number;
  sensitivity: number;
  grain: boolean;
}

export interface Collider {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  minZ: number;
  maxZ: number;
  tag?: string;
}

export interface Interactable {
  id: string;
  label: string;
  hint?: string;
  object: THREE.Object3D;
  range: number;
  enabled: boolean;
  fading?: boolean;
  oneShot?: boolean;
  onInteract: () => void;
  focusOffset?: THREE.Vector3;
}

export interface StoryFlag {
  [key: string]: boolean | number | string;
}

export type SurfaceKind = "wet" | "tile" | "wood" | "concrete" | "metal" | "grass";

export interface GroundZone {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  y: number;
  level?: number;
  stair?: "up" | "down" | null;
}

export interface TriggerZone {
  id: string;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  minY?: number;
  maxY?: number;
  once: boolean;
  fired: boolean;
  onEnter: () => void;
}

export interface DocContent {
  kicker: string;
  title: string;
  html: string;
}

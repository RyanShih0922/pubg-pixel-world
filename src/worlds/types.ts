export type LayerKind =
  | 'sky'
  | 'distant'
  | 'main'
  | 'ground'
  | 'characters'
  | 'foreground'
  | 'effects';

export interface SceneLayerConfig {
  id: string;
  kind: LayerKind;
  /** Procedural fill for Phase 1 placeholders. */
  fill?: string;
  gradient?: [string, string];
  image?: string;
  x?: number;
  y?: number;
  scale?: number;
  visible?: boolean;
  opacity?: number;
  zIndex: number;
  scrollSpeed?: number;
  parallax?: number;
  animation?: {
    type: 'none' | 'spritesheet' | 'drift';
    fps?: number;
    driftX?: number;
    driftY?: number;
  };
}

export type EffectType =
  | 'snow'
  | 'rain'
  | 'particles'
  | 'clouds'
  | 'leaves'
  | 'lighting';

export interface EnvironmentEffectConfig {
  type: EffectType;
  enabled: boolean;
  density: number;
  speed: number;
  opacity: number;
  color?: string;
}

export interface WorldBounds {
  minX: number;
  maxX: number;
  groundY: number;
}

export interface WorldDefinition {
  id: string;
  name: string;
  width: number;
  height: number;
  transparent?: boolean;
  bounds: WorldBounds;
  layers: SceneLayerConfig[];
  effects: EnvironmentEffectConfig[];
}

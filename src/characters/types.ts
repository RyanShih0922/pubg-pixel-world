export type AnimationName = 'idle' | 'walk' | 'sit' | 'emote';

export interface AnimationDefinition {
  frames: number;
  fps: number;
  loop: boolean;
  /** After non-looping animation reaches last frame, hold before finishing (ms). */
  holdMs?: number;
  /** Optional explicit frame indices for sheets. */
  frameIndices?: number[];
  /** Individual transparent PNG frames relative to assetBase. */
  frameFiles?: string[];
}

export interface CharacterDefinition {
  id: string;
  displayName: string;
  spriteWidth: number;
  spriteHeight: number;
  scale: number;
  /** Higher draws in front when characters overlap. */
  drawOrder?: number;
  /** Emote 相對一般姿勢的縮放（正面幀常顯小）。 */
  emoteScale?: number;
  /** Emote 時額外 Y 偏移（正值往下，對齊站姿腳底）。 */
  emoteOffsetY?: number;
  /** Y offset applied only during sit animation (positive = lower). */
  sitOffsetY?: number;
  /** 坐下相對一般姿勢的縮放（部分角色坐下幀偏大）。 */
  sitScale?: number;
  anchor: { x: number; y: number };
  groundOffset: number;
  animations: {
    idle: AnimationDefinition;
    walk: AnimationDefinition;
    sit: AnimationDefinition;
    /** Optional one-shot emote (e.g. airdrop). */
    emote?: AnimationDefinition;
  };
  /** Base URL/path for character assets, e.g. /assets/characters/mummy_01 */
  assetBase?: string;
  /** Full sprite sheet path relative to site root. */
  spritesheet?: string;
  /** Placeholder generation seed / palette when assets missing. */
  placeholder: {
    bodyColor: string;
    wrapColor: string;
    eyeColor: string;
  };
  thumbnail?: string;
  referenceImage?: string;
}

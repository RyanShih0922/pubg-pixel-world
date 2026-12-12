export interface VehicleFrameSet {
  approach: string[];
  drive: string[];
  exit: string[];
  trail: string[];
  smoke: string[];
  ice: string[];
}

export interface VehicleDefinition {
  id: string;
  displayName: string;
  /** Approximate native sprite height used for scale math. */
  nativeHeight: number;
  /** Lift showcase above ground (jets). Default 0 = ground vehicle. */
  altitudeLift?: number;
  /** Extra multiplier on top of global presentation scale. */
  presentationScale?: number;
  /** Show donor name under the vehicle (jets). Default above. */
  nameBelow?: boolean;
  /** Optional engine/jet sound URL; omit to skip vehicle-specific audio. */
  soundUrl?: string;
  /** Start playback at this offset (seconds). Default 0. */
  soundStartSec?: number;
  /** Playback volume 0–1. Default 0.2. */
  soundVolume?: number;
  frames: VehicleFrameSet;
}

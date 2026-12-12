import type { VehicleDefinition } from './types';

const BENTLEY_BASE = '/assets/props/vehicles/bentley_ice_blue';
const JET_BASE = '/assets/props/vehicles/gold_private_jet';

function seq(base: string, prefix: string, count: number, version: number): string[] {
  return Array.from({ length: count }, (_, i) => {
    const n = String(i).padStart(2, '0');
    return `${base}/${prefix}_${n}.png?v=${version}`;
  });
}

const BENTLEY_ICE_BLUE: VehicleDefinition = {
  id: 'bentley_ice_blue',
  displayName: '跑車',
  nativeHeight: 67,
  altitudeLift: 0,
  soundUrl: `${BENTLEY_BASE}/engine.mp3?v=1`,
  frames: {
    approach: seq(BENTLEY_BASE, 'approach', 4, 7),
    drive: seq(BENTLEY_BASE, 'drive', 8, 7),
    exit: seq(BENTLEY_BASE, 'exit', 4, 7),
    trail: seq(BENTLEY_BASE, 'trail', 4, 7),
    smoke: seq(BENTLEY_BASE, 'smoke', 4, 7),
    ice: seq(BENTLEY_BASE, 'ice', 4, 7),
  },
};

const GOLD_PRIVATE_JET: VehicleDefinition = {
  id: 'gold_private_jet',
  displayName: '私人飛機',
  nativeHeight: 89,
  altitudeLift: -24,
  presentationScale: 1.35,
  nameBelow: true,
  soundUrl: `${JET_BASE}/engine.mp3?v=1`,
  soundStartSec: 6.5,
  soundVolume: 0.85,
  frames: {
    approach: seq(JET_BASE, 'approach', 4, 1),
    drive: seq(JET_BASE, 'drive', 8, 1),
    exit: seq(JET_BASE, 'exit', 4, 1),
    trail: seq(JET_BASE, 'trail', 4, 1),
    smoke: seq(JET_BASE, 'smoke', 4, 1),
    ice: seq(JET_BASE, 'ice', 4, 1),
  },
};

const VEHICLES: VehicleDefinition[] = [BENTLEY_ICE_BLUE, GOLD_PRIVATE_JET];

export function listVehicles(): VehicleDefinition[] {
  return [...VEHICLES];
}

export function getVehicle(id: string): VehicleDefinition | undefined {
  return VEHICLES.find((v) => v.id === id);
}

export function getDefaultVehicleId(): string {
  return BENTLEY_ICE_BLUE.id;
}

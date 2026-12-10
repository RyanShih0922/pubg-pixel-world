import { desert_night } from './desert_night';
import { transparent_world } from './transparent';
import type { WorldDefinition } from './types';

const worlds: Record<string, WorldDefinition> = {
  [desert_night.id]: desert_night,
  [transparent_world.id]: transparent_world,
};

export function getWorld(id: string): WorldDefinition | undefined {
  return worlds[id];
}

export function listWorlds(): WorldDefinition[] {
  return Object.values(worlds);
}

export function registerWorld(def: WorldDefinition): void {
  worlds[def.id] = def;
}

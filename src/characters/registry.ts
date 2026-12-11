import { black_mummy_01 } from './black_mummy_01';
import { duck_01 } from './duck_01';
import { fire_mummy_01 } from './fire_mummy_01';
import { ice_cube_01 } from './ice_cube_01';
import { ice_mummy_01 } from './ice_mummy_01';
import { miravix_01 } from './miravix_01';
import { mummy_01 } from './mummy_01';
import { pharaoh_01 } from './pharaoh_01';
import { purple_shark_01 } from './purple_shark_01';
import { shark_01 } from './shark_01';
import type { CharacterDefinition } from './types';

const characters: Record<string, CharacterDefinition> = {
  [mummy_01.id]: mummy_01,
  [black_mummy_01.id]: black_mummy_01,
  [fire_mummy_01.id]: fire_mummy_01,
  [ice_mummy_01.id]: ice_mummy_01,
  [shark_01.id]: shark_01,
  [purple_shark_01.id]: purple_shark_01,
  [pharaoh_01.id]: pharaoh_01,
  [miravix_01.id]: miravix_01,
  [ice_cube_01.id]: ice_cube_01,
  [duck_01.id]: duck_01,
};

export function getCharacter(id: string): CharacterDefinition | undefined {
  return characters[id];
}

export function listCharacters(): CharacterDefinition[] {
  return Object.values(characters);
}

export function registerCharacter(def: CharacterDefinition): void {
  characters[def.id] = def;
}

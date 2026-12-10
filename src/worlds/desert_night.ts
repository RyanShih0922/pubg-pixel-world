import type { WorldDefinition } from './types';

export const desert_night: WorldDefinition = {
  id: 'desert_night',
  name: 'Erangel',
  width: 1080,
  height: 194,
  transparent: false,
  bounds: {
    minX: 40,
    maxX: 1040,
    // 整圖縮放後，泥土路約在底部
    groundY: 178,
  },
  layers: [
    {
      id: 'bg',
      kind: 'main',
      image: '/assets/worlds/desert_night/bg.png',
      zIndex: 0,
      opacity: 1,
    },
    {
      id: 'characters',
      kind: 'characters',
      zIndex: 4,
    },
    {
      id: 'effects',
      kind: 'effects',
      zIndex: 6,
    },
  ],
  effects: [],
};

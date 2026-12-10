import type { WorldDefinition } from './types';

export const transparent_world: WorldDefinition = {
  id: 'transparent',
  name: '透明(無背景)',
  width: 1080,
  height: 194,
  transparent: true,
  bounds: {
    minX: 50,
    maxX: 1030,
    groundY: 162,
  },
  layers: [
    {
      id: 'characters',
      kind: 'characters',
      zIndex: 5,
    },
  ],
  effects: [],
};

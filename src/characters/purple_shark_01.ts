import type { CharacterDefinition } from './types';

/** 紫迷彩鯊魚帽（Purple Bape）。 */
export const purple_shark_01: CharacterDefinition = {
  id: 'purple_shark_01',
  displayName: 'Purple Bape',
  spriteWidth: 96,
  spriteHeight: 96,
  scale: 1.5,
  sitScale: 0.78,
  drawOrder: 100,
  anchor: { x: 0.5, y: 1 },
  groundOffset: 0,
  assetBase: '/assets/characters/purple_shark_01',
  spritesheet: '/assets/characters/purple_shark_01/spritesheet.png',
  thumbnail: '/assets/characters/purple_shark_01/idle/frame_00.png',
  referenceImage: '/assets/characters/purple_shark_01/source_sheet.png',
  animations: {
    idle: {
      frames: 4,
      fps: 4,
      loop: true,
      frameFiles: [
        'idle/frame_00.png',
        'idle/frame_01.png',
        'idle/frame_02.png',
        'idle/frame_03.png',
      ],
    },
    walk: {
      frames: 8,
      fps: 8,
      loop: true,
      frameFiles: [
        'walk/frame_00.png',
        'walk/frame_01.png',
        'walk/frame_02.png',
        'walk/frame_03.png',
        'walk/frame_04.png',
        'walk/frame_05.png',
        'walk/frame_06.png',
        'walk/frame_07.png',
      ],
    },
    sit: {
      frames: 2,
      fps: 3,
      loop: true,
      frameFiles: ['sit/frame_02.png', 'sit/frame_03.png'],
    },
  },
  placeholder: {
    bodyColor: '#6b5bdb',
    wrapColor: '#c43c4a',
    eyeColor: '#f5f5f5',
  },
};

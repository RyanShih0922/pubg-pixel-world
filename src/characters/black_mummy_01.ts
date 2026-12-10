import type { CharacterDefinition } from './types';

/** Black / Shadow Mummy。 */
export const black_mummy_01: CharacterDefinition = {
  id: 'black_mummy_01',
  displayName: 'Black Mummy',
  spriteWidth: 96,
  spriteHeight: 96,
  scale: 1.425,
  sitScale: 0.78,
  drawOrder: 2,
  anchor: { x: 0.5, y: 1 },
  groundOffset: 0,
  assetBase: '/assets/characters/black_mummy_01',
  spritesheet: '/assets/characters/black_mummy_01/spritesheet.png',
  thumbnail: '/assets/characters/black_mummy_01/idle/frame_00.png',
  referenceImage: '/assets/characters/black_mummy_01/source_sheet.png',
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
    bodyColor: '#c8c2b4',
    wrapColor: '#2a2438',
    eyeColor: '#f5f5f5',
  },
};

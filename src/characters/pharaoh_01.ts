import type { CharacterDefinition } from './types';

/** Pharaoh X-Suit（金色盔甲）。 */
export const pharaoh_01: CharacterDefinition = {
  id: 'pharaoh_01',
  displayName: 'Pharaoh X-Suit',
  spriteWidth: 96,
  spriteHeight: 96,
  scale: 1.53,
  sitScale: 0.78,
  drawOrder: 3,
  anchor: { x: 0.5, y: 1 },
  groundOffset: 0,
  assetBase: '/assets/characters/pharaoh_01',
  spritesheet: '/assets/characters/pharaoh_01/spritesheet.png',
  thumbnail: '/assets/characters/pharaoh_01/idle/frame_00.png',
  referenceImage: '/assets/characters/pharaoh_01/source_sheet.png',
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
    bodyColor: '#e8c24a',
    wrapColor: '#2f5fd0',
    eyeColor: '#1e293b',
  },
};

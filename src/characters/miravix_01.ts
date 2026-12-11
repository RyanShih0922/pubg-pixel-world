import type { CharacterDefinition } from './types';

export const miravix_01: CharacterDefinition = {
  id: 'miravix_01',
  displayName: 'Miravix X-Suit',
  spriteWidth: 112,
  spriteHeight: 96,
  scale: 1.50,
  sitScale: 0.85,
  sitOffsetY: 14,
  drawOrder: 3,
  anchor: { x: 0.5, y: 1 },
  groundOffset: 0,
  assetBase: '/assets/characters/miravix_01',
  spritesheet: '/assets/characters/miravix_01/spritesheet.png',
  thumbnail: '/assets/characters/miravix_01/idle/frame_00.png',
  referenceImage: '/assets/characters/miravix_01/spritesheet.png',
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
      // 前兩幀是站→坐過渡，閒置只播真正坐下的幀
      frames: 2,
      fps: 3,
      loop: true,
      frameFiles: ['sit/frame_02.png', 'sit/frame_03.png'],
    },
  },
  placeholder: {
    bodyColor: '#facc15',
    wrapColor: '#fef08a',
    eyeColor: '#78350f',
  },
};

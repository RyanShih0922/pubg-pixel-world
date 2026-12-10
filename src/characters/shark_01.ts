import type { CharacterDefinition } from './types';

/** 黃色鯊魚帽（Yellow Bape；顯示名稱避開外部品牌字樣）。 */
export const shark_01: CharacterDefinition = {
  id: 'shark_01',
  displayName: 'Yellow Bape',
  spriteWidth: 96,
  spriteHeight: 96,
  scale: 1.5,
  drawOrder: 4,
  emoteScale: 1.2,
  emoteOffsetY: 32,
  anchor: { x: 0.5, y: 1 },
  groundOffset: 0,
  assetBase: '/assets/characters/shark_01',
  spritesheet: '/assets/characters/shark_01/spritesheet.png',
  thumbnail: '/assets/characters/shark_01/idle/frame_00.png',
  referenceImage: '/assets/characters/shark_01/source_sheet.png',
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
    emote: {
      frames: 8,
      fps: 4,
      loop: false,
      holdMs: 1200,
      frameFiles: [
        'emote_clean/frame_00.png',
        'emote_clean/frame_01.png',
        'emote_clean/frame_02.png',
        'emote_clean/frame_03.png',
        'emote_clean/frame_04.png',
        'emote_clean/frame_05.png',
        'emote_clean/frame_06.png',
        'emote_clean/frame_07.png',
      ],
    },
  },
  placeholder: {
    bodyColor: '#f0c44c',
    wrapColor: '#e89b2d',
    eyeColor: '#1e293b',
  },
};

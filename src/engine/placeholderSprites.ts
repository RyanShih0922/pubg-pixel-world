import { Texture } from 'pixi.js';
import type { AnimationName, CharacterDefinition } from '@/characters/types';

function hexToRgb(hex: string): [number, number, number] {
  const h = hex.replace('#', '');
  const n = parseInt(h.length === 3 ? h.split('').map((c) => c + c).join('') : h, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function setPixel(
  data: Uint8ClampedArray,
  w: number,
  x: number,
  y: number,
  r: number,
  g: number,
  b: number,
  a = 255,
): void {
  if (x < 0 || y < 0 || x >= w || y >= w) return;
  const i = (y * w + x) * 4;
  data[i] = r;
  data[i + 1] = g;
  data[i + 2] = b;
  data[i + 3] = a;
}

function fillRect(
  data: Uint8ClampedArray,
  w: number,
  x: number,
  y: number,
  rw: number,
  rh: number,
  r: number,
  g: number,
  b: number,
  a = 255,
): void {
  for (let py = y; py < y + rh; py++) {
    for (let px = x; px < x + rw; px++) {
      setPixel(data, w, px, py, r, g, b, a);
    }
  }
}

/** 產生原創占位木乃伊像素幀（非任何遊戲官方素材）。 */
function drawMummyFrame(
  def: CharacterDefinition,
  anim: Exclude<AnimationName, 'emote'>,
  frameIndex: number,
): ImageData {
  const size = def.spriteWidth;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const img = ctx.createImageData(size, size);
  const data = img.data;

  const [br, bg, bb] = hexToRgb(def.placeholder.bodyColor);
  const [wr, wg, wb] = hexToRgb(def.placeholder.wrapColor);
  const [er, eg, eb] = hexToRgb(def.placeholder.eyeColor);

  const bob =
    anim === 'idle'
      ? Math.round(Math.sin((frameIndex / def.animations.idle.frames) * Math.PI * 2) * 2)
      : anim === 'walk'
        ? (frameIndex % 2 === 0 ? 0 : -2)
        : 6;

  const sitShrink = anim === 'sit' ? 10 : 0;
  const bodyTop = 28 + bob + sitShrink;
  const bodyH = 44 - sitShrink;

  fillRect(data, size, 30, 88, 36, 4, 0, 0, 0, 60);

  if (anim === 'walk') {
    const swing = frameIndex % 8;
    const left = swing < 4 ? -3 : 3;
    const right = -left;
    fillRect(data, size, 38 + left, 70 + bob, 8, 16, br, bg, bb);
    fillRect(data, size, 50 + right, 70 + bob, 8, 16, br, bg, bb);
  } else if (anim === 'sit') {
    fillRect(data, size, 34, 72, 12, 10, br, bg, bb);
    fillRect(data, size, 50, 72, 12, 10, br, bg, bb);
  } else {
    fillRect(data, size, 40, 72 + bob, 8, 14, br, bg, bb);
    fillRect(data, size, 48, 72 + bob, 8, 14, br, bg, bb);
  }

  fillRect(data, size, 34, bodyTop, 28, bodyH, wr, wg, wb);
  for (let band = 0; band < 5; band++) {
    const y = bodyTop + 6 + band * 7;
    fillRect(data, size, 34, y, 28, 2, br, bg, bb, 180);
  }

  const headY = bodyTop - 18;
  fillRect(data, size, 36, headY, 24, 20, wr, wg, wb);
  fillRect(data, size, 36, headY + 4, 24, 2, br, bg, bb, 160);
  fillRect(data, size, 36, headY + 10, 24, 2, br, bg, bb, 160);

  const blink = anim === 'idle' && frameIndex === 3;
  if (!blink) {
    fillRect(data, size, 42, headY + 8, 4, 4, er, eg, eb);
    fillRect(data, size, 50, headY + 8, 4, 4, er, eg, eb);
  } else {
    fillRect(data, size, 42, headY + 10, 4, 1, er, eg, eb);
    fillRect(data, size, 50, headY + 10, 4, 1, er, eg, eb);
  }

  if (anim === 'sit') {
    fillRect(data, size, 28, bodyTop + 12, 8, 14, wr, wg, wb);
    fillRect(data, size, 60, bodyTop + 12, 8, 14, wr, wg, wb);
  } else if (anim === 'walk') {
    const armSwing = frameIndex % 8 < 4 ? -4 : 4;
    fillRect(data, size, 28, bodyTop + 8 + armSwing, 8, 18, wr, wg, wb);
    fillRect(data, size, 60, bodyTop + 8 - armSwing, 8, 18, wr, wg, wb);
  } else {
    fillRect(data, size, 28, bodyTop + 10, 8, 16, wr, wg, wb);
    fillRect(data, size, 60, bodyTop + 10, 8, 16, wr, wg, wb);
  }

  return img;
}

export type CharacterTexturePack = {
  idle: Texture[];
  walk: Texture[];
  sit: Texture[];
  emote: Texture[];
};

const cache = new Map<string, CharacterTexturePack>();

export function getPlaceholderTextures(def: CharacterDefinition): CharacterTexturePack {
  const cached = cache.get(def.id);
  if (cached) return cached;

  const pack: CharacterTexturePack = {
    idle: [],
    walk: [],
    sit: [],
    emote: [],
  };

  (['idle', 'walk', 'sit'] as const).forEach((anim) => {
    const count = def.animations[anim].frames;
    for (let i = 0; i < count; i++) {
      const imageData = drawMummyFrame(def, anim, i);
      const canvas = document.createElement('canvas');
      canvas.width = def.spriteWidth;
      canvas.height = def.spriteHeight;
      const ctx = canvas.getContext('2d')!;
      ctx.putImageData(imageData, 0, 0);
      const texture = Texture.from(canvas);
      texture.source.scaleMode = 'nearest';
      pack[anim].push(texture);
    }
  });

  cache.set(def.id, pack);
  return pack;
}

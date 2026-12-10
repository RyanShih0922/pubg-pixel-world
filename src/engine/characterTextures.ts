import { Assets, Texture } from 'pixi.js';
import type { CharacterDefinition } from '@/characters/types';
import { getPlaceholderTextures, type CharacterTexturePack } from './placeholderSprites';

const cache = new Map<string, CharacterTexturePack>();
const loading = new Map<string, Promise<CharacterTexturePack>>();

const ASSET_REV = '43';

function cacheKey(characterId: string): string {
  return `${characterId}@${ASSET_REV}`;
}

async function loadFrame(url: string): Promise<Texture> {
  const bust = url.includes('?') ? `${url}&v=${ASSET_REV}` : `${url}?v=${ASSET_REV}`;
  const texture = await Assets.load<Texture>(bust);
  texture.source.scaleMode = 'nearest';
  return texture;
}

export async function loadCharacterTextures(
  def: CharacterDefinition,
): Promise<CharacterTexturePack> {
  const key = cacheKey(def.id);
  const cached = cache.get(key);
  if (cached) {
    const needsEmote = (def.animations.emote?.frameFiles?.length ?? 0) > 0;
    if (needsEmote && cached.emote.length === 0) {
      cache.delete(key);
    } else {
      return cached;
    }
  }

  const inflight = loading.get(key);
  if (inflight) return inflight;

  const task = (async () => {
    const hasFiles =
      Boolean(def.assetBase) &&
      (['idle', 'walk', 'sit'] as const).every(
        (anim) => (def.animations[anim].frameFiles?.length ?? 0) > 0,
      );

    if (!hasFiles) {
      const pack = getPlaceholderTextures(def);
      cache.set(key, pack);
      return pack;
    }

    try {
      const pack: CharacterTexturePack = { idle: [], walk: [], sit: [], emote: [] };
      for (const anim of ['idle', 'walk', 'sit'] as const) {
        const files = def.animations[anim].frameFiles ?? [];
        pack[anim] = await Promise.all(
          files.map((file) => loadFrame(`${def.assetBase}/${file}`)),
        );
      }
      const emoteFiles = def.animations.emote?.frameFiles ?? [];
      if (emoteFiles.length > 0) {
        pack.emote = await Promise.all(
          emoteFiles.map((file) => loadFrame(`${def.assetBase}/${file}`)),
        );
      }
      cache.set(key, pack);
      return pack;
    } catch (err) {
      console.warn(`[textures] failed to load ${def.id}, using placeholder`, err);
      const pack = getPlaceholderTextures(def);
      cache.set(key, pack);
      return pack;
    } finally {
      loading.delete(key);
    }
  })();

  loading.set(key, task);
  return task;
}

export function getCachedCharacterTextures(
  characterId: string,
): CharacterTexturePack | undefined {
  return cache.get(cacheKey(characterId));
}

/** 開發時熱更新素材定義後清快取。 */
export function clearCharacterTextureCache(characterId?: string): void {
  if (characterId) {
    for (const key of [...cache.keys()]) {
      if (key === characterId || key.startsWith(`${characterId}@`)) {
        cache.delete(key);
      }
    }
  } else {
    cache.clear();
  }
}

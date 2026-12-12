import type { CarGiftVehicleSetting, NameplateConfig, OverlaySettings } from './types';

export function defaultCarGiftVehicleSetting(id: string): CarGiftVehicleSetting {
  if (id === 'gold_private_jet') {
    return {
      id,
      enabled: true,
      minCoins: 500,
      durationMs: 8000,
      maxScale: 1,
      effectsEnabled: true,
      soundEnabled: true,
      screenShakeEnabled: true,
    };
  }
  return {
    id,
    enabled: true,
    minCoins: 100,
    durationMs: 5000,
    maxScale: 1,
    effectsEnabled: true,
    soundEnabled: true,
    screenShakeEnabled: true,
  };
}

export const DEFAULT_SETTINGS: OverlaySettings = {
  width: 1080,
  height: 194,
  transparentBackground: true,
  targetFps: 30,
  maxActiveCharacters: 6,
  characterScale: 1,
  walkSpeed: 42,
  /** 無活動超過此時長 → 坐下（仍留在場上）。 */
  sitAfterMs: 5 * 60 * 1000,
  /** 無活動超過此時長 → 離場。 */
  inactivityMs: 10 * 60 * 1000,
  // 真直播：TikFinity Desktop 的 WebSocket（21213）；Mock 21214 僅供開發測試，可在 Settings 切換
  tikfinityEndpoint: 'ws://127.0.0.1:21213/',
  paused: false,
  airdropMinCoins: 10,
  airdropEnabled: true,
  airdropSoundEnabled: true,
  carGiftEnabled: true,
  carGiftMinCoins: 100,
  carGiftVehicleId: 'bentley_ice_blue',
  carGiftVehicles: [
    defaultCarGiftVehicleSetting('bentley_ice_blue'),
    defaultCarGiftVehicleSetting('gold_private_jet'),
  ],
  carGiftDurationMs: 5000,
  carGiftMaxScale: 1,
  carGiftEffectsEnabled: true,
  carGiftScreenShakeEnabled: true,
  carGiftSoundEnabled: true,
};

export const DEFAULT_NAMEPLATE: NameplateConfig = {
  visible: true,
  // 粗體系統字，直播壓縮後仍較清楚（不依賴外掛字型）
  fontFamily: 'Arial Black, Impact, Segoe UI Black, Arial, sans-serif',
  fontSize: 18,
  fill: '#ffffff',
  stroke: '#000000',
  strokeThickness: 6,
  offsetY: 16,
  maxChars: 14,
};

export const DEFAULT_WORLD_ID = 'desert_night';

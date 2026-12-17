import type { GiftUnlockRule } from '../gifts/types';

export type CharacterState = 'IDLE' | 'WALK' | 'SIT' | 'EMOTE';

export interface CarGiftVehicleSetting {
  id: string;
  enabled: boolean;
  minCoins: number;
  durationMs: number;
  maxScale: number;
  effectsEnabled: boolean;
  soundEnabled: boolean;
  screenShakeEnabled: boolean;
}

export interface OverlaySettings {
  width: number;
  height: number;
  transparentBackground: boolean;
  targetFps: number;
  maxActiveCharacters: number;
  characterScale: number;
  walkSpeed: number;
  /** 無活動超過此時長 → 角色坐下。 */
  sitAfterMs: number;
  /** 無活動超過此時長 → 角色離場。 */
  inactivityMs: number;
  tikfinityEndpoint: string;
  paused: boolean;
  /** 單次送禮總價值達此幣數 → 右側掉落空投箱。 */
  airdropMinCoins: number;
  /** 是否啟用空投（關閉後送禮不會掉空投）。 */
  airdropEnabled: boolean;
  /** 是否播放空投音效。 */
  airdropSoundEnabled: boolean;
  /** 任一車輛動畫開啟時為 true（由 carGiftVehicles 同步）。 */
  carGiftEnabled: boolean;
  /** 啟用車輛中最低門檻（同步自 carGiftVehicles；給空投互斥用）。 */
  carGiftMinCoins: number;
  /** 舊欄位：目前選中／預設車輛 id。 */
  carGiftVehicleId: string;
  /** 各車輛獨立設定（開關／門檻／時長／縮放／特效）。 */
  carGiftVehicles: CarGiftVehicleSetting[];
  /** @deprecated 已改到各車輛；保留相容。 */
  carGiftDurationMs: number;
  /** @deprecated 已改到各車輛；保留相容。 */
  carGiftMaxScale: number;
  /** @deprecated 已改到各車輛；保留相容。 */
  carGiftEffectsEnabled: boolean;
  /** @deprecated 已改到各車輛；保留相容。 */
  carGiftScreenShakeEnabled: boolean;
  /** @deprecated 已改到各車輛；保留相容。 */
  carGiftSoundEnabled: boolean;
}

export interface NameplateConfig {
  visible: boolean;
  fontFamily: string;
  fontSize: number;
  fill: string;
  stroke: string;
  strokeThickness: number;
  offsetY: number;
  maxChars: number;
}

export interface RawEventLogItem {
  id: string;
  at: number;
  direction: 'in' | 'out' | 'system';
  summary: string;
}

/** 這一場已計分的送禮，給主播在控制區查看。 */
export interface SessionGiftItem {
  id: string;
  at: number;
  viewerId: string;
  name: string;
  gift: string;
  quantity: number;
  coins: number | null;
  simulated: boolean;
}

export interface ViewerListItem {
  viewerId: string;
  username?: string;
  displayName: string;
  simulated: boolean;
  sessionCoins: number;
  lifetimeCoins: number;
  unlockedCharacters: string[];
  selectedCharacter: string | null;
  manualOverride: string | null;
  lastSeen: number;
  active: boolean;
}

export interface UsernameOverrideItem {
  username: string;
  characterId: string;
}

export interface ManualCharacterItem {
  id: string;
  displayName: string;
  characterId: string;
  /** 主播／常駐模式：不因閒置坐下、不因閒置離場，也不受人數上限擠掉。 */
  alwaysActive: boolean;
  /** 建立時間（非 alwaysActive 時用來計算閒置坐下／離場）。 */
  createdAt: number;
}

export interface AirdropEvent {
  id: number;
  at: number;
  viewerName: string;
  giftName: string;
  coins: number;
}

export interface CarGiftEvent {
  id: number;
  at: number;
  viewerName: string;
  giftName: string;
  coins: number;
  vehicleId: string;
}

export interface VictoryStatueEvent {
  id: number;
  at: number;
}

export interface AppSnapshot {
  settings: OverlaySettings;
  nameplate: NameplateConfig;
  currentWorldId: string;
  availableWorlds: { id: string; name: string }[];
  activeCharacters: ActiveCharacterView[];
  unlockedViewerCount: number;
  tikfinityStatus: 'disconnected' | 'connecting' | 'connected' | 'error';
  overlayUrl: string;
  paused: boolean;
  giftRules: GiftUnlockRule[];
  viewers: ViewerListItem[];
  /** 用 TikTok @使用者名稱 固定角色（跨場次）。 */
  usernameOverrides: UsernameOverrideItem[];
  /** 主播手動新增的角色（可設定常駐不閒置、不離場）。 */
  manualCharacters: ManualCharacterItem[];
  rawEvents: RawEventLogItem[];
  /** 按下開始直播之後的送禮，新的在前。 */
  sessionGifts: SessionGiftItem[];
  /** Dashboard 測試：強制所有場上角色姿勢；null = 自動。 */
  poseOverride: CharacterState | null;
  /** 最近一次送禮觸發的空投事件。 */
  lastAirdrop: AirdropEvent | null;
  /** 最近一次達標觸發的豪車禮物動畫（可排隊）。 */
  lastCarGift: CarGiftEvent | null;
  /** 是否開啟勝利雕像（ON = 升起並持續顯示；OFF = 淡出隱藏）。 */
  victoryStatueActive: boolean;
  /** 是否已按下「開始直播」（開啟時才連線／掃描 TikFinity）。 */
  streamActive: boolean;
}

export interface ActiveCharacterView {
  instanceId: string;
  viewerId: string;
  displayName: string;
  customLabel?: string;
  characterId: string;
  state: CharacterState;
  simulated: boolean;
  x: number;
  y: number;
  /** 最後活動時間；overlay 用來決定是否坐下。 */
  lastSeen?: number;
  /** 常駐模式：不因閒置坐下、不離場。 */
  neverInactive?: boolean;
  /** 圖層優先序：vip(me) > streamer(主播常駐) > manual(手動) > fixed(@固定名單) > normal(一般)。 */
  layerTier?: 'normal' | 'fixed' | 'manual' | 'streamer' | 'vip';
}

export type ClientMessage =
  | { type: 'subscribe' }
  | { type: 'pause'; paused: boolean }
  | { type: 'setStreamActive'; active: boolean }
  | { type: 'setVictoryStatue'; active: boolean }
  | { type: 'clearActive' }
  | { type: 'setWorld'; worldId: string }
  | { type: 'updateSettings'; settings: Partial<OverlaySettings> }
  | { type: 'setGiftRules'; rules: GiftUnlockRule[] }
  | { type: 'assignCharacter'; viewerId: string; characterId: string | null }
  | {
      type: 'assignByUsername';
      username: string;
      characterId: string | null;
    }
  | {
      type: 'addManualCharacter';
      displayName: string;
      characterId: string;
      alwaysActive: boolean;
    }
  | { type: 'toggleManualCharacterAlwaysActive'; id: string; alwaysActive: boolean }
  | { type: 'removeManualCharacter'; id: string }
  | { type: 'setPoseOverride'; pose: CharacterState | null }
  | { type: 'testCarGift'; viewerName?: string; vehicleId?: string }
  | { type: 'testAirdrop'; viewerName?: string }
  | { type: 'simulate'; action: SimulateAction };

export type ServerMessage =
  | { type: 'snapshot'; payload: AppSnapshot }
  | { type: 'error'; message: string };

export type SimulateAction =
  | {
      kind: 'gift';
      viewerId?: string;
      username?: string;
      displayName?: string;
      giftId?: string;
      giftName?: string;
      quantity?: number;
      coinValue?: number;
      repeat?: number;
      /** 測試用：這筆送禮的時間。 */
      at?: number;
    }
  | {
      kind: 'tikfinityMock';
      username?: string;
      displayName?: string;
      giftId?: string;
      giftName?: string;
      quantity?: number;
      coinValue?: number;
    }
  | { kind: 'join'; viewerId?: string; username?: string; displayName?: string }
  | { kind: 'activity'; viewerId: string }
  | { kind: 'inactivity'; viewerId: string }
  | { kind: 'spawnTest'; count?: number }
  | { kind: 'clearSimulated' };

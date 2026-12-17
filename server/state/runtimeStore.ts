import { monitor } from '../monitor.ts';
import { randomUUID } from 'node:crypto';
import {
  DEFAULT_NAMEPLATE,
  DEFAULT_SETTINGS,
  DEFAULT_WORLD_ID,
  defaultCarGiftVehicleSetting,
} from '../../src/shared/config.ts';
import type {
  ActiveCharacterView,
  AppSnapshot,
  CarGiftVehicleSetting,
  CharacterState,
  ManualCharacterItem,
  NameplateConfig,
  OverlaySettings,
  RawEventLogItem,
  SessionGiftItem,
  SimulateAction,
  ViewerListItem,
} from '../../src/shared/types.ts';
import {
  DEFAULT_GIFT_RULES,
  evaluateAllUnlocks,
  pickEquippedCharacter,
  GIFT_RULES_VERSION,
  HARDCODED_FORCE_HIGHEST_USERNAMES,
  HIGHEST_CHARACTER_ID,
  JOIN_UNLOCK_CHARACTER_ID,
} from '../../src/gifts/rules.ts';
import type { GiftEventInput, GiftUnlockRule } from '../../src/gifts/types.ts';
import { DuplicateEventGuard } from '../../src/events/duplicateGuard.ts';
import { getDefaultVehicleId, listVehicles } from '../../src/vehicles/registry.ts';
import { listWorlds } from '../../src/worlds/registry.ts';
import {
  addUnlock,
  applyRegularLiveReset,
  clearUsernameOverride,
  deleteSimulatedUsernameOverrides,
  deleteSimulatedViewers,
  getMeta,
  getUsernameOverride,
  getViewer,
  insertGiftTx,
  listGiftHistory,
  listGiftsSince,
  listUnlocks,
  listUsernameOverrides,
  listViewers,
  normalizeTikTokUsername,
  setMeta,
  setUsernameOverride,
  upsertViewer,
} from '../db/database.ts';
import { makeMockTikFinityGift, parseTikFinityMessage } from '../adapters/tikfinityParser.ts';

interface ViewerRecord {
  viewerId: string;
  username?: string;
  displayName: string;
  simulated: boolean;
  unlockedCharacters: Set<string>;
  selectedCharacter: string | null;
  manualOverride: string | null;
  sessionCoins: number;
  lifetimeCoins: number;
  lastSeen: number;
  activeInstanceId: string | null;
}

function makeId(prefix: string): string {
  return `${prefix}_${randomUUID().slice(0, 8)}`;
}

export class RuntimeStore {
  settings: OverlaySettings = { ...DEFAULT_SETTINGS };
  nameplate: NameplateConfig = { ...DEFAULT_NAMEPLATE };
  currentWorldId = DEFAULT_WORLD_ID;
  tikfinityStatus: AppSnapshot['tikfinityStatus'] = 'disconnected';
  giftRules: GiftUnlockRule[] = [...DEFAULT_GIFT_RULES];
  /** Dashboard 測試強制姿勢；null = 自動。 */
  poseOverride: CharacterState | null = null;
  private manualCharacters: ManualCharacterItem[] = [];
  private manualX = new Map<string, number>();
  private airdropSeq = 0;
  private lastAirdrop: AppSnapshot['lastAirdrop'] = null;
  private carGiftSeq = 0;
  private lastCarGift: AppSnapshot['lastCarGift'] = null;
  victoryStatueActive = false;
  streamActive = false;
  private liveStartedAt: number | null = null;
  private viewers = new Map<string, ViewerRecord>();
  private active = new Map<string, ActiveCharacterView>();
  private readonly dupGuard = new DuplicateEventGuard();
  private listeners = new Set<(snap: AppSnapshot) => void>();
  private rawEvents: RawEventLogItem[] = [];
  private sessionGifts: SessionGiftItem[] = [];

  constructor() {
    this.loadPersistedSettings();
  }

  private normalizeCarGiftVehicleRow(
    id: string,
    row: Partial<CarGiftVehicleSetting> | undefined,
  ): CarGiftVehicleSetting {
    const base = defaultCarGiftVehicleSetting(id);
    const legacyDuration = this.settings.carGiftDurationMs;
    const legacyScale = this.settings.carGiftMaxScale;
    const minCoins = Math.floor(Number(row?.minCoins));
    const durationMs = Math.floor(Number(row?.durationMs ?? legacyDuration));
    const maxScale = Number(row?.maxScale ?? legacyScale);
    return {
      id,
      enabled: row?.enabled !== false,
      minCoins: Number.isFinite(minCoins)
        ? Math.min(99999, Math.max(1, minCoins))
        : base.minCoins,
      durationMs: Number.isFinite(durationMs)
        ? Math.min(12000, Math.max(2500, durationMs))
        : base.durationMs,
      maxScale: Number.isFinite(maxScale)
        ? Math.min(2.2, Math.max(0.4, maxScale))
        : base.maxScale,
      effectsEnabled:
        row?.effectsEnabled !== undefined
          ? Boolean(row.effectsEnabled)
          : this.settings.carGiftEffectsEnabled !== false,
      soundEnabled:
        row?.soundEnabled !== undefined
          ? Boolean(row.soundEnabled)
          : this.settings.carGiftSoundEnabled !== false,
      screenShakeEnabled:
        row?.screenShakeEnabled !== undefined
          ? Boolean(row.screenShakeEnabled)
          : this.settings.carGiftScreenShakeEnabled !== false,
    };
  }

  private sanitizeCarGiftVehicles(raw: unknown): CarGiftVehicleSetting[] {
    const known = listVehicles();
    const byId = new Map<string, Partial<CarGiftVehicleSetting>>();
    if (Array.isArray(raw)) {
      for (const item of raw) {
        if (!item || typeof item !== 'object') continue;
        const row = item as Partial<CarGiftVehicleSetting>;
        const id = String(row.id ?? '');
        if (!known.some((v) => v.id === id)) continue;
        byId.set(id, row);
      }
    }
    // Migrate legacy single-vehicle / multi-id settings
    const legacyIds = (this.settings as OverlaySettings & { carGiftVehicleIds?: string[] })
      .carGiftVehicleIds;
    if (byId.size === 0 && Array.isArray(legacyIds)) {
      for (const id of legacyIds) {
        if (!known.some((v) => v.id === id)) continue;
        byId.set(id, {
          id,
          enabled: true,
          minCoins: this.settings.carGiftMinCoins || 100,
        });
      }
    }
    return known.map((v) => this.normalizeCarGiftVehicleRow(v.id, byId.get(v.id)));
  }

  private syncCarGiftVehicleDerived(settings: OverlaySettings = this.settings): void {
    const vehicles = this.sanitizeCarGiftVehicles(settings.carGiftVehicles);
    settings.carGiftVehicles = vehicles;
    const enabled = vehicles.filter((v) => v.enabled);
    settings.carGiftEnabled = enabled.length > 0;
    const mins = enabled.map((v) => v.minCoins);
    settings.carGiftMinCoins =
      mins.length > 0 ? Math.min(...mins) : DEFAULT_SETTINGS.carGiftMinCoins;
    const top =
      enabled.sort((a, b) => b.minCoins - a.minCoins)[0] ??
      vehicles[0] ??
      defaultCarGiftVehicleSetting(getDefaultVehicleId());
    settings.carGiftVehicleId = top.id;
    // Keep legacy shared fields mirrored from the top-tier enabled vehicle
    settings.carGiftDurationMs = top.durationMs;
    settings.carGiftMaxScale = top.maxScale;
    settings.carGiftEffectsEnabled = top.effectsEnabled;
    settings.carGiftSoundEnabled = top.soundEnabled;
    settings.carGiftScreenShakeEnabled = top.screenShakeEnabled;
  }

  /** Highest enabled vehicle threshold the gift reaches, or null. */
  private resolveCarGiftVehicle(totalCoins: number): CarGiftVehicleSetting | null {
    const hits = this.sanitizeCarGiftVehicles(this.settings.carGiftVehicles).filter(
      (v) => v.enabled && totalCoins >= v.minCoins,
    );
    if (hits.length === 0) return null;
    hits.sort((a, b) => b.minCoins - a.minCoins || a.id.localeCompare(b.id));
    return hits[0] ?? null;
  }

  private loadPersistedSettings(): void {
    try {
      const raw = getMeta('settings');
      if (raw) this.settings = { ...DEFAULT_SETTINGS, ...JSON.parse(raw) };
      // 補上新欄位；舊預設對齊：坐下 5 分、離場 10 分
      if (typeof this.settings.sitAfterMs !== 'number' || this.settings.sitAfterMs === 60_000) {
        this.settings.sitAfterMs = DEFAULT_SETTINGS.sitAfterMs;
      }
      if (this.settings.inactivityMs === 5 * 60 * 1000) {
        this.settings.inactivityMs = DEFAULT_SETTINGS.inactivityMs;
      }
      this.syncCarGiftVehicleDerived();
      // 一次性遷移：私人飛機預設時長 8 秒
      if (getMeta('jetDurationVer') !== '8s') {
        this.settings.carGiftVehicles = this.settings.carGiftVehicles.map((v) =>
          v.id === 'gold_private_jet' ? { ...v, durationMs: 8000 } : v,
        );
        this.syncCarGiftVehicleDerived();
        setMeta('jetDurationVer', '8s');
      }
      // 一次性遷移：Top N 改為 6（之後可在 Settings 自行調整，不會再被覆寫）
      if (getMeta('maxActiveVer') !== '6') {
        this.settings.maxActiveCharacters = 6;
        setMeta('maxActiveVer', '6');
      }
      // 一次性遷移：舊版預設寫入 Mock 21214，改為真 TikFinity 21213（之後在 Settings 切換不會被覆寫）
      if (getMeta('tikfinityEndpointVer') !== '21213') {
        if (String(this.settings.tikfinityEndpoint).includes(':21214')) {
          this.settings.tikfinityEndpoint = DEFAULT_SETTINGS.tikfinityEndpoint;
        }
        setMeta('tikfinityEndpointVer', '21213');
      }
      this.persistSettings();
      const rulesVer = getMeta('giftRulesVersion');
      const rules = getMeta('giftRules');
      if (rulesVer === GIFT_RULES_VERSION && rules) {
        const loaded = JSON.parse(rules) as GiftUnlockRule[];
        // 補上新增角色的預設規則（例如 Ice Cube，預設停用），不覆蓋主播原本改好的點數
        const existingIds = new Set(loaded.map((r) => r.characterId));
        const missing = DEFAULT_GIFT_RULES.filter((r) => !existingIds.has(r.characterId));
        this.giftRules = [...loaded, ...missing];
        if (missing.length > 0) {
          setMeta('giftRules', JSON.stringify(this.giftRules));
        }
      } else {
        // Mummy 改為禮物 ≥1，不再靠進場
        this.giftRules = [...DEFAULT_GIFT_RULES];
        setMeta('giftRulesVersion', GIFT_RULES_VERSION);
        setMeta('giftRules', JSON.stringify(this.giftRules));
      }
      const world = getMeta('currentWorldId');
      // 若儲存的場景已不存在（例如已刪除的主題），退回預設場景
      if (world && listWorlds().some((w) => w.id === world)) this.currentWorldId = world;
      else this.currentWorldId = DEFAULT_WORLD_ID;

      const rawManual = getMeta('manualCharacters');
      if (rawManual) {
        const parsed = JSON.parse(rawManual) as ManualCharacterItem[];
        if (Array.isArray(parsed)) {
          this.manualCharacters = parsed
            .filter(
              (m) =>
                m &&
                typeof m.id === 'string' &&
                typeof m.displayName === 'string' &&
                m.displayName.trim().length > 0 &&
                typeof m.characterId === 'string' &&
                m.characterId !== HIGHEST_CHARACTER_ID,
            )
            .map((m) => ({
              id: m.id,
              displayName: m.displayName.trim(),
              characterId: m.characterId,
              alwaysActive: Boolean(m.alwaysActive),
              createdAt: typeof m.createdAt === 'number' ? m.createdAt : Date.now(),
            }));
        }
      }
      // 模擬器殘留的 @ 固定名單不帶進下一場。一般觀眾的角色與本場點數在按下「開始直播」時重置。
      deleteSimulatedUsernameOverrides();
    } catch (err) {
      console.warn('[runtime] failed to load persisted settings', err);
    }
  }

  private persistSettings(): void {
    setMeta('settings', JSON.stringify(this.settings));
    setMeta('giftRules', JSON.stringify(this.giftRules));
    setMeta('currentWorldId', this.currentWorldId);
  }

  subscribe(fn: (snap: AppSnapshot) => void): () => void {
    this.listeners.add(fn);
    fn(this.snapshot());
    return () => this.listeners.delete(fn);
  }

  private emit(): void {
    const snap = this.snapshot();
    for (const fn of this.listeners) fn(snap);
  }

  pushRawEvent(item: Omit<RawEventLogItem, 'id'>): void {
    this.rawEvents.unshift({ ...item, id: makeId('raw') });
    if (this.rawEvents.length > 80) this.rawEvents.length = 80;
    this.emit();
  }

  setTikfinityStatus(status: AppSnapshot['tikfinityStatus']): void {
    this.tikfinityStatus = status;
    this.emit();
  }

  snapshot(): AppSnapshot {
    const now = Date.now();
    const manualViews: ActiveCharacterView[] = this.manualCharacters
      .filter((m) => m.alwaysActive || now - m.createdAt <= this.settings.inactivityMs)
      .map((m) => {
        let x = this.manualX.get(m.id);
        if (x == null) {
          x = 120 + Math.random() * Math.max(200, this.settings.width - 240);
          this.manualX.set(m.id, x);
        }
        return {
          instanceId: `manual_${m.id}`,
          viewerId: `manual_${m.id}`,
          displayName: m.displayName,
          characterId: m.characterId,
          state: 'IDLE',
          simulated: false,
          x,
          y: 0,
          lastSeen: m.alwaysActive ? now : m.createdAt,
          neverInactive: m.alwaysActive,
          layerTier: m.alwaysActive ? 'streamer' : 'manual',
        };
      });

    const overrideUsernames = new Set(listUsernameOverrides().map((o) => o.username.toLowerCase()));
    const viewerViews: ActiveCharacterView[] = [...this.active.values()].map((ch) => {
      const v = this.viewers.get(ch.viewerId);
      const isVip = ch.characterId === HIGHEST_CHARACTER_ID;
      const isFixed =
        !isVip &&
        Boolean(
          v?.manualOverride ||
            (v?.username && overrideUsernames.has(v.username.toLowerCase())),
        );
      return {
        ...ch,
        lastSeen: v?.lastSeen ?? ch.lastSeen ?? now,
        layerTier: isVip ? 'vip' : isFixed ? 'fixed' : 'normal',
      };
    });

    return {
      settings: { ...this.settings },
      nameplate: { ...this.nameplate },
      currentWorldId: this.currentWorldId,
      availableWorlds: listWorlds().map((w) => ({ id: w.id, name: w.name })),
      activeCharacters: [...manualViews, ...viewerViews],
      unlockedViewerCount: [...this.viewers.values()].filter((v) => v.unlockedCharacters.size > 0)
        .length,
      tikfinityStatus: this.tikfinityStatus,
      overlayUrl: `http://127.0.0.1:3000/overlay`,
      paused: this.settings.paused,
      giftRules: this.giftRules,
      viewers: this.buildViewerList(),
      usernameOverrides: listUsernameOverrides(),
      manualCharacters: [...this.manualCharacters],
      rawEvents: this.rawEvents.slice(0, 40),
      sessionGifts: this.sessionGifts.slice(0, 40),
      poseOverride: this.poseOverride,
      lastAirdrop: this.lastAirdrop,
      lastCarGift: this.lastCarGift,
      victoryStatueActive: this.victoryStatueActive,
      streamActive: this.streamActive,
    };
  }

  private persistManualCharacters(): void {
    setMeta('manualCharacters', JSON.stringify(this.manualCharacters));
  }

  addManualCharacter(displayName: string, characterId: string, alwaysActive: boolean): void {
    const name = displayName.trim();
    if (!name) return;
    if (!characterId || characterId === HIGHEST_CHARACTER_ID) return;
    const item: ManualCharacterItem = {
      id: randomUUID(),
      displayName: name,
      characterId,
      alwaysActive: Boolean(alwaysActive),
      createdAt: Date.now(),
    };
    this.manualCharacters.push(item);
    this.persistManualCharacters();
    this.emit();
  }

  toggleManualCharacterAlwaysActive(id: string, alwaysActive: boolean): void {
    const item = this.manualCharacters.find((m) => m.id === id);
    if (!item) return;
    item.alwaysActive = Boolean(alwaysActive);
    // 關閉常駐時重設活躍時間，避免瞬間被當成閒置移除
    if (!item.alwaysActive) {
      item.createdAt = Date.now();
    }
    this.persistManualCharacters();
    this.emit();
  }

  removeManualCharacter(id: string): void {
    const before = this.manualCharacters.length;
    this.manualCharacters = this.manualCharacters.filter((m) => m.id !== id);
    this.manualX.delete(id);
    if (this.manualCharacters.length !== before) {
      this.persistManualCharacters();
      this.emit();
    }
  }

  setPoseOverride(pose: CharacterState | null): void {
    this.poseOverride = pose;
    this.emit();
  }

  private buildViewerList(): ViewerListItem[] {
    const fromMem = [...this.viewers.values()].map((v) => ({
      viewerId: v.viewerId,
      username: v.username,
      displayName: v.displayName,
      simulated: v.simulated,
      sessionCoins: v.sessionCoins,
      lifetimeCoins: v.lifetimeCoins,
      unlockedCharacters: [...v.unlockedCharacters],
      selectedCharacter: v.selectedCharacter,
      manualOverride: v.manualOverride,
      lastSeen: v.lastSeen,
      active: Boolean(v.activeInstanceId && this.active.has(v.activeInstanceId)),
    }));

    // merge DB viewers not in memory
    try {
      for (const row of listViewers(80)) {
        if (this.viewers.has(row.viewer_id)) continue;
        fromMem.push({
          viewerId: row.viewer_id,
          username: row.username ?? undefined,
          displayName: row.display_name,
          simulated: row.simulated === 1,
          sessionCoins: row.session_coins,
          lifetimeCoins: row.lifetime_coins,
          unlockedCharacters: listUnlocks(row.viewer_id),
          selectedCharacter: row.selected_character,
          manualOverride: row.manual_override,
          lastSeen: row.last_seen,
          active: false,
        });
      }
    } catch {
      // db may be unavailable in odd envs
    }

    return fromMem.sort((a, b) => b.lastSeen - a.lastSeen).slice(0, 100);
  }

  setPaused(paused: boolean): void {
    this.settings.paused = paused;
    this.persistSettings();
    this.emit();
  }

  debugReport() {
    const since = this.liveStartedAt;
    const gifts = (since == null ? [] : listGiftsSince(since, 800)).map((row) => {
      const quantity = Math.max(1, row.quantity || 1);
      const unit = row.coin_value;
      return {
        at: new Date(row.created_at).toISOString(),
        name: row.display_name || row.username || row.viewer_id,
        username: row.username,
        gift: row.gift_name || '禮物',
        quantity,
        unit,
        points: unit == null ? null : unit * quantity,
        simulated: row.simulated === 1,
      };
    });
    return {
      exportedAt: new Date().toISOString(),
      liveStartedAt: since == null ? null : new Date(since).toISOString(),
      note:
        since == null
          ? '尚未按下開始直播，所以沒有這一場的送禮明細。'
          : '這一場從按下開始直播之後的送禮，最多 800 筆。本場點數是目前累計。',
      tikfinity: this.tikfinityStatus,
      streamActive: this.streamActive,
      maxOnScreen: this.settings.maxActiveCharacters,
      rules: this.giftRules.map((rule) => {
        const cond = rule.conditions.find((c) => c.type === 'sessionCoins');
        return {
          characterId: rule.characterId,
          enabled: rule.enabled,
          sessionPoints: cond && cond.type === 'sessionCoins' ? cond.min : null,
        };
      }),
      viewers: this.buildViewerList().map((viewer) => ({
        name: viewer.displayName,
        username: viewer.username ?? null,
        sessionPoints: viewer.sessionCoins,
        lifetimePoints: viewer.lifetimeCoins,
        unlocked: viewer.unlockedCharacters,
        wearing: viewer.selectedCharacter,
        manual: viewer.manualOverride,
        onScreen: viewer.active,
        simulated: viewer.simulated,
      })),
      onScreen: [...this.active.values()].map((character) => ({
        name: character.displayName,
        characterId: character.characterId,
        simulated: character.simulated,
      })),
      gifts,
    };
  }

  setStreamActive(active: boolean): void {
    const starting = active && !this.streamActive;
    this.streamActive = active;
    if (starting) this.beginLiveSession();
    this.emit();
  }

  /** 按下開始直播：一般觀眾只保留這一場之後新解鎖的角色。 */
  private beginLiveSession(): void {
    this.liveStartedAt = Date.now();
    this.sessionGifts = [];
    applyRegularLiveReset(HARDCODED_FORCE_HIGHEST_USERNAMES, HIGHEST_CHARACTER_ID);
    this.active.clear();
    for (const viewer of this.viewers.values()) {
      viewer.sessionCoins = 0;
      viewer.activeInstanceId = null;
      const key = viewer.username ? normalizeTikTokUsername(viewer.username) : '';
      const kept =
        (key && HARDCODED_FORCE_HIGHEST_USERNAMES.has(key) ? HIGHEST_CHARACTER_ID : null) ??
        (key ? getUsernameOverride(key) : null) ??
        viewer.manualOverride;
      if (kept) {
        viewer.manualOverride = kept;
        viewer.selectedCharacter = kept;
        viewer.unlockedCharacters = new Set([kept]);
      } else {
        viewer.manualOverride = null;
        viewer.selectedCharacter = null;
        viewer.unlockedCharacters = new Set();
      }
    }
    this.reconcileTopCharacters();
    console.log('[pixel-world] 新場次：一般觀眾的角色與本場點數已重置');
    this.pushRawEvent({
      at: Date.now(),
      direction: 'system',
      summary: '新場次：一般觀眾的角色與本場點數已重置',
    });
  }

  setVictoryStatue(active: boolean): void {
    this.victoryStatueActive = active;
    this.emit();
  }

  private emitCarGift(input: {
    viewerName: string;
    giftName: string;
    coins: number;
    vehicleId?: string;
  }): void {
    const known = new Set(listVehicles().map((v) => v.id));
    const requested = input.vehicleId?.trim();
    // Explicit vehicleId from test/gift always wins when recognized
    const vehicleId =
      requested && known.has(requested)
        ? requested
        : (this.resolveCarGiftVehicle(input.coins)?.id ??
          this.settings.carGiftVehicleId ??
          getDefaultVehicleId());
    this.lastCarGift = {
      id: ++this.carGiftSeq,
      at: Date.now(),
      viewerName: input.viewerName,
      giftName: input.giftName,
      coins: input.coins,
      vehicleId,
    };
    this.emit();
  }

  /** Overlay 手動測試空投動畫（不計入觀眾點數）。 */
  testAirdrop(viewerName?: string): void {
    this.lastAirdrop = {
      id: ++this.airdropSeq,
      at: Date.now(),
      viewerName: (viewerName ?? 'Test Drop').trim() || 'Test Drop',
      giftName: 'Test Airdrop',
      coins: this.settings.airdropMinCoins,
    };
    this.pushRawEvent({
      at: Date.now(),
      direction: 'system',
      summary: `Airdrop test → ${this.lastAirdrop.viewerName}`,
    });
  }

  /** Overlay 手動測試豪車動畫（不計入觀眾點數）。 */
  testCarGift(viewerName?: string, vehicleId?: string): void {
    const requested = vehicleId?.trim();
    const cfg = this.sanitizeCarGiftVehicles(this.settings.carGiftVehicles).find(
      (v) => v.id === requested,
    );
    this.emitCarGift({
      viewerName: (viewerName ?? 'Test Driver').trim() || 'Test Driver',
      giftName: 'Test Car Gift',
      coins: cfg?.minCoins ?? this.settings.carGiftMinCoins,
      vehicleId: requested,
    });
    this.pushRawEvent({
      at: Date.now(),
      direction: 'system',
      summary: `Car gift test → ${this.lastCarGift?.viewerName ?? 'Test'} (${this.lastCarGift?.vehicleId ?? '?'})`,
    });
  }

  clearActive(): void {
    this.active.clear();
    for (const v of this.viewers.values()) v.activeInstanceId = null;
    this.emit();
  }

  setWorld(worldId: string): void {
    const exists = listWorlds().some((w) => w.id === worldId);
    if (!exists) return;
    this.currentWorldId = worldId;
    this.persistSettings();
    this.emit();
  }

  updateSettings(partial: Partial<OverlaySettings>): void {
    const next: Partial<OverlaySettings> = { ...partial };
    if (next.airdropMinCoins !== undefined) {
      const n = Math.floor(Number(next.airdropMinCoins));
      next.airdropMinCoins = Number.isFinite(n)
        ? Math.min(99999, Math.max(1, n))
        : DEFAULT_SETTINGS.airdropMinCoins;
    }
    if (next.airdropEnabled !== undefined) next.airdropEnabled = Boolean(next.airdropEnabled);
    if (next.airdropSoundEnabled !== undefined) next.airdropSoundEnabled = Boolean(next.airdropSoundEnabled);
    if (next.carGiftEnabled !== undefined) next.carGiftEnabled = Boolean(next.carGiftEnabled);
    if (next.carGiftVehicles !== undefined) {
      next.carGiftVehicles = this.sanitizeCarGiftVehicles(next.carGiftVehicles);
    } else if (next.carGiftMinCoins !== undefined) {
      const n = Math.floor(Number(next.carGiftMinCoins));
      const minCoins = Number.isFinite(n)
        ? Math.min(99999, Math.max(1, n))
        : DEFAULT_SETTINGS.carGiftMinCoins;
      next.carGiftMinCoins = minCoins;
      // Legacy shared min → apply to lowest/default vehicle
      const primary = this.settings.carGiftVehicleId || getDefaultVehicleId();
      next.carGiftVehicles = this.sanitizeCarGiftVehicles(this.settings.carGiftVehicles).map(
        (v) => (v.id === primary ? { ...v, minCoins } : v),
      );
    }
    if (next.carGiftDurationMs !== undefined) {
      const n = Math.floor(Number(next.carGiftDurationMs));
      next.carGiftDurationMs = Number.isFinite(n)
        ? Math.min(12000, Math.max(2500, n))
        : DEFAULT_SETTINGS.carGiftDurationMs;
    }
    if (next.carGiftMaxScale !== undefined) {
      const n = Number(next.carGiftMaxScale);
      next.carGiftMaxScale = Number.isFinite(n)
        ? Math.min(2.2, Math.max(0.4, n))
        : DEFAULT_SETTINGS.carGiftMaxScale;
    }
    if (next.carGiftEffectsEnabled !== undefined) {
      next.carGiftEffectsEnabled = Boolean(next.carGiftEffectsEnabled);
    }
    if (next.carGiftScreenShakeEnabled !== undefined) {
      next.carGiftScreenShakeEnabled = Boolean(next.carGiftScreenShakeEnabled);
    }
    if (next.carGiftSoundEnabled !== undefined) {
      next.carGiftSoundEnabled = Boolean(next.carGiftSoundEnabled);
    }
    this.settings = { ...this.settings, ...next };
    this.syncCarGiftVehicleDerived();
    this.persistSettings();
    this.emit();
  }

  setGiftRules(rules: GiftUnlockRule[]): void {
    this.giftRules = rules;
    this.persistSettings();
    this.emit();
  }

  private hydrateViewerFromDb(viewerId: string): void {
    if (this.viewers.has(viewerId)) return;
    const row = getViewer(viewerId);
    if (!row) return;
    this.viewers.set(viewerId, {
      viewerId,
      username: row.username ?? undefined,
      displayName: row.display_name,
      simulated: row.simulated === 1,
      unlockedCharacters: new Set(listUnlocks(viewerId)),
      selectedCharacter: row.selected_character,
      manualOverride: row.manual_override,
      sessionCoins: row.session_coins,
      lifetimeCoins: row.lifetime_coins,
      lastSeen: row.last_seen,
      activeInstanceId: null,
    });
  }

  private ensureViewer(input: {
    viewerId: string;
    username?: string;
    displayName?: string;
    simulated?: boolean;
  }): ViewerRecord {
    this.hydrateViewerFromDb(input.viewerId);
    let v = this.viewers.get(input.viewerId);
    if (!v) {
      v = {
        viewerId: input.viewerId,
        username: input.username,
        displayName: input.displayName ?? input.username ?? input.viewerId,
        simulated: Boolean(input.simulated),
        unlockedCharacters: new Set(),
        selectedCharacter: null,
        manualOverride: null,
        sessionCoins: 0,
        lifetimeCoins: 0,
        lastSeen: Date.now(),
        activeInstanceId: null,
      };
      this.viewers.set(input.viewerId, v);
    } else {
      if (input.displayName) v.displayName = input.displayName;
      if (input.username) v.username = input.username;
      v.lastSeen = Date.now();
      // 名稱／活動時間同步到場上角色
      if (v.activeInstanceId) {
        const active = this.active.get(v.activeInstanceId);
        if (active) {
          active.displayName = v.displayName;
          active.lastSeen = v.lastSeen;
        }
      }
    }

    // @使用者名稱 固定角色：進場／活動時自動套用
    this.applyUsernameOverride(v);

    upsertViewer({
      viewerId: v.viewerId,
      username: v.username,
      displayName: v.displayName,
      simulated: v.simulated,
      sessionCoins: v.sessionCoins,
      lifetimeCoins: v.lifetimeCoins,
      selectedCharacter: v.selectedCharacter,
      manualOverride: v.manualOverride,
    });

    return v;
  }

  /** 程式寫死的 @帳號固定造型（優先於資料庫 overrides）。 */
  private hardcodedCharacterFor(username?: string): string | null {
    if (!username) return null;
    const key = normalizeTikTokUsername(username);
    if (!key) return null;
    if (HARDCODED_FORCE_HIGHEST_USERNAMES.has(key)) return HIGHEST_CHARACTER_ID;
    return null;
  }

  private applyUsernameOverride(v: ViewerRecord): void {
    if (!v.username) return;
    const forced =
      this.hardcodedCharacterFor(v.username) ?? getUsernameOverride(v.username);
    if (!forced) return;
    v.manualOverride = forced;
    v.selectedCharacter = forced;
    v.unlockedCharacters.add(forced);
    addUnlock(v.viewerId, forced);
  }

  private preferredCharacter(viewer: ViewerRecord): string | null {
    const hard = this.hardcodedCharacterFor(viewer.username);
    if (hard) return hard;
    if (viewer.manualOverride) return viewer.manualOverride;
    // 外觀優先：Purple Bape > Yellow Bape > Pharaoh > Black Mummy > Mummy
    if (viewer.unlockedCharacters.has('purple_shark_01')) return 'purple_shark_01';
    if (viewer.unlockedCharacters.has('shark_01')) return 'shark_01';
    if (viewer.unlockedCharacters.has('pharaoh_01')) return 'pharaoh_01';
    if (viewer.unlockedCharacters.has('black_mummy_01')) return 'black_mummy_01';
    if (viewer.unlockedCharacters.has(JOIN_UNLOCK_CHARACTER_ID)) {
      return JOIN_UNLOCK_CHARACTER_ID;
    }
    if (viewer.selectedCharacter) return viewer.selectedCharacter;
    return [...viewer.unlockedCharacters][0] ?? null;
  }

  private spawnForViewer(viewer: ViewerRecord, characterId: string): void {
    if (viewer.activeInstanceId && this.active.has(viewer.activeInstanceId)) {
      const existing = this.active.get(viewer.activeInstanceId)!;
      if (existing.characterId === characterId) {
        existing.displayName = viewer.displayName;
        return;
      }
      // 換裝：移除舊實例再生成
      this.active.delete(viewer.activeInstanceId);
      viewer.activeInstanceId = null;
    }

    const instanceId = makeId('char');
    const view: ActiveCharacterView = {
      instanceId,
      viewerId: viewer.viewerId,
      displayName: viewer.displayName,
      characterId,
      state: 'IDLE',
      simulated: viewer.simulated,
      x: 80 + Math.random() * 900,
      y: this.settings.height - 10,
      lastSeen: viewer.lastSeen,
    };
    this.active.set(instanceId, view);
    viewer.activeInstanceId = instanceId;
    viewer.selectedCharacter = characterId;
    upsertViewer({
      viewerId: viewer.viewerId,
      displayName: viewer.displayName,
      selectedCharacter: characterId,
      sessionCoins: viewer.sessionCoins,
      lifetimeCoins: viewer.lifetimeCoins,
      simulated: viewer.simulated,
    });
  }

  /**
   * 只顯示本場點數 Top N（maxActiveCharacters）。
   * 新人分數進榜 → 出場；掉出前 N → 離場。同分比 lifetime，再比 lastSeen。
   */
  private reconcileTopCharacters(now = Date.now()): boolean {
    const limit = Math.max(1, this.settings.maxActiveCharacters);
    const threshold = this.settings.inactivityMs;

    const eligible = [...this.viewers.values()]
      .filter(
        (v) =>
          v.unlockedCharacters.size > 0 && now - v.lastSeen <= threshold,
      )
      .sort((a, b) => {
        if (b.sessionCoins !== a.sessionCoins) return b.sessionCoins - a.sessionCoins;
        if (b.lifetimeCoins !== a.lifetimeCoins) return b.lifetimeCoins - a.lifetimeCoins;
        return b.lastSeen - a.lastSeen;
      });

    const top = eligible.slice(0, limit);
    const topIds = new Set(top.map((v) => v.viewerId));
    let changed = false;

    for (const v of this.viewers.values()) {
      if (!v.activeInstanceId) continue;
      if (topIds.has(v.viewerId)) continue;
      this.active.delete(v.activeInstanceId);
      v.activeInstanceId = null;
      changed = true;
    }

    for (const v of top) {
      const charId = this.preferredCharacter(v);
      if (!charId) continue;
      const before = v.activeInstanceId;
      const beforeChar = before ? this.active.get(before)?.characterId : null;
      this.spawnForViewer(v, charId);
      if (v.activeInstanceId !== before || beforeChar !== charId) changed = true;
    }

    return changed;
  }

  touchActivity(input: {
    viewerId: string;
    username?: string;
    displayName?: string;
    simulated?: boolean;
  }): void {
    if (input.viewerId === 'anonymous') return;
    this.ensureViewer(input);
    this.reconcileTopCharacters();
    this.emit();
  }

  /**
   * 進場／聊天等活動：只更新存在感，不再解鎖 Mummy（改為禮物 ≥1）。
   */
  handleJoin(input: {
    viewerId: string;
    username?: string;
    displayName?: string;
    simulated?: boolean;
  }): void {
    if (input.viewerId === 'anonymous') return;
    const viewer = this.ensureViewer(input);

    upsertViewer({
      viewerId: viewer.viewerId,
      username: viewer.username,
      displayName: viewer.displayName,
      simulated: viewer.simulated,
      sessionCoins: viewer.sessionCoins,
      lifetimeCoins: viewer.lifetimeCoins,
      selectedCharacter: viewer.selectedCharacter,
      manualOverride: viewer.manualOverride,
    });

    const wasActive = Boolean(viewer.activeInstanceId);
    this.reconcileTopCharacters();
    if (!wasActive && viewer.activeInstanceId) {
      const charId = this.preferredCharacter(viewer);
      this.pushRawEvent({
        at: Date.now(),
        direction: 'system',
        summary: `Join activity → ${charId ?? 'none'} (${viewer.displayName}, top${this.settings.maxActiveCharacters})`,
      });
    }
    this.emit();
  }

  /**
   * 閒置超過 inactivityMs 的人不進榜；再重算 Top N。
   */
  sweepInactive(now = Date.now()): void {
    const beforeManual = this.manualCharacters.length;
    this.manualCharacters = this.manualCharacters.filter(
      (m) => m.alwaysActive || now - m.createdAt <= this.settings.inactivityMs,
    );
    const manualChanged = this.manualCharacters.length !== beforeManual;
    if (manualChanged) {
      this.persistManualCharacters();
    }
    const topChanged = this.reconcileTopCharacters(now);
    if (manualChanged || topChanged) this.emit();
  }

  monitorState() {
    const viewers = [...this.viewers.values()].filter(v => !v.simulated);
    return {
      connection: this.tikfinityStatus, live: this.streamActive, uptime: Math.floor(process.uptime()),
      count: viewers.length,
      rules: this.giftRules.filter(r=>r.enabled).slice(0,40).map(r=>({
        role:r.characterId.slice(0,64), min:r.conditions.find(c=>c.type==='sessionCoins')?.min
      })),
      viewers: viewers.sort((a,b)=>b.lastSeen-a.lastSeen).slice(0,100).map(v=>({
        name:(v.displayName===v.viewerId ? v.username || '—' : v.displayName).slice(0,64), session:v.sessionCoins, lifetime:v.lifetimeCoins,
        role:v.selectedCharacter?.slice(0,64), manual:!!v.manualOverride,
        active:!!v.activeInstanceId && this.active.has(v.activeInstanceId)
      }))
    };
  }

  handleGift(gift: GiftEventInput & { simulated?: boolean }): void {
    const streakKey =
      gift.streakId != null
        ? `streak:${gift.streakId}:${gift.quantity}:${gift.streakEnd ? 'end' : 'tick'}`
        : `gift:${gift.eventId}`;

    if (!this.dupGuard.accept(streakKey)) {
      monitor.record(gift, '重複略過');
      return;
    }

    // 連擊進行中：不計幣／不解鎖，等 streakEnd
    if (gift.streakId && gift.streakEnd === false) {
      monitor.record(gift, '等待結算');
      this.pushRawEvent({
        at: Date.now(),
        direction: 'system',
        summary: `Streak tick ignored (${gift.giftName ?? 'gift'} x${gift.quantity})`,
      });
      return;
    }

    const viewer = this.ensureViewer({
      viewerId: gift.viewerId,
      username: gift.username,
      displayName: gift.displayName,
      simulated: gift.simulated,
    });

    if (typeof gift.coinValue === 'number' && Number.isFinite(gift.coinValue)) {
      const add = gift.coinValue * Math.max(1, gift.quantity);
      viewer.sessionCoins += add;
      viewer.lifetimeCoins += add;
    }

    // 收到送禮（單次或連擊總計 >= 門檻幣數）-> 觸發右側空投箱動畫（可在控制頁面開關與調整門檻）
    const totalCoins =
      typeof gift.coinValue === 'number' && Number.isFinite(gift.coinValue)
        ? gift.coinValue * Math.max(1, gift.quantity)
        : 0;
    // 豪車／飛機：達標播最高門檻那台；未達任一車輛但 ≥ 空投門檻才播空投
    const vehicleHit = this.resolveCarGiftVehicle(totalCoins);
    if (vehicleHit) {
      this.emitCarGift({
        viewerName: viewer.displayName,
        giftName: gift.giftName ?? 'Gift',
        coins: totalCoins,
        vehicleId: vehicleHit.id,
      });
    } else if (
      this.settings.airdropEnabled &&
      totalCoins >= this.settings.airdropMinCoins
    ) {
      this.lastAirdrop = {
        id: ++this.airdropSeq,
        at: Date.now(),
        viewerName: viewer.displayName,
        giftName: gift.giftName ?? 'Gift',
        coins: totalCoins,
      };
    }

    insertGiftTx({
      id: gift.eventId,
      viewerId: gift.viewerId,
      giftId: gift.giftId,
      giftName: gift.giftName,
      quantity: gift.quantity,
      coinValue: gift.coinValue,
      streakId: gift.streakId,
      simulated: gift.simulated,
    });

    const unlockedList = evaluateAllUnlocks(
      gift,
      { sessionCoins: viewer.sessionCoins, lifetimeCoins: viewer.lifetimeCoins },
      this.giftRules,
    );

    for (const unlocked of unlockedList) {
      viewer.unlockedCharacters.add(unlocked);
      addUnlock(viewer.viewerId, unlocked);
    }

    if (unlockedList.length > 0) {
      // 最高點數門檻：同點數多隻角色時隨機穿一隻；目前穿的仍在最高門檻內則保留
      const totals = { sessionCoins: viewer.sessionCoins, lifetimeCoins: viewer.lifetimeCoins };
      const picked = pickEquippedCharacter(gift, totals, this.giftRules, viewer.selectedCharacter);
      const charId = viewer.manualOverride ?? picked ?? unlockedList[0];
      viewer.selectedCharacter = charId;
    }

    upsertViewer({
      viewerId: viewer.viewerId,
      username: viewer.username,
      displayName: viewer.displayName,
      simulated: viewer.simulated,
      sessionCoins: viewer.sessionCoins,
      lifetimeCoins: viewer.lifetimeCoins,
      selectedCharacter: viewer.selectedCharacter,
      manualOverride: viewer.manualOverride,
    });

    const coins =
      typeof gift.coinValue === 'number' && Number.isFinite(gift.coinValue)
        ? gift.coinValue * Math.max(1, gift.quantity)
        : null;
    this.sessionGifts.unshift({
      id: gift.eventId,
      at: Number.isFinite(gift.timestamp) ? gift.timestamp : Date.now(),
      viewerId: viewer.viewerId,
      name: (viewer.displayName || viewer.username || '—').slice(0, 64),
      gift: (gift.giftName || '禮物').slice(0, 80),
      quantity: Math.max(1, gift.quantity || 1),
      coins,
      simulated: Boolean(gift.simulated),
    });
    if (this.sessionGifts.length > 40) this.sessionGifts.length = 40;

    monitor.record(gift, Number.isFinite(gift.coinValue) ? '已計分' : '缺少幣值',
      viewer.sessionCoins, viewer.selectedCharacter);
    // 分數變動後重算 Top N（新人進榜會擠掉末位）
    this.reconcileTopCharacters();
    this.emit();
  }

  /** 注入一筆仿 TikFinity JSON（測試適配器解析，無需開播）。 */
  ingestTikFinityRaw(jsonText: string): void {
    this.pushRawEvent({ at: Date.now(), direction: 'in', summary: jsonText.slice(0, 240) });
    for (const ev of parseTikFinityMessage(jsonText)) {
      if (ev.kind === 'gift') this.handleGift({ ...ev.gift, simulated: true });
      else if (ev.kind === 'activity') {
        if (
          ev.source === 'member' ||
          ev.source === 'chat' ||
          ev.source === 'like' ||
          ev.source === 'other'
        ) {
          this.handleJoin({
            viewerId: ev.viewerId,
            username: ev.username,
            displayName: ev.displayName,
            simulated: true,
          });
        } else {
          this.touchActivity({
            viewerId: ev.viewerId,
            username: ev.username,
            displayName: ev.displayName,
            simulated: true,
          });
        }
      }
    }
  }

  assignCharacter(viewerId: string, characterId: string | null, manual = true): void {
    // 不要傳 displayName: viewerId，否則會蓋掉模擬器輸入的名稱
    const v = this.ensureViewer({ viewerId });
    if (characterId) {
      v.unlockedCharacters.add(characterId);
      addUnlock(viewerId, characterId);
      if (manual) v.manualOverride = characterId;
      v.selectedCharacter = characterId;
      // 若已知 @帳號（且非模擬觀眾），同步寫入 username_overrides，跨場也認 @
      if (manual && !v.simulated && v.username) {
        try {
          setUsernameOverride(v.username, characterId);
        } catch {
          // ignore empty username
        }
      }
    } else {
      v.manualOverride = null;
      if (v.username) {
        try {
          clearUsernameOverride(v.username);
        } catch {
          // ignore
        }
      }
    }
    upsertViewer({
      viewerId,
      displayName: v.displayName,
      selectedCharacter: v.selectedCharacter,
      manualOverride: v.manualOverride,
      sessionCoins: v.sessionCoins,
      lifetimeCoins: v.lifetimeCoins,
    });
    this.reconcileTopCharacters();
    this.emit();
  }

  /** 用 TikTok @使用者名稱 指定角色（人還沒進場也可以先設）。 */
  assignByUsername(username: string, characterId: string | null): void {
    const key = normalizeTikTokUsername(username);
    if (!key) return;
    // Purple Bape 僅限程式寫死 VIP，禁止透過 @ 固定名單指派給其他人
    if (characterId === HIGHEST_CHARACTER_ID && !HARDCODED_FORCE_HIGHEST_USERNAMES.has(key)) {
      return;
    }

    if (characterId) {
      setUsernameOverride(key, characterId);
    } else {
      clearUsernameOverride(key);
    }

    // 已在記憶體／DB 的觀眾若 username 相符，立刻套用
    for (const v of this.viewers.values()) {
      if (!v.username) continue;
      if (normalizeTikTokUsername(v.username) !== key) continue;
      if (characterId) {
        v.manualOverride = characterId;
        v.selectedCharacter = characterId;
        v.unlockedCharacters.add(characterId);
        addUnlock(v.viewerId, characterId);
      } else if (v.manualOverride) {
        v.manualOverride = null;
      }
      upsertViewer({
        viewerId: v.viewerId,
        displayName: v.displayName,
        username: v.username,
        selectedCharacter: v.selectedCharacter,
        manualOverride: v.manualOverride,
        sessionCoins: v.sessionCoins,
        lifetimeCoins: v.lifetimeCoins,
      });
    }

    this.reconcileTopCharacters();
    this.emit();
  }

  getViewerGiftHistory(viewerId: string) {
    return listGiftHistory(viewerId, 40);
  }

  simulate(action: SimulateAction): void {
    switch (action.kind) {
      case 'join': {
        const viewerId = action.viewerId ?? makeId('sim');
        this.handleJoin({
          viewerId,
          username: action.username ?? viewerId,
          displayName: action.displayName ?? action.username ?? `Viewer ${viewerId.slice(-4)}`,
          simulated: true,
        });
        break;
      }
      case 'gift': {
        const repeat = Math.max(1, action.repeat ?? 1);
        const viewerId = action.viewerId ?? makeId('sim');
        for (let i = 0; i < repeat; i++) {
          this.handleGift({
            eventId: makeId('gift'),
            viewerId,
            username: action.username ?? viewerId,
            displayName: action.displayName ?? action.username ?? `Gifter ${viewerId.slice(-4)}`,
            giftId: action.giftId ?? 'rose',
            giftName: action.giftName ?? 'Rose',
            quantity: action.quantity ?? 1,
            coinValue: action.coinValue ?? 1,
            timestamp: action.at ?? Date.now(),
            simulated: true,
          });
        }
        break;
      }
      case 'tikfinityMock': {
        const json = makeMockTikFinityGift({
          uniqueId: action.username,
          nickname: action.displayName,
          giftName: action.giftName ?? 'Rose',
          giftId: action.giftId,
          diamondCount: action.coinValue ?? 1,
          repeatCount: action.quantity ?? 1,
          repeatEnd: true,
        });
        this.ingestTikFinityRaw(json);
        break;
      }
      case 'activity': {
        this.touchActivity({
          viewerId: action.viewerId,
          simulated: true,
        });
        break;
      }
      case 'inactivity': {
        const v = this.viewers.get(action.viewerId);
        if (!v?.activeInstanceId) break;
        this.active.delete(v.activeInstanceId);
        v.activeInstanceId = null;
        this.emit();
        break;
      }
      case 'spawnTest': {
        const count = Math.max(1, Math.min(12, action.count ?? 3));
        for (let i = 0; i < count; i++) {
          this.simulate({
            kind: 'gift',
            displayName: `Test ${i + 1}`,
            giftName: i % 2 === 0 ? 'Rose' : 'Shark',
            coinValue: 1,
          });
        }
        break;
      }
      case 'clearSimulated': {
        for (const [id, ch] of [...this.active]) {
          if (!ch.simulated) continue;
          this.active.delete(id);
          const v = this.viewers.get(ch.viewerId);
          if (v) v.activeInstanceId = null;
        }
        for (const [id, v] of [...this.viewers]) {
          if (v.simulated) this.viewers.delete(id);
        }
        deleteSimulatedViewers();
        this.emit();
        break;
      }
      default:
        break;
    }
  }
}

export const runtimeStore = new RuntimeStore();

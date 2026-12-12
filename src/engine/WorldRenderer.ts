import { Application, Container } from 'pixi.js';
import { getCharacter } from '@/characters/registry';
import type { GiftUnlockRule } from '@/gifts/types';
import { getWorld } from '@/worlds/registry';
import { DEFAULT_NAMEPLATE, DEFAULT_SETTINGS } from '@/shared/config';
import type {
  ActiveCharacterView,
  AirdropEvent,
  CarGiftEvent,
  CharacterState,
  NameplateConfig,
  OverlaySettings,
} from '@/shared/types';
import { AirdropEffect } from './AirdropEffect';
import { CharacterActor, type ActorSpawnData } from './CharacterActor';
import { loadCharacterTextures } from './characterTextures';
import { LuxuryCarEffect } from './LuxuryCarEffect';
import { SceneManager } from './SceneManager';
import { VictoryStatueEffect } from './VictoryStatueEffect';

export interface WorldRendererOptions {
  mount: HTMLElement;
  width?: number;
  height?: number;
  transparent?: boolean;
  backgroundAlpha?: number;
  resolution?: number;
  autoDensity?: boolean;
}

export class WorldRenderer {
  private app: Application | null = null;
  private readonly scene = new SceneManager();
  private readonly actors = new Map<string, CharacterActor>();
  private settings: OverlaySettings = { ...DEFAULT_SETTINGS };
  private nameplate: NameplateConfig = { ...DEFAULT_NAMEPLATE };
  private paused = false;
  private disposed = false;
  private worldId: string | null = null;
  private poseOverride: CharacterState | null = null;
  private dynamicDrawOrder = new Map<string, number>();
  private readonly airdrop = new AirdropEffect();
  private lastAirdropId = 0;
  private readonly carGift = new LuxuryCarEffect();
  private lastCarGiftId = 0;
  private readonly victoryStatue = new VictoryStatueEffect();
  private victoryStatueActive = false;
  private stageRoot: Container | null = null;
  private pendingReconcile: ActiveCharacterView[] | null = null;
  private reconciling = false;
  private tickerFn: ((ticker: { deltaMS: number }) => void) | null = null;

  async init(options: WorldRendererOptions): Promise<void> {
    const app = new Application();
    const width = options.width ?? this.settings.width;
    const height = options.height ?? this.settings.height;
    const transparent = options.transparent ?? this.settings.transparentBackground;

    await app.init({
      width,
      height,
      backgroundAlpha: transparent ? 0 : (options.backgroundAlpha ?? 1),
      backgroundColor: 0x0a0a0b,
      antialias: false,
      resolution: options.resolution ?? Math.min(window.devicePixelRatio || 1, 2),
      autoDensity: options.autoDensity ?? true,
      preference: 'webgl',
    });

    if (this.disposed) {
      app.destroy(true);
      return;
    }

    app.canvas.style.display = 'block';
    app.canvas.style.width = `${width}px`;
    app.canvas.style.height = `${height}px`;
    app.canvas.style.imageRendering = 'pixelated';
    options.mount.appendChild(app.canvas);

    const root = new Container();
    root.sortableChildren = true;
    root.addChild(this.scene.root);
    root.addChild(this.airdrop);
    root.addChild(this.victoryStatue);
    root.addChild(this.carGift);
    app.stage.addChild(root);
    this.stageRoot = root;

    this.app = app;
    this.tickerFn = (ticker) => this.update(ticker.deltaMS);
    app.ticker.maxFPS = this.settings.targetFps;
    app.ticker.add(this.tickerFn);
  }

  setPaused(paused: boolean): void {
    this.paused = paused;
  }

  setPoseOverride(pose: CharacterState | null): void {
    this.poseOverride = pose;
    for (const actor of this.actors.values()) {
      actor.setPoseOverride(pose);
    }
  }

  /** 依解鎖點數由低到高動態決定一般角色圖層順序（1..89），點數越高站越前面。 */
  setGiftRules(rules: GiftUnlockRule[]): void {
    const entries: { characterId: string; min: number }[] = [];
    for (const rule of rules) {
      const cond = rule.conditions.find((c) => c.type === 'sessionCoins');
      if (cond && cond.type === 'sessionCoins') {
        entries.push({ characterId: rule.characterId, min: cond.min });
      }
    }
    entries.sort((a, b) => a.min - b.min);
    this.dynamicDrawOrder.clear();
    entries.forEach((e, idx) => {
      // 保留 90 給主播常駐、100 給最高階角色
      this.dynamicDrawOrder.set(e.characterId, Math.min(89, idx + 1));
    });
    for (const actor of this.actors.values()) {
      actor.setDrawOrder(this.dynamicDrawOrder.get(actor.characterId) ?? null);
    }
  }

  handleAirdropEvent(ev: AirdropEvent | null): void {
    if (!ev || ev.id <= this.lastAirdropId) return;
    this.lastAirdropId = ev.id;
    // 忽略重載頁面時太久以前的舊事件
    if (Date.now() - ev.at > 15_000) return;
    void this.airdrop.trigger(this.scene.getBounds());
  }

  handleCarGiftEvent(ev: CarGiftEvent | null): void {
    if (!ev || ev.id <= this.lastCarGiftId) return;
    this.lastCarGiftId = ev.id;
    if (Date.now() - ev.at > 20_000) return;
    const vehicleId = ev.vehicleId || this.settings.carGiftVehicleId;
    const cfg = this.settings.carGiftVehicles?.find((v) => v.id === vehicleId);
    this.carGift.enqueue({
      viewerName: ev.viewerName,
      vehicleId,
      durationMs: cfg?.durationMs ?? this.settings.carGiftDurationMs,
      maxScale: cfg?.maxScale ?? this.settings.carGiftMaxScale,
      effectsEnabled: cfg?.effectsEnabled ?? this.settings.carGiftEffectsEnabled !== false,
      screenShakeEnabled:
        cfg?.screenShakeEnabled ?? this.settings.carGiftScreenShakeEnabled !== false,
      soundEnabled: cfg?.soundEnabled ?? this.settings.carGiftSoundEnabled !== false,
    });
  }

  setVictoryStatueActive(active: boolean): void {
    if (active === this.victoryStatueActive) return;
    this.victoryStatueActive = active;
    const bounds = this.scene.getBounds();
    void this.victoryStatue.setActive(active, bounds);
    void this.airdrop.setVictoryHold(active, bounds);

    if (!active) {
      for (const actor of this.actors.values()) {
        actor.setVictoryHoldSit(false);
      }
      return;
    }

    // 依角色階級由高到低排序，高階排在中間（勝利雕像兩側），彼此等距對稱
    const TIER_RANK: Record<string, number> = {
      purple_shark_01: 500,
      shark_01: 400,
      pharaoh_01: 300,
      black_mummy_01: 200,
      mummy_01: 100,
    };
    const sorted = [...this.actors.values()].sort(
      (a, b) => (TIER_RANK[b.characterId] ?? 0) - (TIER_RANK[a.characterId] ?? 0),
    );

    const centerX = (bounds.minX + bounds.maxX) / 2;
    const halfSpan = Math.max(80, (bounds.maxX - bounds.minX) / 2 - 20);
    const perSide = Math.max(1, Math.ceil(sorted.length / 2));
    // 雕像本身在 centerX，兩側第一格從雕像旁開始，依人數平均分配間距
    const gap = Math.min(130, halfSpan / (perSide + 0.35));

    sorted.forEach((actor, idx) => {
      const side = idx % 2 === 0 ? -1 : 1; // 偶數在左、奇數在右
      const ring = Math.floor(idx / 2) + 1; // 1 = 最靠近雕像
      const targetX = Math.min(
        bounds.maxX,
        Math.max(bounds.minX, centerX + side * (ring * gap)),
      );
      const facing: 1 | -1 = side < 0 ? 1 : -1; // 面向中間的勝利雕像
      actor.setVictoryHoldSit(true);
      void actor.startParachuteDrop(targetX, facing);
    });
  }

  updateSettings(partial: Partial<OverlaySettings>): void {
    this.settings = { ...this.settings, ...partial };
    this.airdrop.setSoundEnabled(this.settings.airdropSoundEnabled !== false);
    if (!this.app) return;

    if (partial.width != null || partial.height != null) {
      this.app.renderer.resize(this.settings.width, this.settings.height);
      this.app.canvas.style.width = `${this.settings.width}px`;
      this.app.canvas.style.height = `${this.settings.height}px`;
      if (this.worldId) this.setWorld(this.worldId, true);
    }
    if (partial.targetFps != null) {
      this.app.ticker.maxFPS = this.settings.targetFps;
    }
    if (partial.transparentBackground != null) {
      this.app.renderer.background.alpha = this.settings.transparentBackground ? 0 : 1;
    }
    if (partial.walkSpeed != null || partial.characterScale != null) {
      for (const actor of this.actors.values()) {
        actor.setMotionParams(this.settings.walkSpeed, this.settings.characterScale);
      }
    }
    if (partial.paused != null) this.paused = partial.paused;
  }

  setNameplateConfig(config: NameplateConfig): void {
    this.nameplate = config;
    for (const actor of this.actors.values()) {
      actor.setNameplateConfig(config);
    }
  }

  setWorld(worldId: string, force = false): void {
    void this.setWorldAsync(worldId, force);
  }

  async setWorldAsync(worldId: string, force = false): Promise<void> {
    const world = getWorld(worldId);
    if (!world || !this.app) return;
    if (!force && this.worldId === worldId) return;
    this.worldId = worldId;
    const preserved = [...this.actors.values()];
    await this.scene.load(world, this.settings.width, this.settings.height);
    for (const actor of preserved) {
      this.scene.characterLayer.addChild(actor);
    }
  }

  reconcileCharacters(list: ActiveCharacterView[]): void {
    this.pendingReconcile = list;
    if (this.reconciling) return;
    void this.drainReconcile();
  }

  private async drainReconcile(): Promise<void> {
    this.reconciling = true;
    try {
      while (this.pendingReconcile && !this.disposed) {
        const next = this.pendingReconcile;
        this.pendingReconcile = null;
        await this.reconcileCharactersAsync(next);
      }
    } finally {
      this.reconciling = false;
    }
  }

  async reconcileCharactersAsync(list: ActiveCharacterView[]): Promise<void> {
    const incoming = new Set(list.map((c) => c.instanceId));

    for (const id of [...this.actors.keys()]) {
      if (!incoming.has(id)) {
        const actor = this.actors.get(id);
        this.actors.delete(id);
        if (actor) {
          actor.removeFromParent();
          actor.destroy({ children: true, texture: false, textureSource: false });
        }
      }
    }

    const sitAfter = Math.max(0, this.settings.sitAfterMs ?? 5 * 60_000);
    const toSpawn: { view: ActiveCharacterView; lastSeen: number }[] = [];

    for (const view of list) {
      const lastSeen = view.lastSeen ?? Date.now();

      if (this.actors.has(view.instanceId)) {
        const actor = this.actors.get(view.instanceId)!;
        if (actor.characterId !== view.characterId) {
          this.actors.delete(view.instanceId);
          actor.removeFromParent();
          actor.destroy({ children: true, texture: false, textureSource: false });
        } else {
          if (view.displayName && view.displayName !== actor.displayName) {
            actor.displayName = view.displayName;
            actor.setNameplateConfig(this.nameplate);
          }
          actor.setDrawOrder(this.dynamicDrawOrder.get(actor.characterId) ?? null);
          actor.setLayerTier(view.layerTier);
          actor.setActivityClock(lastSeen, sitAfter, Boolean(view.neverInactive));
          actor.setPoseOverride(this.poseOverride);
          continue;
        }
      }
      if (!view.neverInactive && this.actors.size + toSpawn.length >= this.settings.maxActiveCharacters) {
        continue;
      }
      toSpawn.push({ view, lastSeen });
    }

    await Promise.all(
      toSpawn.map(async ({ view, lastSeen }) => {
        const spawned = await this.spawn(
          {
            instanceId: view.instanceId,
            viewerId: view.viewerId,
            displayName: view.displayName,
            customLabel: view.customLabel,
            characterId: view.characterId,
            simulated: view.simulated,
            x: view.x,
          },
          Boolean(view.neverInactive),
        );
        spawned?.setDrawOrder(this.dynamicDrawOrder.get(view.characterId) ?? null);
        spawned?.setLayerTier(view.layerTier);
        spawned?.setActivityClock(lastSeen, sitAfter, Boolean(view.neverInactive));
        spawned?.setPoseOverride(this.poseOverride);
      }),
    );
  }

  async spawn(data: ActorSpawnData, ignoreLimit = false): Promise<CharacterActor | null> {
    if (this.actors.has(data.instanceId)) return this.actors.get(data.instanceId) ?? null;
    if (!ignoreLimit && this.actors.size >= this.settings.maxActiveCharacters) return null;

    const def = getCharacter(data.characterId);
    if (!def) return null;

    const textures = await loadCharacterTextures(def);
    if (this.disposed) return null;
    if (this.actors.has(data.instanceId)) return this.actors.get(data.instanceId) ?? null;

    const bounds = this.scene.getBounds();
    const actor = new CharacterActor(
      def,
      {
        ...data,
        x: data.x ?? bounds.minX + Math.random() * (bounds.maxX - bounds.minX),
      },
      this.nameplate,
      this.settings.walkSpeed,
      this.settings.characterScale,
      textures,
    );
    this.actors.set(actor.instanceId, actor);
    this.scene.characterLayer.addChild(actor);
    return actor;
  }

  clearAll(): void {
    for (const actor of this.actors.values()) {
      actor.removeFromParent();
      actor.destroy({ children: true, texture: false, textureSource: false });
    }
    this.actors.clear();
  }

  clearSimulated(): void {
    for (const [id, actor] of this.actors) {
      if (!actor.simulated) continue;
      this.actors.delete(id);
      actor.removeFromParent();
      actor.destroy({ children: true, texture: false, textureSource: false });
    }
  }

  getActiveViews(): ActiveCharacterView[] {
    const bounds = this.scene.getBounds();
    return [...this.actors.values()].map((a) => ({
      instanceId: a.instanceId,
      viewerId: a.viewerId,
      displayName: a.displayName,
      customLabel: a.customLabel,
      characterId: a.characterId,
      state: a.state,
      simulated: a.simulated,
      x: a.x,
      y: bounds.groundY,
    }));
  }

  private update(deltaMS: number): void {
    if (this.paused) return;
    this.scene.update(deltaMS);
    const bounds = this.scene.getBounds();
    const list = [...this.actors.values()];
    for (const actor of list) {
      actor.update(deltaMS, bounds, list);
    }
    this.airdrop.update(deltaMS, bounds);
    this.victoryStatue.update(deltaMS, bounds);
    this.carGift.update(deltaMS, bounds);
    if (this.stageRoot) {
      const shake = this.carGift.getScreenShake();
      this.stageRoot.x = shake;
      this.stageRoot.y = shake * 0.35;
    }
  }

  destroy(): void {
    this.disposed = true;
    if (this.app && this.tickerFn) {
      this.app.ticker.remove(this.tickerFn);
    }
    this.clearAll();
    this.app?.destroy(true, { children: true });
    this.app = null;
  }
}
